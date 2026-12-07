// Compare reported current-week values; calculated category scores remain separate from official matchups.
const MAX_SOURCE_AGE_MS=36*60*60*1000;
const validWeek=value=>Number.isInteger(value)&&value>0&&value<=100;
const text=value=>typeof value==='string'&&value.trim()?value:null;
const scalar=value=>typeof value==='number'&&Number.isFinite(value)||typeof value==='string'?value:null;
const readable=section=>['ok','partial'].includes(section?.Status)&&section.Data&&typeof section.Data==='object';
const source=section=>section?Object.fromEntries(['Status','Source','CheckedAtUtc','RetrievedAtUtc','SourceUpdatedAtUtc'].map(key=>[key,section[key]??null])):null;
const keyPattern=/^team-[a-f0-9]{64}(?:-[1-9][0-9]*)?$/;
const reportedResults=new Set(['win','loss','tie']);

function decimal(value){
 if(typeof value!=='number'&&typeof value!=='string'||typeof value==='number'&&!Number.isFinite(value))return null;
 const input=String(value).trim();if(input.length>200)return null;
 const match=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d{1,3}))?$/.exec(input);if(!match)return null;
 const fraction=match[3]??match[4]??'',exponent=Number(match[5]??0);if(Math.abs(exponent)>100)return null;
 let coefficient=BigInt((match[2]??'0')+fraction)*(match[1]==='-'?-1n:1n),scale=fraction.length-exponent;
 if(scale<0){coefficient*=10n**BigInt(-scale);scale=0;}
 while(scale>0&&coefficient%10n===0n){coefficient/=10n;scale--;}
 return{coefficient,scale,key:coefficient+'@'+scale};
}
function compareDecimal(a,b){
 const first=decimal(a),second=decimal(b);if(!first||!second)return null;
 const scale=Math.max(first.scale,second.scale),left=first.coefficient*10n**BigInt(scale-first.scale),right=second.coefficient*10n**BigInt(scale-second.scale);
 return left===right?0:left>right?1:-1;
}

function categoryMap(categories,side){
 const rows=Array.isArray(categories)?categories.slice(0,200):[],names=new Map(),fallbackLabels=new Map();
 for(const row of rows){const name=text(row?.Name),label=text(row?.Label),map=name?names:fallbackLabels,key=name??label;if(key)map.set(key,(map.get(key)??0)+1);}
 const result=new Map();let ambiguous=false;
 rows.forEach((row,index)=>{
  const name=text(row?.Name),label=text(row?.Label),key=name?'name:'+JSON.stringify([name,label]):label?'label:'+label:'unmatched:'+side+':'+index;
  const duplicate=(name?names.get(name):fallbackLabels.get(label))>1;
  ambiguous||=duplicate||!name&&!label;
  if(!result.has(key))result.set(key,{label:label??name??'未命名比項',value:duplicate?null:scalar(row?.OwnValue),opponentValue:duplicate?null:scalar(row?.OpponentValue),displayOnly:row?.DisplayOnly===true?true:row?.DisplayOnly===false?false:null,providerResult:reportedResults.has(row?.Result)?row.Result:null,ambiguous:duplicate||!name&&!label});
 });
 return{rows:result,ambiguous};
}

function directionEvidence(matchups){
 const evidence=new Map();
 for(const matchup of matchups){
  for(const [key,row]of categoryMap(matchup.Categories,'evidence').rows){
   if(row.ambiguous)continue;
   if(!evidence.has(key))evidence.set(key,{label:row.label,flags:new Set(),scored:false,directions:new Set(),conflict:false,roundedValues:new Set()});
   const item=evidence.get(key);if(row.displayOnly!==null)item.flags.add(row.displayOnly);
   if(row.displayOnly!==false||!row.providerResult)continue;
   item.scored=true;
   const order=compareDecimal(row.value,row.opponentValue);if(order===null)continue;
   if(order===0){if(row.providerResult!=='tie')item.roundedValues.add(decimal(row.value).key);continue;}
   if(row.providerResult==='tie'){item.conflict=true;continue;}
   item.directions.add(row.providerResult==='win'?order:-order);
  }
 }
 return evidence;
}

