import {createLobby,matchesGame} from './lobby.js';
import {openArchive, fullEngine, canSave, readOnly, seekReview, initialZoom, canReview, studyPosition, startPractice, canUndo, undoTurn, redoTurn} from './room-state.js';
import { explainMove } from './move-advice.js';
import { gomokuView } from './gomoku-view.js';
import { BoardSound } from './board-sound.js';
import { boardThemes, recommendedThemes } from './themes.js';
import { TutorialRoom } from './tutorials.js';
import { puzzleGames, PuzzleRoom, puzzleArt } from './puzzles.js';
import { duelGames } from './duel-engines.js';
import { DuelRoom, duelArt } from './duel-room.js';
import { coordinate, PUZZLE_FEN } from './engines.js';
import { boardRules, savedMoves, AI_LEVEL_KINDS, isAiLevel } from './game-rules.js';
import { connect4Coordinate } from './connect4.js';
import { TIAOQI_HOLES, TIAOQI_EDGES, tiaoqiXY, tiaoqiCoordinate, homeOwner } from './tiaoqi.js';
import { GO_SIZE, GO_STARS, GO_KOMI, goCoordinate, estimateDead } from './go.js';
import { JUNGLE_ANIMALS, jungleCoordinate, isWater, denOwner, trapOwner } from './jungle.js';
import { icon, hydrateIcons, pieceSVG, cardArt, heroArt } from './art.js';
import { BoardInput } from './board-input.js';
import { AiClient } from './ai-client.js';
import { GameEffects } from './effects.js';
import { moveEvent } from './move-events.js';
import { XIANGQI_NAMES, xiangqiCoordinate } from './xiangqi.js';

const $=selector=>document.querySelector(selector);
const AI_LEVEL_NAMES={easy:'入门',casual:'休闲',advanced:'进阶',serious:'认真'};
const AI_LEVEL_NOTES={easy:'会漏看威胁，适合第一次下。',casual:'保持现在的陪练棋力。',advanced:'会补看吃子变化，少送子。',serious:'多想一层，最长约 0.2 秒；仍不是比赛级引擎。'};
const games={
  xiangqi:{name:'中国象棋',english:'XIANGQI',description:'楚河汉界，落子自有山河。',time:'10–30 分钟',tag:'国粹',category:'strategy',rules:'红方先行，双方轮流走子。车走直线，马走日且不能蹩腿，相（象）走田且不能塞眼、不能过河，仕（士）与帅（将）不能出九宫；炮吃子必须隔一子，兵（卒）过河后可以横走，不能后退。不得让己方被将军或将帅照面。将死或使对方无合法走法（困毙）均获胜。本休闲版中单方长将导致三次重复判负，其他三次重复判和；连续 120 手未吃子或双方无进攻子力判和。复杂长捉和比赛裁决暂不支持。电脑棋力可在入门、休闲、进阶、认真四档间切换；认真档会限时加深搜索，仍不是比赛级引擎。',instruction:'点选或拖动己方棋子，走到标记处'},
  go:{name:'围棋',english:'GO · 9×9',description:'九路小棋盘，围出你的一片天地。',time:'10–20 分钟',tag:'国粹',category:'strategy',rules:'黑方先行，双方轮流在交叉点落子。棋子的气是相邻的空点，一块棋的气被堵光就会被提走。不能下在没有气又提不了子的点（禁着点），也不能让全局回到出现过的局面（打劫）。不想下时可以停一手，双方连续停一手后进入数子：棋子加围住的空点就是得数，黑方贴 7.5 目。数子时电脑或双方先标出死子，不同意可以继续对局，把棋走清楚。本版采用中国规则的数子法，只提供 9 路棋盘，电脑定位休闲陪练。',instruction:'点击交叉点落子'},
  gomoku:{name:'五子棋',english:'GOMOKU',description:'黑白之间，连成你的五子一线。',time:'5–15 分钟',tag:'经典',category:'strategy',rules:'黑方先行，双方轮流在交叉点落子。任意横、竖或斜线上，率先连成五子或更多的一方获胜。本版本采用自由五子棋规则，不设禁手。电脑棋力可在入门、休闲、进阶、认真四档间切换；认真档会限时加深搜索，仍不是比赛级引擎。',instruction:'点击棋盘交叉点落子'},
  chess:{name:'国际象棋',english:'CHESS',description:'六十四格，装得下无限可能。',time:'10–30 分钟',tag:'策略',category:'strategy',rules:'白方先行。先点击己方棋子，再点击标记的合法位置。将死对方国王即获胜；无合法走法但未被将军时为逼和。支持王车易位、吃过路兵及三次重复等和棋判定，兵升变时可选择后、车、象或马。电脑棋力可在入门、休闲、进阶、认真四档间切换；认真档会限时加深搜索，仍不是比赛级引擎。',instruction:'点击棋子，查看可走的位置'},
  reversi:{name:'黑白棋',english:'REVERSI',description:'一次翻转，让局势悄然改变。',time:'5–15 分钟',tag:'巧思',category:'strategy',rules:'黑方先行。落子后，沿横、竖或斜线夹住对方棋子，即可将它们翻为己方颜色；每手至少翻转一子。没有合法落点时自动跳过，双方均无法落子时结束，棋子更多者获胜。',instruction:'小圆点标记了你的合法落点'},
  tictactoe:{name:'井字棋',english:'TIC-TAC-TOE',description:'三横三竖，也有小小的博弈。',time:'1–3 分钟',tag:'轻松',category:'quick',rules:'叉号先行，双方轮流在空格内落子。横、竖或斜线上率先连成三个相同符号即获胜。棋盘填满而无人连线时为平局。电脑会认真应对，试着与它打成平手吧。',instruction:'点击空格，连成三个相同符号'},
  connect4:{name:'四子棋',english:'CONNECT FOUR',description:'棋子落下，四子一线定胜负。',time:'3–10 分钟',tag:'轻松',category:'quick',rules:'红方先行，双方轮流选择一列落子，棋子会落到该列最低的空位。横、竖或斜线上率先连成四子的一方获胜；棋盘下满而无人连线时为平局。电脑采用七层搜索，定位休闲陪练。',instruction:'点击任意一列，棋子会落到最低的空位'},
  tiaoqi:{name:'中国跳棋',english:'CHINESE CHECKERS',description:'借子连跳，抢先走进对面星角。',time:'10–20 分钟',tag:'亲子',category:'strategy',rules:'两人对局，各有十枚棋子，红方先行。每次可以走到相邻的空位；也可以跳过一枚相邻的棋子，落到它正后方的空位，双方的棋子都能当跳板，被跳的棋子不会被吃。一次可以连跳多次，随时停下，但走一步和跳不能混用。先让对面星角被占满且其中至少有一枚己方棋子的一方获胜，所以赖在自己家里不走也挡不住对手。同局面三次重复或双方合计 400 手未分胜负时判和。电脑采用四层搜索，定位休闲陪练。',instruction:'先选己方棋子，再点击标记的落点；连跳直接点最后的落点'},
  jungle:{name:'斗兽棋',english:'JUNGLE',description:'鼠能克象，步步走向对方兽穴。',time:'5–20 分钟',tag:'亲子',category:'strategy',rules:'红方先行，每次把一只动物沿横竖走一格。大小依次为象、狮、虎、豹、狼、狗、猫、鼠，可吃同级或更小的动物；鼠可吃象，象不能吃鼠。只有鼠能下河；河里的鼠不能被岸上的动物吃，也不能吃岸上的动物。狮和虎可以横竖跳过河，途中有鼠挡路时不能跳。走进对方陷阱的动物等级降为 0，任何对方动物都能吃它，它也吃不了别人。不能进入己方兽穴。走进对方兽穴、吃光对方动物或使对方无子可动即获胜。本休闲版约定：同局面三次重复或连续 100 手未吃子判和。各地规则略有差异，例如老虎能否横跳。',instruction:'先选己方动物，再点击标记的格子'},
  rubik:{name:'魔方 · 方寸解锁',english:'RUBIK’S CUBE',description:'转动六面色彩，解开一枚立体机关。',time:'3–10 分钟',tag:'3D 解谜',category:'quick',rules:'拖动魔方可环绕观察。用 U、D、L、R、F、B 分别转动上、下、左、右、前、后层；每个面都可顺时针或逆时针旋转。将六面颜色各自归一即可解锁。新局会打乱 18 步，可随时撤销自己的转动。',instruction:'拖动旋转视角，转动各面让颜色归位'},
  luban:{name:'鲁班锁 · 六销拆解',english:'LUBAN LOCK',description:'观察榫卯咬合，依序抽出六根木销。',time:'3–8 分钟',tag:'3D 解谜',category:'quick',rules:'拖动木锁环绕观察，也可点击木销名称选择构件。用方向按钮尝试抽出。卡住的木销会回弹；依序取出六根榫木即可解开机关。',instruction:'选一根木销，再尝试抽出方向'}
};
Object.entries(puzzleGames).forEach(([id,g])=>games[id]={...g,time:'3–15 分钟',tag:'益智',category:'quick'});
Object.entries(duelGames).forEach(([id,g])=>games[id]={...g,rules:Array.isArray(g.rules)?g.rules.join('；')+'。':g.rules,category:'duel'});
const STORAGE_KEY='chess-cheers-v1';
let endgameLib=null;
let store={saves:{},archives:[],sound:false,puzzleSolved:false,effects:true,aiLevels:{gomoku:'casual',xiangqi:'casual',chess:'casual'},appearance:{view:'3d',theme:'classic',angle:48,rotation:-12,zoom:1,version:2}};
let storageAvailable=true;
try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(saved&&typeof saved==='object'){store={...store,...saved,saves:saved.saves&&typeof saved.saves==='object'?saved.saves:{},archives:Array.isArray(saved.archives)?saved.archives.slice(0,30):[]};}}catch{storageAvailable=false;}
let current=null,botTimer=null,session=0,toastTimer=null,dialogAction=null,promotionResolve=null;
let audioContext=null,orbitTimer;
const boardSound=new BoardSound();
const ai=new AiClient(),advisor=new AiClient();
const touchView=matchMedia('(pointer: coarse), (any-pointer: coarse), (max-width: 900px)');
function confirmEnabled(){return store.confirmStone??(touchView.matches||navigator.maxTouchPoints>0);}
function updateConfirm(){
  const button=$('#confirm-stone');
  button.hidden=!!current?.archive||current?.kind!=='gomoku'||(!touchView.matches&&!navigator.maxTouchPoints);
  button.setAttribute('aria-checked',String(confirmEnabled()));
  button.querySelector('small').textContent=confirmEnabled()?'轻点预览，再点同一处落子':'轻点一次即可落子';
}
$('#confirm-stone').addEventListener('click',()=>{
  input.clearPreview();
  store.confirmStone=!confirmEnabled();
  updateConfirm();
  persist();
});
touchView.addEventListener('change',()=>{input.cancel();updateConfirm();});
store.appearance={view:'3d',theme:'classic',angle:48,rotation:-12,...store.appearance};
if(store.appearance.version!==2)Object.assign(store.appearance,{view:'3d',angle:48,rotation:-12,version:2});
if(!['2d','3d'].includes(store.appearance.view))store.appearance.view='2d';
if(!boardThemes[store.appearance.theme])store.appearance.theme='classic';
store.appearance.angle=Math.max(15,Math.min(65,Number(store.appearance.angle)||48));
store.appearance.rotation=Number.isFinite(Number(store.appearance.rotation))?Number(store.appearance.rotation):-5;
store.appearance.zoom=initialZoom(store.appearance);
store.aiLevels={...(store.aiLevels&&typeof store.aiLevels==='object'&&!Array.isArray(store.aiLevels)?store.aiLevels:{})};
for(const kind of AI_LEVEL_KINDS)if(!isAiLevel(store.aiLevels[kind]))store.aiLevels[kind]='casual';
if(typeof store.confirmStone!=='boolean')delete store.confirmStone;
const effects=new GameEffects($('#board-stage'),()=>store.effects!==false);
const input=new BoardInput($('#board'),{
  activate:activateCell,player:getTurn,motion:()=>effects.motion,
  select(key){current.selected=key;renderBoard();},
  drop(key,cell,offset){
    if(!current||current.kind!=='xiangqi'||current.selected!==key||cell.disabled||!cell.classList.contains('legal'))return false;
    const played=current.engine.move(...key.split(',').map(Number),+cell.dataset.r,+cell.dataset.c);
    if(!played)return false;
    current.selected=null;
    afterMove(played,offset);
    return true;
  }
});
function syncMotion(){
  input.cancel();
  $('#board-stage').classList.toggle('no-motion',!effects.motion);
  scene3d?.setMotion(effects.motion);
}
effects.reduced.addEventListener('change',()=>{syncMotion();stopEffects();});
let scene3d=null,scenePromise=null,sceneFailed=false,victoryTimer=null,previewTimer=null,rubikScene=null,rubikPromise=null,lubanScene=null,lubanPromise=null;
function syncScene(){if(!scene3d||!current||store.appearance.view!=='3d'||$('#play-view').hidden)return;const board=$('#board'),marks=[...board.querySelectorAll('.selected,.legal,.last-move,.winning')].map(cell=>({r:cell.dataset.square?8-Number(cell.dataset.square[1]):Number(cell.dataset.r),c:cell.dataset.square?cell.dataset.square.charCodeAt(0)-97:Number(cell.dataset.c),type:cell.classList.contains('selected')?'selected':cell.classList.contains('legal')?'legal':'last'}));const view=current.kind==='gomoku'?gomokuView(current.engine,current.reviewStep,store.showNumbers===true):null;
  if(current.advice){
    const {fr,fc,r,c}=current.advice;
    if(fr!=null)marks.push({r:fr,c:fc,type:'origin'});
    marks.push({r,c,type:'suggestion'});
  }
  const checked=board.querySelector('.in-check');
  scene3d.sync({view,check:checked?[+checked.dataset.r,+checked.dataset.c]:null,kind:current.kind,theme:store.appearance.theme,board:current.kind==='chess'?current.engine.board():current.kind==='go'?goSceneBoard():view?.board??current.engine.board,marks});}
