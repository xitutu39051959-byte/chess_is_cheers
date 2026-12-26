import test from 'node:test';
import assert from 'node:assert/strict';
import { createChess, GridGame } from '../dist/engines.js';
import { Xiangqi } from '../dist/xiangqi.js';
import { moveEvent, xiangqiMotion } from '../dist/move-events.js';

test('quiet chess moves produce landing effects, without capture feedback',()=>{const game=createChess();const event=moveEvent('chess',game.move('e4'));assert.equal(event.capture,false);assert.equal(event.from,'e2');assert.deepEqual([event.r,event.c],[4,4]);});
test('ordinary captures and en passant both produce capture feedback',()=>{const game=createChess();['e4','d5'].forEach(m=>game.move(m));assert.equal(moveEvent('chess',game.move('exd5')).capture,true);const ep=createChess();['e4','a6','e5','d5'].forEach(m=>ep.move(m));const event=moveEvent('chess',ep.move('exd6'));assert.equal(event.capture,true);assert.equal(event.enPassant,true);assert.equal(event.captured,'p');assert.deepEqual([event.r,event.c],[2,3]);});
test('castling is animated as two pieces without capture feedback',()=>{const game=createChess();game.load('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');const event=moveEvent('chess',game.move('O-O'));assert.equal(event.castle,true);assert.equal(event.capture,false);});
test('reversi exposes exactly the flipped cells for the animation',()=>{const game=new GridGame('reversi');const event=moveEvent('reversi',game.move(2,3));assert.equal(event.flips,1);assert.deepEqual(event.flipped,[{r:3,c:3}]);assert.equal(event.capture,false);const history=game.history.length;game.undo();assert.equal(game.history.length,history-1);});
test('no move produces no event, and gomoku drops never look like captures',()=>{assert.equal(moveEvent('chess',null),null);const g=new GridGame('gomoku');const event=moveEvent('gomoku',g.move(7,7));assert.equal(event.capture,false);assert.equal(event.flips,0);});
test('connect four drops from above its column and jungle moves carry their origin and capture',()=>{const drop=moveEvent('connect4',{r:5,c:3,player:1});assert.deepEqual(drop.fromCell,{r:-1,c:3});assert.equal(drop.dropRows,6);assert.equal(drop.capture,false);const step=moveEvent('jungle',{fr:6,fc:0,r:5,c:0,player:1,captured:{type:'cat',color:2}});assert.deepEqual(step.fromCell,{r:6,c:0});assert.equal(step.capture,true);});
test('go captures give capture feedback, while passes and the final count give no board event',()=>{assert.equal(moveEvent('go',{r:1,c:1,player:1,captured:[{r:1,c:2}]}).capture,true);assert.equal(moveEvent('go',{r:1,c:1,player:1,captured:[]}).capture,false);assert.equal(moveEvent('go',{pass:true,player:1}),null);assert.equal(moveEvent('go',{finish:true,player:1}),null);});

test('every Xiangqi piece keeps its engine type, origin and owner in move events',()=>{
  const game=new Xiangqi();
  const seen=new Set();
  for(const move of game.legalMoves()){
    const {fr,fc,r,c,type}=move;
    if(seen.has(type))continue;
    const event=moveEvent('xiangqi',game.move(fr,fc,r,c));
    assert.equal(event.pieceType,type);
    assert.deepEqual(event.fromCell,{r:fr,c:fc});
    assert.deepEqual([event.r,event.c,event.player],[r,c,1]);
    seen.add(type);
    game.undo();
  }
  assert.deepEqual([...seen].sort(),['a','c','e','h','k','p','r']);
  game.move(6,0,5,0);
  const black=moveEvent('xiangqi',game.move(3,0,4,0));
  assert.equal(black.player,2);
  assert.equal(black.pieceType,'p');
  assert.equal(moveEvent('jungle',{type:'r'}).pieceType,undefined);
});

test('Xiangqi slides stay on the board and a capturing cannon clears a higher arc',()=>{
  const game=new Xiangqi();
  const cannon=moveEvent('xiangqi',game.move(7,1,0,1));
  assert.equal(cannon.pieceType,'c');
  assert.equal(cannon.captured.type,'h');
  assert.equal(cannon.capture,true);
  const vault=xiangqiMotion(cannon);
  for(const pieceType of ['h','e']){
    const jump=xiangqiMotion({pieceType});
    assert.ok(jump.lift>0&&jump.lift<vault.lift);
    assert.ok(jump.duration<vault.duration);
  }
  for(const pieceType of ['c','p','r'])assert.equal(xiangqiMotion({pieceType}).lift,0);
  const snap=xiangqiMotion({...cannon,drag:{x:0,z:0}});
  assert.equal(snap.lift,0);
  assert.ok(snap.duration<xiangqiMotion({pieceType:'p'}).duration);
});
