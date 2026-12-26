// The replay cursor belongs to the UI. Engine, history and save data stay live.
export function gomokuView(engine,cursor,showNumbers){
  const {history,size}=engine;
  const step=Math.max(0,Math.min(cursor??history.length,history.length));
  const reviewing=step<history.length;
  const board=Array.from({length:size},()=>Array(size).fill(0));
  const numbers={};
  for(let i=0;i<step;i++){
    const {r,c,player}=history[i];
    board[r][c]=player;
    if(showNumbers)numbers[r+','+c]=i+1;
  }
  const last=history[step-1];
  // The engine collects the two halves starting at the final stone. Order the
  // line geometrically and, on an overline, keep five that include that stone.
  const line=reviewing?[]:[...engine.winning].sort(([a,b],[x,y])=>a-x||b-y);
  const index=line.findIndex(([r,c])=>r===last?.r&&c===last?.c);
  const offset=Math.max(0,Math.min(index-2,line.length-5));
  return {board,reviewing,step,numbers,last,winning:line.slice(offset,offset+5)};
}