function onOrbit(angle,rotation){
  store.appearance.angle=Math.round(angle);
  store.appearance.rotation=rotation;
  $('#board-angle').value=store.appearance.angle;
  $('#angle-output').textContent=store.appearance.angle+'°';
  clearTimeout(orbitTimer);
  orbitTimer=setTimeout(persist,180);
}
async function ensureScene(){
  if(sceneFailed){fallback3d();return;}
  if(!scenePromise){
    $('.scene-loading').hidden=false;
    scenePromise=import('./board3d.js').then(({Board3D})=>{
      scene3d=new Board3D($('#board-3d'),onOrbit,fallback3d);
      input.bind(scene3d.renderer.domElement,scene3d);
      scene3d.setMotion(effects.motion);
      syncCameraZoom();
    }).catch(fallback3d).finally(()=>{$('.scene-loading').hidden=true;});
  }
  await scenePromise;
  if(scene3d){
    const active=store.appearance.view==='3d'&&!$('#play-view').hidden&&!document.hidden;
    scene3d.setActive(active);
    if(active)syncScene();
  }
}
function fallback3d(){input.cancel();sceneFailed=true;store.appearance.view='2d';applyAppearance();persist();toast('此设备暂时无法显示三维棋盘，已切回 2D。');}
function stopEffects(){clearTimeout(victoryTimer);clearTimeout(previewTimer);effects.clear();scene3d?.resetEffects();if($('#victory-dialog').open)$('#victory-dialog').close();}
function updateEffectsButton(){$('#effects-toggle').setAttribute('aria-pressed',String(store.effects!==false));$('#effects-state').textContent=store.effects!==false?'已开':'已关';}
$('#effects-toggle').addEventListener('click',()=>{store.effects=store.effects===false;syncMotion();stopEffects();persist();updateEffectsButton();toast(store.effects?'动态特效已开启':'动态特效已关闭');});
function showVictory(preview=false){if(!current)return;const result=winner(),won=preview||(result!==0&&(current.mode==='local'||result===1));$('#victory-secret').hidden=true;$('#victory-trophy').hidden=!won;$('#victory-eyebrow').textContent=preview?'EFFECT PREVIEW · 特效预览':current.puzzle?'PUZZLE COMPLETE · 棋题解锁':'A MOMENT WORTH CHEERING';$('#victory-title').textContent=preview?'这一局，值得举杯。':result===0?'不分胜负，亦是好棋。':won?(current.puzzle?'漂亮，一步将杀！':colorName(result)+'获胜，值得举杯。'):'棋友获胜，下局再会。';$('#victory-description').textContent=preview?'这是庆祝效果预览，不影响当前棋局和胜负记录。':won?'落子有声，思考有光。送你一枚属于这一局的奖杯。':'把这一局的思考，带进下一局。';$('#victory-rematch').textContent=preview?'继续当前对局':'再来一局 ↗';$('#victory-rematch').dataset.preview=String(preview);if(!$('#victory-dialog').open)$('#victory-dialog').showModal();$('#victory-dialog').append(effects.canvas);if(won){effects.confetti();if(effects.motion&&store.appearance.view==='3d')scene3d?.celebrate();}if(!preview)playSound('victory');}
function closeVictory(){effects.clear();scene3d?.resetEffects();$('#victory-dialog').close();}
$('#victory-close').addEventListener('click',closeVictory);$('#victory-review').addEventListener('click',closeVictory);$('#victory-dialog').addEventListener('cancel',()=>{effects.clear();scene3d?.resetEffects();});
$('#victory-rematch').addEventListener('click',()=>{const preview=$('#victory-rematch').dataset.preview==='true';closeVictory();if(!preview)replaceGame();});
$('#victory-trophy').addEventListener('click',()=>{$('#victory-secret').hidden=false;$('#victory-trophy').hidden=true;$('#victory-description').textContent='你发现了奖杯里的秘密。';effects.confetti();playSound('secret');});
$('#effects-preview').addEventListener('click',()=>{$('#room-settings').close();stopEffects();if(effects.motion){effects.impact(store.appearance.view==='3d','吃子反馈 · 预览');if(store.appearance.view==='3d'){scene3d?.shake();scene3d?.burst(current?.kind==='gomoku'?7:current?.kind==='tictactoe'?1:3,current?.kind==='gomoku'?7:current?.kind==='tictactoe'?1:4);}playSound('capture');}previewTimer=setTimeout(()=>showVictory(true),900);});
function persist(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(store));return true;}catch{if(storageAvailable){toast('当前浏览器无法保存进度，请及时导出棋谱。');storageAvailable=false;}return false;}}
function clearNotice(){
  clearTimeout(toastTimer);
  $('#room-notice').hidden=true;
  $('#toast').classList.remove('visible');
}
function toast(message){
  clearNotice();
  if($('#play-view').hidden){
    $('#toast').textContent=message;
    $('#toast').classList.add('visible');
  }else{
    $('#room-notice').textContent=message;
    $('#room-notice').hidden=false;
  }
  toastTimer=setTimeout(clearNotice,3000);
}
function showDialog(title,body,action='知道了',callback=null){$('#dialog-title').textContent=title;$('#dialog-body').innerHTML=body;$('#dialog-action').textContent=action;dialogAction=callback;if(!$('#info-dialog').open)$('#info-dialog').showModal();}
function closeDialog(){if(promotionResolve){promotionResolve(null);promotionResolve=null;}$('#info-dialog').close();dialogAction=null;}
$('#dialog-close').addEventListener('click',closeDialog);
$('#info-dialog').addEventListener('cancel',()=>{if(promotionResolve){promotionResolve(null);promotionResolve=null;}dialogAction=null;});
$('#dialog-action').addEventListener('click',()=>{const callback=dialogAction;closeDialog();callback?.();});
$('#info-dialog').addEventListener('click',e=>{if(e.target===$('#info-dialog')){const rect=e.target.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)closeDialog();}});
function playSound(kind='move',event){
  if(!store.sound)return;
  if(kind!=='secret'&&['gomoku','xiangqi'].includes(current?.kind)){
    const last=event||getMoves().at(-1);
    boardSound.play(store.appearance.theme,kind,last?.c,current.engine.board[0].length);
    return;
  }
  try{audioContext??=new(window.AudioContext||window.webkitAudioContext)();audioContext.resume();const notes=kind==='victory'?[523,659,784,1047]:kind==='secret'?[784,988,1175]:kind==='capture'?[170,90]:[540];notes.forEach((frequency,i)=>{const time=audioContext.currentTime+i*.1,oscillator=audioContext.createOscillator(),gain=audioContext.createGain();oscillator.type=kind==='capture'?'triangle':'sine';oscillator.frequency.setValueAtTime(frequency,time);oscillator.frequency.exponentialRampToValueAtTime(kind==='move'?180:frequency*.95,time+.13);gain.gain.setValueAtTime(.07,time);gain.gain.exponentialRampToValueAtTime(.001,time+.22);oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(time);oscillator.stop(time+.23);});}catch{/* Audio is optional. */}}
function updateSound(){
  $('#room-sound').setAttribute('aria-pressed',String(store.sound));
  $('#room-sound').textContent=store.sound?'有声':'静音';
  $('#room-sound').setAttribute('aria-label','落子音效');
  if(!store.sound)boardSound.mute();const button=$('#sound-button');button.querySelector('span:last-child').textContent=`落子音效已${store.sound?'开':'关'}`;button.setAttribute('aria-pressed',String(store.sound));}
$('#sound-button').addEventListener('click',()=>{store.sound=!store.sound;persist();updateSound();duelRoom.syncSound(!!store.sound);playSound();toast(`落子音效已${store.sound?'开启':'关闭'}`);});
$('#about-button').addEventListener('click',()=>showDialog('给好棋，留一点时间。','<p>弈间 · Chess & Cheers，是一个安静、轻盈的棋类空间。我们相信，好的对弈从好奇开始，也可以在一杯茶的时间里发生。</p><p>九种棋类支持本地双人与休闲人机；另有三阶魔方、鲁班锁，以及华容道、推箱子、七巧板、数织、数独和河内塔。棋谱只保存在当前浏览器；清除浏览器数据会移除记录，可提前导出留存。</p><p>当前版本无需登录，不提供远程联机。国际象棋规则由 chess.js 1.4.0 驱动。</p>'));

