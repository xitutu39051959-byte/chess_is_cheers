import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Xiangqi,xiangqiNotation} from '../dist/xiangqi.js';
import {boardRules,savedMoves} from '../dist/game-rules.js';
import {gomokuView} from '../dist/gomoku-view.js';
import {BoardSound,soundProfile} from '../dist/board-sound.js';

test('traditional score uses each player’s rightmost file, distance for straight moves and target file for diagonals',()=>{
  for(const [color,type,fr,fc,r,c,label] of [
    [1,'c',7,7,7,4,'炮二平五'],[1,'h',9,1,7,2,'马八进七'],
    [1,'e',9,2,7,4,'相七进五'],[1,'a',9,3,8,4,'仕六进五'],
    [1,'k',9,4,9,3,'帅五平六'],[1,'r',4,5,5,5,'车四退一'],
    [1,'p',6,8,5,8,'兵一进一'],[2,'k',0,4,0,5,'将5平6'],
    [2,'a',0,5,1,4,'士6进5'],[2,'e',2,4,0,6,'象5退7'],
    [2,'h',2,2,0,1,'马3退2'],[2,'r',0,8,6,8,'车9进6'],
    [2,'p',6,2,6,1,'卒3平2'],[2,'c',7,2,3,2,'炮3退4']
  ]){
    const game=Xiangqi.fromPieces([[fr,fc,type,color]],color);
    assert.equal(xiangqiNotation(game.board,{fr,fc,r,c}),label);
  }
});

test('front, middle and rear are determined before moving and relative to the mover',()=>{
  const board=Xiangqi.fromPieces([[3,1,'r',1],[8,1,'r',1],[1,7,'h',2],[6,7,'h',2],
    [1,3,'p',1],[2,3,'p',1],[3,3,'p',1]]).board;
  for(const [fr,fc,r,c,label] of [[3,1,1,1,'前车进二'],[8,1,8,4,'后车平五'],
    [6,7,8,6,'前马进7'],[1,7,3,6,'后马进7'],[2,3,2,4,'中兵平五']]){
    assert.equal(xiangqiNotation(board,{fr,fc,r,c}),label);
  }
});

test('legacy coordinate records restore and export unchanged, even after check',()=>{
  const data=[{fr:7,fc:1,r:5,c:1},{fr:0,fc:1,r:2,c:2},{fr:5,fc:1,r:5,c:4}];
  const game=boardRules.xiangqi.restore(data);
  assert.deepEqual(game.history.map(m=>m.label),['炮八进二','马2进3','炮八平五']);
  assert.equal(game.history.at(-1).check,true);
  assert.deepEqual(savedMoves('xiangqi',game),data);
});

const moves=[[7,5],[6,6],[7,6],[8,6],[7,9],[6,8],[7,8],[9,8],[7,7]].map(([r,c])=>({r,c}));
test('review is read-only, with a separate board and move numbers through the cursor only',()=>{
  const game=boardRules.gomoku.restore(moves);
  const before=JSON.stringify(game);
  const view=gomokuView(game,2,true);
  assert.equal(view.reviewing,true);
  assert.deepEqual(view.numbers,{'7,5':1,'6,6':2});
  assert.equal(view.last.player,2);
  assert.equal(view.board[7][7],0);
  assert.deepEqual(view.winning,[]);
  view.board[7][5]=0;
  assert.equal(gomokuView(game,0,true).last,undefined);
  assert.deepEqual(gomokuView(game,null,false).numbers,{});
  assert.equal(JSON.stringify(game),before);
  assert.deepEqual(savedMoves('gomoku',game),moves);
});
test('latest position orders the winning stroke through the final gap and handles overlines',()=>{
  const game=boardRules.gomoku.restore(moves);
  const view=gomokuView(game,9,true);
  assert.equal(view.reviewing,false);
  assert.equal(view.numbers['7,7'],9);
  assert.deepEqual(view.winning,[[7,5],[7,6],[7,7],[7,8],[7,9]]);
  const six=boardRules.gomoku.restore([...moves.slice(0,8),{r:7,c:4},{r:4,c:1},moves[8]]);
  const line=gomokuView(six,null,true).winning;
  assert.equal(line.length,5);
  assert.ok(line.some(([r,c])=>r===7&&c===7));
});
test('four materials have distinct modes and both landscape themes use wood',()=>{
  const voice=theme=>soundProfile(theme,'move',4,9,()=>.5);
  assert.equal(new Set(['classic','jade','porcelain','ink'].map(t=>voice(t).frequencies[0])).size,4);
  for(const t of ['world','terrain','unknown'])assert.deepEqual(voice(t),voice('classic'));
});
test('panning, pitch and decay stay in range, captures tighten, check and victory have separate tones',()=>{
  const note=(event,c,n=.5)=>soundProfile('jade',event,c,15,()=>n);
  const base=note('move',7);
  assert.deepEqual([note('move',0).pan,base.pan,note('move',14).pan],[-.35,0,.35]);
  for(const n of [0,1]){
    const variant=note('move',7,n);
    assert.ok(Math.abs(variant.duration/base.duration-1)<.03001);
    assert.ok(Math.abs(variant.frequencies[0]/base.frequencies[0]-1)<.03001);
  }
  assert.ok(note('capture',7).duration<base.duration);
  assert.ok(note('check',7).frequencies[0]<200);
  assert.ok(note('victory',7).duration>base.duration);
});
test('unavailable or blocked audio is silent and safe',()=>{
  for(const Context of [null,class {constructor(){throw Error('blocked');}}]){
    const sound=new BoardSound(Context);
    for(const event of ['move','capture','check','victory'])assert.doesNotThrow(()=>sound.play('ink',event,0,9));
    assert.doesNotThrow(()=>sound.mute());
  }
});
