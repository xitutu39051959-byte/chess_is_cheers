// Both renderers use the same accessible cells for ownership, legality and activation.
// A gesture holds only visual state. Only drop() or activate() may commit a move.
export class BoardInput {
  constructor(board,{activate,select,drop,motion,player}){
    Object.assign(this,{board,activate,select,drop,motion,player});
    this.bind(board,null);
    board.addEventListener('click',event=>{
      const cell=event.target.closest('.board-cell');
      if(!cell||cell.disabled)return;
      if(event.detail&&this.handledPress)return;
      this.activate(cell,event.pointerType||(event.detail?this.pointerType:''));
    });
    window.addEventListener('blur',()=>this.cancel());
    window.addEventListener('keydown',event=>{if(event.key==='Escape')this.cancel();});
  }
  bind(surface,scene){
    surface.addEventListener('pointerdown',event=>this.down(event,surface,scene),true);
    surface.addEventListener('pointermove',event=>this.move(event,scene));
    surface.addEventListener('pointerup',event=>this.up(event,scene));
    for(const type of ['pointercancel','lostpointercapture']){
      surface.addEventListener(type,event=>{
        if(this.press?.id===event.pointerId)this.cancel();
      });
    }
    surface.addEventListener('pointerleave',()=>{if(!this.pending&&!this.press)this.preview(null);});
    if(scene)surface.addEventListener('wheel',()=>this.clearPreview(),true);
  }
  cellAt(event,scene){
    if(!scene)return document.elementFromPoint(event.clientX,event.clientY)?.closest('#board .board-cell');
    const point=scene.pick(event);
    if(!point)return null;
    const {r,c}=point;
    return this.board.querySelector(scene.kind==='chess'
      ?`[data-square="${'abcdefgh'[c]}${8-r}"]`:`[data-r="${r}"][data-c="${c}"]`);
  }
  preview(cell,scene){
    if(cell===this.target&&scene===this.previewScene)return;
    this.target?.classList.remove('aiming');
    this.ghost?.remove();
    if(this.previewScene&&!scene)this.previewScene.showPreview(null);
    this.target=cell;
    this.previewScene=scene;
    if(scene){
      const point=cell&&{r:+cell.dataset.r,c:+cell.dataset.c};
      scene.showPreview(point,cell&&this.player());
    }else if(cell){
      cell.classList.add('aiming');
      if(this.board.classList.contains('gomoku-board')){
        this.ghost=document.createElement('span');
        this.ghost.className='stone preview-stone '+(this.player()===1?'black':'white');
        this.ghost.setAttribute('aria-hidden','true');
        cell.append(this.ghost);
      }
    }
  }
  clearPreview(){
    this.pending=null;
    this.preview(null);
  }
  confirm(cell,scene){
    if(this.pending===cell){this.clearPreview();return true;}
    this.pending=cell;
    this.preview(cell,scene);
    return false;
  }
  down(event,surface,scene){
    if(!event.isPrimary||this.press){
      if(this.press?.own)event.stopImmediatePropagation();
      this.cancel();
      return;
    }
    if(event.button!==0)return;
    this.handledPress=false;
    this.pointerType=event.pointerType;
    if(event.pointerType==='mouse'||!this.pending)this.clearPreview();
    const cell=scene?this.cellAt(event,scene):event.target.closest('.board-cell');
    const own=cell?.classList.contains('movable')&&!cell.disabled;
    if(!scene&&!own)return; // Ordinary 2D taps and keyboard clicks stay native.
    this.handledPress=true;
    this.press={id:event.pointerId,x:event.clientX,y:event.clientY,scene,surface,own,cell};
    if(own){
      // Capture before OrbitControls sees the press, on a node that survives re-render.
      event.stopImmediatePropagation();
      event.preventDefault();
      surface.setPointerCapture(event.pointerId);
      scene?.stopCamera();
      this.press.key=cell.dataset.r+','+cell.dataset.c;
      this.press.previous=this.board.querySelector('.selected')?.dataset;
    }
  }
  move(event,scene){
    const press=this.press;
    if(!press){
      if(event.pointerType!=='mouse'||event.buttons||scene?.cameraMoving)return;
      const gomoku=this.board.classList.contains('gomoku-board');
      if(!gomoku&&!this.board.classList.contains('xiangqi-board'))return;
      this.pending=null;
      const cell=this.cellAt(event,scene);
      this.preview(cell&&!cell.disabled&&(gomoku||cell.classList.contains('legal'))?cell:null,scene);
      return;
    }
    if(press.id!==event.pointerId)return;
    const dx=event.clientX-press.x,dy=event.clientY-press.y;
    if(!press.moved){
      if(Math.hypot(dx,dy)<6)return;
      press.moved=true;
      this.clearPreview();
      if(!press.own)return;
      this.select(press.key);
      press.piece=this.board.querySelector('.selected .xiangqi-piece');
      press.surface.classList.add('dragging');
    }
    if(!press.own)return;
    if(scene)press.offset=scene.dragPiece(press.key,event);
    else{
      press.offset={dx,dy};
      press.piece.style.translate=dx+'px '+dy+'px';
    }
    const cell=this.cellAt(event,scene);
    this.preview(cell?.classList.contains('legal')?cell:null,scene);
  }
  up(event,scene){
    const press=this.press;
    if(!press||press.id!==event.pointerId)return;
    this.move(event,scene);
    this.press=null;
    if(!press.moved){
      if(press.cell?.isConnected&&!press.cell.disabled)this.activate(press.cell,event.pointerType,scene);
      return;
    }
    if(!press.own)return;
    const target=this.target;
    this.clearPreview();
    press.surface.classList.remove('dragging');
    if(target&&this.drop(press.key,target,press.offset))scene?.endDrag(false);
    else this.returnPiece(press);
  }
  returnPiece({previous,key,surface,scene,offset}){
    surface.classList.remove('dragging');
    this.select(previous?previous.r+','+previous.c:null);
    if(scene){scene.endDrag(true);return;}
    if(!this.motion())return;
    const [r,c]=key.split(',');
    const piece=this.board.querySelector(`[data-r="${r}"][data-c="${c}"] .xiangqi-piece`);
    piece?.animate([{translate:offset.dx+'px '+offset.dy+'px'},{translate:'0 0'}],{duration:175,easing:'cubic-bezier(.2,.8,.3,1)'});
  }
  cancel(){
    const press=this.press;
    this.press=null;
    this.clearPreview();
    if(press?.own&&press.moved)this.returnPiece(press);
    if(press?.own&&press.surface.hasPointerCapture(press.id))press.surface.releasePointerCapture(press.id);
  }
}