const tutorialRoom=new TutorialRoom();
document.addEventListener('click',event=>{const button=event.target.closest('[data-tutorial]');if(!button)return;const kind=button.dataset.tutorial==='current'?current?.kind:button.dataset.tutorial;if(!games[kind])return;cancelBot();tutorialRoom.open(kind,games[kind].rules);});
tutorialRoom.dialog.addEventListener('close',()=>{if(!$('#home-view').hidden)lobby.filter();if(current&&!$('#play-view').hidden&&!scheduleBot())renderGame();});
function renderCards(filter,query,live,favorites){
  const labels={
    chess:['棋类对弈','九种经典棋类，邀棋友落座，认真下一局。'],
    puzzle:['益智解谜','八款空间与逻辑小作，留一点时间给好奇心。'],
    duel:['手感对决','七款单人挑战与同屏双人 PK 小作，凭直觉与手感即刻分胜负。']
  };
  const group=id=>duelGames[id]?'duel':boardRules[id]?'chess':'puzzle';
  const entries=Object.entries(games).filter(([id,g])=>query?matchesGame(id,g,query):group(id)===filter);
  $('#collection-title').textContent=query?'搜索结果':labels[filter][0];
  $('#collection-description').textContent=query?'在全部游戏中查找。':labels[filter][1];
  $('#match-count').textContent=query?entries.length+' 项':'';
  $('#clear-search').hidden=!query;
  const grid=$('#game-grid');
  grid.dataset.collection=query?'search':filter;
  grid.innerHTML=entries.map(([kind,g],index)=>{
    const game=live.find(entry=>entry.kind===kind);
    const action=game?'继续 · '+game.moves.length+' 手':store.saves[kind]?.archived?'查看终局':'开始游戏';
    const liked=favorites.includes(kind);
    return `<article class="game-card">
      <div class="card-cover"><button class="card-art ${kind}" data-play="${kind}" aria-label="${action} ${g.name}"><span class="game-number">${String(index+1).padStart(2,'0')} /</span>${duelGames[kind]?duelArt(kind):puzzleGames[kind]?puzzleArt(kind):cardArt(kind)}</button>
      <button class="favorite" aria-label="收藏${g.name}" data-favorite="${kind}" aria-pressed="${liked}">${liked?'★':'☆'}</button></div>
      <div class="card-body"><h3>${g.name}</h3><span class="english">${g.english}</span><p>${g.description}</p>
      <div class="card-bottom"><span><span class="card-tag">${g.tag}</span>${g.time}</span>${icon('arrow')}</div>
      <div class="card-learning-actions"><button data-tutorial="${kind}">${tutorialRoom.isCompleted(kind)?'复习教程 ✓':'教程与教学'}</button>${kind==='xiangqi'?'<button data-endgame>经典残局</button>':''}<button data-play="${kind}">${action} ↗</button></div></div></article>`;
  }).join('')||'<p class="no-matches">没有找到这款游戏。换个关键词，或清除搜索查看分类。</p>';
}
function cancelBot(){stopPlayback();clearAdvice();input.cancel();ai.cancel();clearTimeout(botTimer);botTimer=null;session++;stopEffects();if(current)current.thinking=false;$('.thinking-badge').hidden=true;}
function showView(view){
  clearNotice();
  document.body.classList.toggle('board-room',view==='play');
  setFocusMode(false);
  if(view==='play')syncCameraZoom();
  $('#room-settings').close();
  $('#room-score').close();
  $('.board-viewport').scrollTo(0,0);
  for(const key of ['home','records','play','unlock','luban','mind','duel'])$(`#${key}-view`).hidden=key!==view;if(view!=='duel')duelRoom.deactivate();scene3d?.setActive(view==='play'&&store.appearance.view==='3d');rubikScene?.setActive(view==='unlock');lubanScene?.setActive(view==='luban');document.querySelectorAll('[data-nav]').forEach(el=>el.classList.toggle('active',el.dataset.nav===view));$('#breadcrumb-current').textContent=view==='duel'?'手感对决':view==='mind'?'益智小作':view==='home'?'游戏大厅':view==='records'?'我的棋谱':view==='unlock'?'3D 解锁':view==='luban'?'鲁班锁':current?.puzzle?'每日棋题':current?.endgame?'象棋残局':games[current.kind].name;document.body.classList.toggle('in-game',['play','unlock','luban','mind','duel'].includes(view));document.body.classList.toggle('in-duel',view==='duel');updateLandscapeHint();window.scrollTo({top:0,behavior:'instant'});}
function updateLandscapeHint(){const hint=$('#rotate-hint');if(!hint)return;const visible=['mind','unlock','luban'].some(key=>!$(`#${key}-view`).hidden);const small=window.matchMedia('(max-width: 900px)').matches;const portrait=window.matchMedia('(orientation: portrait)').matches;let dismissed=false;try{dismissed=sessionStorage.getItem('chess-cheers-rotate-dismissed')==='1';}catch{}hint.hidden=!(visible&&small&&portrait&&!dismissed);}
async function enterLandscape(){const root=document.documentElement;try{if(root.requestFullscreen&&!document.fullscreenElement)await root.requestFullscreen({navigationUI:'hide'});if(screen.orientation?.lock)await screen.orientation.lock('landscape');else toast('已进入全屏；请把手机横过来。');}catch{toast('当前浏览器不允许自动横屏，请手动旋转手机。');}updateLandscapeHint();}
$('#rotate-enter').addEventListener('click',enterLandscape);
$('#rotate-dismiss').addEventListener('click',()=>{try{sessionStorage.setItem('chess-cheers-rotate-dismissed','1');}catch{}updateLandscapeHint();});
window.addEventListener('resize',updateLandscapeHint);
window.addEventListener('orientationchange',updateLandscapeHint);
document.addEventListener('fullscreenchange',updateLandscapeHint);
if(screen.orientation?.addEventListener)screen.orientation.addEventListener('change',updateLandscapeHint);
updateLandscapeHint();
function navigate(view){
  cancelBot();
  if(current){saveCurrent();current=null;}
  if(view==='puzzle'){openGame('chess',true);return;}
  showView(view);
  if(view==='records')renderRecords();
  if(view==='home')lobby.render();
}
document.querySelectorAll('[data-nav]').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.nav)));
$('.brand').addEventListener('click',event=>{event.preventDefault();navigate('home');});
$('#back-home').addEventListener('click',()=>navigate('home'));
document.addEventListener('click',event=>{const play=event.target.closest('[data-play]');if(play){lobby.remember(play.dataset.play);if(duelGames[play.dataset.play])openDuel(play.dataset.play);else if(puzzleGames[play.dataset.play])openMind(play.dataset.play);else if(play.dataset.play==='rubik')openRubik();else if(play.dataset.play==='luban')openLuban();else openGame(play.dataset.play);}if(event.target.closest('[data-endgame]'))openEndgame();const filter=event.target.closest('[data-filter]');if(filter)lobby.select(filter.dataset.filter);if(event.target.closest('.see-records'))navigate('records');});

const mindRoom=new PuzzleRoom($('#mind-view'),()=>navigate('home'));
function openMind(kind){cancelBot();if(current){saveCurrent();current=null;}showView('mind');mindRoom.open(kind);}
const duelRoom=new DuelRoom($('#duel-view'),{onBack:()=>navigate('home'),onTutorial:(kind)=>{if(games[kind]){cancelBot();tutorialRoom.open(kind,games[kind].rules);}},getSoundEnabled:()=>!!store.sound,onToggleSound:()=>{store.sound=!store.sound;persist();updateSound();duelRoom.syncSound(!!store.sound);toast(`落子音效已${store.sound?'开启':'关闭'}`);}});
function openDuel(kind){cancelBot();if(current){saveCurrent();current=null;}showView('duel');duelRoom.open(kind);}
function newState(kind,mode='ai',puzzle=false,endgame=null,aiLevel=store.aiLevels?.[kind]||'casual'){const state={kind,mode,puzzle,endgame,engine:endgame?endgameLib.createEndgame():boardRules[kind].create(puzzle),selected:null,thinking:false,startedAt:Date.now(),recordId:crypto.randomUUID(),archived:false};if(boardRules[kind].aiLevels)state.aiLevel=isAiLevel(aiLevel)?aiLevel:'casual';return state;}
function loadState(saved){if(!boardRules[saved.kind]||!['ai','local'].includes(saved.mode)||!Array.isArray(saved.moves)||saved.moves.length>1000)throw new Error('Invalid save');const state=newState(saved.kind,saved.mode,!!saved.puzzle);state.engine=boardRules[saved.kind].restore(saved.moves,!!saved.puzzle);if(boardRules[saved.kind].aiLevels)state.aiLevel=isAiLevel(saved.aiLevel)?saved.aiLevel:(store.aiLevels?.[saved.kind]||'casual');state.startedAt=saved.startedAt||Date.now();state.recordId=saved.recordId||crypto.randomUUID();state.archived=!!saved.archived;return state;}
function openGame(kind,puzzle=false,savedOverride=null,archive=false){
  cancelBot();
  if(current)saveCurrent();
  const saved=savedOverride||(!puzzle?store.saves[kind]:null);
  let recovery=false;
  try{
    const state=saved?loadState(saved):newState(kind,'ai',puzzle);
    current=archive?openArchive(state):state;
  }catch{
    if(archive){toast('这份棋谱暂时无法读取。');return;}
    current=newState(kind,'ai',puzzle);
    recovery=true;
  }
  const theme=store.appearance.gameThemes?.[kind];
  store.appearance.theme=boardThemes[theme]?theme:recommendedThemes[kind]||'classic';
  setThemeGroup(boardThemes[store.appearance.theme].group);
  showView('play');
  renderGame();
  if(!archive){
    saveCurrent();
    scheduleBot();
  }
  if(recovery)toast('存档无法读取，已为你开启新局。');
  if(puzzle)toast(store.puzzleSolved?'你已经解出这道题，可以再挑战一次。':'白方先行，一步将杀。点击白后开始思考。');
}
async function openEndgame(){cancelBot();if(current)saveCurrent();const active=session;try{endgameLib??=await import('./xiangqi-endgame.js');}catch{toast('残局资料暂时无法载入，请稍后重试。');return;}if(active!==session)return;store.appearance.theme=boardThemes[store.appearance.gameThemes?.xiangqi]?store.appearance.gameThemes.xiangqi:recommendedThemes.xiangqi||'classic';setThemeGroup(boardThemes[store.appearance.theme].group);current=newState('xiangqi','ai',false,newEndgame('study'));showView('play');renderGame();}
async function openRubik(){cancelBot();if(current){saveCurrent();current=null;}showView('unlock');if(!rubikPromise){rubikPromise=import('./rubik-3d.js').then(({Rubik3D})=>{rubikScene=new Rubik3D($('#rubik-stage'),state=>{const solved=state.solved;$('#rubik-move-count').textContent=state.moves+' 步';$('#rubik-status').textContent=solved?'六面归一 · 解锁成功':state.busy?'正在转动机关…':'让每一面回到自己的颜色。';$('#rubik-undo').disabled=!state.moves||state.busy;$('#rubik-shuffle').disabled=state.busy;document.querySelectorAll('[data-rubik-turn]').forEach(button=>button.disabled=state.busy);if(solved&&!$('#rubik-win').open&&!$('#unlock-view').hidden)$('#rubik-win').showModal();},bottom=>{const button=$('#rubik-bottom-view');button.setAttribute('aria-pressed',String(bottom));button.textContent=bottom?'返回常规视角 ↑':'查看底面 ↓';});rubikScene.newChallenge();return rubikScene;});}try{await rubikPromise;rubikScene.setActive(true);}catch{toast('3D 魔方暂时无法载入，请检查浏览器 WebGL 支持。');}}
async function openLuban(){cancelBot();if(current){saveCurrent();current=null;}showView('luban');if(!lubanPromise){lubanPromise=import('./luban-3d.js').then(({LubanLock3D})=>{lubanScene=new LubanLock3D($('#luban-stage'),state=>{const picked=state.parts.find(part=>part.id===state.selected);$('#luban-progress').textContent=state.solved?'六销已尽 · 机关解开':`第 ${Math.min(state.step+1,state.total)} / ${state.total} 销`;$('#luban-hint').textContent=state.message||(state.explode>0?'分解观察中 · 滑杆归零后继续解锁。':state.solved?'六根榫木已经依序抽出。':state.busy?'榫木正在滑出…':state.step===0?'找出最先松动的木销，试着抽动它。':'机关松开了一分，继续观察剩下的榫木。');$('#luban-picked').textContent=picked?`已选：${picked.name}`:'机关已解开';document.querySelectorAll('[data-luban-select]').forEach(button=>{const part=state.parts.find(x=>x.id===button.dataset.lubanSelect);button.disabled=state.busy||part?.removed;button.setAttribute('aria-pressed',String(button.dataset.lubanSelect===state.selected));button.classList.toggle('removed',!!part?.removed);});document.querySelectorAll('[data-luban-dir]').forEach(button=>button.disabled=state.busy||state.solved||state.explode>0);$('#luban-explode').disabled=state.busy;$('#luban-explode').value=Math.round(state.explode*100);$('#luban-explode-output').textContent=state.explode>0?Math.round(state.explode*100)+'%':'合拢';$('#luban-restart').disabled=state.busy;if(state.solved&&!$('#luban-win').open&&!$('#luban-view').hidden)$('#luban-win').showModal();});return lubanScene;});}try{await lubanPromise;lubanScene.setActive(true);}catch{toast('鲁班锁 3D 场景暂时无法载入，请检查浏览器 WebGL 支持。');}}
$('#daily-puzzle').addEventListener('click',()=>openGame('chess',true));
$('#unlock-back').addEventListener('click',()=>navigate('home'));
$('#rubik-shuffle').addEventListener('click',()=>rubikScene?.newChallenge());
$('#rubik-bottom-view').addEventListener('click',()=>rubikScene?.setBottomView(!rubikScene.bottomView));
$('#rubik-undo').addEventListener('click',()=>rubikScene?.undo());
document.querySelectorAll('[data-rubik-turn]').forEach(button=>button.addEventListener('click',()=>rubikScene?.move(button.dataset.face,button.dataset.clockwise==='true')));
$('#rubik-help').addEventListener('click',()=>showDialog('三阶魔方 · 转动说明','<p>拖动魔方旋转观察角度。点击面转按钮，每次转动一个完整的 90°。</p><p>U / D：上层 / 下层；L / R：左侧 / 右侧；F / B：前面 / 后面。↻ 顺时针，↺ 逆时针（从该面正面看）。</p><p>让每一面的九个色块都相同，即可完成解锁。重新打乱会开始一道 18 步新题，悔棋只撤销你刚才的操作。</p>'));
$('#rubik-win-close').addEventListener('click',()=>$('#rubik-win').close());
$('#rubik-win-new').addEventListener('click',()=>{$('#rubik-win').close();rubikScene?.newChallenge();});
$('#rubik-win-back').addEventListener('click',()=>{$('#rubik-win').close();navigate('home');});

