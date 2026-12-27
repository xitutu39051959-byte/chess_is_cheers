import test from 'node:test';
import assert from 'node:assert/strict';
import {boardRules} from '../dist/game-rules.js';
import {listRecords,filterRecords,recordFile} from '../dist/records.js';

const live={kind:'gomoku',mode:'ai',moves:[{r:7,c:7}],result:null,updatedAt:100,recordId:'one'};
const old={kind:'chess',mode:'local',moves:['f3','e5','g4','Qh4#'],result:2,startedAt:50};
const drawn={...live,recordId:'two',result:0,updatedAt:200};
const store={saves:{gomoku:live},archives:[old,drawn]};

test('进行中与终局按来源分组，和棋也属于已结束',()=>{
  const entries=listRecords(store,boardRules);
  assert.deepEqual(filterRecords(entries,{status:'live'}).map(e=>e.record),[live]);
  assert.deepEqual(filterRecords(entries,{status:'finished'}).map(e=>e.record),[drawn,old]);
});

test('组合筛选与重排不改变源索引或原始棋谱',()=>{
  const before=structuredClone(store),entries=listRecords(store,boardRules);
  assert.deepEqual(filterRecords(entries,{kind:'gomoku',mode:'ai',order:'oldest'}).map(e=>e.index),[0,2]);
  assert.deepEqual(filterRecords(entries,{kind:'chess',mode:'ai'}),[]);
  assert.deepEqual(filterRecords(entries).map(e=>e.index),[2,0,1]);
  assert.deepEqual(store,before);
});

test('无效记录跳过，日期缺失的旧棋谱无论排序方向都放在最后',()=>{
  const missing={...old,startedAt:undefined};
  const entries=listRecords({saves:{},archives:[missing,null,{...old,kind:'constructor'},{...old,moves:[]},old]},boardRules);
  assert.equal(entries.length,2);
  for(const order of ['','oldest'])assert.equal(filterRecords(entries,{order}).at(-1).record,missing);
});

test('直接导出保留原 JSON 的手数、时间和标识',()=>{
  const file=recordFile(live,'五子棋');
  assert.equal(file.extension,'json');
  assert.deepEqual(JSON.parse(file.content),{title:'五子棋',version:1,...live});
});

test('国际象棋从原局全谱导出 PGN',()=>{
  const game=boardRules.chess.restore(old.moves);
  const file=recordFile(old,'国际象棋',game);
  assert.equal(file.extension,'pgn');
  assert.match(file.content,/Qh4#/);
  assert.equal(file.content,game.pgn());
});