function categoryResult(a,b,evidence,canCompare){
 const flags=evidence?.flags;
 if(flags?.size>1)return'unknown';
 if((a?.displayOnly===true||b?.displayOnly===true)&&flags?.has(true))return'display_only';
 if(!canCompare||!a||!b||a.ambiguous||b.ambiguous||a.displayOnly!==false||b.displayOnly!==false||!evidence?.scored)return'unknown';
 if(evidence.conflict||evidence.directions.size>1)return'unknown';
 const order=compareDecimal(a.value,b.value);if(order===null)return'unknown';
 if(order===0)return evidence.roundedValues.has(decimal(a.value).key)?'unknown':'tie';
 if(evidence.directions.size!==1)return'unknown';
 return order===[...evidence.directions][0]?'win':'loss';
}

function categoryScore(rows){
 const score={Wins:0,Losses:0,Ties:0,Unknown:0,ScoredCategories:0,ExcludedCategories:0,Complete:false};
 for(const row of rows){if(row.result==='display_only'){score.ExcludedCategories++;continue;}score.ScoredCategories++;score[{win:'Wins',loss:'Losses',tie:'Ties',unknown:'Unknown'}[row.result]??'Unknown']++;}
 score.Complete=score.Unknown===0&&score.ScoredCategories>0;
 return score;
}