document.querySelectorAll('[data-luban-camera]').forEach(button=>button.addEventListener('click',()=>lubanScene?.setView(button.dataset.lubanCamera)));
$('#luban-explode').addEventListener('input',event=>lubanScene?.setExplode(Number(event.target.value)/100));
$('#luban-zoom').addEventListener('input',event=>{const zoom=Number(event.target.value)/100;lubanScene?.setZoom(zoom);$('#luban-zoom-output').textContent=zoom.toFixed(1)+'×';});
$('#luban-back').addEventListener('click',()=>navigate('home'));
$('#luban-help').addEventListener('click',()=>showDialog('鲁班锁 · 六销拆解','<p>这是受传统鲁班锁启发的 3D 顺序拆解机关。拖动木锁观察榫卯结构，点击木销名称或直接点选木件，再尝试六个方向。</p><p>可移动的木销会顺着方向滑出；被其他榫木咬住时会回弹。连续取出六销即可通关。点击「重置机关」可重新观察结构。</p>'));
document.querySelectorAll('[data-luban-select]').forEach(button=>button.addEventListener('click',()=>lubanScene?.select(button.dataset.lubanSelect)));
document.querySelectorAll('[data-luban-dir]').forEach(button=>button.addEventListener('click',()=>lubanScene?.tryMove(button.dataset.lubanDir)));
$('#luban-restart').addEventListener('click',()=>lubanScene?.restart());
$('#luban-win-close').addEventListener('click',()=>$('#luban-win').close());
$('#luban-win-new').addEventListener('click',()=>{$('#luban-win').close();lubanScene?.restart();});
$('#luban-win-back').addEventListener('click',()=>{$('#luban-win').close();navigate('home');});

function getMoves(){return boardRules[current.kind].moves(fullEngine(current));}
function getTurn(){return boardRules[current.kind].turn(current.engine);}
function winner(){return boardRules[current.kind].winner(current.engine);}
function serialize(){
  const {kind,mode,puzzle,aiLevel,startedAt,recordId,archived}=current;
  const engine=fullEngine(current);
  return {kind,mode,puzzle,aiLevel,moves:savedMoves(kind,engine),startedAt,updatedAt:Date.now(),recordId,archived,result:boardRules[kind].winner(engine)};
}
function saveCurrent(){if(!canSave(current)||reviewing())return;const finished=winner()!==null;if(finished&&!current.archived){current.archived=true;store.archives.unshift(serialize());store.archives=store.archives.slice(0,30);}store.saves[current.kind]=serialize();persist();}
function colorName(player){return boardRules[current.kind].sides[player-1];}
function reviewing(){return current?.reviewStep!=null;}
let playback=null;
function stopPlayback(){
  clearTimeout(playback);
  playback=null;
  $('#review-play').textContent='播放';
  $('#review-play').setAttribute('aria-pressed','false');
}
function jumpTo(step, play=false){
  if(!canReview(current))return;
  cancelBot();
  seekReview(current,step);
  if(play&&reviewing()){
    playback=setTimeout(()=>jumpTo(current.reviewStep+1,true),1050);
    $('#review-play').textContent='暂停';
    $('#review-play').setAttribute('aria-pressed','true');
  }
  if(!scheduleBot())renderGame();
}
function updateReview(moves){
  const practice=current.practice;
  const supported=['gomoku','xiangqi'].includes(current.kind)&&!current.endgame;
  const step=current.reviewStep??moves.length;
  const panel=$('#gomoku-controls');
  panel.hidden=!canReview(current)&&!(practice&&current.kind==='gomoku');
  $('#stone-numbers').parentElement.hidden=current.kind!=='gomoku';
  $('#stone-numbers').checked=store.showNumbers===true;
  $('#review-position').textContent=reviewing()?`复盘 · ${step} / ${moves.length} 手`:`当前 · ${step} 手`;
  $('#review-steps').hidden=!!practice;
  const slider=$('#review-range');
  slider.max=moves.length;
  slider.value=step;
  slider.disabled=!moves.length;
  slider.setAttribute('aria-valuetext',`第 ${step} 手，共 ${moves.length} 手`);
  $('#review-play').disabled=!moves.length;
  for(const button of panel.querySelectorAll('[data-review]')){
    button.disabled=button.dataset.review==='prev'?step===0:!reviewing();
  }
  panel.querySelector('[data-review=live]').textContent=current.archive?'回到终局':'最新手';
  $('#try-line').hidden=!supported||!reviewing();
  $('#trial-current').hidden=!supported||!!practice||readOnly(current)||current.thinking||winner()!==null;
  $('#leave-line').hidden=!practice;
  $('#practice-controls').hidden=!practice;
  $('#practice-reply').checked=current.mode==='ai';
  if(practice)$('#practice-count').textContent=`第 ${practice.base} 手起 · 已试走 ${step-practice.base} 手`;
  $('#redo-button').hidden=!current.redo?.length||readOnly(current);
  $('#restart-button').hidden=!!practice;
  const suggest=$('#suggest-move');
  suggest.hidden=!supported||current.thinking||(!reviewing()&&winner()!==null);
  suggest.disabled=playback!==null;
  suggest.textContent=current.advising?'取消':current.advice?'收起':'提示';
  suggest.setAttribute('aria-pressed',String(!!(current.advice||current.advising)));
}
$('#stone-numbers').addEventListener('change',event=>{
  store.showNumbers=event.target.checked;
  persist();
  renderBoard();
});
$('#gomoku-controls').addEventListener('click',event=>{
  const action=event.target.closest('[data-review]')?.dataset.review;
  if(!action||!current)return;
  const total=getMoves().length;
  jumpTo(action==='live'?total:(current.reviewStep??total)+(action==='prev'?-1:1));
});
$('#review-play').addEventListener('click',()=>{
  if(playback!==null){stopPlayback();updateReview(getMoves());return;}
  jumpTo(current.reviewStep??0,true);
});
$('#review-range').addEventListener('input',event=>jumpTo(Number(event.target.value)));
$('#move-history').addEventListener('click',event=>{
  const button=event.target.closest('[data-step]');
  if(!button)return;
  $('#room-score').close();
  jumpTo(+button.dataset.step);
});
document.addEventListener('keydown',event=>{
  if(!canReview(current)||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||
     document.querySelector('dialog[open]')||event.target.matches('input,select,textarea'))return;
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const total=getMoves().length,step=current.reviewStep??total;
  const target={ArrowLeft:step-1,ArrowRight:step+1,Home:0,End:total}[event.key];
  event.preventDefault();
  if(target>=0&&target<=total&&target!==step)jumpTo(target);
});

function enterPractice(){
  cancelBot();
  const branch=startPractice(current);
  if(!branch)return;
  current=branch;
  renderGame();
}
$('#try-line').addEventListener('click',enterPractice);
$('#trial-current').addEventListener('click',enterPractice);
$('#leave-line').addEventListener('click',()=>{
  cancelBot();
  current=current.practice.origin;
  renderGame();
});
$('#practice-reply').addEventListener('change',event=>{
  if(!current.practice)return;
  cancelBot();
  current.mode=event.target.checked?'ai':'local';
  current.botSide=current.practice.base%2===0?2:1;
  current.redo=[];
  if(!scheduleBot())renderGame();
});

