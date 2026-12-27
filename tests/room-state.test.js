import test from 'node:test';
import assert from 'node:assert/strict';
import {boardRules,savedMoves} from '../dist/game-rules.js';
import {openArchive,fullEngine,canSave,readOnly,seekReview,initialZoom} from '../dist/room-state.js';

test('终局归档标记与打开历史棋谱相互独立，旧棋谱缺标记也不可写',()=>{
  assert.equal(canSave({archived:true}),true);
  for(const state of [null,{puzzle:true},{endgame:{}}])assert.equal(canSave(state),false);
  for(const archived of [true,false,undefined]){
    const state=openArchive({kind:'gomoku',engine:boardRules.gomoku.create(),archived});
    assert.equal(canSave(state),false);
    assert.equal(readOnly(state),true);
  }
});

test('五子棋临时复盘始终保留完整正式局面，历史终局回到最新手仍然只读',()=>{
  const moves=Array.from({length:9},(_,i)=>({r:7-i%2,c:1+Math.floor(i/2)}));
  const state={kind:'gomoku',engine:boardRules.gomoku.restore(moves)};
  for(const archive of [false,true]){
    if(archive)openArchive(state);
    seekReview(state,-1);
    assert.equal(state.reviewStep,0);
    assert.equal(readOnly(state),true);
    assert.equal(canSave(state),!archive);
    assert.deepEqual(savedMoves(state.kind,state.engine),moves);
    seekReview(state,10);
    assert.equal(state.reviewStep,null);
    assert.equal(readOnly(state),archive);
  }
});

test('象棋历史回放仅还原前缀，导出始终使用全谱',()=>{
  const moves=[{fr:7,fc:1,r:5,c:1},{fr:0,fc:1,r:2,c:2},{fr:5,fc:1,r:5,c:4}];
  const state=openArchive({kind:'xiangqi',engine:boardRules.xiangqi.restore(moves)});
  for(const n of [2,0,1,3]){
    seekReview(state,n);
    assert.deepEqual(savedMoves('xiangqi',state.engine),moves.slice(0,n));
    assert.deepEqual(savedMoves('xiangqi',fullEngine(state)),moves);
    assert.ok(readOnly(state)&&!canSave(state));
  }
  assert.equal(state.engine,fullEngine(state));
});

test('历史回放支持国际象棋 PGN 和围棋停手、数子终局',()=>{
  const chess=openArchive({kind:'chess',engine:boardRules.chess.restore(['e4','e5','Nf3'])});
  const pgn=fullEngine(chess).pgn();
  seekReview(chess,1);
  assert.equal(chess.engine.history().length,1);
  assert.equal(fullEngine(chess).pgn(),pgn);
  const go=openArchive({kind:'go',engine:boardRules.go.restore([{pass:true},{pass:true},{finish:true,dead:[]}])});
  seekReview(go,2);
  assert.equal(go.engine.phase,'scoring');
  assert.equal(fullEngine(go).phase,'over');
});

test('旧默认缩放迁移为适应窗口，保留自定义比例和新版手动 150%',()=>{
  assert.equal(initialZoom({}),1);
  assert.equal(initialZoom({zoom:1.5}),1);
  assert.equal(initialZoom({zoom:1.2}),1.2);
  assert.equal(initialZoom({zoom:1.5,manualZoom:true}),1.5);
  assert.equal(initialZoom({zoom:'bad'}),1);
});