export function buildWeekComparison({dashboard,league,ownSelectionKey,selectionKey,leagueFetchFailed=false,now=new Date()}={}){
 const notes=[],addNote=note=>{if(!notes.includes(note))notes.push(note);};
 const dashboardSection=dashboard?.Sections?.Matchup,rules=dashboard?.Sections?.Rules;
 const week=readable(rules)&&validWeek(rules.Data.CurrentWeek)?rules.Data.CurrentWeek:null;
 const nowMs=now instanceof Date?+now:typeof now==='number'?now:Date.parse(now);
 const currentRead=section=>readable(section)&&section.Data.Week===week&&Number.isFinite(Date.parse(section.RetrievedAtUtc))&&Number.isFinite(nowMs)&&nowMs-Date.parse(section.RetrievedAtUtc)<=MAX_SOURCE_AGE_MS&&Date.parse(section.RetrievedAtUtc)-nowMs<=10*60*1000;
 const teamSection=(team,fallbackUser=false)=>{
  if(team?.Team!==dashboard?.Team&&!(fallbackUser&&!team))return team?.Matchup??null;
  if(currentRead(dashboardSection))return dashboardSection;
  if(readable(dashboardSection)&&validWeek(dashboardSection.Data.Week)&&dashboardSection.Data.Week!==week)return dashboardSection;
  if(currentRead(team?.Matchup))return team.Matchup;
  return readable(dashboardSection)?dashboardSection:team?.Matchup??dashboardSection;
 };
 const identityMatches=!league||['League','Platform','Season'].every(key=>league[key]===undefined||league[key]===dashboard?.[key]);
 const rawTeams=identityMatches&&Array.isArray(league?.Teams)?league.Teams.slice(0,32):[];
 const eligible=rawTeams.filter(team=>team&&text(team.Team)&&keyPattern.test(team.SelectionKey??''));
 const counts=new Map(),nameCounts=new Map();for(const team of eligible){counts.set(team.SelectionKey,(counts.get(team.SelectionKey)??0)+1);nameCounts.set(team.Team,(nameCounts.get(team.Team)??0)+1);}
 const teams=eligible.filter(team=>counts.get(team.SelectionKey)===1&&nameCounts.get(team.Team)===1).sort((a,b)=>a.Team.localeCompare(b.Team,'zh-Hant')||a.SelectionKey.localeCompare(b.SelectionKey));
 if(teams.length!==eligible.length)addNote('部分球隊識別重複，暫不提供選擇。');
 const ownOptions=teams.map(team=>({key:team.SelectionKey,name:team.Team}));
 const userTeams=teams.filter(team=>team.IsUserTeam===true);
 const ownTeam=teams.find(team=>team.SelectionKey===ownSelectionKey)??teams.find(team=>team.Team===dashboard?.Team)??(userTeams.length===1?userTeams[0]:null)??teams[0]??null;
 const ownName=ownTeam?.Team??text(dashboard?.Team)??'左側球隊';
 const isDashboardTeam=ownName===dashboard?.Team;
 // Reuse the identified user's current read; another selected team must use its own section.
 const ownSection=teamSection(ownTeam,isDashboardTeam),own=readable(ownSection)?ownSection.Data:null;
 const otherTeams=teams.filter(team=>team.SelectionKey!==ownTeam?.SelectionKey&&team.Team!==ownName);
 const options=otherTeams.map(team=>({key:team.SelectionKey,name:team.Team}));
 const selected=otherTeams.find(team=>team.SelectionKey===selectionKey)??otherTeams.find(team=>team.Team===own?.Opponent)??otherTeams[0]??null;
 const otherSection=selected?teamSection(selected):null,other=readable(otherSection)?otherSection.Data:null;
 const leagueCurrent=week!==null&&validWeek(league?.CurrentWeek)&&league.CurrentWeek===week;
 const ownCurrent=week!==null&&validWeek(own?.Week)&&own.Week===week&&(isDashboardTeam||leagueCurrent);
 const otherCurrent=leagueCurrent&&validWeek(other?.Week)&&other.Week===week;
 const mismatched=week!==null&&[own?.Week,league?.CurrentWeek,other?.Week].some(value=>validWeek(value)&&value!==week);
 const ownCategories=categoryMap(ownCurrent?own.Categories:[],'own'),otherCategories=categoryMap(otherCurrent?other.Categories:[],'other');
 const canCompare=ownCurrent&&otherCurrent&&identityMatches&&!mismatched;
 const evidence=directionEvidence([...(ownCurrent?[own]:[]),...(otherCurrent?[other]:[]),...(leagueCurrent?rawTeams.filter(team=>readable(team?.Matchup)&&team.Matchup.Data.Week===week).map(team=>team.Matchup.Data):[])]);
 const keys=[...new Set([...ownCategories.rows.keys(),...otherCategories.rows.keys(),...[...evidence].filter(([,proof])=>proof.scored).map(([key])=>key)])];
 const rows=keys.map(key=>{const a=ownCategories.rows.get(key),b=otherCategories.rows.get(key),proof=evidence.get(key),result=categoryResult(a,b,proof,canCompare);return{label:a?.label??b?.label??proof?.label,ownValue:a?.value??null,otherValue:b?.value??null,displayOnly:proof?.flags.size>1?null:a?.displayOnly===true||b?.displayOnly===true?true:a?.displayOnly===false&&b?.displayOnly===false?false:null,result};});
 const comparisonScore=canCompare?categoryScore(rows):null;
 let status=ownCurrent&&otherCurrent&&identityMatches?'ready':'unavailable';
 if(mismatched){status='week_mismatch';addNote('來源週次不一致，未混用不同週的數據；請等待當週資料同步。');}
 if(!ownCurrent)addNote(ownName+' 的當週數據尚未核實。');
 if(!otherCurrent)addNote('所選球隊的同一週數據尚未核實，缺失數值顯示未知。');
 if(!identityMatches)addNote('球隊資料不屬於目前聯盟或賽季，未用於對照。');
 if(!options.length)addNote('目前沒有可選的其他聯盟球隊。');
 let partial=false;
 if(leagueFetchFailed){partial=true;addNote('本次聯盟資料讀取未完成，保留上次資料與原來源時間。');}
 if(league&&league.Status!=='ok'||selected&&selected.Status!=='ok'||ownTeam&&ownTeam.Status!=='ok'){partial=true;addNote('聯盟或所選球隊資料部分未取得，請核對來源狀態。');}
 for(const [label,section]of[['聯盟規則',rules],[ownName,ownSection],[selected?.Team??'右側球隊',otherSection]]){
  if(!section)continue;
  if(section.Status==='partial'){partial=true;addNote(label+'來源僅部分取得。');}
  const stamp=Date.parse(section.RetrievedAtUtc);
  if(!Number.isFinite(stamp)||!Number.isFinite(nowMs)||nowMs-stamp>MAX_SOURCE_AGE_MS||stamp-nowMs>10*60*1000){partial=true;addNote(label+'來源時間較舊或未能核實，請查看讀取時間。');}
 }
 if(ownCategories.ambiguous||otherCategories.ambiguous){partial=true;addNote('部分比項名稱重複或不明，無法確定的對照值顯示未知。');}
 if(!rows.length||rows.some(row=>row.ownValue===null||row.otherValue===null)){partial=true;addNote('部分比項未能逐一配對或缺少數值，未將缺失資料視為 0。');}
 if(comparisonScore&&(!comparisonScore.Complete)){partial=true;addNote('部分比項的計分身分、方向、精度或數值未能核實；目前勝敗僅計已能判定的比項。');}
 if(status==='ready'&&partial)status='partial';
 return{ownOptions,ownKey:ownTeam?.SelectionKey??null,ownName,options,selectedKey:selected?.SelectionKey??null,selectedName:selected?.Team??null,week,rows,comparisonScore,status,notes,ownSource:source(ownSection),otherSource:source(otherSection),ownOpponent:ownCurrent?text(own.Opponent):null,otherOpponent:otherCurrent?text(other.Opponent):null,ownScore:ownCurrent?own.OwnScore??null:null,otherScore:otherCurrent?other.OwnScore??null:null};
}