function clearAdvice(){
  advisor.cancel();
  if(current){current.advice=null;current.advising=false;}
}
$('#suggest-move').addEventListener('click',()=>{
  if(current.advising||current.advice){clearAdvice();renderGame();return;}
  if(current.thinking||playback!==null)return;
  const state=current,position=studyPosition(state);
  if(!position)return;
  const {kind,engine,moves}=position,options={level:'serious',timeMs:700};
  state.advising=true;
  state.selected=null;
  renderGame();
  advisor.search({kind,moves,options},()=>{
    try{return boardRules[kind].choose(engine,options);}catch{return null;}
  },move=>{
    if(state!==current||!state.advising)return;
    state.advising=false;
    state.advice=explainMove(position,move);
    renderGame();
    if(!state.advice)toast('这一步暂时没有建议。');
  });
});

function moveLabel(moves,index){
  const move=moves[index];
  if(!move)return '<span>—</span>';
  if(!canReview(current))return `<span>${move.label}</span>`;
  const active=index+1===(current.reviewStep??moves.length);
  return `<button data-step="${index+1}" aria-label="第 ${index+1} 手，${move.label}" ${active?'aria-current="step"':''}>${move.label}</button>`;
}
function renderGame(){
  $('#room-notice').hidden=true;
  const archive=!!current.archive,practice=!!current.practice,studyMode=archive||practice||reviewing();
  $('#return-records').hidden=!archive;
  $('#play-view').classList.toggle('archive',archive);
  $('#play-view').classList.toggle('studying',studyMode);
  $('#effects-preview').hidden=studyMode;
  updateConfirm();
  $('.thinking-badge').hidden=!current.thinking;
  $('#board-stage').classList.toggle('no-motion',!effects.motion);
  const g=games[current.kind],moves=getMoves(),turn=getTurn(),result=winner(),isAI=current.mode==='ai';
  const endgame=current.endgame,study=endgame?.view==='study',lesson=endgame&&endgameLib.ENDGAME;$('#play-title').textContent=current.puzzle?'一步，将杀。':lesson?lesson.name:g.name;$('#play-eyebrow').textContent=current.puzzle?'THE DAILY MOVE · NO. 001':lesson?lesson.english:g.english+' / PLAY AT YOUR OWN PACE';$('#game-subtitle').textContent=g.english+' · CHESS & CHEERS';$('#play-description').textContent=current.puzzle?'白方先行，找到一步将死黑王的走法。':lesson?lesson.summary:g.description;
  $('.mode-picker').hidden=archive||practice||current.puzzle||!!endgame;$('#endgame-entry').hidden=studyMode||current.kind!=='xiangqi'||!!endgame||current.puzzle;document.querySelectorAll('[data-mode]').forEach(el=>{el.disabled=studyMode;el.classList.toggle('selected',el.dataset.mode===current.mode);});
  const levels=boardRules[current.kind].aiLevels,aiLevel=current.aiLevel||'casual';$('#ai-level-panel').hidden=archive||practice||!(isAI&&!current.puzzle&&!endgame&&levels);document.querySelectorAll('[data-ai-level]').forEach(el=>{el.disabled=studyMode;const selected=el.dataset.aiLevel===aiLevel;el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',String(selected));});$('#ai-level-note').textContent=levels?AI_LEVEL_NOTES[aiLevel]||'':'';
  $('#opponent-name').textContent=current.puzzle?'黑方 · 待解的棋局':isAI?'弈间棋友':'棋友 · '+colorName(2);$('#opponent-desc').textContent=current.puzzle?'一步将杀挑战':endgame?'将与双士 · 最顽强的防守':isAI?(levels?'电脑棋力 · '+(AI_LEVEL_NAMES[aiLevel]||'休闲'):'休闲电脑 · 陪你认真下一局'):'本地双人 · 共用一块棋盘';$('#opponent-color').textContent=colorName(2);$('#player-color').textContent=colorName(1)+' · 先行';
  $('#player-name').textContent=result!==null?'这局，值得回味':study?colorName(turn)+'走棋':current.thinking?'棋友正在思考…':turn===1?'你的回合':isAI?'等待棋友落子':colorName(2)+'的回合';$('#player-desc').textContent=current.puzzle?'点击白后，再选择目标格。':study?'主线讲解 · 用下方按钮逐步查看。':isAI?'你执'+colorName(1).replace('方','')+'，慢慢想，不着急。':'与你的朋友，轮流落子。';
  let status=result===null?(current.thinking?'棋友正在思考…':colorName(turn)+'落子'):result===0?'平局，也是一场好棋。':colorName(result)+'获胜';let hint=current.kind==='xiangqi'?'点选或拖动己方棋子。':g.instruction;
  if(current.puzzle&&result!==null){status='漂亮，一步将杀！';hint='你找到了属于这局的好棋。';}
  else if(endgame&&result!==null)hint=current.engine.reason+(study?' · 主线到此结束。':' · 可以重新开局，再试一次。');
  else if(study)hint='主线第 '+endgame.step+' / '+lesson.line.length+' 手';
  else if(result!==null)hint=(current.engine.reason?current.engine.reason+' · ':'')+'可以导出棋谱，或再开一局。';
  else if(current.kind==='xiangqi'&&current.engine.isInCheck())hint='将军！请先解将，保护你的'+(turn===1?'帅':'将')+'。';
  else if(current.kind==='go'){const {phase,captures}=current.engine;if(phase==='scoring'){status='数子确认';hint='双方都停了一手，请确认面板里的结果。';}else hint=`黑提 ${captures[1]} · 白提 ${captures[2]} · ${moves.at(-1)?.pass?colorName(moves.at(-1).player)+'停了一手，再停一手就进入数子。':'点击交叉点落子。'}`;}
  else if(current.kind==='tiaoqi')hint=`到位 红 ${current.engine.progress(1)}/10 · 蓝 ${current.engine.progress(2)}/10 · ${g.instruction}`;
  else if(current.kind==='reversi'){const [b,w]=current.engine.score();hint=`黑 ${b} : ${w} 白 · ${moves.at(-1)?.pass?'对方无合法落点，自动跳过。':'落在小圆点处，翻转对方棋子。'}`;}
  else if(current.kind==='chess'&&current.engine.isCheck())hint='将军！请保护你的国王。';
  else if(current.puzzle)hint='白方先行 · 找到一步将死黑王的走法';
  updateReview(moves);
  if(reviewing()){
    status='复盘 · 第 '+current.reviewStep+' 手';
    hint='只读查看，回到最新手后可继续对局。';
    $('#player-name').textContent=status;
    $('#player-desc').textContent=hint;
  }
  if(archive){
    status='只读 · '+status;
    hint='历史棋谱，不影响正在进行的对局。';
    $('#player-name').textContent='历史棋谱';
    $('#player-desc').textContent=hint;
  }
  if(practice){
    status='试走 · '+status;
    hint=result!==null?'已到终局，可悔棋或返回原谱。':isAI?'电脑执'+colorName(current.botSide)+' · 不写入原谱':'双方均可试走，不写入原谱。';
    $('#opponent-name').textContent='试走练习';
    $('#opponent-desc').textContent='从第 '+current.practice.base+' 手开始';
    $('#opponent-color').textContent='';
    $('#player-name').textContent=status;
    $('#player-desc').textContent=hint;
    $('#player-color').textContent='';
  }
  if(reviewing()){
    const played=moves[current.reviewStep-1];
    hint=played?colorName(played.player)+' · '+played.label:'初始局面';
  }
  if(current.advising)hint='正在分析这一步…';
  if(current.advice)hint=current.advice.label+' · '+current.advice.reason;
  $('#game-status').textContent=status;$('#game-hint').textContent=hint;$('#move-count').textContent=moves.length+' 手';$('#undo-button').disabled=!canUndo(current);$('#export-button').disabled=!moves.length;$('#export-button').hidden=!!endgame||practice;$('.game-actions').hidden=archive||study||reviewing();$('.board-zoom-control').hidden=!!endgame;
  $('.autosave-note').innerHTML=icon('check')+(practice?'临时试走 · 退出后不保留':archive?'只读复盘 · 不写入存档':endgame?'残局研习 · 不写入棋谱存档':current.puzzle?'每日棋题 · 完成状态保存在此浏览器':storageAvailable?'自动保存进度，随时回来接着下。':'当前无法自动保存，请导出棋谱。');
  $('#move-history').innerHTML=moves.length?Array.from({length:Math.ceil(moves.length/2)},(_,i)=>`<div class="move-row"><span>${i+1}.</span>${moveLabel(moves,2*i)}${moveLabel(moves,2*i+1)}</div>`).join(''):'<div class="empty-moves">故事，从你的第一步开始。</div>';
  scrollHistory();
  renderBoard();renderEndgame();renderGoPanel();applyAppearance();
}
function scrollHistory(){
  const history=$('#move-history');
  if(reviewing()){
    const i=current.reviewStep-1,row=history.children[Math.floor(i/2)];
    if(row)row.children[1+i%2].classList.add('review-current');
    history.scrollTop=row?row.offsetTop-history.firstElementChild.offsetTop:0;
  }else history.scrollTop=history.scrollHeight;
}
function goMarks(){const engine=current.engine;if(engine.phase==='play'){current.goDead=null;return null;}current.goDead=engine.phase==='over'?new Set(engine.finalDead.map(([r,c])=>r+','+c)):current.goDead||new Set(estimateDead(engine).map(([r,c])=>r+','+c));return {dead:current.goDead,score:engine.score([...current.goDead].map(key=>key.split(',').map(Number)))};}
function goSceneBoard(){const marks=goMarks();if(!marks)return current.engine.board;return current.engine.board.map((row,r)=>row.map((value,c)=>value?(marks.dead.has(r+','+c)?{type:'dead',color:value}:value):marks.score.territory[r][c]?{type:'terr',color:marks.score.territory[r][c]}:0));}
function renderGoPanel(){const panel=$('#go-panel'),isGo=current.kind==='go'&&!readOnly(current);panel.hidden=!isGo;if(!isGo)return;const engine=current.engine,marks=goMarks(),scoring=engine.phase==='scoring',over=engine.phase==='over',local=current.mode==='local';$('#go-pass').hidden=engine.phase!=='play';$('#go-pass').disabled=current.thinking||(!local&&getTurn()===2);$('#go-finish').hidden=$('#go-resume').hidden=!scoring;$('#go-resume').disabled=current.thinking;$('#go-score').textContent=marks?`黑 ${marks.score.black} : 白 ${marks.score.white} + 贴 ${GO_KOMI}`:'';$('#go-score').hidden=!marks;$('#go-note').textContent=over?'':scoring?(local?'半透明的棋子是判为死子的棋，点一块棋可以改判。两人都同意后确认结果。':'半透明的棋子是电脑判为死子的棋。不同意就继续对局，把棋走清楚；数子法下多走几手不吃亏。'):'一盘棋下完后双方各停一手。收完单官再停，空着的中立点不计入任何一方。';if(scoring)$('#player-name').textContent='数子确认';}
function newEndgame(view){return {view,step:0,note:null,hint:null,showMoves:false};}
function endgameDistanceText(distance){return distance===null?'红方已无胜势':distance===0?'黑方已无棋可走':`红方还需走 ${distance} 步取胜`;}
function renderEndgame(){const panel=$('#endgame-panel'),state=current.endgame;panel.hidden=!state;if(!state)return;const lesson=endgameLib.ENDGAME,study=state.view==='study',total=lesson.line.length,engine=current.engine,over=winner()!==null,analysis=endgameLib.analyze(engine);
  panel.querySelectorAll('[data-endgame-view]').forEach(button=>{const selected=button.dataset.endgameView===state.view;button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));});
  const entry=study?(state.step?lesson.line[state.step-1]:{title:lesson.intro[0],note:lesson.intro[1]}):null;$('#endgame-label').textContent=study?(state.step?`第 ${state.step} / ${total} 手`:'开始之前'):'你执红 · 电脑防守';$('#endgame-title').textContent=study?entry.title:state.note?.title||'轮到你了';$('#endgame-note').textContent=study?entry.note:state.note?.text||'点击红方棋子走棋。每走一步，这里都会告诉你是否仍保持胜势。';$('#endgame-note').closest('.endgame-note').dataset.tone=study?'':state.note?.tone||'';
  $('#endgame-ideas').hidden=!(study&&state.step===total);$('#endgame-ideas').innerHTML=lesson.ideas.map(idea=>`<li>${idea}</li>`).join('');
  $('.endgame-steps').hidden=!study;panel.querySelectorAll('[data-endgame-step]').forEach(button=>{const forward=['next','last'].includes(button.dataset.endgameStep);button.disabled=forward?state.step===total:state.step===0;});
  $('#endgame-hint').hidden=study;$('#endgame-hint').disabled=over||current.thinking||engine.turn!==1;
  $('#endgame-eval').textContent=over?engine.reason:endgameDistanceText(analysis.distance);
  $('#endgame-toggle').hidden=over;$('#endgame-toggle').textContent=state.showMoves?'收起着法分析':`着法分析 · ${analysis.moves.length} 种走法`;$('#endgame-toggle').setAttribute('aria-expanded',String(state.showMoves));
  const list=$('#endgame-moves');list.hidden=over||!state.showMoves;list.innerHTML=over||!state.showMoves?'':analysis.moves.map((move,i)=>`<li class="${i===0||move.remaining===analysis.moves[0].remaining?'best':''}"><span>${move.label}</span><small>${move.remaining===null?(analysis.side===1?'车被吃，胜势消失':'吃掉红车，守和'):move.remaining===0?'立即取胜':'红方还需 '+move.remaining+' 步'}</small></li>`).join('');
}
function reviewEndgameMove(played){const state=current.endgame;if(played.player!==1)return;state.hint=null;const before=state.distance,result=winner();if(result===1){state.note={tone:'good',title:'漂亮，'+current.engine.reason+'！',text:'这就是单车胜双士的收束。可以切回「主线讲解」对照思路。'};return;}if(result!==null){state.note={tone:'bad',title:'这局走成了和棋',text:current.engine.reason+'。悔棋后换一条路，别让局面循环。'};return;}const after=endgameLib.blackDistance(current.engine);if(after===null)state.note={tone:'bad',title:'这一步丢了车',text:'黑方可以直接吃车，胜势就没了。悔棋再想想。'};else if(after===before-1)state.note={tone:'good',title:'好棋，这是最快的走法',text:endgameDistanceText(after)+'。'};else state.note={tone:'warn',title:'仍然必胜，但不是最快',text:`这步之后${endgameDistanceText(after)}，最快的走法只需再走 ${before-1} 步。`};}
function syncEndgame(){const state=current?.endgame;if(state&&current.engine.turn===1&&current.engine.winner===null)state.distance=endgameLib.redDistance(current.engine);}
function setEndgameStep(target){const state=current.endgame,line=endgameLib.ENDGAME.line,step=Math.max(0,Math.min(line.length,target));if(step===state.step)return;stopEffects();const forward=step===state.step+1;let played=null;if(step<state.step)for(let i=state.step;i>step;i--)current.engine.undo();else for(let i=state.step;i<step;i++){const m=line[i];played=current.engine.move(m.fr,m.fc,m.r,m.c);}state.step=step;current.selected=null;renderGame();if(forward&&played){const event=moveEvent('xiangqi',played);playSound(event.capture?'capture':'move',event);if(event.check)playSound('check',event);effects.move(event,store.appearance.view==='3d');scene3d?.move(event,!effects.motion);}}
function setEndgameView(view){const state=current?.endgame;if(!state||state.view===view)return;cancelBot();if(view==='study'){const fresh=newEndgame('study');current=newState('xiangqi','ai',false,fresh);}else{state.view='practice';state.note=null;state.hint=null;if(winner()!==null){current=newState('xiangqi','ai',false,newEndgame('practice'));}syncEndgame();}renderGame();scheduleBot();}
function roomZoom(){return current?.endgame?1:store.appearance.zoom;}
function syncBoardZoom(){
  const zoom=roomZoom();
  $('#board-stage').style.setProperty('--zoom',zoom);
  $('#board-zoom').value=Math.round(zoom*100);
  $('#zoom-output').textContent=zoom===1?'适应':Math.round(zoom*100)+'%';
}
function syncCameraZoom(){
  const {angle,rotation}=store.appearance;
  scene3d?.setCamera(angle,rotation,19.5/roomZoom());
}
function setFocusMode(active){
  document.body.classList.toggle('room-focus',active);
  $('#room-focus').setAttribute('aria-pressed',String(active));
  $('#room-focus').textContent=active?'退出专注':'专注';
  $('#room-focus').setAttribute('aria-label',active?'退出专注':'专注');
}
$('#room-focus').addEventListener('click',()=>setFocusMode(!document.body.classList.contains('room-focus')));
$('#room-sound').addEventListener('click',()=>$('#sound-button').click());
$('#return-records').addEventListener('click',()=>navigate('records'));
$('#room-landscape').addEventListener('click',enterLandscape);
$('#reset-view').addEventListener('click',()=>{
  input.cancel();
  Object.assign(store.appearance,{angle:48,rotation:-12,zoom:1,manualZoom:false});
  syncCameraZoom();
  applyAppearance();
  $('.board-viewport').scrollTo(0,0);
  persist();
});
for(const name of ['settings','score']){
  const sheet=$('#room-'+name);
  $('#open-'+name).addEventListener('click',()=>{
    if(playback!==null){stopPlayback();updateReview(getMoves());}
    input.cancel();
    if(name==='score')sheet.append($('#score-content'));
    sheet.showModal();
    sheet.scrollTop=0;
    if(name==='score')scrollHistory();
  });
  sheet.addEventListener('click',event=>{
    if(event.target.closest('.room-links button'))sheet.close();
    if(event.target!==sheet)return;
    const rect=sheet.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)sheet.close();
  });
}
$('#room-score').addEventListener('close',()=>{
  $('#score-slot').append($('#score-content'));
  if(current)scrollHistory();
});
function setThemeGroup(group){document.querySelectorAll('[data-theme-family]').forEach(b=>b.hidden=b.dataset.themeFamily!==group);document.querySelectorAll('[data-theme-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.themeGroup===group)));}
document.querySelectorAll('[data-theme-group]').forEach(b=>b.addEventListener('click',()=>setThemeGroup(b.dataset.themeGroup)));
$('#theme-recommend').addEventListener('click',()=>{if(!current)return;store.appearance.theme=recommendedThemes[current.kind]||'classic';store.appearance.gameThemes??={};delete store.appearance.gameThemes[current.kind];setThemeGroup(boardThemes[store.appearance.theme].group);applyAppearance();persist();});
function applyAppearance(){const {view,theme,angle}=store.appearance,frame=$('#board-frame');frame.dataset.view='2d';frame.dataset.theme=theme;const palette=boardThemes[theme]||boardThemes.classic;frame.style.setProperty('--surface-dark',palette.dark);frame.style.setProperty('--surface-light',palette.light);frame.style.setProperty('--surface-line',palette.line);$('#theme-note').textContent=palette.name+' · '+palette.note;$('#board-stage').dataset.view=view;$('#board-3d').hidden=view!=='3d';$('.scene-badge').hidden=view!=='3d';document.querySelectorAll('button[data-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===view)));document.querySelectorAll('button[data-theme]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.theme===theme)));$('.rotation-control').hidden=view!=='3d';$('#board-angle').value=angle;$('#angle-output').textContent=angle+'°';syncBoardZoom();if(view==='3d')ensureScene();else scene3d?.setActive(false);}
document.querySelectorAll('button[data-view]').forEach(button=>button.addEventListener('click',()=>{input.cancel();store.appearance.view=button.dataset.view;applyAppearance();persist();}));
document.querySelectorAll('button[data-theme]').forEach(button=>button.addEventListener('click',()=>{input.cancel();store.appearance.theme=button.dataset.theme;store.appearance.gameThemes??={};if(current)store.appearance.gameThemes[current.kind]=button.dataset.theme;applyAppearance();persist();}));
$('#board-zoom').addEventListener('input',event=>{
  store.appearance.zoom=Number(event.target.value)/100;
  store.appearance.manualZoom=true;
  syncBoardZoom();
  syncCameraZoom();
  const viewport=$('.board-viewport');
  viewport.scrollTo((viewport.scrollWidth-viewport.clientWidth)/2,(viewport.scrollHeight-viewport.clientHeight)/2);
  persist();});
