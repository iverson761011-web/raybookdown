import{SECOND_BUNDLE}from'./league-targets.mjs?v=20261214-1';
import{normalizeSecondBundle}from'./league-bundle.mjs?v=20261214-1';
import{initLeagueSwitch,DEFAULT_LEAGUE}from'./league-switch.mjs?v=20261214-1';
import{buildWeekComparison,compareHistoricalTeams}from'./matchup-compare.mjs?v=20261214-1';
import{normalizeDashboard,normalizeFeedUrl,normalizeSearch,sectionData,sectionState,formatTaipei,ageLabel,display,SECTION_NAMES}from'./dashboard-model.mjs?v=20261214-1';
import{normalizeHistory,normalizeRecommendations,normalizeWeeklySchedule,normalizeLeagueAnalysis,weeklyTeam,weekBasis}from'./features-model.mjs?v=20261214-1';
const DEFAULT_FEED=location.hostname==='iverson761011-web.github.io'?'https://raw.githubusercontent.com/iverson761011-web/raybookdown/main/data/dashboard.json':'data/dashboard.json';
const STORAGE_KEY='raybookdownDashboardFeedV2',MAX_BYTES=1048576;
const $=id=>document.getElementById(id),txt=(id,value)=>{$(id).textContent=display(value);};
let activeLeague=DEFAULT_LEAGUE,dashboard=null,syncInProgress=null,contextVersion=0,lastFileCheck=null,activeTab='roster',comparisonChoice=null,comparisonOwnChoice=null;
const features={history:null,recommendations:null,weekly:null,league:null},featureErrors={history:null,recommendations:null,weekly:null,league:null};
const data=name=>sectionData(dashboard,name);
function cell(value,cls){const n=document.createElement('td');n.textContent=display(value);if(cls)n.className=cls;return n;}
function row(cells){const n=document.createElement('tr');for(const c of cells)n.append(c);return n;}
function fill(id,rows,columns,empty='資料未知'){const body=$(id);body.replaceChildren();for(const cells of rows)body.append(row(cells));if(!rows.length){const c=cell(empty,'empty');c.colSpan=columns;body.append(row([c]));}}
function meta(name,id){const section=sectionState(dashboard,name),n=$(id);n.className='section-meta';if(!section){n.textContent='尚未取得資料；來源時間未知。';n.classList.add('warn');return;}const readable=['ok','partial'].includes(section.Status);const state={ok:'已取得',partial:'部分取得',error:'讀取失敗',unavailable:'尚無可用資料'}[section.Status];n.textContent=state+' · '+section.Source+'｜讀取：'+formatTaipei(section.RetrievedAtUtc)+'（台灣）｜'+ageLabel(section.RetrievedAtUtc)+'｜來源最後更新：'+formatTaipei(section.SourceUpdatedAtUtc)+(section.SourceUpdatedAtUtc?'（台灣）':'')+(readable?'':'｜最近檢查：'+formatTaipei(section.CheckedAtUtc)+'（台灣）');if(section.Status!=='ok'||section.RetrievedAtUtc&&Date.now()-Date.parse(section.RetrievedAtUtc)>93600000)n.classList.add(section.Status==='error'?'error':'warn');}
function drawCards(){if(activeLeague.code&&!activeLeague.synced)return;if(activeTab==='league'){drawSelectedTeamCards();return;}const r=data('Roster'),m=data('Matchup'),b=data('Budget'),rules=data('Rules');txt('scoreLabel',m?.Week===null||!m?'當前週類別比分':'第 '+m.Week+' 週類別比分');const score=m?.OwnScore;txt('scoreValue',score&&score.Wins!==null&&score.Losses!==null?score.Wins+' : '+score.Losses:'未知');txt('scoreDetail',m?'對 '+display(m.Opponent)+' · '+({upcoming:'尚未開始',in_progress:'對戰進行中',final:'已結束'}[m.Status]??'對戰狀態未知')+(score?' · 平手 '+display(score.Ties)+' 項':''):'對手與比分未知');txt('rosterCount',r?.PlayerCount);if(r){const il=r.Players.filter(p=>['IL','IL+'].includes(p.Position)).length;txt('rosterCountDetail',(r.PlayerCount-il)+' 非 IL 位置 + '+il+' IL');}else txt('rosterCountDetail','名單未知');txt('faabValue',b?.FaabBalance);txt('faabDetail','讓渡順位 '+display(b?.WaiverPriority));txt('leagueHeader',(dashboard?.League??activeLeague.name)+' · '+display(rules?.TeamCount)+' 隊 · '+({categories:'類別對戰',points:'積分制',roto:'累計排名',unknown:'計分形式未知'}[rules?.ScoringFormat]??'計分形式未知'));}
function gamesNote(){const s=features.weekly;return s?'球隊剩餘場次：'+weekBasis(s)+' '+display(s.RangeStartDateTaipei)+' ～ '+display(s.RangeEndDateTaipei)+'；計算時間 '+formatTaipei(s.RetrievedAtUtc)+'（台灣）。'+(s.YahooWeekBoundsKnown===true?'':'Yahoo 對戰週起迄仍未知，此處不是已確認的 Yahoo 當週。'):'球隊剩餘場次未知；請查看 NBA 賽程的獨立來源狀態。';}
function drawRoster(){meta('Roster','rosterMeta');const r=data('Roster');txt('rosterGamesNote',gamesNote());fill('rosterRows',(r?.Players??[]).map(p=>[cell(p.Player),cell(p.TeamCode),cell(p.Position),cell(p.Status,p.Status?'warn':'muted'),cell(p.EligiblePositions?.join(', '),'eligibility'),cell(weeklyTeam(features.weekly,p.TeamCode)?.RemainingGames)]),6,r?'來源回傳空名單':'資料未知');}
function drawMatchup(){meta('Matchup','matchupMeta');const m=data('Matchup');txt('matchupTitle',m?'第 '+display(m.Week)+' 週：'+display(dashboard?.Team)+' vs '+display(m.Opponent):'當週對手與比分未知');txt('ownHeading',dashboard?.Team??'我的隊伍');txt('opponentHeading',m?.Opponent??'對手');txt('matchupDetail',m?'來源回傳剩餘出賽數：我方 '+display(m.OwnGamesRemaining)+'、對手 '+display(m.OpponentGamesRemaining)+'。週起訖日期：'+display(m.WeekStartDate)+' ～ '+display(m.WeekEndDate)+'。':'未取得當週比分。');fill('scoreRows',(m?.Categories??[]).map(c=>[cell(c.Label??c.Name),cell(c.OwnValue),cell(c.OpponentValue),cell(c.DisplayOnly?'展示用，無勝負':({win:'我方領先',loss:'對手領先',tie:'平手'}[c.Result]??'未知'),c.DisplayOnly?'muted':c.Result==='win'?'win':c.Result==='loss'?'lose':'muted')]),4);drawWeekComparison();}
function drawWeekComparison(){
 const select=$('comparisonTeamSelect'),ownSelect=$('comparisonOwnSelect'),view=buildWeekComparison({dashboard,league:features.league,ownSelectionKey:comparisonOwnChoice,selectionKey:comparisonChoice,leagueFetchFailed:!!featureErrors.league});
 if(comparisonOwnChoice&&!view.ownOptions.some(team=>team.key===comparisonOwnChoice))comparisonOwnChoice=null;
 if(comparisonChoice&&!view.options.some(team=>team.key===comparisonChoice))comparisonChoice=null;
 ownSelect.replaceChildren();for(const team of view.ownOptions){const o=document.createElement('option');o.value=team.key;o.textContent=team.name;ownSelect.append(o);}ownSelect.value=view.ownKey??'';ownSelect.disabled=!view.ownOptions.length;
 select.replaceChildren();for(const team of view.options){const o=document.createElement('option');o.value=team.key;o.textContent=team.name;select.append(o);}select.value=view.selectedKey??'';select.disabled=!view.options.length;
 txt('comparisonTeamHeading',view.selectedName??'對照隊伍');txt('comparisonOwnHeading',view.ownName??'隊伍 A');
 const simulated=view.comparisonScore,known=simulated?simulated.Wins+simulated.Losses+simulated.Ties:0;
 txt('comparisonScoreTitle',(view.ownName??'隊伍 A')+' vs '+(view.selectedName??'隊伍 B'));
 txt('comparisonScoreValue',simulated&&known>0?(simulated.Complete?'':'已確認 ')+simulated.Wins+' : '+simulated.Losses:'未知');
 txt('comparisonScoreDetail',simulated?'平手 '+simulated.Ties+' 項 · 已確認 '+known+' 項 · 未確認 '+simulated.Unknown+' 項 · 展示用 '+simulated.ExcludedCategories+' 項不計分。'+(simulated.Complete?'':'部分比項尚未確認，以上不是完整總比分。'):'需要可核實的同週數據才能試算比分。');
 const states={ready:'已取得同一週的兩隊累計數據。',partial:'部分資料待確認，請查看未知項目與各自來源時間。',week_mismatch:'週次不一致，暫不並排不同週的數值。',unavailable:'尚未取得可對照的本週資料。'};
 txt('comparisonState',[states[view.status]??states.unavailable,...view.notes].join(' '));
 txt('comparisonScope','第 '+display(view.week)+' 週累計數據對照。兩隊的出賽場次與正式對手可能不同；此處不計為兩隊正式交手結果。');
 const score=s=>s?[s.Wins,s.Losses,s.Ties].map(display).join('－'):'未知';
 txt('comparisonMatchups','各自的正式對戰（類別勝－敗－平）：'+(view.ownName??'隊伍 A')+' 對 '+display(view.ownOpponent)+' '+score(view.ownScore)+'；'+(view.selectedName??'對照隊伍')+' 對 '+display(view.otherOpponent)+' '+score(view.otherScore)+'。');
 const sourceLine=(section,name)=>name+'｜'+display(section?.Source)+'｜讀取：'+formatTaipei(section?.RetrievedAtUtc)+'（台灣）｜'+ageLabel(section?.RetrievedAtUtc)+'｜來源最後更新：'+formatTaipei(section?.SourceUpdatedAtUtc)+(section?.SourceUpdatedAtUtc?'（台灣）':'');
 txt('comparisonOwnMeta',sourceLine(view.ownSource,view.ownName??'隊伍 A'));txt('comparisonOtherMeta',sourceLine(view.otherSource,view.selectedName??'對照隊伍'));
 fill('comparisonRows',view.rows.map(c=>[cell(c.label+(c.result==='display_only'?'（展示用）':'')),cell(c.ownValue),cell(c.otherValue),cell(({win:'隊伍 A 領先',loss:'隊伍 B 領先',tie:'平手',unknown:'未知',display_only:'展示用，不計分'})[c.result]??'未知',c.result==='win'?'win':c.result==='loss'?'lose':'muted')]),4,'兩隊的同週比項資料尚未取得。');
}

