import {test} from 'node:test';
import assert from 'node:assert/strict';
import {snakePick,parsePool,parseBoard,analyzeDraft} from '../draft-model.mjs';
const names=['Nikola Jokić','Shai Gilgeous-Alexander',...Array.from({length:49},(_,i)=>'Player '+(i+3))];
const pool=parsePool('name,rank,position,adp\n'+names.map((n,i)=>[n,i+1,i%3===0?'PF,C'.replace(',','/'):i%2?'SG':'PF',i+2].join(',')).join('\n'));
const run=(board,config={})=>analyzeDraft({teams:14,seat:13,rounds:4,pool,board:parseBoard(board,pool),...config});
test('snake draft correctly handles consecutive turns near end',()=>{
 assert.deepEqual([1,2,3,4].map(r=>snakePick(r,14,13)),[13,16,41,44]);
 assert.deepEqual([1,2,3].map(r=>snakePick(r,14,2)),[2,27,30]);
});
test('12 selections reveal only undrafted candidates and the two picks before the next turn',()=>{
 const v=run(names.slice(0,12).map((n,i)=>(i+1)+'. '+n).join('\n'));
 assert.equal(v.turn,true);assert.equal(v.myPick,13);assert.equal(v.nextPick,16);assert.equal(v.between,2);
 assert.deepEqual(v.ranked.slice(0,3).map(p=>p.name),names.slice(12,15));
});
test('your roster is derived only from your known snake picks',()=>{
 const v=run(names.slice(0,17).join('\n'));
 assert.deepEqual(v.mine.map(p=>p.name),[names[12],names[15]]);
 assert.equal(v.myPick,41);assert.equal(v.turn,false);
});
test('accent and punctuation fallback prevents drafted players returning',()=>{
 const v=run('1: Nikola Jokic\n2. Shai Gilgeous Alexander');
 assert.equal(v.unmatched,0);
 assert.equal(v.ranked.some(p=>names.slice(0,2).includes(p.name)),false);
});
test('unrecognized players are reported and explicit gaps and duplicate names are refused',()=>{
 assert.equal(run('Out of pool').unmatched,1);
 assert.throws(()=>run('1. Nikola Jokic\n3. Player 3'),/漏了第 2 順位/);
 assert.throws(()=>run('Nikola Jokic\nNikola Jokić'),/重複/);
 assert.throws(()=>run('',{seat:15}),/隊數/);
});
test('only complete projected rows enable the thirteen category model',()=>{
 const header='name,rank,position,adp,min,fgm,fga,ftm,fta,3ptm,pts,oreb,dreb,ast,st,blk,to,dd';
 const list=parsePool(header+'\n'+names.slice(0,9).map((n,i)=>[n,i+1,'C',i+1,25,5,8,2,4,1,13,i+1,4,6,1,i+1,2,i%3].join(',')).join('\n'));
 const v=run('',{pool:list});assert.equal(v.categories,true);
 assert.ok(v.ranked.some(p=>p.plus.includes('OREB')&&p.plus.includes('BLK')));
 assert.equal(run('',{pool:list.slice(0,7)}).categories,false);
});
test('TSV and quoted CSV names work without losing headers or position eligibility',()=>{
 assert.equal(parsePool('name,rank,position\n"Example, Jr.",2,"SG,SF"')[0].position,'SG,SF');
 assert.equal(parsePool('name\trank\tposition\nTest\t5\tC')[0].rank,5);
 assert.throws(()=>parsePool('name,rank\nSame,1\nSame,5'),/重複/);
});