window.addEventListener('resize',syncBoardZoom);
$('#board-angle').addEventListener('input',event=>{store.appearance.angle=Number(event.target.value);scene3d?.setCamera(store.appearance.angle,store.appearance.rotation);applyAppearance();persist();});
$('#rotate-board').addEventListener('click',()=>{store.appearance.rotation=(store.appearance.rotation+90)%360;scene3d?.setCamera(store.appearance.angle,store.appearance.rotation);applyAppearance();persist();});
const pieceNames={p:'兵',r:'车',n:'马',b:'象',q:'后',k:'王'};
function renderBoard(){input.clearPreview();const board=$('#board'),kind=current.kind;$('#board-stage').dataset.kind=kind;$('#board-frame').className='board-frame '+kind;board.className='game-board '+(kind==='tictactoe'?'ttt':kind)+'-board';const view=kind==='gomoku'?gomokuView(current.engine,current.reviewStep,store.showNumbers===true):null;
  const last=view?view.last:boardRules[kind].moves(current.engine).at(-1);
  const locked=readOnly(current)||current.thinking||current.endgame?.view==='study'||winner()!==null||(current.mode==='ai'&&getTurn()===(current.botSide??2)&&!current.puzzle);
  if(kind==='xiangqi'){
    const checked=current.engine.isInCheck();
    const selected=current.selected?current.selected.split(',').map(Number):null,legal=selected?current.engine.legalMoves().filter(m=>m.fr===selected[0]&&m.fc===selected[1]):[];
    board.innerHTML=current.engine.board.map((row,r)=>row.map((piece,c)=>{const isSelected=current.selected===r+','+c,isLegal=legal.some(m=>m.r===r&&m.c===c),isLast=last&&((last.r===r&&last.c===c)||(last.fr===r&&last.fc===c));return `<button class="board-cell ${checked&&piece?.type==='k'&&piece.color===current.engine.turn?'in-check':''} ${!locked&&piece?.color===current.engine.turn?'movable':''} ${isSelected?'selected':''} ${isLegal?'legal':''} ${isLast?'last-move':''}" data-r="${r}" data-c="${c}" ${locked?'disabled':''} aria-label="${xiangqiCoordinate(r,c)}${piece?' '+(piece.color===1?'红':'黑')+XIANGQI_NAMES[piece.color][piece.type]:' 空位'}${isLegal?' 可落子':''}" aria-pressed="${isSelected}">${piece?`<span class="xiangqi-piece ${piece.color===1?'red':'black'}">${XIANGQI_NAMES[piece.color][piece.type]}</span>`:''}</button>`;}).join('')).join('');
  }else if(kind==='go'){
    const marks=goMarks(),playing=current.engine.phase==='play';
    board.innerHTML=current.engine.board.map((row,r)=>row.map((value,c)=>{const isLast=last&&last.r===r&&last.c===c,star=GO_STARS.some(([a,b])=>a===r&&b===c),dead=marks?.dead.has(r+','+c),owner=!value&&marks?marks.score.territory[r][c]:0,edges=`${c===0?'go-l':''} ${c===GO_SIZE-1?'go-r':''} ${r===0?'go-t':''} ${r===GO_SIZE-1?'go-b':''}`,canTap=playing?!value:current.mode==='local'&&!!value;return `<button class="board-cell ${edges} ${isLast?'last-move':''} ${star?'star':''} ${owner?'go-terr go-terr-'+owner:''}" data-r="${r}" data-c="${c}" ${locked||!canTap?'disabled':''} aria-label="${goCoordinate(r,c)} ${value?colorName(value)+(dead?' 死子':''):owner?colorName(owner)+'地盘':'空位'}">${value?`<span class="stone ${value===1?'black':'white'} ${dead?'dead':''}"></span>`:''}</button>`;}).join('')).join('');
  }else if(kind==='jungle'){
    const selected=current.selected?current.selected.split(',').map(Number):null,legal=selected?current.engine.legalMoves().filter(m=>m.fr===selected[0]&&m.fc===selected[1]):[];
    board.innerHTML=current.engine.board.map((row,r)=>row.map((piece,c)=>{const isSelected=current.selected===r+','+c,isLegal=legal.some(m=>m.r===r&&m.c===c),isLast=last&&((last.r===r&&last.c===c)||(last.fr===r&&last.fc===c)),water=isWater(r,c),trap=trapOwner(r,c),den=denOwner(r,c),place=water?'河':den?colorName(den)+'兽穴':trap?colorName(trap)+'陷阱':'',animal=piece&&JUNGLE_ANIMALS[piece.type];return `<button class="board-cell ${water?'water':''} ${trap?'trap':''} ${den?'den':''} ${isSelected?'selected':''} ${isLegal?'legal':''} ${isLast?'last-move':''}" data-r="${r}" data-c="${c}" ${locked?'disabled':''} aria-label="${jungleCoordinate(r,c)} ${place}${piece?' '+colorName(piece.color)+animal.name:place?'':' 空位'}${isLegal?' 可落子':''}" aria-pressed="${isSelected}">${piece?`<span class="jungle-piece ${piece.color===1?'red':'blue'}">${animal.name}<small>${animal.rank}</small></span>`:trap?'<i class="jungle-mark">陷</i>':den?'<i class="jungle-mark den-mark">穴</i>':''}</button>`;}).join('')).join('');
  }else if(kind==='tiaoqi'){
    const selected=current.selected?current.selected.split(',').map(Number):null,legal=selected?current.engine.destinations(...selected):[],height=16*Math.sqrt(3)/2+1.4;
    board.innerHTML=`<svg class="tiaoqi-lines" viewBox="-7 ${-height/2} 14 ${height}" aria-hidden="true">${TIAOQI_EDGES.map(([a,b,c,d])=>{const p=tiaoqiXY(a,b),q=tiaoqiXY(c,d);return `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`;}).join('')}</svg>`+TIAOQI_HOLES.map(([r,c])=>{const value=current.engine.board[r][c],{x,y}=tiaoqiXY(r,c),isSelected=current.selected===r+','+c,isLegal=legal.some(m=>m.r===r&&m.c===c),isLast=last?.path.some(([a,b])=>a===r&&b===c),won=current.engine.winning.some(([a,b])=>a===r&&b===c),home=homeOwner(r,c);return `<button class="board-cell ${home?'home-'+home:''} ${isSelected?'selected':''} ${isLegal?'legal':''} ${isLast?'last-move':''} ${won?'winning':''}" style="left:${(x+7)/14*100}%;top:${(y+height/2)/height*100}%" data-r="${r}" data-c="${c}" ${locked?'disabled':''} aria-label="${tiaoqiCoordinate(r,c)} ${value?colorName(value):'空位'}${isLegal?' 可落子':''}" aria-pressed="${isSelected}">${value?`<span class="stone ${value===1?'red':'blue'}"></span>`:''}</button>`;}).join('');
  }else if(kind==='connect4'){
    const landing=locked?[]:current.engine.legalMoves();
    board.innerHTML=current.engine.board.map((row,r)=>row.map((value,c)=>{const isLast=last&&last.r===r&&last.c===c,isLegal=landing.some(m=>m.r===r&&m.c===c),won=current.engine.winning.some(([wr,wc])=>wr===r&&wc===c),full=current.engine.heights[c]>=6;return `<button class="board-cell ${isLast?'last-move':''} ${isLegal?'legal':''} ${won?'winning':''}" data-r="${r}" data-c="${c}" ${locked||full?'disabled':''} aria-label="${connect4Coordinate(r,c)} ${value?colorName(value):'空位'}${isLegal?' 可落子':''}">${value?`<span class="stone ${value===1?'red':'gold'}"></span>`:''}</button>`;}).join('')).join('');
  }else if(kind==='chess'){
    const legal=current.selected?current.engine.moves({square:current.selected,verbose:true}).map(m=>m.to):[];
    board.innerHTML=current.engine.board().map((row,r)=>row.map((piece,c)=>{const square='abcdefgh'[c]+(8-r),dark=(r+c)%2;return `<button class="board-cell ${dark?'dark':''} ${current.selected===square?'selected':''} ${legal.includes(square)?'legal':''} ${last&&(last.to===square||last.from===square)?'last-move':''}" data-square="${square}" ${locked?'disabled':''} aria-label="${square}${piece?' '+(piece.color==='w'?'白':'黑')+pieceNames[piece.type]:''}${legal.includes(square)?' 可落子':''}" aria-pressed="${current.selected===square}">${piece?pieceSVG(piece.type,piece.color):''}${c===0||r===7?`<span class="square-label">${c===0?8-r:''}${r===7?'abcdefgh'[c]:''}</span>`:''}</button>`;}).join('')).join('');
  }else{
    const legal=kind==='reversi'?current.engine.legalMoves().map(m=>m.r+','+m.c):[];
    board.innerHTML=(view?.board??current.engine.board).map((row,r)=>row.map((value,c)=>{const isLast=last&&last.r===r&&last.c===c;const star=kind==='gomoku'&&[3,7,11].includes(r)&&[3,7,11].includes(c);const content=kind==='tictactoe'?(value===1?'×':value===2?'○':''):value?`<span class="stone ${value===1?'black':'white'}">${view?.numbers[r+','+c]??''}</span>`:'';const winning=(view?.winning??current.engine.winning).some(([wr,wc])=>wr===r&&wc===c);return `<button class="board-cell ${isLast?'last-move':''} ${star?'star':''} ${legal.includes(r+','+c)?'legal':''} ${value===2?'o':''} ${winning?'winning':''}" data-r="${r}" data-c="${c}" ${locked||value?'disabled':''} aria-label="${coordinate(r,c,current.engine.size)} ${value?colorName(value):'空位'}${legal.includes(r+','+c)?' 可落子':''}">${content}</button>`;}).join('')).join('');
  }
  if(current.advice){
    const mark=(r,c,role)=>{
      const cell=board.querySelector(`[data-r="${r}"][data-c="${c}"]`);
      if(!cell)return;
      cell.setAttribute('aria-label',cell.getAttribute('aria-label')+(role==='origin'?' 建议起点':' 建议落点'));
      const ring=document.createElement('span');
      ring.className='advice-ring '+role;
      cell.append(ring);
    };
    const {fr,fc,r,c}=current.advice;
    if(fr!=null)mark(fr,fc,'origin');
    mark(r,c,'suggestion');
  }
  if(view?.winning.length){
    view.winning.forEach(([r,c],i)=>board.children[r*15+c].style.setProperty('--shine',(160+130*i)+'ms'));
    const points=view.winning.map(([r,c])=>[c+.5,r+.5].join(',')).join(' ');
    board.insertAdjacentHTML('beforeend',`<svg class="five-line" aria-hidden="true" viewBox="0 0 15 15"><polyline points="${points}" pathLength="1"/></svg>`);
  }
  syncScene();
}
async function promotionChoice(){return new Promise(resolve=>{promotionResolve=resolve;showDialog('兵抵达彼岸，选择升变。','<p>选择你希望升变的棋子：</p><div style="display:flex;gap:10px">'+[['q','后'],['r','车'],['b','象'],['n','马']].map(([type,name])=>`<button class="button secondary" data-promotion="${type}">${name}</button>`).join('')+'</div>','取消');$('#dialog-body').querySelectorAll('[data-promotion]').forEach(button=>button.addEventListener('click',()=>{promotionResolve=null;resolve(button.dataset.promotion);closeDialog();}));});}
async function activateCell(cell,pointerType,scene){
  if(readOnly(current)||!cell||!cell.isConnected||cell.disabled||!current||current.thinking||winner()!==null)return;
  if(current.kind==='gomoku'&&(pointerType==='touch'||pointerType==='pen')&&confirmEnabled()&&!input.confirm(cell,scene))return;
  input.clearPreview();
  if(current.kind==='go'&&current.engine.phase==='scoring'){
    const {stones}=current.engine.group(Number(cell.dataset.r),Number(cell.dataset.c)),keys=stones.map(([r,c])=>r+','+c),dead=current.goDead.has(keys[0]);keys.forEach(key=>dead?current.goDead.delete(key):current.goDead.add(key));renderBoard();renderGoPanel();
  }else if(current.kind==='xiangqi'||current.kind==='jungle'){
    const r=Number(cell.dataset.r),c=Number(cell.dataset.c),piece=current.engine.board[r][c],selected=current.selected?current.selected.split(',').map(Number):null;
    const played=selected?current.engine.move(selected[0],selected[1],r,c):false;
    if(played){current.selected=null;afterMove(played);}else if(piece?.color===current.engine.turn){current.selected=r+','+c;renderBoard();}else{current.selected=null;renderBoard();}
  }else if(current.kind==='tiaoqi'){
    const r=Number(cell.dataset.r),c=Number(cell.dataset.c),selected=current.selected?current.selected.split(',').map(Number):null;
    const played=selected?current.engine.move(selected[0],selected[1],r,c):false;
    if(played){current.selected=null;afterMove(played);}else{current.selected=current.engine.board[r][c]===current.engine.turn&&current.selected!==r+','+c?r+','+c:null;renderBoard();}
  }else if(current.kind==='chess'){
    const square=cell.dataset.square,piece=current.engine.get(square),turn=current.engine.turn();
    const legal=current.selected?current.engine.moves({square:current.selected,verbose:true}).filter(m=>m.to===square):[];
    if(legal.length){let promotion;const activeSession=session;if(legal.some(m=>m.promotion)){promotion=await promotionChoice();if(!promotion||session!==activeSession)return;}const played=current.engine.move({from:current.selected,to:square,...(promotion?{promotion}:{})});current.selected=null;
      if(current.puzzle&&!current.engine.isCheckmate()){current.engine.undo();renderGame();toast('这一步还没有将杀。再看看黑王能逃向哪里？');return;}
      if(current.puzzle){store.puzzleSolved=true;persist();toast('解题成功！将思考的乐趣，留给下一局。');}
      afterMove(played);
    }else if(piece&&piece.color===turn){current.selected=square;renderBoard();}else{current.selected=null;renderBoard();}
  }else{const played=current.engine.move(Number(cell.dataset.r),Number(cell.dataset.c));if(played)afterMove(played);else toast(current.engine.illegalText?.(Number(cell.dataset.r),Number(cell.dataset.c))||'这里不能落子，请选择标记的空位。');}
}
function afterMove(played,drag){
  clearAdvice();
  current.redo=[];
  if(current.endgame){reviewEndgameMove(played);syncEndgame();}const event=moveEvent(current.kind,played);if(drag)event.drag=drag;playSound(event?.capture?'capture':'move',event);if(event?.check)playSound('check',event);if(played?.pass)toast(colorName(played.player)+'停了一手。');saveCurrent();if(!scheduleBot())renderGame();effects.move(event,store.appearance.view==='3d');if(event&&store.appearance.view==='3d')scene3d?.move(event,!effects.motion);if(!current.practice&&winner()!==null){const active=session;victoryTimer=setTimeout(()=>{if(active===session&&!$('#play-view').hidden)showVictory();},effects.motion?(current.kind==='gomoku'?1100:750):0);}}
