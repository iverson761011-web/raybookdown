const number=v=>v!==undefined&&v!==null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
export const playerKey=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const statKeys=['min','fgm','fga','ftm','fta','3ptm','pts','oreb','dreb','ast','st','blk','to','dd'];
const labels=['MIN','FG%','FT%','3PTM','PTS','OREB','DREB','AST','ST','BLK','TO','A/T','DD'];
export function snakePick(round,teams,seat){
  if(!Number.isInteger(round)||round<1||!Number.isInteger(teams)||teams<2||!Number.isInteger(seat)||seat<1||seat>teams)throw Error('請確認隊數、順位與輪次。');
  return (round-1)*teams+(round%2?seat:teams+1-seat);
}
// A full quote-aware reader, including comma and tab-delimited files.
function table(input){
  const txt=String(input??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
  if(!txt||txt.length>1000000)throw Error('請貼上排名資料，檔案上限 1 MB。');
  const sep=txt.split('\n',1)[0].includes('\t')?'\t':',';
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<txt.length;i++){
    const c=txt[i];
    if(quoted&&c==='"'&&txt[i+1]==='"'){field+='"';i++;}
    else if(c==='"'&&(quoted||field===''))quoted=!quoted;
    else if(!quoted&&(c===sep||c==='\n')){
      row.push(field.trim());field='';
      if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[];}
    }else field+=c;
  }
  if(quoted)throw Error('排名資料有未關閉的引號。');
  row.push(field.trim());if(row.some(Boolean))rows.push(row);
  return rows;
}
export function parsePool(input){
  const [header,...rows]=table(input);
  const cols=header.map(x=>x.toLowerCase().replace(/[^a-z0-9]/g,''));
  if(!cols.includes('name')||!cols.includes('rank'))throw Error('排名資料至少需要 name、rank 欄位。');
  if(new Set(cols).size!==cols.length||rows.length<1||rows.length>1000)throw Error('請檢查重複欄位，資料需有 1–1,000 位球員。');
  const used=new Set();
  return rows.map((row,i)=>{
    const d=Object.fromEntries(cols.map((k,j)=>[k,row[j]]));
    const name=d.name?.trim(),key=playerKey(name),rank=number(d.rank),adp=number(d.adp);
    if(!key||used.has(key)||rank===null||rank<=0)throw Error('第 '+(i+2)+' 列姓名重複、缺少姓名或排名不合法。');
    used.add(key);
    const stats=Object.fromEntries(statKeys.map(k=>[k,number(d[k])]));
    const hasProjection=statKeys.every(k=>stats[k]!==null&&stats[k]>=0)&&stats.fgm<=stats.fga&&stats.ftm<=stats.fta;
    return {name,key,rank,adp:adp>0?adp:null,position:d.position??d.pos??'',hasProjection,stats};
  });
}
export function parseBoard(input,pool){
  const byKey=new Map(pool.map(p=>[p.key,p.name])), seen=new Set();
  const picks=[];
  for(const raw of String(input??'').split(/\r?\n/)){
    const line=raw.trim();if(!line)continue;
    const numbered=line.match(/^(\d+)\s*(?:[.，,:：#、–-]|\t)\s*(.+)$/);
    if(numbered&&+numbered[1]!==picks.length+1)throw Error('選秀板漏了第 '+(picks.length+1)+' 順位，先補齊再推薦。');
    const name=numbered?numbered[2].trim():line,key=playerKey(name);
    if(!key||seen.has(key))throw Error('選秀板有重複或不完整的姓名：'+name);
    seen.add(key);picks.push({name:byKey.get(key)??name,key,matched:byKey.has(key)});
  }
  return picks;
}
const benchKeys=['FG%','OREB','DREB','BLK','DD'];
const isCenter=p=>p&&p.position.toUpperCase().split(/[^A-Z]+/).includes('C');
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
const clamp=x=>Math.max(-3,Math.min(3,x));
function cohort(players){
 const stats=players.filter(p=>p.hasProjection).map(p=>p.stats);
 if(stats.length<8)return null;
 const ratio=(a,b)=>stats.reduce((s,p)=>s+p[a],0)/Math.max(1,stats.reduce((s,p)=>s+p[b],0));
 const fg=ratio('fgm','fga'),ft=ratio('ftm','fta'),at=ratio('ast','to');
 const metrics=p=>[p.min,p.fgm-fg*p.fga,p.ftm-ft*p.fta,p['3ptm'],p.pts,p.oreb,p.dreb,p.ast,p.st,p.blk,-p.to,p.ast-at*p.to,p.dd];
 const vectors=stats.map(metrics);
 const means=labels.map((_,i)=>avg(vectors.map(v=>v[i])));
 const scales=labels.map((_,i)=>Math.sqrt(avg(vectors.map(v=>(v[i]-means[i])**2)))||1);
 return p=>metrics(p.stats).map((v,i)=>clamp((v-means[i])/scales[i]));
}
export function analyzeDraft({teams,seat,rounds,pool,board}){
  if(!Number.isInteger(rounds)||rounds<1||rounds>30)throw Error('輪數必須是 1 至 30。');
  const order=Array.from({length:rounds},(_,i)=>snakePick(i+1,teams,seat));
  if(board.length>teams*rounds)throw Error('已選人數超過這場選秀的總順位。');
  const current=board.length+1,myPick=order.find(n=>n>=current)??null;
  const nextPick=myPick===null?null:order.find(n=>n>myPick)??null;
  const map=new Map(pool.map(p=>[p.key,p])),selected=new Set(board.map(p=>p.key));
  const mine=order.filter(n=>n<current).map(n=>({name:board[n-1].name,player:map.get(board[n-1].key)}));
  const known=mine.map(p=>p.player).filter(Boolean),centers=known.filter(isCenter).length;
  const projected=cohort(pool);
  const roster=projected?known.filter(p=>p.hasProjection).map(projected):[];
  const weakness=labels.map((_,i)=>roster.length?Math.max(0,-avg(roster.map(v=>v[i]))):0);
  const ranked=pool.filter(p=>!selected.has(p.key)).map(p=>{
    const z=projected&&p.hasProjection?projected(p):null;
    const base=-0.9*Math.log(p.rank);
    const weighted=z?.map((v,i)=>v*(1+(benchKeys.includes(labels[i])?.25:0)+Math.min(.7,weakness[i]*.35)));
    const category=weighted?avg(weighted):0;
    // An additional frontcourt option is useful as the starting lineup fills, not a first-round override.
    const bonus=isCenter(p)&&centers<2&&mine.length>=2&&known.length===mine.length?.18:0;
    const fit=z?labels.map((label,i)=>({label,val:z[i],weighted:weighted[i]})).sort((a,b)=>b.weighted-a.weighted):[];
    return {...p,usedProjection:!!z,score:base+category+bonus,plus:fit.filter(v=>v.val>.3).slice(0,3).map(x=>x.label),minus:fit.filter(v=>v.val<-.3).slice(-2).map(x=>x.label),centerBonus:bonus>0,
      adpRisk:p.adp!==null&&nextPick!==null&&p.adp<nextPick};
  }).sort((a,b)=>b.score-a.score||a.rank-b.rank||a.name.localeCompare(b.name));
  return {current,myPick,nextPick,round:myPick?Math.ceil(myPick/teams):null,between:nextPick!==null&&myPick!==null?nextPick-myPick-1:null,turn:myPick===current,mine,centers,ranked,categories:!!projected,unmatched:board.filter(p=>!p.matched).length};
}