export function compareHistoricalTeams(week, preferredA, preferredB, userTeam) {
 const pairs = week?.Pairs?.length ? week.Pairs : week?.Opponent ? [{
  Home: userTeam, Away: week.Opponent, Categories: week.Categories, Status: week.Status
 }] : [];
 const sides = new Map(), duplicates = new Set();
 for (const pair of pairs) {
  for (const [name, reverse] of [[pair.Home,false],[pair.Away,true]]) {
   if (!name) continue;
   if (sides.has(name)) duplicates.add(name);
   const categories = reverse ? pair.Categories.map(row => ({
    ...row, OwnValue:row.OpponentValue, OpponentValue:row.OwnValue,
    Result:({win:'loss',loss:'win',tie:'tie'})[row.Result] ?? null
   })) : pair.Categories;
   sides.set(name,{Categories:categories, status:pair.Status, opponent:reverse?pair.Home:pair.Away});
  }
 }
 for (const name of duplicates) sides.delete(name);
 const names = [...sides.keys()].sort((a,b)=>a.localeCompare(b,'zh-Hant'));
 const a = sides.has(preferredA) ? preferredA : sides.has(userTeam) ? userTeam : names[0];
 const available = names.filter(name=>name!==a);
 const b = available.includes(preferredB) ? preferredB : available.includes(sides.get(a)?.opponent) ? sides.get(a).opponent : available[0];
 const result = {names, available, a, b, rows:[], score:null};
 if (!a || !b) return result;
 const left = sides.get(a), right = sides.get(b);
 const evidence = directionEvidence([...sides.values()].filter(side=>side.status!=='upcoming'));
 const first = categoryMap(left.Categories,'own').rows, second = categoryMap(right.Categories,'other').rows;
 const keys = new Set([...first.keys(),...second.keys(),...evidence.keys(),...categoryMap(week.Categories,'template').rows.keys()]);
 for (const key of keys) {
  const x = first.get(key), y = second.get(key), proof = evidence.get(key);
  const outcome = categoryResult(x,y,proof,left.status!=='upcoming' && right.status!=='upcoming');
  result.rows.push({label:x?.label??y?.label??proof?.label??'未知',left:x?.value,right:y?.value,result:outcome});
 }
 result.score = categoryScore(result.rows);
 return result;
}