function scheduleBot(){
  if(!current||readOnly(current)||current.thinking||current.engine.phase==='scoring'||current.puzzle||
    current.endgame?.view==='study'||current.mode!=='ai'||getTurn()!==(current.botSide??2)||winner()!==null||
    tutorialRoom.dialog.open||$('#play-view').hidden)return false;
  const activeSession=session,state=current,rules=boardRules[state.kind];
  const valid=()=>session===activeSession&&current===state&&state.thinking&&
    !$('#play-view').hidden&&!tutorialRoom.dialog.open&&getTurn()===(state.botSide??2)&&winner()===null;
  state.thinking=true;
  renderGame();
  function finish(move){
    if(!valid())return;
    state.thinking=false;
    const played=move&&rules.apply(state.engine,move);
    if(played)afterMove(played);
    else renderGame();
  }
  botTimer=setTimeout(()=>{
    botTimer=null;
    if(!valid())return;
    // Endgame practice starts from its own preset and uses a table lookup.
    if(state.endgame){finish(endgameLib.chooseDefense(state.engine));return;}
    const options=rules.aiLevels?{level:state.aiLevel||'casual'}:undefined;
    ai.search({kind:state.kind,moves:savedMoves(state.kind,state.engine),puzzle:state.puzzle,options},
      ()=>rules.choose(state.engine,options),finish);
  },450);
  return true;
}
function pauseForRestart(){
  if(!current.thinking)return;
  const state=current;
  cancelBot();
  const paused=session;
  $('#info-dialog').addEventListener('close',()=>{
    if(current===state&&session===paused)scheduleBot();
  },{once:true});
}
$('#undo-button').addEventListener('click',()=>{
  if(!current||!canUndo(current))return;
  cancelBot();
  if(current.puzzle||current.endgame){
    current.engine.undo();
    while(current.endgame&&getMoves().length&&getTurn()===2)current.engine.undo();
    current.selected=null;
    if(current.endgame){current.endgame.note=null;current.endgame.hint=null;syncEndgame();}
  }else{
    undoTurn(current);
    current.recordId=crypto.randomUUID();
  }
  saveCurrent();
  renderGame();
  toast('已回到你落子之前。');
});
$('#redo-button').addEventListener('click',()=>{
  if(!current?.redo?.length||readOnly(current))return;
  cancelBot();
  if(!redoTurn(current))return;
  saveCurrent();
  if(!scheduleBot())renderGame();
});
function replaceGame(mode=current.mode){if(current.archive||current.practice)return;cancelBot();const {kind,puzzle,endgame,aiLevel}=current;current=newState(kind,mode,puzzle,endgame&&newEndgame(endgame.view),aiLevel);syncEndgame();saveCurrent();renderGame();}
$('#restart-button').addEventListener('click',()=>{if(current.archive||current.practice||reviewing())return;if(!getMoves().length){toast('新棋局已经准备好了。');return;}pauseForRestart();showDialog('再开一局？','<p>本局进行中的落子记录会被新的棋局替换。你可以先取消并导出棋谱。</p>','重新开局',()=>replaceGame());});
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{const mode=button.dataset.mode;if(!current||readOnly(current)||current.practice||current.mode===mode)return;const change=()=>replaceGame(mode);if(getMoves().length){pauseForRestart();showDialog('切换对弈模式？','<p>切换模式会开启新棋局。本局如需留存，请先取消并导出棋谱。</p>','切换并开局',change);}else change();}));
document.querySelectorAll('[data-ai-level]').forEach(button=>button.addEventListener('click',()=>{const level=button.dataset.aiLevel;if(!current||readOnly(current)||current.practice||current.mode!=='ai'||!boardRules[current.kind].aiLevels||level===current.aiLevel)return;if(!isAiLevel(level))return;cancelBot();current.aiLevel=level;store.aiLevels[current.kind]=level;saveCurrent();if(!scheduleBot())renderGame();toast(`对手棋力已调整为「${AI_LEVEL_NAMES[level]}」。`);}));
$('#rules-button').addEventListener('click',()=>showDialog(current.puzzle?'每日棋题 · 一步将杀':current.endgame?endgameLib.ENDGAME.name+' · 研习说明':games[current.kind].name+' · 玩法说明',`<p>${current.puzzle?'白方先行。点击白后，再点击目标格；找到一步将死黑王的走法，即可解题成功。':current.endgame?endgameLib.ENDGAME.rules:games[current.kind].rules}</p><p>点击「悔棋」可回到你落子之前。人机模式下，你始终执先手。</p>`));
$('#endgame-entry').addEventListener('click',openEndgame);
$('#go-pass').addEventListener('click',()=>{if(current?.kind!=='go'||readOnly(current)||current.thinking)return;const played=current.engine.pass();if(played)afterMove(played);});
$('#go-finish').addEventListener('click',()=>{if(current?.kind!=='go'||readOnly(current)||!current.goDead)return;const played=current.engine.finish([...current.goDead].map(key=>key.split(',').map(Number)));if(played)afterMove(played);});
$('#go-resume').addEventListener('click',()=>{if(current?.kind!=='go'||readOnly(current)||current.engine.phase!=='scoring')return;current.redo=[];current.engine.undo();current.engine.undo();saveCurrent();renderGame();scheduleBot();toast('回到停一手之前，继续把棋走清楚。');});
document.querySelectorAll('[data-endgame-view]').forEach(button=>button.addEventListener('click',()=>setEndgameView(button.dataset.endgameView)));
document.querySelectorAll('[data-endgame-step]').forEach(button=>button.addEventListener('click',()=>{const step=current.endgame.step;setEndgameStep({first:0,prev:step-1,next:step+1,last:Infinity}[button.dataset.endgameStep]);}));
$('#endgame-toggle').addEventListener('click',()=>{current.endgame.showMoves=!current.endgame.showMoves;renderEndgame();});
$('#endgame-hint').addEventListener('click',()=>{const best=endgameLib.analyze(current.engine).moves[0];if(!best)return;current.selected=best.fr+','+best.fc;current.endgame.note={tone:'',title:'提示',text:`试试 ${best.label}。`};renderBoard();renderEndgame();});
document.addEventListener('keydown',event=>{if(current?.endgame?.view!=='study'||$('#play-view').hidden||document.querySelector('dialog[open]')||event.target.matches('input,select,textarea'))return;if(event.key==='ArrowRight'){event.preventDefault();setEndgameStep(current.endgame.step+1);}else if(event.key==='ArrowLeft'){event.preventDefault();setEndgameStep(current.endgame.step-1);}});
$('#export-button').addEventListener('click',()=>{if(!current||current.practice||!getMoves().length)return;const g=games[current.kind];const content=current.kind==='chess'?fullEngine(current).pgn():JSON.stringify({title:g.name,version:1,...serialize()},null,2);const blob=new Blob([content],{type:current.kind==='chess'?'application/x-chess-pgn':'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`chess-cheers-${current.kind}-${new Date().toISOString().slice(0,10)}.${current.kind==='chess'?'pgn':'json'}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('棋谱已导出，留住这一局的思考。');});
function renderRecords(){const records=[...Object.values(store.saves).filter(x=>x.moves?.length&&x.result===null),...store.archives].filter(x=>boardRules[x.kind]);const list=$('#records-list');if(!records.length){list.innerHTML=`<div class="records-empty"><span class="eyebrow">THE FIRST MOVE IS YOURS</span><h2>这里，等待你的第一局。</h2><p>开一局棋，进度与完成的棋谱会出现在这里。</p><button class="button primary" data-play="gomoku">去下一局 ${icon('arrow')}</button></div>`;return;}list.innerHTML=records.map((record,index)=>{const time=new Date(record.updatedAt??record.startedAt);
  const date=Number.isFinite(time.getTime())?time.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'日期未记录';const archive=store.archives.includes(record);
  const result=!archive?'进行中':record.result===0?'平局':record.result===1||record.result===2?boardRules[record.kind].sides[record.result-1]+'获胜':'已结束';return `<div class="record-card"><span class="record-symbol">${boardRules[record.kind].symbol}</span><div><h3>${games[record.kind].name}</h3><p>${date} · ${record.mode==='ai'?('人机对弈'+(boardRules[record.kind].aiLevels?' · '+(AI_LEVEL_NAMES[record.aiLevel]||'休闲'):'')):'本地双人'} · ${record.moves.length} 手</p></div><div class="record-right"><span>${result}</span><button class="button secondary" data-record="${index}">${archive?'查看终局':'继续对弈'} ${icon('arrow')}</button></div></div>`;}).join('');list.querySelectorAll('[data-record]').forEach(button=>button.addEventListener('click',()=>{const record=records[Number(button.dataset.record)];openGame(record.kind,false,record,store.archives.includes(record));}));}
window.addEventListener('beforeunload',()=>{if(current)saveCurrent();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(playback!==null){stopPlayback();updateReview(getMoves());}input.cancel();if(current)saveCurrent();stopEffects();scene3d?.setActive(false);rubikScene?.setActive(false);lubanScene?.setActive(false);}else{if(current&&store.appearance.view==='3d'&&!$('#play-view').hidden){scene3d?.setActive(true);syncScene();}if(!$('#unlock-view').hidden)rubikScene?.setActive(true);if(!$('#luban-view').hidden)lubanScene?.setActive(true);}});
$('#today-date').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
$('#hero-board').innerHTML=heroArt();$('#puzzle-mini').innerHTML=Array.from({length:16},(_,i)=>`<span class="${(Math.floor(i/4)+i%4)%2?'dark':''}">${({3:['k','b'],5:['q','w'],10:['k','w']})[i]?pieceSVG(...({3:['k','b'],5:['q','w'],10:['k','w']})[i]):''}</span>`).join('');
hydrateIcons();updateSound();updateEffectsButton();
const lobby=createLobby(games,boardRules,store,AI_LEVEL_NAMES,icon,renderCards);
lobby.render();
