import {activeGames} from './lobby.js';

function timestamp(record){
  for(const value of [record.updatedAt,record.startedAt]){
    if(value==null||value==='')continue;
    const time=new Date(value).getTime();
    if(Number.isFinite(time))return time;
  }
  return null;
}

export function listRecords(store,rules){
  const live=activeGames(store.saves,rules).map(record=>({record,archive:false}));
  const archived=store.archives.filter(record=>record&&typeof record.kind==='string'&&
    Object.hasOwn(rules,record.kind)&&Array.isArray(record.moves)&&record.moves.length&&
    record.moves.length<=1000&&['ai','local'].includes(record.mode)&&!record.puzzle
  ).map(record=>({record,archive:true}));
  return [...live,...archived].map((entry,index)=>({...entry,index,time:timestamp(entry.record)}));
}

export function filterRecords(entries,{kind,mode,status,order}={}){
  return entries.filter(({record,archive})=>
    (!kind||record.kind===kind)&&(!mode||record.mode===mode)&&
    (!status||status===(archive?'finished':'live'))
  ).sort((a,b)=>{
    if(a.time===null||b.time===null)return Number(a.time===null)-Number(b.time===null);
    return order==='oldest'?a.time-b.time:b.time-a.time;
  });
}

export function recordFile(record,title,engine){
  const chess=record.kind==='chess';
  return {
    content:chess?engine.pgn():JSON.stringify({title,version:1,...record},null,2),
    mime:chess?'application/x-chess-pgn':'application/json',
    extension:chess?'pgn':'json'
  };
}

export function createRecords({store,rules,games,levels,open,download}){
  const $=s=>document.querySelector(s);
  const list=$('#records-list'),form=$('#record-filters');
  const date=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  let entries=[],restore=null;
  for(const kind of Object.keys(rules)){
    $('#record-kind').add(new Option(games[kind].name,kind));
  }
  function draw(){
    const filters=Object.fromEntries(new FormData(form));
    const visible=filterRecords(entries,filters);
    $('#record-count').textContent=`显示 ${visible.length} / ${entries.length} 局`;
    $('#record-reset').disabled=!Object.values(filters).some(Boolean);
    for(const button of form.querySelectorAll('[data-status]')){
      const state=button.dataset.status;
      button.setAttribute('aria-pressed',String(state===filters.status));
      button.querySelector('small').textContent=filterRecords(entries,{...filters,status:state}).length;
    }
    if(!visible.length){
      list.innerHTML=entries.length?
        '<div class="records-empty"><h2>没有匹配的棋局</h2><button class="button secondary" data-clear>清除筛选</button></div>':
        '<div class="records-empty"><h2>这里，等待你的第一局。</h2><p>落子后，这里会自动记录对局进度。</p><button class="button primary" data-play="gomoku">开始五子棋</button></div>';
      return;
    }
    list.innerHTML=visible.map(({record:r,archive,index,time})=>{
      const rule=rules[r.kind],name=games[r.kind].name;
      const result=!archive?'进行中':r.result===0?'平局':[1,2].includes(r.result)?rule.sides[r.result-1]+'获胜':'已结束';
      const level=Object.hasOwn(levels,r.aiLevel)?levels[r.aiLevel]:'休闲';
      const mode=r.mode==='local'?'本地双人':'人机对弈'+(rule.aiLevels?' · '+level:'');
      return `<article class="record-card" data-entry="${index}">
        <span class="record-symbol" aria-hidden="true">${rule.symbol}</span>
        <div class="record-meta"><h3>${name}<span class="outcome ${archive?'':'ongoing'}">${result}</span></h3>
          <p>${time===null?'日期未记录':date.format(time)} · ${mode} · ${r.moves.length} 手</p>
        </div>
        <div class="record-actions">
          <button data-action="export" aria-label="导出${name}棋谱">导出 ${r.kind==='chess'?'PGN':'JSON'}</button>
          <button data-action="replay">从头回放</button>
          <button data-action="open" data-record="${index}" class="button ${archive?'secondary':'primary'}">${archive?'查看终局':'继续对弈'}</button>
        </div></article>`;
    }).join('');
  }
  function clear(){form.reset();$('#record-status').value='';draw();}
  form.addEventListener('change',draw);
  form.addEventListener('click',event=>{
    const button=event.target.closest('[data-status]');
    if(button){$('#record-status').value=button.dataset.status;draw();}
    if(event.target.closest('#record-reset'))clear();
  });
  list.addEventListener('click',event=>{
    if(event.target.closest('[data-clear]')){clear();return;}
    const button=event.target.closest('[data-action]');
    if(!button)return;
    const entry=entries[Number(button.closest('[data-entry]').dataset.entry)];
    const action=button.dataset.action;
    if(action==='export'){download(entry.record);return;}
    const y=window.scrollY;
    if(open(entry,action==='replay'))restore={record:entry.record,action,y};
  });
  return function renderRecords(){
    entries=listRecords(store,rules);
    form.hidden=!entries.length;
    draw();
    if(!restore)return;
    const {record,action,y}=restore;
    restore=null;
    const entry=entries.find(item=>item.record===record);
    const button=entry&&list.querySelector(`[data-entry="${entry.index}"] [data-action="${action}"]`);
    if(button){
      window.scrollTo({top:y,behavior:'instant'});
      button.focus({preventScroll:true});
    }
  };
}
