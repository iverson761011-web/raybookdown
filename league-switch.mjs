import {SECOND_PROFILE} from './league-targets.mjs?v=20261214-1';
// User-entered league codes stay in this browser; they are not authorization.
const KEY='raybookdown:league-list:v1';
export const DEFAULT_LEAGUE=Object.freeze({key:'default',name:'Funny League 2026–27',season:'2026'});
export const PRACTICE=Object.freeze({key:'practice',name:'試跑（未指定聯盟）'});
export function leagueEntry(season, code){
 season=String(season??'').trim();code=String(code??'').trim();
 if(!/^\d{4}$/.test(season)||+season<2026||+season>2100||!/^[1-9]\d{0,11}$/.test(code))return null;
 return {key:season+':'+code,name:season+'–'+String(+season+1).slice(-2)+' · Yahoo #'+code,season,code};
}
export function initLeagueSwitch({page,onSelect,storage=globalThis.localStorage}){
 const get=id=>document.getElementById(id);
 const select=get('leaguePick'),status=get('leaguePickStatus');
 const builtin=page==='draft'?[PRACTICE,DEFAULT_LEAGUE,SECOND_PROFILE]:[DEFAULT_LEAGUE,SECOND_PROFILE];
 const activeKey=KEY+':'+page, sharedKey=KEY+':active';
 const quick=get('leagueQuick'),dropdown=get('leagueDropdown'),addForm=get('newLeague');
 const chips=new Map();
 let saved=[],active;
 try {
   const raw=JSON.parse(storage.getItem(KEY)??'[]');
   if(Array.isArray(raw))saved=raw.slice(0,25).map(o=>leagueEntry(o?.season,o?.code)).filter(Boolean);
   saved=[...new Map(saved.map(e=>[e.key,e])).values()];
   active=storage.getItem(sharedKey)??storage.getItem(activeKey);
 }catch{}
 const entries=()=>[...builtin,...saved.filter(item=>!builtin.some(known=>known.key===item.key))];
 const initial=entries().find(e=>e.key===active)??builtin[0];
 function draw(entry){
   select.replaceChildren(...entries().map(item=>{
     const o=document.createElement('option');o.value=item.key;o.textContent=item.name;return o;
   }));
   select.value=entry.key;
   const options=entries();
   quick.hidden=options.length>5;dropdown.hidden=!quick.hidden;
   if(chips.size!==options.length){
     for(const item of options){
       if(chips.has(item.key))continue;
       const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=item.name;
       b.addEventListener('click',()=>choose(item,{save:true}));
       chips.set(item.key,b);quick.append(b);
     }
   }
   for(const [key,b] of chips)b.setAttribute('aria-pressed',String(key===entry.key));
 }
 function choose(entry,{save=false}={}){
   draw(entry);
   if(save){
     try{
       storage.setItem(activeKey,entry.key);
       if(entry.key!==PRACTICE.key)storage.setItem(sharedKey,entry.key);
     }catch{}
   }
   status.textContent=entry.code&&!entry.synced?'已儲存代碼，尚未連接此聯盟資料。':entry.name;
   onSelect(entry);
 }
 function add(){
   let item=leagueEntry(get('leagueYear').value,get('leagueCode').value);
   if(!item){status.textContent='請輸入球季起始年，以及 Yahoo 設定頁上的純數字聯盟代碼。';return;}
   const predefined=builtin.find(e=>e.key===item.key);
   if(predefined)item=predefined;
   if(!predefined&&!saved.some(e=>e.key===item.key)){
     if(saved.length>=25){status.textContent='此瀏覽器已儲存 25 個聯盟。';return;}
     saved.push(item);
     try{storage.setItem(KEY,JSON.stringify(saved.map(({code,season})=>({code,season}))));}catch{}
   }
   get('leagueCode').value='';
   addForm.open=false;
   choose(item,{save:true});
   (quick.hidden?select:chips.get(item.key))?.focus?.();
 }
 get('addLeague').addEventListener('click',add);
 get('leagueCode').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();add();}});
 select.addEventListener('change',()=>{
   const entry=entries().find(e=>e.key===select.value);
   if(entry)choose(entry,{save:true});
 });
 choose(initial);
}
