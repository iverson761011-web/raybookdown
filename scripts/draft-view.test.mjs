import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../draft.html',import.meta.url),'utf8');
const modulePath=html.match(/<script type="module" src="\.\/([^"]+)"/)[1];
const legacy='raybookdown-draft-v1';
const prefix='raybookdown-draft-v2:';
let instance=0;
async function open(storage=new Map()){
 const element=()=>({
  value:'',checked:false,textContent:'',children:[],handlers:new Map(),attributes:{},
  setAttribute(name,value){this.attributes[name]=value;},
  addEventListener(event,fn){this.handlers.set(event,fn);},
  replaceChildren(...children){this.children=children;},
  append(...children){this.children.push(...children);}
 });
 const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,element()]));
 globalThis.document={getElementById:id=>nodes.get(id),createElement:element};
 globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
 await import('../'+modulePath+'&test='+ ++instance);
 const get=id=>nodes.get(id);
 const event=(id,name)=>get(id).handlers.get(name)();
 const change=(id,value)=>{get(id).value=value;return event(id,'change');};
 return {get,event,change};
}
test('2026 pool, pick and timing never appear in 2027; earlier season survives reload',async()=>{
 const storage=new Map(), ui=await open(storage);
 ui.change('season','2026');
 ui.get('pool').value='name,rank\nPrior pick,1\nPrior candidate,2';
 ui.get('board').value='Prior pick';
 ui.change('clock','2');
 assert.match(ui.get('summary').textContent,/2026–27.*已記錄 1 選/);
 assert.equal(ui.get('results').children.length,1);
 ui.change('season','2027');
 for(const id of ['pool','board','clock','summary','turn'])assert.equal(ui.get(id).value+ui.get(id).textContent,'');
 assert.deepEqual(ui.get('results').children,[]);
 assert.deepEqual(ui.get('availableNames').children,[]);
 const fresh=await open(storage);
 assert.equal(fresh.get('season').value,'2027');
 assert.equal(fresh.get('pool').value,'');
 fresh.change('season','2026');
 assert.match(fresh.get('summary').textContent,/2026–27.*已記錄 1 選/);
 assert.match(fresh.get('results').children[0].children[0].textContent,/Prior candidate/);
});
test('legacy storage stays untouched and a pending file read cannot cross seasons',async()=>{
 const original=JSON.stringify({season:'2027',pool:'name,rank\nAmbiguous,1'});
 const storage=new Map([[legacy,original]]), ui=await open(storage);
 assert.equal(ui.get('pool').value,'');
 let read;
 ui.get('rankFile').files=[{size:40,text:()=>new Promise(resolve=>{read=resolve;})}];
 const pending=ui.event('rankFile','change');
 ui.change('season','2026');
 ui.change('season','2027');
 read('name,rank\nOther season,1');
 await pending;
 assert.equal(ui.get('pool').value,'');
 assert.equal(storage.get(legacy),original);
 assert.equal(storage.has(prefix+'2027'),false);
});
test('mixed coverage is counted among remaining players and marked on each recommendation',async()=>{
 const ui=await open();
 const header='name,rank,position,adp,min,fgm,fga,ftm,fta,3ptm,pts,oreb,dreb,ast,st,blk,to,dd';
 ui.get('pool').value=[header,'Rank only,1',...Array.from({length:8},(_,i)=>'Full '+i+','+(10+i)+',C,,25,5,8,2,4,1,13,2,4,6,1,1,2,1')].join('\n');
 ui.event('load','click');
 assert.match(ui.get('summary').textContent,/剩餘 9 人中 8 人使用 13 項預測/);
 assert.match(ui.get('results').children[0].children.map(x=>x.textContent).join(' '),/Rank only.*缺少完整 13 項預測/);
});
test('known league loads only published rules; different season and league codes never inherit them',async()=>{
 const storage=new Map(), ui=await open(storage);
 globalThis.location={href:'https://example.test/draft.html'};
 const raw=readFileSync(new URL('../tests/fixtures/dashboard.json',import.meta.url),'utf8');
 let resolve, requests=[];
 globalThis.fetch=(url,options)=>{
   requests.push([String(url),options]);
   return new Promise(r=>{resolve=r;});
 };
 ui.get('leaguePick').value='default';
 const pending=ui.event('leaguePick','change');
 assert.equal(ui.get('draftWorkspace').hidden,true);
 assert.deepEqual(requests.map(([url])=>url),['https://example.test/data/dashboard.json']);
 assert.equal(requests[0][1].credentials,'omit');
 ui.get('leagueYear').value='2027';
 ui.get('leagueCode').value='123456';
 ui.event('addLeague','click');
 resolve({ok:true,text:async()=>raw});
 await pending;
 // A fetch started for a previous selection cannot overwrite the current one.
 assert.match(ui.get('draftLeagueRules').textContent,/沒有可驗證的同步來源/);
 assert.equal(ui.get('draftWorkspace').hidden,true);
 assert.equal(requests.length,1);
 const fresh=await open(storage);
 assert.equal(fresh.get('leaguePick').value,'2027:123456');
 assert.equal(fresh.get('draftWorkspace').hidden,true);
 fresh.get('leagueYear').value='2026';fresh.get('leagueCode').value='123456';fresh.event('addLeague','click');
 assert.deepEqual(fresh.get('leaguePick').children.map(o=>o.value),['practice','default','2026:287407','2027:123456','2026:123456']);
 fresh.get('leaguePick').value='default';fresh.event('leaguePick','change');
 resolve({ok:true,text:async()=>raw});await new Promise(r=>setImmediate(r));
 assert.match(fresh.get('draftLeagueRules').textContent,/類別對戰.*沒有即時順位/);
});

test('league button switches in one tap and updates selection shared with the dashboard',async()=>{
 const key='raybookdown:league-list:v1';
 const storage=new Map([[key,JSON.stringify([{season:'2027',code:'123456'},{season:'2028',code:'123457'}])],[key+':active','2027:123456']]);
 const ui=await open(storage);
 assert.equal(ui.get('leagueDropdown').hidden,true);
 assert.equal(ui.get('leagueQuick').hidden,false);
 assert.equal(ui.get('leagueCode').value,'');
 const [, , , oldLeague, newLeague]=ui.get('leagueQuick').children;
 assert.equal(oldLeague.attributes['aria-pressed'],'true');
 newLeague.handlers.get('click')();
 assert.equal(newLeague.attributes['aria-pressed'],'true');
 assert.equal(oldLeague.attributes['aria-pressed'],'false');
 assert.equal(storage.get(key+':active'),'2028:123457');
 assert.equal(ui.get('leagueCode').value,'');
 const fresh=await open(storage);
 assert.equal(fresh.get('leaguePick').value,'2028:123457');
 fresh.get('leagueQuick').children[0].handlers.get('click')();
 assert.equal(storage.get(key+':active'),'2028:123457','Trying the sandbox does not change the dashboard league');
});
test('adding a league closes its input form and switches overflow to the full list',async()=>{
 const key='raybookdown:league-list:v1';
 const storage=new Map([[key,JSON.stringify([123,456,789].map(code=>({season:'2027',code}))) ]]);
 const ui=await open(storage);
 ui.get('newLeague').open=true;ui.get('leagueYear').value='2027';ui.get('leagueCode').value='987';
 ui.event('addLeague','click');
 assert.equal(ui.get('newLeague').open,false);
 assert.equal(ui.get('leagueQuick').hidden,true);
 assert.equal(ui.get('leagueDropdown').hidden,false);
 assert.equal(ui.get('leaguePick').value,'2027:987');
 assert.equal(ui.get('leaguePick').children.length,7);
});