const availability=x=>({free_agent:'自由球員',waivers:'讓渡名單'})[x]??'取得方式未知';
function drawMarket(){meta('Market','marketMeta');const m=data('Market'),q=normalizeSearch($('search').value),f=$('filter').value;txt('marketTitle',m?'本次回傳 '+m.Players.length+' 位可取得球員':'自由市場未知');txt('marketGamesNote',gamesNote());const rows=[];(m?.Players??[]).forEach((p,i)=>{if(!normalizeSearch([p.Player,p.TeamCode,p.Position].join(' ')).includes(q)||f!=='all'&&(p.Availability??'unknown')!==f)return;rows.push([cell(i+1),cell(p.Player),cell(p.TeamCode),cell(p.Position),cell(p.PercentOwned===null?'未知':p.PercentOwned+'%'),cell(availability(p.Availability)),cell(p.WaiverDate??(p.Availability==='waivers'?'未知':'—')),cell(weeklyTeam(features.weekly,p.TeamCode)?.RemainingGames)]);});fill('marketRows',rows,8,m?'沒有符合的球員':'自由市場資料未知');}
function calendarDates(start,end){if(!start||!end)return[];const first=Date.parse(start+'T00:00:00Z'),last=Date.parse(end+'T00:00:00Z'),day=86400000;if(!Number.isFinite(first)||!Number.isFinite(last)||last<first||last-first>=32*day)return[];const dates=[];for(let d=first;d<=last;d+=day)dates.push(new Date(d).toISOString().slice(0,10));return dates;}
function drawSchedule(reset=false){
 meta('Schedule','scheduleMeta');
 const s=data('Schedule'),select=$('scheduleDate'),range=calendarDates(s?.RangeStartDateTaipei,s?.RangeEndDateTaipei);
 if(reset){
  const previous=select.value;select.replaceChildren();const all=document.createElement('option');all.value='all';all.textContent='全部查詢日期';select.append(all);
  const dates=range.length?range:[...new Set([...(s?.Games??[]).map(g=>g.StartAtTaipei.slice(0,10)),...(s?.UnavailableDates??[])])].sort().slice(0,32);
  for(const d of dates){const o=document.createElement('option');o.value=d;o.textContent=d;select.append(o);}select.value=dates.includes(previous)?previous:'all';
 }
 txt('scheduleRange',s?'獨立查詢範圍（台灣）：'+display(s.RangeStartDateTaipei)+' ～ '+display(s.RangeEndDateTaipei)+'。未確認日期：'+(s.UnavailableDates.length?s.UnavailableDates.join('、'):'無列出')+'。':'日期範圍與場次未知。');
 const selected=select.value,rows=(s?.Games??[]).filter(g=>selected==='all'||g.StartAtTaipei.slice(0,10)===selected).map(g=>{const source=cell('');const a=document.createElement('a');a.href=g.SourceUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent='NBA 官方 ↗';source.append(a);return[cell(g.StartAtTaipei.slice(0,10)),cell(g.StartAtTaipei.slice(11,16)),cell(g.Teams.join(' vs ')),source];});
 const readable=['ok','partial'].includes(sectionState(dashboard,'Schedule')?.Status),confirmed=readable&&range.length>0&&(selected==='all'?range.every(d=>!s.UnavailableDates.includes(d)):range.includes(selected)&&!s.UnavailableDates.includes(selected));
 const empty=confirmed?(selected==='all'?'NBA 官方已確認此查詢範圍沒有排賽。':'NBA 官方已確認 '+selected+' 沒有排賽。'):'此日期未回傳可確認場次；是否有比賽未知。';
 fill('scheduleRows',rows,4,empty);
}
function drawAdds(){meta('Transactions','transactionsMeta');meta('Budget','budgetMeta');const t=data('Transactions'),b=data('Budget'),r=data('Rules');txt('addDetail','每週 Add 上限 '+display(b?.MaxWeeklyAdds??r?.MaxWeeklyAdds)+' 次；FAAB 餘額 '+display(b?.FaabBalance)+'；讓渡順位 '+display(b?.WaiverPriority)+'。');txt('addWindow',t?'交易篩選範圍：UTC '+display(t.WindowStartUtcDate)+' ～ '+display(t.WindowEndUtcDate)+'；下表事件時間轉為台灣時間。回傳 '+t.Rows.length+' 筆。':'交易範圍與事件未知。');fill('addRows',(t?.Rows??[]).map(x=>[cell(formatTaipei(x.OccurredAtUtc)),cell({add:'Add',drop:'Drop',trade:'交易',waiver:'讓渡'}[x.Type]??x.Type),cell(x.Added.length?x.Added.map(display).join(', '):'—'),cell(x.Dropped.length?x.Dropped.map(display).join(', '):'—'),cell(x.FaabBid)]),5);txt('addWarnings',t?'交易完整性：'+(t.CompletenessVerified===true?'來源已確認':'未知，Yahoo 未保證上游回應完整')+'。上游全頁無法辨識筆數：'+display(t.UnrecognizedRows)+'（不是本隊漏失筆數）。缺失出價為未知，不是 0。':'交易完整性未知。');}
function drawRules(){meta('Rules','rulesMeta');const r=data('Rules');const rows=r?[['隊數',r.TeamCount],['計分形式',({categories:'類別對戰',points:'積分制',roto:'累計排名',unknown:'未知'})[r.ScoringFormat]??'未知'],['原始計分代碼',r.ScoringType],['當前週',r.CurrentWeek],['每週 Add 上限',r.MaxWeeklyAdds],['使用 FAAB',r.UsesFaab===null?'未知':r.UsesFaab?'是':'否'],['讓渡等待天數',r.WaiverTimeDays],['交易截止日（時區未知）',r.TradeEndDate],['完整計分類別設定','未知'],['加權／獎勵規則','未知']]:[];fill('ruleRows',rows.map(x=>[cell(x[0]),cell(x[1])]),2);fill('slotRows',(r?.RosterPositions??[]).map(x=>[cell(x.Position),cell(x.Count)]),2);txt('rawRules',r?'Yahoo 原始規則代碼：'+Object.entries(r.ProviderRuleCodes).map(([k,v])=>k+'='+display(v)).join('；')+'。原始代碼不代表確切鎖定時間，也不據此判定操作合法。':'原始規則代碼未知。');}
function featureMeta(key,id,source){const f=features[key],n=$(id);n.className='section-meta';if(!f){n.classList.add('warn');n.textContent=(featureErrors[key]?'本次讀取未完成。':'尚未取得資料。')+'來源：'+source+'｜讀取與來源更新時間未知。';return;}const retrieved=f.RetrievedAtUtc??null;n.textContent=source+'｜讀取：'+formatTaipei(retrieved)+'（台灣）｜'+ageLabel(retrieved)+'｜來源最後更新：'+formatTaipei(f.SourceUpdatedAtUtc)+(f.SourceUpdatedAtUtc?'（台灣）':'')+(featureErrors[key]?'｜本次讀取未完成，保留上次資料與原時間。':'');if(featureErrors[key]||f.Status!=='ok'||retrieved&&Date.now()-Date.parse(retrieved)>93600000)n.classList.add('warn');}
function drawHistoricalComparison(week) {
 const selectA=$('pastTeamA'),selectB=$('pastTeamB');
 const view=compareHistoricalTeams(week,selectA.value,selectB.value,'RayBookDown');
 function options(select,names,selected) {
  select.replaceChildren();
  for(const name of names){const option=document.createElement('option');option.value=name;option.textContent=name;select.append(option);}
  select.value=selected??'';
  select.disabled=names.length===0;
 }
 options(selectA,view.names,view.a);
 options(selectB,view.available,view.b);
 txt('pastHeadingA',view.a??'隊伍 A');
 txt('pastHeadingB',view.b??'隊伍 B');
 const score=view.score;
 const known=score && score.Wins+score.Losses+score.Ties;
 const summary=known ? view.a+' '+score.Wins+' 勝 '+score.Losses+' 敗 '+score.Ties+' 平'+(score.Unknown?'，另有 '+score.Unknown+' 項未知':'') : '尚無可判定的比分';
 txt('pastScore',week?'第 '+week.Week+' 週 · 同週模擬對照 · '+summary+'。可選 '+view.names.length+' 隊。':'尚未取得該週資料。');
 const labels={win:'A 勝',loss:'B 勝',tie:'平手',unknown:'未知',display_only:'展示用'};
 fill('pastRows',view.rows.map(row=>[cell(row.label),cell(row.left),cell(row.right),cell(labels[row.result])]),4);
}
function drawHistory(reset=false){featureMeta('history','historyMeta','Flaim／Yahoo 每週對戰');const h=features.history;txt('historyCoverage',h?'已取得 '+h.Weeks.length+' 週；未能確認的週次：'+(h.UnavailableWeeks.length?h.UnavailableWeeks.join('、'):'無列出')+'。':'歷週對手、比分與最終結果未知。');const score=s=>s?[s.Wins,s.Losses,s.Ties].map(display).join('－'):'未知';fill('historyRows',(h?.Weeks??[]).map(w=>[cell('第 '+w.Week+' 週'),cell(w.Opponent),cell(score(w.OwnScore)),cell(w.Status==='final'?({own:'勝',opponent:'敗',tie:'平手'}[w.Winner]??'終場結果未知'):({in_progress:'進行中',upcoming:'尚未開始'}[w.Status]??'狀態未知'),w.Status==='final'&&w.Winner==='own'?'win':w.Status==='final'&&w.Winner==='opponent'?'lose':'muted'),cell(formatTaipei(w.RetrievedAtUtc))]),5);const select=$('historyWeek');if(reset){const prior=select.value;select.replaceChildren();for(const w of h?.Weeks??[]){const o=document.createElement('option');o.value=String(w.Week);o.textContent='第 '+w.Week+' 週 · '+display(w.Opponent);select.append(o);}const preferred=h?.Weeks.filter(w=>w.Status==='final').at(-1)??h?.Weeks.at(-1);select.value=h?.Weeks.some(w=>String(w.Week)===prior)?prior:preferred?String(preferred.Week):'';}const w=h?.Weeks.find(w=>String(w.Week)===select.value);txt('historyDetail',w?'第 '+w.Week+' 週 · '+display(w.Opponent)+'｜週起迄：'+display(w.WeekStartDate)+' ～ '+display(w.WeekEndDate)+'｜讀取：'+formatTaipei(w.RetrievedAtUtc)+'（台灣）｜來源更新：'+formatTaipei(w.SourceUpdatedAtUtc):'請選擇已取得的週次。');fill('historyCategoryRows',(w?.Categories??[]).map(c=>[cell(c.Label??c.Name),cell(c.OwnValue),cell(c.OpponentValue),cell(c.DisplayOnly?'展示用，無勝負':({win:w.Status==='final'?'我方勝':'我方領先',loss:w.Status==='final'?'對手勝':'對手領先',tie:'平手'}[c.Result]??'未知'),c.DisplayOnly?'muted':c.Result==='win'?'win':c.Result==='loss'?'lose':'muted')]),4);drawHistoricalComparison(w);}
function drawWeeklySchedule(){featureMeta('weekly','weeklyScheduleMeta','NBA 官方週賽程');const s=features.weekly;txt('weeklySchedulePeriod',s?weekBasis(s)+'：'+display(s.RangeStartDateTaipei)+' ～ '+display(s.RangeEndDateTaipei)+'（台灣日期）。'+(s.YahooWeekBoundsKnown===true?'':'Yahoo 當週起迄與時區未確認，先列台灣日曆週供比較。'):'當週範圍與球隊場次未知。');txt('weeklyScheduleNote','剩餘場次以快照讀取時尚未開賽的球隊賽程計算，不保證個別球員出賽或新加入當天能列入陣容。'+(s?.CoverageVerified===false?'日期覆蓋未完整，總數與剩餘數標示未知；已確認日期僅供參考。':'')+(s?.UnavailableDates.length?' 未確認日期：'+s.UnavailableDates.join('、')+'。':''));const q=normalizeSearch($('weeklyTeamSearch').value);fill('weeklyTeamRows',(s?.Teams??[]).filter(t=>normalizeSearch(t.Team+' '+t.TeamCode).includes(q)).map(t=>[cell(t.Team+' ('+t.TeamCode+')'),cell(t.TotalGames),cell(t.RemainingGames,t.RemainingGames===null?'muted':'win'),cell(t.DatesTaipei.length?t.DatesTaipei.join('、'):s.CoverageVerified?'無':'未知','weekly-dates'),cell(t.RemainingDatesTaipei.length?t.RemainingDatesTaipei.join('、'):s.CoverageVerified?'無':'未知','weekly-dates')]),5,s?'沒有符合的球隊':'各隊場次未知');}
const reasonLabels={InsufficientSample:'近期已確認的出賽樣本不足',OfficialGamesNotFinal:'當日 NBA 比賽尚未全部結束',WeekBoundsUnknown:'Yahoo 當週起迄未知',InjuryReportUnavailable:'傷病報告未能確認',MarketUnavailable:'自由市場資料未能確認',StatsUnavailable:'球員表現資料未能確認',Unknown:'未知'};
const reason=v=>reasonLabels[v]??v;
function addParagraph(parent,text,cls=''){const p=document.createElement('p');p.textContent=text;if(cls)p.className=cls;parent.append(p);return p;}
function addReasons(parent,title,items){if(!items.length)return;addParagraph(parent,title);const ul=document.createElement('ul');for(const item of items){const li=document.createElement('li');li.textContent=reason(item);ul.append(li);}parent.append(ul);}
function drawPickupCards(id,items,watch=false){
 const parent=$(id);parent.replaceChildren();
 for(const c of items??[]){
  const card=document.createElement('article');card.className='recommendation-card'+(watch?' watch-card':'');
  const title=document.createElement('h3');title.textContent=c.Player+' · '+display(c.TeamCode);card.append(title);
  addParagraph(card,availability(c.Availability)+'｜球隊剩餘 '+display(c.RemainingGames)+' 場｜近 7／14 天樣本 '+display(c.SampleGames7)+'／'+display(c.SampleGames14)+' 場');
  addParagraph(card,'傷病：'+display(c.InjuryStatus)+'｜'+display(c.Recommendation),'section-note');
  addReasons(card,watch?'與本隊需求的已知對應':'補強理由',c.Reasons);addReasons(card,'需要留意',c.Tradeoffs);
  if(!watch)for(const d of c.DropOptions){addParagraph(card,'可比較的換出人選：'+display(d.Player)+'。'+(d.Recommendation??''));addReasons(card,'換人依據',d.Reasons);addReasons(card,'換出後可能失去',d.Tradeoffs);}
  parent.append(card);
 }
 if(!items?.length)addParagraph(parent,watch?'目前沒有足夠依據整理本隊的觀察人選；不以共用市場名單補上。':'目前沒有通過全部條件的加入建議。','section-note');
}
function drawRecommendations(){
 const r=features.recommendations,meta=$('recommendationMeta');meta.className='section-meta'+(r?.Status==='ready'&&!featureErrors.recommendations?'':' warn');
 meta.textContent=r?'報告產生：'+formatTaipei(r.GeneratedAtUtc)+'（台灣）｜分析 NBA 日期（美東）：'+display(r.ReportDateET)+(featureErrors.recommendations?'｜本次讀取未完成，保留上次報告。':''):'尚未取得推薦報告；分析日期與來源時間未知。';
 const state={ready:'已完成加入條件檢查，請查看各人選的補強理由與限制。',insufficient_data:'資料不足，目前沒有通過全部條件的加入建議。',waiting:'當日 NBA 比賽尚未確認全部結束，等待完整賽果。',unavailable:'目前無法取得足夠資料產生推薦。'}[r?.Status]??'尚未取得可驗證的推薦。';
 txt('recommendationState',state+(r?.Reasons.length?' '+r.Reasons.map(reason).join('；'):''));
 const w=r?.Week;txt('recommendationPeriod',w?'分析範圍：'+(w.VerifiedYahooWeek===true?'Yahoo 已確認的當週':'已標示的日曆範圍，Yahoo 當週起迄未知')+' '+display(w.StartDateTaipei)+' ～ '+display(w.EndDateTaipei)+'。球隊剩餘場次不是保證球員可出賽場次。':'分析範圍未知。');
 txt('recommendationCounts','加入建議 '+(r?.Candidates.length??0)+' 人｜依本隊需求暫列觀察 '+(r?.WatchCandidates.length??0)+' 人');
 drawPickupCards('recommendationCards',r?.Candidates);drawPickupCards('recommendationWatchCards',r?.WatchCandidates,true);
 fill('dropReviewRows',(r?.DropReviews??[]).map(d=>[cell(d.Player),cell(d.Recommendation),cell(display(d.SampleGames7)+'／'+display(d.SampleGames14)),cell([...d.Reasons,...d.Tradeoffs].map(reason).join('；')||'未知')]),4,'尚無足夠資料評估換出人選');
 const sources=$('recommendationSources');sources.replaceChildren();for(const s of r?.Sources??[]){const p=addParagraph(sources,display(s.Name)+'｜讀取：'+formatTaipei(s.RetrievedAtUtc)+'（台灣）｜來源最後更新：'+formatTaipei(s.SourceUpdatedAtUtc),'source-line');if(s.Url){const a=document.createElement('a');a.href=s.Url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=' 官方來源 ↗';p.append(a);}}
 if(!(r?.Sources.length))addParagraph(sources,'來源與時間未知。');txt('recommendationNotes',r?.Notes.length?r.Notes.map(reason).join('；'):'推薦不會自動更動 Yahoo 陣容。');
}
function selectedLeagueTeam(){return features.league?.Teams.find(t=>t.SelectionKey===$('leagueTeamSelect').value)??null;}
function drawSelectedTeamCards(){
 const t=selectedLeagueTeam(),m=t?.Matchup.Data,b=t?.Budget.Data,r=t?.Roster.Data,score=m?.OwnScore;
 txt('scoreLabel',(t?.Team??'所選球隊')+' · 第 '+display(m?.Week??features.league?.CurrentWeek)+' 週類別比分');
 txt('scoreValue',score&&score.Wins!==null&&score.Losses!==null?score.Wins+' : '+score.Losses:'未知');
 txt('scoreDetail',m?'對 '+display(m.Opponent)+' · '+({upcoming:'尚未開始',in_progress:'對戰進行中',final:'已結束'}[m.Status]??'狀態未知')+(score?' · 平手 '+display(score.Ties)+' 項':''):'所選球隊的對手與比分未知');
 
 txt('rosterCount',r?.PlayerCount);txt('rosterCountDetail',t?.Team??'所選球隊名單未知');txt('faabValue',b?.FaabBalance);txt('faabDetail',(t?.Team??'所選球隊')+'｜讓渡順位 '+display(b?.WaiverPriority));
}
function showLeagueSectionMeta(section,id){const n=$(id);n.className='section-meta';if(!section){n.classList.add('warn');n.textContent='此球隊資料尚未取得；來源時間未知。';return;}n.textContent=display(section.Source)+'｜讀取：'+formatTaipei(section.RetrievedAtUtc)+'（台灣）｜來源最後更新：'+formatTaipei(section.SourceUpdatedAtUtc)+(featureErrors.league?'｜本次讀取未完成，保留原來源時間。':'');if(section.Status!=='ok'||featureErrors.league)n.classList.add('warn');}
function showLeagueSummaryItems(id,items,empty){const parent=$(id);parent.replaceChildren();if(!items.length){addParagraph(parent,empty,'section-note');return;}const list=document.createElement('ul');for(const value of items){const li=document.createElement('li');li.textContent=value;list.append(li);}parent.append(list);}
function showLeagueCandidates(report){
 txt('leagueRecommendationCounts','加入建議 '+(report?.Candidates.length??0)+' 人｜依本隊需求暫列觀察 '+(report?.WatchCandidates.length??0)+' 人');
 drawPickupCards('leagueRecommendationCards',report?.Candidates);drawPickupCards('leagueWatchCards',report?.WatchCandidates,true);
 fill('leagueDropRows',(report?.DropReviews??[]).map(d=>[cell(d.Player),cell(d.Recommendation),cell(display(d.SampleGames7)+'／'+display(d.SampleGames14)),cell([...d.Reasons,...d.Tradeoffs].map(reason).join('；')||'未知')]),4,'此球隊尚無足夠資料評估換出人選');
}
function drawLeague(reset=false){
 featureMeta('league','leagueMeta','Flaim／Yahoo 聯盟球隊分析');const feed=features.league,select=$('leagueTeamSelect');
 if(reset){const prior=select.value;select.replaceChildren();for(const t of feed?.Teams??[]){const o=document.createElement('option');o.value=t.SelectionKey;o.textContent=t.Team+(t.IsUserTeam===true?'（我的球隊）':'');select.append(o);}select.value=feed?.Teams.some(t=>t.SelectionKey===prior)?prior:(feed?.Teams.find(t=>t.IsUserTeam===true)??feed?.Teams[0])?.SelectionKey??'';select.disabled=!(feed?.Teams.length);}
 const t=selectedLeagueTeam(),m=t?.Matchup.Data,b=t?.Budget.Data,r=t?.Recommendations;
 txt('leagueTeamTitle',t?t.Team+' · 優劣勢與補強':'尚未選擇球隊');
 const reportState={ready:'已完成此球隊的加入條件檢查，請查看補強理由與限制。',waiting:'目標 NBA 比賽日尚未全部完賽；推薦保留已標示的分析日期。',insufficient_data:'目前沒有通過全部條件的加入建議；可用的本隊觀察人選另外列出。',unavailable:'此球隊目前缺少足夠資料產生推薦。'}[r?.Status]??'此球隊的推薦資料尚未取得。';
 txt('leagueTeamState',t?(t.Status==='ok'?'':'部分球隊資料未確認，缺失項目標為未知。 ')+reportState+(r?.Reasons.length?' '+r.Reasons.map(reason).join('；'):''):'球隊分析資料尚未取得，請查看各來源狀態。');
 txt('leagueTeamSummary',t?'第 '+display(m?.Week??feed?.CurrentWeek)+' 週｜對手：'+display(m?.Opponent)+'｜FAAB：'+display(b?.FaabBalance)+'｜讓渡順位：'+display(b?.WaiverPriority)+'。':'球隊、對手及取得額度未知。');
 showLeagueSummaryItems('leagueStrengths',t?.Strengths??[],'資料不足，暫無可確認強項。');showLeagueSummaryItems('leagueWeaknesses',t?.Weaknesses??[],'資料不足，暫無可確認弱項。');
 const ranks=[...(t?.Categories??[])].sort((a,b)=>(a.Rank??Infinity)-(b.Rank??Infinity));
 txt('leagueRankingTitle',feed?.CurrentWeek?'第 '+feed.CurrentWeek+' 週各項數據排名':'本週各項數據排名');
 txt('leagueComparisonNote',t?t.Team+'｜共 '+display(feed?.TeamCount)+' 隊；名次由前到後，同分同名次，失誤 TO 越少越好。只比較本週累計，各隊已出賽場次可能不同。':'尚未取得本週排名資料。');
 const rankValue=c=>['FG%','FT%'].includes(c.Label)&&typeof c.OwnValue==='number'&&c.OwnValue>=0&&c.OwnValue<=1?(c.OwnValue*100).toFixed(1)+'%':c.OwnValue;
 fill('leagueCategoryRows',ranks.map(c=>[cell(c.Label),cell(rankValue(c)),cell(c.Rank!==null?'第 '+c.Rank+' 名／'+display(c.ComparedTeamCount)+' 隊':'未知'),cell(({strength:'目前強項',weakness:'目前弱項',balanced:'居中',unknown:'未知'}[c.Assessment]??'未知')+(c.Direction==='lower'?'（較低較好）':'')+(c.CompleteLeagueCoverage===false?' · 部分球隊資料':''),c.Assessment==='strength'?'win':c.Assessment==='weakness'?'warn':'muted')]),4,'此球隊尚無可核實的類別排名');
 const meta=$('leagueRecommendationMeta');meta.className='section-meta'+(r?.Status==='ready'&&!featureErrors.league?'':' warn');meta.textContent=r?'報告產生：'+formatTaipei(r.GeneratedAtUtc)+'（台灣）｜分析 NBA 日期（美東）：'+display(r.ReportDateET)+(featureErrors.league?'｜本次讀取未完成，保留原報告。':''):'此球隊推薦報告的日期與來源時間未知。';
 const w=r?.Week;txt('leagueRecommendationPeriod',w?'推薦排程範圍：'+(w.VerifiedYahooWeek===true?'Yahoo 已確認的對戰週':'台灣日曆範圍，Yahoo 對戰週起迄未知')+' '+display(w.StartDateTaipei)+' ～ '+display(w.EndDateTaipei)+'。球隊排定場次不保證個別球員出賽。':'推薦排程範圍未知。');showLeagueCandidates(r);
 showLeagueSectionMeta(t?.Roster,'leagueRosterMeta');txt('leagueRosterGamesNote',gamesNote());fill('leagueRosterRows',(t?.Roster.Data?.Players??[]).map(p=>[cell(p.Player),cell(p.TeamCode),cell(p.Position),cell(p.Status,p.Status?'warn':'muted'),cell(p.EligiblePositions?.join(', '),'eligibility'),cell(weeklyTeam(features.weekly,p.TeamCode)?.RemainingGames)]),6,t?.Roster.Data?'來源回傳空名單':'此球隊的陣容資料未知');
 const sources=$('leagueSources');sources.replaceChildren();const seen=new Set();for(const s of [...(t?.Sources??[]),...(r?.Sources??[])]){const key=[s.Name,s.RetrievedAtUtc,s.Url].join('|');if(seen.has(key))continue;seen.add(key);const p=addParagraph(sources,display(s.Name)+'｜讀取：'+formatTaipei(s.RetrievedAtUtc)+'（台灣）｜來源最後更新：'+formatTaipei(s.SourceUpdatedAtUtc),'source-line');if(s.Url){const a=document.createElement('a');a.href=s.Url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=' 官方來源 ↗';p.append(a);}}if(!seen.size)addParagraph(sources,'此球隊資料來源與時間未知。');txt('leagueNotes',[...(feed?.Notes??[]),...(t?.Notes??[]),...(r?.Notes??[])].map(reason).join('；')||'僅提供所選球隊的分析，不會自動更動 Yahoo 陣容。');
 if(activeTab==='league')drawSelectedTeamCards();
}
function drawFeatures(reset=false){drawHistory(reset);drawWeeklySchedule();drawRecommendations();drawLeague(reset);}
function drawAll(){drawCards();drawRoster();drawMatchup();drawMarket();drawSchedule(true);drawAdds();drawRules();drawFeatures(true);}
async function readJson(res){const declared=res.headers.get('content-length');if(declared&&/^\d+$/.test(declared)&&Number(declared)>MAX_BYTES)throw new Error('檔案超過 1 MB');let text;if(res.body?.getReader){const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true}),parts=[];let size=0;try{while(true){const result=await reader.read();if(result.done)break;size+=result.value.byteLength;if(size>MAX_BYTES)throw new Error('檔案超過 1 MB');parts.push(decoder.decode(result.value,{stream:true}));}parts.push(decoder.decode());text=parts.join('');}finally{try{await reader.cancel();}catch{}reader.releaseLock();}}else{text=await res.text();if(new TextEncoder().encode(text).length>MAX_BYTES)throw new Error('檔案超過 1 MB');}try{return JSON.parse(text);}catch{throw new Error('來源不是有效 JSON');}}
const safeErrors=new Set(['儀表板資料格式不符','資料含不允許的憑證或識別欄位','資料聯盟、球隊或賽季不符','資料網址格式不符','請使用 HTTPS 或本機預覽網址','資料網址不可含帳密、憑證、查詢參數或片段','檔案超過 1 MB','來源不是有效 JSON']);
async function syncFeatures(base,signal,version){await Promise.allSettled([['history','matchup-history.json',normalizeHistory],['weekly','team-week-schedule.json',normalizeWeeklySchedule],['recommendations','recommendations.json',normalizeRecommendations],['league','league-analysis.json',normalizeLeagueAnalysis]].map(async([key,file,normalize])=>{try{const response=await fetch(new URL(file,base).href,{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});if(!response.ok)throw new Error('FeatureUnavailable');const payload=normalize(await readJson(response));if(version===contextVersion){features[key]=payload;featureErrors[key]=null;}}catch{if(version===contextVersion)featureErrors[key]='FeatureUnavailable';}}));if(version!==contextVersion)return;drawFeatures(true);drawRoster();drawMarket();drawWeekComparison();}
async function sync(){
 if(activeLeague.code&&!activeLeague.synced||syncInProgress)return;
 let featureWork=null;const version=contextVersion,controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
 syncInProgress=controller;
 txt('syncStatus','正在檢查公開儀表板 JSON…');
 try{
  const secondary=activeLeague.synced;
  const url=secondary?new URL('../'+SECOND_BUNDLE,new URL(DEFAULT_FEED,location.href)):normalizeFeedUrl($('feedUrl').value.trim(),location.href,DEFAULT_FEED);
  if(!secondary)featureWork=syncFeatures(url,controller.signal,version);
  const response=await fetch(url.href,{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
  if(!response.ok)throw new Error('HTTP '+response.status);
  const raw=await readJson(response);
  if(version!==contextVersion)return;
  const bundle=secondary?normalizeSecondBundle(raw):null;
  const next=bundle?.dashboard??normalizeDashboard(raw);
  if(bundle){features.weekly=bundle.weekly;features.recommendations=bundle.recommendations;}
  dashboard=next;lastFileCheck=new Date().toISOString();drawAll();
  const failed=SECTION_NAMES.filter(n=>!['ok','partial'].includes(next.Sections[n].Status));
  const line='檔案檢查：'+formatTaipei(lastFileCheck)+'（台灣）；資料產生：'+formatTaipei(next.GeneratedAtUtc)+'（台灣）。'+(failed.length?'部分資料未取得，請查看各頁來源狀態。':'陣容、比分等資料已讀取，各頁來源狀態分別顯示。');
  txt('syncStatus',line);txt('loadSummary',line);
 }catch(error){
  if(version!==contextVersion)return;
  const reason=error?.message==='LeagueDataUnavailable'?'此聯盟尚無已驗證的快照':controller.signal.aborted?'檔案檢查逾時':safeErrors.has(error?.message)||/^HTTP [1-5]\d\d$/.test(error?.message)?error.message:'連線、CORS 或內容檢查失敗';
  const line='檔案檢查未完成：'+reason+'。'+(dashboard?'保留上次快照，資料時間與年齡仍依原來源顯示。':'目前各項資料未知。');
  txt('syncStatus',line);txt('loadSummary',line);
 }finally{
  if(featureWork)await featureWork;clearTimeout(timeout);
  if(syncInProgress===controller)syncInProgress=null;
 }
}
function exportData(){if(!dashboard){txt('actionStatus','尚未取得可匯出的資料。');return;}const blob=new Blob([JSON.stringify(dashboard,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=activeLeague.synced?'knsh-fantasy-dashboard.json':'RayBookDown-dashboard.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);txt('actionStatus','已匯出公開儀表板快照；各項來源與時間保留。');}
function setFeed(reset=false){try{const url=normalizeFeedUrl(reset?DEFAULT_FEED:$('feedUrl').value.trim(),location.href,DEFAULT_FEED);$('feedUrl').value=url.href;try{if(reset)localStorage.removeItem(STORAGE_KEY);else localStorage.setItem(STORAGE_KEY,url.href);}catch{}sync();}catch(error){txt('syncStatus',safeErrors.has(error.message)?error.message:'資料網址不符，未儲存。');}}
$('feedUrl').value=DEFAULT_FEED;try{const saved=localStorage.getItem(STORAGE_KEY);if(saved)$('feedUrl').value=normalizeFeedUrl(saved,location.href,DEFAULT_FEED).href;}catch{try{localStorage.removeItem(STORAGE_KEY);}catch{}}
document.querySelectorAll('[data-tab]').forEach(button=>button.addEventListener('click',()=>{activeTab=button.dataset.tab;document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-pressed',String(b===button));});document.querySelectorAll('.panel').forEach(p=>{p.hidden=p.id!==button.dataset.tab;});drawCards();}));
$('comparisonOwnSelect').addEventListener('change',()=>{comparisonOwnChoice=$('comparisonOwnSelect').value;drawWeekComparison();});$('comparisonTeamSelect').addEventListener('change',()=>{comparisonChoice=$('comparisonTeamSelect').value;drawWeekComparison();});$('leagueTeamSelect').addEventListener('change',()=>drawLeague());$('search').addEventListener('input',drawMarket);$('filter').addEventListener('change',drawMarket);$('scheduleDate').addEventListener('change',()=>drawSchedule());$('weeklyTeamSearch').addEventListener('input',drawWeeklySchedule);for(const id of ['pastTeamA','pastTeamB']) $(id).addEventListener('change',()=>drawHistory());$('historyWeek').addEventListener('change',()=>drawHistory());$('saveFeed').addEventListener('click',()=>setFeed());$('resetFeed').addEventListener('click',()=>setFeed(true));$('syncNow').addEventListener('click',sync);$('export').addEventListener('click',exportData);
initLeagueSwitch({page:'dashboard',onSelect:entry=>{
 if(activeLeague.key!==entry.key){
  contextVersion++;syncInProgress?.abort();syncInProgress=null;
  dashboard=null;lastFileCheck=null;comparisonChoice=null;comparisonOwnChoice=null;
  for(const key of Object.keys(features)){features[key]=null;featureErrors[key]=null;}
 }
 activeLeague=entry;
 const pending=!!entry.code&&!entry.synced;
 $('dashboardWorkspace').hidden=pending;
 $('otherLeagueInfo').hidden=!pending;
 $('leagueComparisonArea').hidden=!!entry.synced;
 $('feedControls').hidden=!!entry.synced;
 for(const button of document.querySelectorAll('[data-tab]')){
  if(['league','history','adds'].includes(button.dataset.tab))button.hidden=!!entry.synced;
  if(entry.synced&&button.dataset.tab==='roster'&&['league','history','adds'].includes(activeTab))button.click();
 }
 if(pending){txt('leagueHeader',entry.name+' · 尚未連接，沒有本聯盟的補強建議');}
 else {drawAll();sync();}
}});
drawAll();setInterval(sync,300000);setInterval(()=>{for(const[name,id]of[['Roster','rosterMeta'],['Matchup','matchupMeta'],['Market','marketMeta'],['Schedule','scheduleMeta'],['Transactions','transactionsMeta'],['Budget','budgetMeta'],['Rules','rulesMeta']])meta(name,id);drawFeatures();drawWeekComparison();},60000);

import('./source-refresh.mjs?v=20261214-1')
 .then(({initSourceRefresh})=>initSourceRefresh({readCurrent:()=>({dashboard,leagueAnalysis:features.league,lastFileCheck}),reloadSnapshots:sync}))
 .catch(error=>{
  const refreshStatus=$('sourceRefreshStatus');
  if(refreshStatus){
   refreshStatus.textContent='來源刷新功能暫時無法使用；仍可查看已同步的戰情資料。';
   refreshStatus.className='section-meta warn';
  }
  console.warn('Source refresh widget unavailable',error);
 });
