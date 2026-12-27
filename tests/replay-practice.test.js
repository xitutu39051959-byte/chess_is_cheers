import test from 'node:test';
import assert from 'node:assert/strict';
import {boardRules, savedMoves} from '../dist/game-rules.js';
import {openArchive, fullEngine, canSave, readOnly, canReview, seekReview,
        studyPosition, startPractice, canUndo, undoTurn, redoTurn} from '../dist/room-state.js';
import {explainMove} from '../dist/move-advice.js';

for(const [kind,rules] of Object.entries(boardRules)){
  test(kind+' · 对局中跳转复盘、恢复原局、连续撤销和重做',()=>{
    const engine=rules.create(),state={kind,engine,mode:'local'};
    for(let i=0;i<3;i++){
      const move=kind==='chess'?['e4','e5','Nf3'][i]:engine.legalMoves()[0];
      assert.ok(rules.apply(engine,move));
    }
    const moves=savedMoves(kind,engine);
    for(const n of [0,2,1]){
      seekReview(state,n);
      assert.equal(readOnly(state),true);
      assert.equal(state.reviewStep,n);
      assert.equal(canUndo(state),false);
      assert.deepEqual(savedMoves(kind,fullEngine(state)),moves);
      if(kind!=='gomoku')assert.deepEqual(savedMoves(kind,state.engine),moves.slice(0,n));
    }
    seekReview(state,3);
    assert.equal(state.engine,engine);
    assert.equal(readOnly(state),false);
    for(let i=2;i>=0;i--){
      assert.ok(undoTurn(state));
      assert.deepEqual(savedMoves(kind,state.engine),moves.slice(0,i));
    }
    assert.equal(undoTurn(state),false);
    for(let i=1;i<=3;i++){
      assert.ok(redoTurn(state));
      assert.deepEqual(savedMoves(kind,state.engine),moves.slice(0,i));
    }
    assert.equal(redoTurn(state),false);
  });
}

test('人机悔棋以回合为单位，重做还原原应手与已归档标记',()=>{
  const moves=[0,3,1,4,2].map(n=>({r:Math.floor(n/3),c:n%3}));
  const state={kind:'tictactoe',engine:boardRules.tictactoe.restore(moves),mode:'ai',archived:true,recordId:'won'};
  undoTurn(state);
  assert.equal(state.engine.history.length,4);
  assert.equal(state.archived,false);
  state.recordId='fork';
  undoTurn(state);
  assert.equal(state.engine.history.length,2);
  redoTurn(state);
  assert.equal(state.recordId,'fork');
  redoTurn(state);
  assert.equal(state.engine.winner,1);
  assert.equal(state.recordId,'won');
  assert.ok(state.archived);
});

test('围棋数子阶段跳转和重做保留停手、死子选择与终局',()=>{
  const moves=[{r:2,c:2},{pass:true},{pass:true}];
  const state={kind:'go',engine:boardRules.go.restore(moves),mode:'local',goDead:new Set(['2,2'])};
  seekReview(state,1);
  seekReview(state,3);
  assert.ok(state.goDead.has('2,2'));
  state.engine.finish([[2,2]]);
  undoTurn(state);
  assert.equal(state.engine.phase,'scoring');
  redoTurn(state);
  assert.deepEqual(state.engine.finalDead,[[2,2]]);
});

test('五子棋历史终局可分支试走，白方先走，电脑应手后悔棋受起点限制',()=>{
  const moves=Array.from({length:9},(_,i)=>({r:7-i%2,c:1+Math.floor(i/2)}));
  const origin=openArchive({kind:'gomoku',engine:boardRules.gomoku.restore(moves)});
  seekReview(origin,3);
  const branch=startPractice(origin);
  assert.equal(canSave(branch),false);
  assert.equal(canReview(branch),false);
  assert.equal(branch.engine.turn,2);
  branch.mode='ai';branch.botSide=1;
  branch.engine.move(2,3);branch.engine.move(2,4);
  assert.ok(undoTurn(branch));
  assert.equal(branch.engine.history.length,3);
  assert.equal(canUndo(branch),false);
  assert.equal(branch.practice.origin,origin);
  assert.equal(origin.reviewStep,3);
  assert.deepEqual(savedMoves('gomoku',origin.engine),moves);
});

test('五子棋建议只分析光标前的局面，能区分取胜和防守',()=>{
  const moves=[[7,0],[0,0],[7,1],[0,1],[7,2],[0,2],[7,3],[0,3],[7,4]].map(([r,c])=>({r,c}));
  const state={kind:'gomoku',engine:boardRules.gomoku.restore(moves)};
  assert.equal(studyPosition(state),null);
  for(const [step,reason] of [[7,/挡住/],[8,/取胜/]]){
    seekReview(state,step);
    const advice=explainMove(studyPosition(state),{r:7,c:4});
    assert.match(advice.reason,reason);
    assert.equal(advice.label,'E8');
    assert.deepEqual(savedMoves('gomoku',state.engine),moves);
  }
});

test('象棋建议显示传统记谱和吃子，试走与原谱隔离',()=>{
  const moves=[{fr:7,fc:1,r:5,c:1},{fr:0,fc:1,r:2,c:2}];
  const origin={kind:'xiangqi',engine:boardRules.xiangqi.restore(moves)};
  seekReview(origin,0);
  const shot={fr:7,fc:1,r:0,c:1};
  const advice=explainMove(studyPosition(origin),shot);
  assert.equal(advice.label,'炮八进七');
  assert.equal(advice.reason,'吃马');
  const branch=startPractice(origin);
  boardRules.xiangqi.apply(branch.engine,shot);
  assert.equal(origin.engine.history.length,0);
  assert.deepEqual(savedMoves('xiangqi',fullEngine(origin)),moves);
});

test('每日棋题与残局保留独立流程，不进入普通复盘',()=>{
  for(const state of [{kind:'chess',puzzle:true},{kind:'xiangqi',endgame:{}}]){
    seekReview(state,0);
    assert.equal(state.reviewStep,undefined);
    assert.equal(studyPosition(state),null);
    assert.equal(canReview(state),false);
  }
});

test('最新手可单独试走，电脑思考中或历史终局不可从末手试走',()=>{
  const engine=boardRules.gomoku.restore([{r:7,c:7}]);
  const state={kind:'gomoku',engine,mode:'local'};
  const practice=startPractice(state);
  assert.ok(practice.engine.move(6,6));
  assert.equal(engine.history.length,1);
  assert.equal(startPractice({...state,thinking:true}),null);
  assert.equal(startPractice(openArchive(state)),null);
});
