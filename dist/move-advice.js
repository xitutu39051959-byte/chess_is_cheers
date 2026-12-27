import {XIANGQI_NAMES, xiangqiCoordinate} from './xiangqi.js';

// Only describe consequences we can check in the displayed position.
function lineLength(board,r,c,player) {
  let longest=1;
  for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){
    let n=1;
    for(const sign of [-1,1]){
      let i=r+sign*dr,j=c+sign*dc;
      while(board[i]?.[j]===player){n++;i+=sign*dr;j+=sign*dc;}
    }
    longest=Math.max(longest,n);
  }
  return longest;
}

export function explainMove({kind,engine},move){
  if(!move||engine.winner!==null)return null;
  const {fr,fc,r,c}=move;
  if(kind==='gomoku'){
    if(engine.board[r]?.[c]!==0)return null;
    const attack=lineLength(engine.board,r,c,engine.turn);
    const block=lineLength(engine.board,r,c,3-engine.turn);
    const played=engine.move(r,c);
    if(!played)return null;
    const reason=attack>=5?'连成五子，直接取胜':block>=5?'挡住对方的五连点':
      attack===4?'连成四子，争取先手':block===4?'防止对方连成四子':
      attack===3?'连成三子':block===3?'阻止对方连成三子':
      engine.history.length===1?'从中腹展开':'留意周围的延伸方向';
    return {r,c,label:played.label,reason};
  }
  if(kind!=='xiangqi')return null;
  const inCheck=engine.isInCheck();
  const played=engine.move(fr,fc,r,c);
  if(!played)return null;
  const captured=played.captured;
  const reason=engine.winner!==null?engine.reason:
    [inCheck?'解将':'',captured?'吃'+XIANGQI_NAMES[captured.color][captured.type]:'',played.check?'将军':'']
      .filter(Boolean).join('、') || xiangqiCoordinate(fr,fc)+' → '+xiangqiCoordinate(r,c);
  return {fr,fc,r,c,label:played.label,reason};
}
