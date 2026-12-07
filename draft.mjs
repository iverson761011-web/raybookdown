import {SECOND_BUNDLE} from './league-targets.mjs';
import {normalizeSecondBundle} from './league-bundle.mjs';
import {initLeagueSwitch,DEFAULT_LEAGUE} from './league-switch.mjs?v=3';
import {normalizeDashboard} from './dashboard-model.mjs';
import {analyzeDraft,parseBoard,parsePool,playerKey} from './draft-model.mjs?v=2';
const q=id=>document.getElementById(id);
const initial={season:'2027',teams:'14',seat:'13',rounds:'11',pool:'',board:'',clock:'',demo:false,poolStamp:null,boardStamp:null};
// The v1 record could have been relabeled without changing its data. Leave it intact,
// but never use it for recommendations because its original season is unverified.
const storage='raybookdown-draft-v2:';
const validSeason=value=>/^\d{4}$/.test(value)&&Number(value)>=2026&&Number(value)<=2100;
const fields=['season','teams','seat','rounds','pool','board','clock'];
let activeSeason=initial.season;
try{const saved=localStorage.getItem(storage+'active');if(validSeason(saved))activeSeason=saved;}catch{}
let state, lastBoard, lastPool, loadVersion=0;
function loadSeason(season){
  activeSeason=season;
  state={...initial,season,outside:false};
  try{
    const saved=JSON.parse(localStorage.getItem(storage+season));
    if(saved?.season===season)state={...state,...saved};
    localStorage.setItem(storage+'active',season);
  }catch{}
  for(const k of fields)q(k).value=state[k];
  lastBoard=state.board;lastPool=state.pool;
  q('outside').checked=state.outside===true;
  q('single').value='';q('rankFile').value='';
  loadVersion++;
}
loadSeason(activeSeason);
const ts=()=>new Date().toISOString();
const format=t=>t&&Number.isFinite(Date.parse(t))?new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'}).format(new Date(t))+'（台灣）':'尚無';
function el(tag,value,cls){const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n;}
function notice(msg,cls='warn'){q('notice').textContent=msg;q('notice').className=cls+' wide';}
function card(p,i){
 const n=el('div',undefined,'rec');
 n.append(el('h3',(i===0?'首選：':'備案 '+i+'：')+p.name+(p.position?' · '+p.position:'')));
 n.append(el('p','來源排名 #'+p.rank+(p.adp?'｜ADP '+p.adp:'')));
 if(p.plus.length||p.minus.length)n.append(el('p',(p.plus.length?'優勢 '+p.plus.join('、'):'')+(p.minus.length?(p.plus.length?'｜':'')+'代價 '+p.minus.join('、'):'')));
 if(!p.usedProjection)n.append(el('p',p.hasProjection?'可比較的完整預測樣本不足；未用於本次評分。':'缺少完整 13 項預測；未用於本次評分。','muted'));
 if(p.centerBonus)n.append(el('p','有中鋒資格，補目前陣容的位置缺口。','success'));
 if(p.adpRisk)n.append(el('p','ADP 早於你下一籤，未必能等。','warn'));
 return n;
}
function run({ack=false,persist=false}={}){
 q('results').replaceChildren();q('availableNames').replaceChildren();q('turn').textContent='';q('summary').textContent='';q('mine').textContent='尚無。';
 try{
  const next={...Object.fromEntries(fields.map(k=>[k,q(k).value])),outside:q('outside').checked};
  const {teams,seat,rounds,season}=Object.fromEntries(['teams','seat','rounds','season'].map(k=>[k,Number(next[k])]));
  if(next.season!==activeSeason||teams<2||teams>30)throw Error('請先填好球季、隊數、輪數與首輪順位。');
  if(!next.pool.trim()){notice('先載入當季排名；現在可用模擬資料試操作。');return;}
  const pool=parsePool(next.pool),board=parseBoard(next.board,pool),v=analyzeDraft({teams,seat,rounds,pool,board});
  if(next.clock&&Number(next.clock)!==v.current)throw Error('Yahoo 畫面與已選名單差 '+Math.abs(Number(next.clock)-v.current)+' 順位；已暫停推薦，請先補齊或更正。');
  if(next.pool!==lastPool){state.poolStamp=ts();lastPool=next.pool;}
  if(next.board!==lastBoard){state.boardStamp=ts();lastBoard=next.board;}
  if(persist){
    state={...state,...next};
    try{localStorage.setItem(storage+activeSeason,JSON.stringify(state));}catch{}
  }
  q('availableNames').replaceChildren(...v.ranked.map(p=>{const option=el('option');option.value=p.name;return option;}));
  q('mine').textContent=v.mine.length?v.mine.map(p=>p.name).join('、'):'尚無。';
  q('turn').textContent=v.myPick?(v.turn?'輪到你了':'目前是第 '+v.current+' 順位')+'。你的第 '+v.round+' 輪是總順位 #'+v.myPick+(v.nextPick?'，下一籤 #'+v.nextPick+'（中間 '+v.between+' 個選擇）。':'。'):'你在這場的籤已選完。';
  const projected=v.ranked.filter(p=>p.usedProjection).length;
  q('summary').textContent=(state.demo?'模擬資料｜':'手動同步｜')+'球季 '+season+'–'+String(season+1).slice(-2)+'｜已記錄 '+board.length+' 選｜排名載入：'+format(state.poolStamp)+'｜選秀板更新：'+format(state.boardStamp)+'。'+(projected?'剩餘 '+v.ranked.length+' 人中 '+projected+' 人使用 13 項預測評分。':'未使用類別預測，僅依排名與位置。');
  if(v.unmatched&&!q('outside').checked){notice('有 '+v.unmatched+' 位已選球員對不到排名。請確認拼字，或勾選「確實不在排名檔」，避免誤推已被選的人。');return;}
  if(!state.demo&&!next.clock){notice('未填 Yahoo 目前順位，無法檢查是否漏選。使用建議前，以 Yahoo 當下的可選名單為準。');}
  else notice(ack?(state.demo?'已更新模擬資料。':'已重算。可用性仍以 Yahoo 選秀房為準。'):'','success');
  if(v.myPick)for(const [i,p] of v.ranked.slice(0,3).entries())q('results').append(card(p,i));
  if(v.myPick&&!v.ranked.length)q('results').append(el('p','排名檔內沒有剩餘球員，請匯入更完整的排名。'));
 }catch(e){notice(e.message);}
}
q('season').addEventListener('change',()=>{
 const season=q('season').value;
 if(!validSeason(season)){q('season').value=activeSeason;notice('球季起始年須為 2026 至 2100。');return;}
 if(season===activeSeason)return;
 loadSeason(season);
 run();
});
for(const k of ['teams','seat','rounds','clock','outside'])q(k).addEventListener('change',()=>run({persist:true}));
function leaveDemo(){if(state.demo){state.demo=false;q('board').value='';q('clock').value='';q('outside').checked=false;state.boardStamp=null;}}
q('pool').addEventListener('input',()=>{loadVersion++;leaveDemo();q('results').replaceChildren();notice('排名已編輯，請重新載入。');});
q('load').addEventListener('click',()=>run({ack:true,persist:true}));
q('refresh').addEventListener('click',()=>run({ack:true,persist:true}));
q('board').addEventListener('input',()=>{q('results').replaceChildren();notice('選秀板已編輯，請按「重算推薦」。');q('outside').checked=false;});
q('rankFile').addEventListener('change',async()=>{
 const f=q('rankFile').files?.[0];if(!f)return;
 if(f.size>1000000){notice('排名檔案上限 1 MB。');return;}
 const version=++loadVersion;
 try{const data=await f.text();if(version!==loadVersion)return;leaveDemo();q('pool').value=data;run({ack:true,persist:true});}catch{if(version===loadVersion)notice('目前無法讀取檔案，可改成貼上。');}
});
function single(){
 const name=q('single').value.trim();if(!name)return;
 const names=q('board').value.split(/\r?\n/).filter(s=>s.trim());
 try{
  if(parseBoard(names.join('\n'),[]).some(p=>p.key===playerKey(name)))throw Error(name+' 已記在選秀板。');
  q('board').value=[...names,name].join('\n');
  q('single').value='';
  q('clock').value=state.demo?String(names.length+2):'';
  q('outside').checked=false;
  run({ack:true,persist:true});
 }catch(e){notice(e.message);}
}
q('single').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();single();}});
q('add').addEventListener('click',single);
q('undo').addEventListener('click',()=>{
 const names=q('board').value.split(/\r?\n/).filter(s=>s.trim());names.pop();q('board').value=names.join('\n');
 q('clock').value=state.demo?String(names.length+1):'';
 q('outside').checked=false;run({ack:true,persist:true});
});
q('demo').addEventListener('click',()=>{
 if((q('board').value.trim()||q('pool').value.trim())&&!state.demo){notice('此球季已有資料，為保護紀錄，未載入模擬資料。');return;}
 loadVersion++;
 const rows=Array.from({length:42},(_,i)=>['模擬球員 '+(i+1),i+1,['PG','SG/SF','SF/PF','PF/C','C'][i%5],i+1,32-i%12,7-i%4,13-i%4,3-i%2,4-i%2,i%4,18-i%8,i%3,3+i%5,3+i%7,i%2,i%3,1+i%3,i%4].join(','));
 q('pool').value='name,rank,position,adp,min,fgm,fga,ftm,fta,3ptm,pts,oreb,dreb,ast,st,blk,to,dd\n'+rows.join('\n');
 q('teams').value='14';q('seat').value='13';q('rounds').value='11';
 q('board').value=rows.slice(0,12).map((p,i)=>(i+1)+'. '+p.split(',')[0]).join('\n');
 q('clock').value='13';state.demo=true;q('outside').checked=false;run({ack:true,persist:true});
});
let leagueGeneration=0;
initLeagueSwitch({page:'draft',onSelect:async entry=>{
 const selected=++leagueGeneration;
 q('draftWorkspace').hidden=entry.key!=='practice';
 const leagueRules=q('draftLeagueRules');
 if(entry.code&&!entry.synced){
   leagueRules.textContent='這個聯盟還沒有可驗證的同步來源，不會沿用別的聯盟規則、順位或推薦。';
   return;
 }
 if(entry.key!==DEFAULT_LEAGUE.key&&!entry.synced){
   leagueRules.textContent='此處可試跑；試跑資料與聯盟資料分開。';
   run();
   return;
 }
 leagueRules.textContent='正在讀取已同步的聯盟規則…';
 try{
   const res=await fetch(new URL(entry.synced?SECOND_BUNDLE:'./data/dashboard.json',location.href),{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
   if(!res.ok)throw Error('Unavailable');
   const text=await res.text();
   if(text.length>1048576)throw Error('Large response');
   const raw=JSON.parse(text);
   const snapshot=entry.synced?normalizeSecondBundle(raw).dashboard:normalizeDashboard(raw);
   const rules=snapshot.Sections.Rules;
   if(!rules.Data||!['ok','partial'].includes(rules.Status))throw Error('Rules unavailable');
   if(selected!==leagueGeneration)return;
   leagueRules.textContent=snapshot.League+' · '+(rules.Data.TeamCount?rules.Data.TeamCount+' 隊':'隊數未知')+' · '+({categories:'類別對戰',points:'積分制',roto:'累計排名'}[rules.Data.ScoringFormat]??'計分形式未知')+'。來源讀取：'+format(rules.RetrievedAtUtc)+'。目前沒有即時順位及逐籤資料，不提供此場即時選秀建議。';
 }catch{if(selected===leagueGeneration)leagueRules.textContent='目前讀不到聯盟規則，未使用試跑值代替。';}
}});
