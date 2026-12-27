import test from 'node:test';
import assert from 'node:assert/strict';
import {activeGames,knownGames,matchesGame,positionArt} from '../dist/lobby.js';
import {boardRules} from '../dist/game-rules.js';

function record(kind,updatedAt){
  return {kind,mode:'local',moves:[{r:7,c:7}],result:null,updatedAt};
}

test('大厅按更新时间选续局，旧存档可用开始时间，忽略终局、空局和棋题',()=>{
  const saves={
    gomoku:record('gomoku',20),go:{...record('go'),startedAt:30},
    chess:{...record('chess',40),puzzle:true},
    xiangqi:{...record('xiangqi',50),result:0},
    jungle:{...record('jungle',60),archived:true},
    reversi:{...record('reversi',70),moves:[]}
  };
  const before=structuredClone(saves);
  assert.deepEqual(activeGames(saves,boardRules).map(x=>x.kind),['go','gomoku']);
  assert.deepEqual(saves,before);
});

test('异常存档与失效偏好不会进入快捷入口',()=>{
  const saves={gomoku:record('go',10),go:{...record('go',30),moves:'not a list'},x:record('x',100)};
  assert.deepEqual(activeGames(saves,boardRules),[]);
  assert.deepEqual(knownGames(['go','go',null,'__proto__','gomoku','old'],boardRules),['go','gomoku']);
  assert.deepEqual(knownGames({},boardRules),[]);
});

test('搜索支持中文、英文、全角、连字符和游戏标识',()=>{
  const info={name:'井字棋',english:'TIC-TAC-TOE',tag:'轻松'};
  for(const q of ['井字','ＴＩＣ','tic tac toe','轻松','TTT'])assert.ok(matchesGame('ttt',info,q));
  assert.equal(matchesGame('ttt',info,'<img>'),false);
});

test('五子棋续局图标记最后一手，象棋图还原走子后的坐标与字形',()=>{
  const black=boardRules.gomoku.restore([{r:7,c:7}]);
  assert.match(positionArt('gomoku',black),/translate\(750 750\).*#df5031/);
  const red=boardRules.xiangqi.restore([{fr:7,fc:1,r:7,c:4}]);
  const svg=positionArt('xiangqi',red);
  assert.equal(svg.match(/<text /g).length,32);
  assert.ok(svg.includes('translate(450 750)'));
  assert.ok(!svg.includes('translate(150 750)'));
  assert.ok(svg.includes('>炮</text>'));
});
