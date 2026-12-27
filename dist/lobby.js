import {XIANGQI_NAMES} from './xiangqi.js';
import {cardArt} from './art.js';

export function positionArt(kind,engine){
  const chinese=kind==='xiangqi',w=chinese?900:1500,h=chinese?1000:1500;
  const grid=chinese?'<image href="assets/xiangqi-board.svg" width="900" height="1000"/>':
    Array.from({length:15},(_,i)=>`<path d="M50 ${50+i*100}h1400 M${50+i*100} 50v1400" stroke="#967851" stroke-width="4"/>`).join('');
  const last=engine.history.at(-1);
  const pieces=engine.board.flatMap((row,r)=>row.map((piece,c)=>{
    if(!piece)return '';
    const x=50+c*100,y=50+r*100;
    const symbol=chinese?`<circle r="43" fill="#f4dab0" stroke="#94643c" stroke-width="5"/><text y="22" font-family="serif" font-size="68" text-anchor="middle" fill="${piece.color===1?'#ad3623':'#30291e'}">${XIANGQI_NAMES[piece.color][piece.type]}</text>`:
      `<circle r="44" fill="${piece===1?'#282622':'#fffaf0'}"/>`;
    const mark=last?.r===r&&last.c===c?(chinese?'<circle r="48" stroke="#b63320" stroke-width="8" fill="none"/>':'<circle r="15" fill="#df5031"/>'):'';
    return `<g transform="translate(${x} ${y})">${symbol}${mark}</g>`;
  })).join('');
  return `<svg class="resume-board" viewBox="0 0 ${w} ${h}">${grid}${pieces}</svg>`;
}

const key='chess-cheers-lobby-v1';

export function activeGames(saves,rules){
  return Object.keys(rules).map(kind=>saves[kind]).filter(game=>
    game&&Object.hasOwn(rules,game.kind)&&saves[game.kind]===game&&
    !game.puzzle&&!game.archived&&game.result===null&&['ai','local'].includes(game.mode)&&
    Array.isArray(game.moves)&&game.moves.length>0&&game.moves.length<=1000
  ).sort((a,b)=>time(b)-time(a));
}
function time(game){
  return Number(game.updatedAt)||Number(game.startedAt)||0;
}
export function knownGames(list,games){
  return [...new Set(Array.isArray(list)?list:[])].filter(id=>typeof id==='string'&&Object.hasOwn(games,id));
}
export function matchesGame(id,game,query){
  const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/[\s·’'-]/g,'');
  const terms=normalize([game.name,game.english,id,game.tag].join(' '));
  return terms.includes(normalize(query));
}

export function createLobby(games,rules,store,levels,icon,drawCards){
  const $=s=>document.querySelector(s);
  const hero=$('.hero-copy'),original=hero.innerHTML;
  let prefs={};
  try{prefs=JSON.parse(localStorage.getItem(key))||{};}catch{}
  let favorites=knownGames(prefs.favorites,games),recent=knownGames(prefs.recent,games).slice(0,4);
  const search=$('#game-search');
  let active='chess',live=[],expanded=false;
  function save(){
    try{localStorage.setItem(key,JSON.stringify({favorites,recent}));}
    catch{$('#lobby-warning').hidden=false;}
  }
  function remember(id){
    if(!Object.hasOwn(games,id))return;
    recent=[id,...recent.filter(other=>other!==id)].slice(0,4);
    save();
  }
  function shortcuts(){
    const ids=knownGames([...favorites,...live.map(game=>game.kind),...recent],games);
    $('#quick-games').hidden=!ids.length;
    $('#more-games').hidden=ids.length<=4;
    $('#more-games').textContent=expanded?'收起':'更多';
    $('#more-games').setAttribute('aria-expanded',String(expanded));
    $('#quick-list').innerHTML=ids.slice(0,expanded?ids.length:4).map(id=>{
      const game=live.find(item=>item.kind===id);
      return `<button data-play="${id}">${favorites.includes(id)?'<span aria-hidden="true">★</span> ':''}${games[id].name.split(' · ')[0]}${game?'<small>续 · '+game.moves.length+' 手</small>':''}</button>`;
    }).join('');
  }
  $('#more-games').addEventListener('click',()=>{expanded=!expanded;shortcuts();});
  function render(){
    live=activeGames(store.saves,rules);
    let art='';
    while(live.length){
      const first=live[0];
      if(!['gomoku','xiangqi'].includes(first.kind)){
        art=cardArt(first.kind);
        break;
      }
      try{
        const engine=rules[first.kind].restore(first.moves);
        if(engine.winner===null){art=positionArt(first.kind,engine);break;}
      }catch{ /* Skip unreadable records without writing to the save slot. */ }
      live.shift();
    }
    $('#resume-art').innerHTML=art;
    const game=live[0];
    $('.hero').classList.toggle('resumable',!!game);
    if(game){
      const mode=game.mode==='local'?'本地双人':'人机对弈'+(rules[game.kind].aiLevels?' · '+(levels[game.aiLevel]||'休闲'):'');
      hero.innerHTML=`<span class="hero-kicker"><i></i> 上次的棋局</span>
        <h1 id="hero-title">${games[game.kind].name}<span>。</span></h1>
        <p>${mode}　·　已下 ${game.moves.length} 手</p>
        <button class="button primary" data-play="${game.kind}">继续对局 ${icon('arrow')}</button>
        <button class="see-records">我的棋谱</button>`;
    }else{
      hero.innerHTML=original;
      if(store.saves.gomoku?.archived)hero.querySelector('button').firstChild.textContent='五子棋终局 ';
    }
    shortcuts();
    filter();
  }
  function filter(){
    const query=search.value.trim();
    document.querySelectorAll('[data-filter]').forEach(button=>{
      const selected=!query&&button.dataset.filter===active;
      button.classList.toggle('selected',selected);
      button.setAttribute('aria-pressed',String(selected));
    });
    drawCards(active,query,live,favorites);
  }
  $('#game-grid').addEventListener('click',event=>{
    const button=event.target.closest('[data-favorite]');
    if(!button)return;
    const id=button.dataset.favorite,on=!favorites.includes(id);
    favorites=on?[id,...favorites]:favorites.filter(item=>item!==id);
    button.setAttribute('aria-pressed',String(on));
    button.textContent=on?'★':'☆';
    save();
    shortcuts();
  });
  search.addEventListener('input',filter);
  search.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    if(event.key==='Enter')$('#game-grid button[data-play]')?.click();
    if(event.key==='Escape'){event.preventDefault();select(active);}
  });
  function select(name){
    active=name;
    search.value='';
    filter();
  }
  $('#clear-search').addEventListener('click',()=>{select(active);search.focus();});
  return {render,select,remember,filter};
}
