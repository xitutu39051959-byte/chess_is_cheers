import { xiangqiMotion } from './move-events.js';
import { boardThemes } from './themes.js';
import * as T from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { XIANGQI_NAMES } from './xiangqi.js';
import { GO_STARS } from './go.js';
import { TIAOQI_EDGES, TIAOQI_HOLES, tiaoqiXY, homeOwner, isHole } from './tiaoqi.js';
import { JUNGLE_ANIMALS, isWater, denOwner, trapOwner } from './jungle.js';

const TAU=Math.PI*2;
const ease=t=>1-Math.pow(1-t,3);
const squareRC=s=>[8-Number(s[1]),s.charCodeAt(0)-97];

// Geometry and materials are reused across positions. Only changed positions rebuild.
export class Board3D {
  constructor(host,onOrbit,onFailure){
    this.host=host;this.onOrbit=onOrbit;this.onFailure=onFailure;
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75));
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.35;
    const canvas=this.renderer.domElement;canvas.setAttribute('aria-label','三维棋盘：点击落子，拖动旋转，滚轮缩放。键盘可使用下方棋盘。');canvas.setAttribute('role','img');host.append(canvas);
    this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(39,1,.1,100);this.camera.position.set(0,.3,19.5);
    this.controls=new OrbitControls(this.camera,canvas);this.controls.target.set(0,.3,0);this.controls.enablePan=false;this.controls.minDistance=10.5;this.controls.maxDistance=23;this.controls.minPolarAngle=T.MathUtils.degToRad(15);this.controls.maxPolarAngle=T.MathUtils.degToRad(65);this.controls.rotateSpeed=.65;this.controls.enableDamping=true;
    this.controls.dampingFactor=.075;
    this.motion=true;
    this.controls.addEventListener('change',()=>{
      if(this.settingCamera||this.inFrame)return;
      this.cameraMoving=true;
      this.requestFrame();
    });
    // OrbitControls damps rotations but applies wheel deltas immediately.
    canvas.addEventListener('wheel',event=>{
      if(!this.controls.enabled)return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if(this.dragging)return;
      const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1);
      const base=this.zoomTarget??this.controls.getDistance();
      this.zoomTarget=T.MathUtils.clamp(base*Math.exp(T.MathUtils.clamp(delta*.0012,-.3,.3)),this.controls.minDistance,this.controls.maxDistance);
      this.cameraMoving=true;
      this.requestFrame();
    },{capture:true,passive:false});
    this.scene.add(new T.HemisphereLight(0xfff9ea,0x6c7662,2));
    const key=new T.DirectionalLight(0xffedcb,4);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:30});key.shadow.bias=-.001;key.shadow.normalBias=.035;this.scene.add(key);this.scene.add(key.target);this.keyLight=key;
    const rim=new T.DirectionalLight(0xd9e6e5,2.3);rim.position.set(6,6,-7);this.scene.add(rim);
    this.root=new T.Group();this.scene.add(this.root);this.surface=new T.Group();this.pieces=new T.Group();this.marks=new T.Group();this.particles=new T.Group();this.root.add(this.surface,this.pieces,this.marks,this.particles);
    this.materials=new Map();this.geometry=new Map();this.meshes=new Map();this.tweens=[];this.raf=0;this.active=true;this.layoutKey='';this.positionKey='';this.images={};this.n=8;this.kind='chess';
    this.raycaster=new T.Raycaster();this.pointer=new T.Vector2();
    this.accents=new T.Group();
    this.root.add(this.accents);
    this.preview=new T.Group();
    this.root.add(this.preview);
    this.dragPlane=new T.Plane(new T.Vector3(0,1,0),-.68);
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();this.setActive(false);this.onFailure?.();});
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);
    for(const theme of ['terrain','world','jade','porcelain','ink','xiangqi-board']){const image=new Image();image.onload=()=>{this.images[theme]=image;if(this.theme===theme||(theme==='xiangqi-board'&&this.kind==='xiangqi')){this.layoutKey='';this.sync(this.lastState);}};image.src=`assets/${theme}.svg`;}
    this.setCamera(48,-12);this.resize();
  }
  material(color,metalness=.05,roughness=.36){const key=[color,metalness,roughness].join();if(!this.materials.has(key))this.materials.set(key,new T.MeshStandardMaterial({color,metalness,roughness}));return this.materials.get(key);}
  geom(key,make){if(!this.geometry.has(key)){const geometry=make();geometry.userData.shared=true;this.geometry.set(key,geometry);}return this.geometry.get(key);}
  mesh(geometry,material,parent=this.root,x=0,y=0,z=0){const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
  box(w,h,d,material,parent,x=0,y=0,z=0){return this.mesh(this.geom(`box${w},${h},${d}`,()=>new T.BoxGeometry(w,h,d)),material,parent,x,y,z);}
  cylinder(top,bottom,height,material,parent,y=0){return this.mesh(this.geom(`cyl${top},${bottom},${height}`,()=>new T.CylinderGeometry(top,bottom,height,40)),material,parent,0,y,0);}
  sphere(radius,material,parent,x=0,y=0,z=0){return this.mesh(this.geom(`sphere${radius}`,()=>new T.SphereGeometry(radius,24,16)),material,parent,x,y,z);}
  clear(group){group.traverse(object=>{if(object.geometry&&!object.geometry.userData.shared)object.geometry.dispose();if(object.userData.disposeMaterial)object.material.dispose();object.userData.texture?.dispose();});group.clear();}
  get spacing(){return this.kind==='tiaoqi'?8/15:8/Math.max(this.n,this.columns||this.n);}
  position(r,c){const spacing=this.spacing;if(this.kind==='tiaoqi'){const {x,y}=tiaoqiXY(r,c);return {x:x*spacing,z:y*spacing};}return {x:(c-((this.columns||this.n)-1)/2)*spacing,z:(r-(this.n-1)/2)*spacing};}
  updateKeyLight(){if(!this.keyLight||!this.controls)return;const azimuth=this.controls.getAzimuthalAngle(),polar=T.MathUtils.degToRad(34),distance=14;this.keyLight.position.set(Math.sin(polar)*Math.sin(azimuth)*distance,Math.cos(polar)*distance,Math.sin(polar)*Math.cos(azimuth)*distance);this.keyLight.target.position.set(0,0,0);}
  stopCamera(){
    if(!this.cameraMoving)return;
    this.cameraMoving=false;
    this.zoomTarget=null;
    // Consume the remaining OrbitControls delta without moving the displayed pose.
    this.settingCamera=true;
    const pose=this.camera.position.clone();
    this.controls.enableDamping=false;
    this.controls.update();
    this.camera.position.copy(pose);
    this.controls.update();
    this.controls.enableDamping=this.motion;
    this.settingCamera=false;
    this.updateKeyLight();
  }
  setMotion(enabled){
    this.stopCamera();
    this.motion=enabled;
    this.controls.enableDamping=enabled;
  }
  setCamera(angle,rotation,distance=this.controls.getDistance()||19.5){
    this.stopCamera();
    this.settingCamera=true;
    const offset=new T.Spherical(distance,T.MathUtils.degToRad(angle),T.MathUtils.degToRad(rotation));
    this.camera.position.setFromSpherical(offset).add(this.controls.target);
    this.controls.update();
    this.updateKeyLight();
    this.frameBoard();
    this.settingCamera=false;
    this.requestFrame();
  }
  updateCamera(){
    if(this.zoomTarget!=null){
      const d=this.controls.getDistance(),gap=this.zoomTarget-d;
      const done=!this.motion||Math.abs(gap)<.004;
      this.camera.position.sub(this.controls.target).setLength(done?this.zoomTarget:d+gap*.19).add(this.controls.target);
      if(done)this.zoomTarget=null;
    }
    const changed=this.controls.update();
    this.cameraMoving=this.zoomTarget!=null||(this.motion&&changed);
    this.updateKeyLight();
    this.frameBoard();
    this.onOrbit?.(T.MathUtils.radToDeg(this.controls.getPolarAngle()),T.MathUtils.radToDeg(this.controls.getAzimuthalAngle()));
  }
  resize(){
    const w=this.host.clientWidth,h=this.host.clientHeight;
    if(!w||!h||!this.active)return;
    const size=this.renderer.getSize(new T.Vector2());
    if(size.x!==w||size.y!==h)this.renderer.setSize(w,h,false);
    this.frameBoard();
    this.requestFrame();
  }
  setActive(active){
    active=active&&!document.hidden;
    if(active===this.active)return;
    this.active=active;
    this.controls.enabled=active;
    if(!active){
      cancelAnimationFrame(this.raf);
      this.raf=0;
      this.stopCamera();
      this.showPreview(null);
      this.resetEffects();
    }else this.resize();
  }
  // Fit the projected rim at the default distance. Wheel zoom stays independent.
  frameBoard(){
    const size=this.renderer.getSize(new T.Vector2());
    const {x:w,y:h}=size,camera=this.camera;
    if(!w||!h)return;
    if(!this.columns||!['gomoku','xiangqi'].includes(this.kind)){
      camera.zoom=1;
      camera.aspect=w/h;
      camera.clearViewOffset();
      return;
    }
    const bounds=new T.Box2(),inverse=camera.quaternion.clone().invert();
    const halfWidth=this.columns*this.spacing/2+.5;
    for(const x of [-halfWidth,halfWidth])for(const z of [-4.5,4.5])for(const y of [-.45,.46]){
      const point=new T.Vector3(x,y,z).sub(this.controls.target).applyQuaternion(inverse);
      const halfHeight=(19.5-point.z)*Math.tan(T.MathUtils.degToRad(camera.fov/2));
      bounds.expandByPoint(new T.Vector2(point.x*h/(w*halfHeight),point.y/halfHeight));
    }
    const center=bounds.getCenter(new T.Vector2()),span=bounds.getSize(new T.Vector2());
    camera.zoom=Math.min(1.8,1.89/span.x,1.83/span.y);
    camera.setViewOffset(w,h,center.x*camera.zoom*w/2,(.035-center.y*camera.zoom)*h/2,w,h);
  }
  draw(){if(this.active&&!document.hidden)this.renderer.render(this.scene,this.camera);}
  texture(kind,theme){const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;const ctx=canvas.getContext('2d'),palette=boardThemes[theme]||boardThemes.classic;ctx.fillStyle=theme==='classic'&&kind==='reversi'?'#7d9270':palette.base;ctx.fillRect(0,0,1024,1024);if(this.images[theme])ctx.drawImage(this.images[theme],0,0,1024,1024);const n=this.n,step=1024/n;
    if(kind==='xiangqi'){if(theme!=='classic'){ctx.fillStyle='rgba(245,231,192,.28)';ctx.fillRect(0,0,1024,1024);}if(this.images['xiangqi-board']){
      canvas.height=1500;canvas.width=1350;
      ctx.fillStyle=palette.base;ctx.fillRect(0,0,1350,1500);
      if(this.images[theme])ctx.drawImage(this.images[theme],0,0,1350,1500);
      ctx.fillStyle='rgba(248,223,174,.31)';ctx.fillRect(0,0,1350,1500);
      ctx.drawImage(this.images['xiangqi-board'],0,0,1350,1500);
    }}
    else if(kind==='connect4'){const stepX=1024/this.columns;ctx.fillStyle='rgba(61,51,36,.26)';for(let r=0;r<n;r++)for(let c=0;c<this.columns;c++){ctx.beginPath();ctx.ellipse((c+.5)*stepX,(r+.5)*step,stepX*.42,step*.42,0,0,TAU);ctx.fill();}}
    else if(kind==='jungle'){const stepX=1024/this.columns;ctx.strokeStyle=palette.line;ctx.lineWidth=1.4;for(let r=0;r<n;r++)for(let c=0;c<this.columns;c++){const trap=trapOwner(r,c),den=denOwner(r,c);if(isWater(r,c)||trap||den){ctx.fillStyle=isWater(r,c)?'rgba(84,140,168,.62)':den?'rgba(164,67,47,.34)':'rgba(176,105,74,.24)';ctx.fillRect(c*stepX,r*step,stepX,step);}ctx.strokeRect(c*stepX,r*step,stepX,step);if(trap||den){ctx.save();ctx.translate((c+.5)*stepX,(r+.5)*step);ctx.scale(stepX/step,1);ctx.fillStyle=den?'#8f3a28':'#8a5a3f';ctx.font='bold 48px "Noto Serif SC","Songti SC",serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(den?'穴':'陷',0,2);ctx.restore();}}}
    else if(kind==='tiaoqi'){const at=(r,c)=>{const p=this.position(r,c);return [(p.x+4)*128,(p.z+4)*128];};ctx.strokeStyle=palette.line;ctx.lineWidth=2;ctx.beginPath();for(const [a,b,c,d] of TIAOQI_EDGES){ctx.moveTo(...at(a,b));ctx.lineTo(...at(c,d));}ctx.stroke();for(const [r,c] of TIAOQI_HOLES){const owner=homeOwner(r,c);ctx.fillStyle=owner===1?'#a63c27aa':owner===2?'#2f5f80aa':'#6d5e43aa';ctx.beginPath();ctx.arc(...at(r,c),13,0,TAU);ctx.fill();}}
    else if(kind==='chess'){for(let r=0;r<n;r++)for(let c=0;c<n;c++){ctx.fillStyle=(r+c)%2?palette.dark:palette.light;ctx.fillRect(c*step,r*step,step,step);}}
    else{ctx.strokeStyle=palette.line;ctx.lineWidth=kind==='tictactoe'?4:kind==='gomoku'?2.2:1.4;ctx.beginPath();if(kind==='gomoku'||kind==='go'){for(let i=0;i<n;i++){const p=(i+.5)*step;ctx.moveTo(step/2,p);ctx.lineTo(1024-step/2,p);ctx.moveTo(p,step/2);ctx.lineTo(p,1024-step/2);}ctx.stroke();for(const [r,c] of kind==='go'?GO_STARS:[3,7,11].flatMap(r=>[3,7,11].map(c=>[r,c]))){ctx.beginPath();ctx.arc((c+.5)*step,(r+.5)*step,kind==='go'?7:4,0,TAU);ctx.fillStyle='#786947';ctx.fill();}}
      else{for(let i=1;i<n;i++){ctx.moveTo(i*step,0);ctx.lineTo(i*step,1024);ctx.moveTo(0,i*step);ctx.lineTo(1024,i*step);}ctx.stroke();}}
    if(theme==='classic'&&kind!=='reversi'){ctx.globalAlpha=.045;for(let i=0;i<150;i++){ctx.strokeStyle=i%2?'#513d24':'#fff7db';ctx.lineWidth=1+i%3;ctx.beginPath();ctx.moveTo(0,i*8);ctx.bezierCurveTo(300,i*8+9,700,i*8-8,1024,i*8+3);ctx.stroke();}ctx.globalAlpha=1;}
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());return texture;
  }
  buildSurface(){this.clear(this.surface);this.surfaceTexture?.dispose();const wood=this.material((boardThemes[this.theme]||boardThemes.classic).rim,.1,.35),gold=this.material('#b6a06a',.65,.28);
    const spacing=this.spacing,width=this.kind==='tiaoqi'?8:this.columns*spacing,depth=this.kind==='tiaoqi'?8:this.n*spacing;
    this.box(width+.9,.45,depth+.9,wood,this.surface,0,-.1,0);this.box(width+.98,.08,depth+.98,gold,this.surface,0,-.18,0);this.box(width+.83,.12,depth+.83,wood,this.surface,0,-.35,0);this.box(width+.5,.12,depth+.5,this.material('#332d22'),this.surface,0,.13,0);
    this.surfaceTexture=this.texture(this.kind,this.theme);const surfaceMaterial=new T.MeshStandardMaterial({map:this.surfaceTexture,roughness:.62,metalness:.02});if(this.kind==='xiangqi'||this.kind==='gomoku')surfaceMaterial.color.set('#b6b4b2');
    const top=this.mesh(new T.BoxGeometry(width,.05,depth),surfaceMaterial,this.surface,0,.215,0);top.userData.disposeMaterial=true;
    for(let r=0;r<this.n;r++)for(let c=0;c<this.columns;c++){if(this.kind==='tiaoqi'&&!isHole(r,c))continue;const p=this.position(r,c),tileSize=this.kind==='tiaoqi'?spacing*.86:spacing;const tile=this.mesh(this.geom(`hit${tileSize}`,()=>new T.PlaneGeometry(tileSize,tileSize)),this.material('#ffffff'),this.surface,p.x,.247,p.z);tile.rotation.x=-Math.PI/2;tile.visible=false;tile.userData.cell={r,c};}
    // Invisible hit planes are raycast explicitly, independently of visual geometry.
    this.hitPlanes=this.surface.children.filter(x=>x.userData.cell);
    const shadowMaterial=new T.ShadowMaterial({opacity:.22});const ground=this.mesh(new T.PlaneGeometry(200,200),shadowMaterial,this.surface,0,-.45,0);ground.rotation.x=-Math.PI/2;ground.castShadow=false;ground.userData.disposeMaterial=true;
    if(this.kind==='tiaoqi')return;
    for(let c=0;c<this.columns;c++){if(this.n>10&&c%2)continue;this.label(String.fromCharCode(65+c),this.position(0,c).x,depth/2+.25);}for(let r=0;r<this.n;r++){if(this.n>10&&r%2)continue;this.label(String(this.n-r),-width/2-.27,this.position(r,0).z);}
  }
  label(text,x,z){const canvas=document.createElement('canvas');canvas.width=canvas.height=64;const ctx=canvas.getContext('2d');ctx.fillStyle='#d9c797';ctx.font='36px Georgia';ctx.textAlign='center';ctx.fillText(text,32,45);const texture=new T.CanvasTexture(canvas);const material=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});const mesh=this.mesh(new T.PlaneGeometry(.22,.22),material,this.surface,x,.24,z);mesh.rotation.x=-Math.PI/2;mesh.userData.disposeMaterial=true;mesh.userData.texture=texture;mesh.castShadow=false;}
  makePiece(type,color,kind=this.kind){const group=new T.Group();const white=color===2||color==='w';const material=this.material(white?'#f4e5c3':'#233b30',white?.16:.3,white?.25:.23),gold=this.material(white?'#b79857':'#9d8655',.65,.28);
    if(kind==='xiangqi'){
      const turned=this.geom('turned-wood',()=>new T.LatheGeometry(
        [[0,.002],[.293,.002],[.322,.018],[.331,.04],[.33,.056],[.319,.068],[.33,.08],
         [.33,.145],[.324,.166],[.31,.181],[.294,.185],[0,.185]].map(([r,y])=>new T.Vector2(r,y)),48));
      this.mesh(turned,this.material('#b17e49',.02,.53),group);
      const key='xiangqi-face-'+type+'-'+color;
      if(!this.materials.has(key)){
        const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
        const ctx=canvas.getContext('2d'),ink=color===1?'#982315':'#201d17';
        const wood=ctx.createRadialGradient(102,74,12,128,128,130);
        wood.addColorStop(0,'#ffebc3');wood.addColorStop(.88,'#efc98a');wood.addColorStop(1,'#bb8549');
        ctx.fillStyle=wood;ctx.fillRect(0,0,256,256);
        ctx.strokeStyle='#9a592322';ctx.lineWidth=1;
        for(let i=0;i<34;i++){
          ctx.beginPath();ctx.moveTo(0,i*10);ctx.quadraticCurveTo(134,i*10-19,256,i*10-58);ctx.stroke();
        }
        ctx.strokeStyle=ink;
        for(const radius of [116,105]){
          ctx.lineWidth=radius===116?5:2;ctx.beginPath();ctx.arc(128,128,radius,0,TAU);ctx.stroke();
        }
        ctx.font='bold 156px "Kaiti SC",STKaiti,KaiTi,"Songti SC",serif';
        ctx.textAlign='center';ctx.textBaseline='middle';
        const glyph=XIANGQI_NAMES[color][type];
        ctx.fillStyle='#fff1d2';ctx.fillText(glyph,128,140);
        ctx.fillStyle=ink;ctx.fillText(glyph,128,136);
        const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
        texture.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());
        this.materials.set(key,new T.MeshBasicMaterial({map:texture,toneMapped:false}));
      }
      const face=this.mesh(this.geom('xiangqi-face',()=>new T.CircleGeometry(.302,48)),this.materials.get(key),group,0,.187,0);
      face.rotation.x=-Math.PI/2;return group;
    }
    if(kind==='jungle'){
      const wood=this.material('#ddba7e',.07,.36),rim=this.material(color===1?'#a43f2b':'#2f5f80',.25,.32);this.cylinder(.345,.36,.16,wood,group,.09);this.cylinder(.346,.346,.025,rim,group,.17);
      const key='jungle-face-'+type+'-'+color;if(!this.materials.has(key)){const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle='#f1d69f';ctx.fillRect(0,0,256,256);ctx.strokeStyle=ctx.fillStyle=color===1?'#a43f2b':'#2f5f80';ctx.lineWidth=5;ctx.beginPath();ctx.arc(128,128,112,0,TAU);ctx.stroke();ctx.font='bold 150px "Noto Serif SC","Songti SC",serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(JUNGLE_ANIMALS[type].name,128,134);const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;this.materials.set(key,new T.MeshStandardMaterial({map:texture,roughness:.55,metalness:.01}));}
      const face=this.mesh(this.geom('jungle-face',()=>new T.CircleGeometry(.335,48)),this.materials.get(key),group,0,.187,0);face.rotation.x=-Math.PI/2;return group;
    }
    if(kind==='connect4'){const m=this.material(color===1?'#b4472f':'#dcb54f',.12,.3);this.cylinder(.46,.46,.14,m,group,.09);this.cylinder(.34,.34,.02,this.material(color===1?'#93371f':'#c39a39',.12,.32),group,.17);return group;}
    if(kind==='go'){if(type==='terr'){this.box(.2,.03,.2,material,group,0,.02,0);return group;}const key='go-dead-'+color;if(type==='dead'&&!this.materials.has(key))this.materials.set(key,new T.MeshStandardMaterial({color:white?'#f4e5c3':'#233b30',transparent:true,opacity:.4}));const stone=this.sphere(.41,type==='dead'?this.materials.get(key):material,group,0,.13,0);stone.scale.y=.38;return group;}
    if(kind==='tiaoqi'){const stone=this.sphere(.2,this.material(color===1?'#b4472f':'#2f6287',.12,.3),group,0,.12,0);stone.scale.y=.75;return group;}
    if(kind==='gomoku'){
      const stone=this.sphere(.232,this.material(white?'#e1d7c1':'#121519',.01,white?.46:.68),group,0,.082,0);
      stone.scale.y=.38;
      const shade='stone-contact';
      if(!this.materials.has(shade)){
        const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
        const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(32,32,8,32,32,32);
        g.addColorStop(0,'#221705b0');g.addColorStop(.6,'#22170555');g.addColorStop(1,'#22170500');
        ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
        this.materials.set(shade,new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false}));
      }
      const shadow=this.mesh(this.geom(shade,()=>new T.PlaneGeometry(.54,.54)),this.materials.get(shade),group,.01,.002,.012);
      shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;
      return group;
    }
    if(kind==='reversi'){this.cylinder(.34,.34,.14,material,group,.09);this.cylinder(.345,.345,.025,gold,group,.07);this.cylinder(.31,.31,.018,material,group,.17);return group;}
    if(kind==='tictactoe'){const m=this.material(white?'#6b8362':'#b96340',.22,.3);if(white){const torus=this.mesh(this.geom('ttt-ring',()=>new T.TorusGeometry(.62,.12,16,48)),m,group,0,.15,0);torus.rotation.x=Math.PI/2;}else for(const angle of [-Math.PI/4,Math.PI/4]){const arm=this.box(1.6,.2,.22,m,group,0,.12,0);arm.rotation.y=angle;}return group;}
    const heights={p:.9,r:1.12,n:1.2,b:1.37,q:1.55,k:1.7},height=heights[type]||1;const body=height*.65;
    const profile=[[0,0],[.33,0],[.36,.06],[.36,.13],[.30,.2],[.25,.24],[.24,.3],[.17,body*.7],[.16,body*.83],[.25,body*.9],[.25,body],[0,body]].map(([r,y])=>new T.Vector2(r,y));
    this.mesh(this.geom('lathe-'+type,()=>new T.LatheGeometry(profile,40)),material,group);
    this.cylinder(.325,.325,.028,gold,group,.145);this.cylinder(.225,.225,.025,gold,group,body-.04);
    if(type==='p')this.sphere(.21,material,group,0,body+.15);
    if(type==='r'){this.cylinder(.28,.25,.19,material,group,body+.06);for(let i=0;i<6;i++){const a=i*TAU/6;this.box(.13,.17,.13,material,group,Math.cos(a)*.23,body+.2,Math.sin(a)*.23);}}
    if(type==='b'){const head=this.sphere(.22,material,group,0,body+.19);head.scale.y=1.5;this.sphere(.065,gold,group,0,body+.54);const slit=this.box(.028,.21,.36,gold,group,0,body+.28,0);slit.rotation.z=-.4;}
    if(type==='q'){this.cylinder(.30,.17,.27,material,group,body+.13);for(let i=0;i<7;i++){const a=i*TAU/7;this.sphere(.067,gold,group,Math.cos(a)*.26,body+.31,Math.sin(a)*.26);}this.sphere(.09,material,group,0,body+.38);}
    if(type==='k'){this.cylinder(.22,.17,.19,material,group,body+.09);this.box(.11,.38,.11,gold,group,0,body+.36,0);this.box(.34,.1,.11,gold,group,0,body+.4,0);}
    if(type==='n'){const shape=new T.Shape();shape.moveTo(-.25,0);shape.lineTo(-.18,.4);shape.lineTo(-.38,.38);shape.lineTo(-.4,.51);shape.lineTo(-.18,.78);shape.lineTo(-.12,.96);shape.lineTo(.02,.84);shape.quadraticCurveTo(.35,.74,.29,.35);shape.lineTo(.25,0);shape.closePath();const geo=this.geom('knight-head',()=>{const g=new T.ExtrudeGeometry(shape,{depth:.28,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.045,bevelThickness:.04});g.translate(0,body-.17,-.14);return g;});this.mesh(geo,material,group);this.sphere(.035,gold,group,-.18,body+.4,.185);this.sphere(.035,gold,group,-.18,body+.4,-.185);}
    return group;
  }
  markStone(group,view,r,c,color){
    const number=view.numbers[r+','+c],last=view.last?.r===r&&view.last.c===c;
    if(number){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
      const ctx=canvas.getContext('2d');
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=color===1?'#fffdf4':'#211e1b';
      ctx.font='bold '+(number>99?43:54)+'px Arial';
      ctx.fillText(String(number),48,51);
      const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
      const label=new T.Sprite(new T.SpriteMaterial({map:texture,toneMapped:false,depthTest:false,depthWrite:false}));
      label.scale.setScalar(.39);label.position.y=.102;label.renderOrder=4;
      label.userData={texture,disposeMaterial:true};group.add(label);
    }
    if(last){
      const geo=number?new T.RingGeometry(.209,.232,48):new T.CircleGeometry(.052,32);
      const mark=this.mesh(geo,new T.MeshBasicMaterial({color:'#df492d',toneMapped:false}),group,0,number?.132:.173,0);
      mark.rotation.x=-Math.PI/2;mark.castShadow=false;mark.userData.disposeMaterial=true;
    }
  }
  drawAccents({view,check}){
    this.clear(this.accents);this.finishAccent=null;
    const line=view?.winning||[];
    const points=check?[check]:line;
    if(!points.length)return;
    const material=color=>new T.MeshBasicMaterial({color,toneMapped:false,transparent:true,depthWrite:false});
    const add=(geo,color,x,y,z)=>{
      const item=this.mesh(geo,material(color),this.accents,x,y,z);
      item.userData.disposeMaterial=true;item.castShadow=false;item.rotation.x=-Math.PI/2;
      return item;
    };
    const positions=points.map(cell=>this.position(...cell));
    const rings=positions.map(({x,z})=>add(check?new T.RingGeometry(.343,.392,48):new T.RingGeometry(.236,.262,48),check?'#b43420':'#d5952c',x,check?.41:.325,z));
    let stroke;
    if(!check){
      const a=positions[0],b=positions.at(-1),dx=b.x-a.x,dz=b.z-a.z;
      stroke=add(new T.PlaneGeometry(Math.hypot(dx,dz),.054).translate(Math.hypot(dx,dz)/2,0,0),'#d79630',a.x,.32,a.z);
      stroke.rotateZ(-Math.atan2(dz,dx));
      stroke.material.depthTest=false;
      stroke.material.opacity=.32;
      stroke.renderOrder=2;
    }
    this.finishAccent=()=>{
      if(stroke){stroke.scale.x=1;stroke.material.opacity=.32;}
      for(const ring of rings){ring.scale.setScalar(1);ring.material.opacity=1;}
    };
    if(!this.motion||!this.active)return;
    this.animate(1020,t=>{
      const progress=T.MathUtils.clamp((t-.16)/.66,0,1);
      if(stroke){
        stroke.scale.x=progress;
        stroke.material.opacity=.32+.58*Math.sin(progress*Math.PI);
        stroke.material.color.set(progress===1?'#d79630':'#ffc24e');
      }
      rings.forEach((ring,i)=>{
        const pulse=check?Math.sin(t*Math.PI*2)**2:Math.max(0,1-Math.abs(t-.18-i*.14)*7);
        ring.material.opacity=check?1-.52*pulse:progress>=i/4?1:0;
        ring.scale.setScalar(1+.09*pulse);
        if(!check)ring.material.color.set('#d5952c').lerp(new T.Color('#ffeb9b'),pulse);
      });
    },this.finishAccent);
  }
  sync(state){if(!state)return;this.lastState=state;this.kind=state.kind;this.n=state.kind==='tiaoqi'?17:state.kind==='xiangqi'?10:state.kind==='jungle'?9:state.kind==='connect4'?6:state.kind==='go'?9:state.kind==='gomoku'?15:state.kind==='tictactoe'?3:8;this.columns=state.kind==='xiangqi'?9:state.kind==='jungle'||state.kind==='connect4'?7:this.n;this.theme=state.theme;const layout=`${state.kind}:${state.theme}`;if(this.layoutKey!==layout){this.layoutKey=layout;this.frameBoard();this.buildSurface();this.positionKey='';}
    const positionKey=JSON.stringify([state.board,state.view?.numbers,state.view?.last?.r,state.view?.last?.c]);if(this.positionKey!==positionKey){this.tweens=[];this.clear(this.pieces);this.clear(this.particles);this.root.position.set(0,0,0);this.root.rotation.set(0,0,0);this.meshes.clear();this.selectedKey=null;state.board.forEach((row,r)=>row.forEach((value,c)=>{if(!value)return;const group=this.makePiece(value.type||'',value.color||value);const p=this.position(r,c);group.position.set(p.x,.25,p.z);if(value.type==='n'&&value.color==='b')group.rotation.y=Math.PI;group.traverse(mesh=>{if(mesh.isMesh)mesh.userData.cell={r,c};});if(state.view)this.markStone(group,state.view,r,c,value);
      this.pieces.add(group);this.meshes.set(r+','+c,group);}));this.positionKey=positionKey;
      this.drawAccents(state);
    }
    this.clear(this.marks);
    for(const mark of state.marks||[]){
      const advice=mark.type==='suggestion'||mark.type==='origin';
      if(state.view&&!advice)continue;
      const p=this.position(mark.r,mark.c),spacing=this.spacing;
      const color=advice?(mark.type==='origin'?'#276658':'#b24027'):
        mark.type==='selected'?'#edc777':mark.type==='legal'?'#c9824d':'#c6ad69';
      const outer=this.kind==='xiangqi'?(advice?.5:.47):.39;
      const inner=advice?outer-.075:this.kind==='xiangqi'?.4:.3;
      const ring=this.mesh(new T.RingGeometry(spacing*inner,spacing*outer,40),new T.MeshBasicMaterial({
        color,transparent:true,opacity:mark.type==='last'?.55:.95,side:T.DoubleSide,depthWrite:false
      }),this.marks,p.x,advice?.27:.255,p.z);
      ring.rotation.x=-Math.PI/2;
      ring.userData.disposeMaterial=true;
      ring.castShadow=false;
    }
    const selected=this.kind==='xiangqi'&&state.marks.find(mark=>mark.type==='selected');
    const key=selected?selected.r+','+selected.c:null;
    if(this.selectedKey!==key){
      for(const id of [this.selectedKey,key]){
        const piece=this.meshes.get(id);
        if(!piece||this.dragging===id)continue;
        const from=piece.position.y,to=id===key?.35:.25;
        this.tweens=this.tweens.filter(t=>t.piece!==piece);
        const pos=this.position(...id.split(',').map(Number));
        piece.position.set(pos.x,from,pos.z);
        if(this.motion&&this.active)this.animate(130,t=>piece.position.y=from+(to-from)*ease(t),null,piece);
        else piece.position.y=to;
      }
      this.selectedKey=key;
    }
    this.requestFrame();
  }
  aim(event){
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    this.raycaster.setFromCamera(this.pointer,this.camera);
  }
  pick(event){
    this.aim(event);
    if(Math.abs(this.pointer.x)>1||Math.abs(this.pointer.y)>1)return null;
    const moving=this.meshes.get(this.dragging);
    const objects=this.kind==='gomoku'?this.hitPlanes||[]:this.pieces.children.filter(piece=>piece!==moving).concat(this.hitPlanes||[]);
    return this.raycaster.intersectObjects(objects,true)[0]?.object.userData.cell??null;
  }
  showPreview(cell,player){
    const style=cell?this.kind+':'+player:'';
    if(style!==this.previewStyle){
      this.clear(this.preview);
      this.previewStyle=style;
      if(cell&&this.kind==='gomoku'){
        const stone=this.makePiece('',player);
        stone.children[1].visible=false;
        const mesh=stone.children[0];
        mesh.material=mesh.material.clone();
        mesh.material.transparent=true;
        mesh.material.depthWrite=false;
        mesh.material.opacity=.54;
        mesh.userData.disposeMaterial=true;
        mesh.castShadow=false;
        this.preview.add(stone);
        const ink=new T.MeshBasicMaterial({color:'#a7452e',depthWrite:false});
        for(let i=0;i<4;i++){
          const tick=this.box(.11,.012,.026,ink,this.preview,.26*Math.cos(i*Math.PI/2),.022,.26*Math.sin(i*Math.PI/2));
          tick.rotation.y=i*Math.PI/2;
          tick.castShadow=false;
          tick.userData.disposeMaterial=i===0;
        }
      }else if(cell){
        const ring=this.mesh(new T.RingGeometry(.337,.404,48),new T.MeshBasicMaterial({color:'#a34021',side:T.DoubleSide}),this.preview,0,.026,0);
        ring.rotation.x=-Math.PI/2;
        ring.castShadow=false;
        ring.userData.disposeMaterial=true;
      }
    }
    if(cell){
      const {x,z}=this.position(cell.r,cell.c);
      this.preview.position.set(x,.25,z);
    }
    this.requestFrame();
  }
  dragPiece(key,event){
    const piece=this.meshes.get(key);
    if(this.dragging!==key){
      this.dragging=key;
      this.tweens=this.tweens.filter(t=>t.piece!==piece);
    }
    this.aim(event);
    const hit=this.raycaster.ray.intersectPlane(this.dragPlane,new T.Vector3());
    if(hit)piece.position.set(hit.x,.49,hit.z);
    this.requestFrame();
    return {x:piece.position.x,z:piece.position.z};
  }
  endDrag(returning){
    const key=this.dragging,piece=this.meshes.get(key);
    this.dragging=null;
    if(!piece||!returning)return;
    const origin=this.position(...key.split(',').map(Number));
    const from=piece.position.clone(),to=new T.Vector3(origin.x,key===this.selectedKey?.35:.25,origin.z);
    if(this.motion&&this.active)this.animate(175,t=>piece.position.lerpVectors(from,to,ease(t)),null,piece);
    else piece.position.copy(to);
    this.requestFrame();
  }
  animate(duration,update,done,piece){
    if(!this.active||document.hidden)return;
    update(0);
    this.tweens.push({start:performance.now(),duration,update,done,piece});
    this.requestFrame();
  }
  requestFrame(){
    if(this.raf||this.inFrame||!this.active||document.hidden)return;
    this.raf=requestAnimationFrame(now=>{
      this.raf=0;
      if(!this.active||document.hidden)return;
      this.inFrame=true;
      if(this.cameraMoving)this.updateCamera();
      const running=this.tweens;
      this.tweens=[];
      for(const tween of running){
        const t=T.MathUtils.clamp((now-tween.start)/tween.duration,0,1);
        tween.update(t);
        if(t<1)this.tweens.push(tween);else tween.done?.();
      }
      this.draw();
      this.inFrame=false;
      if(this.tweens.length||this.cameraMoving)this.requestFrame();
    });
  }
  move(event,reduced=false){
    if(reduced||!this.active)return;
    if(event.pieceType){
      const piece=this.meshes.get(event.r+','+event.c);
      if(!piece)return;
      const {duration,lift}=xiangqiMotion(event);
      const start=event.drag||this.position(event.fromCell.r,event.fromCell.c);
      const end=this.position(event.r,event.c),height=lift*this.spacing;
      this.animate(duration,t=>{
        const u=1-(1-t)**2;
        const rise=event.drag?.24*(1-u):height*Math.sin(Math.PI*u);
        piece.position.set(start.x+(end.x-start.x)*u,.25+rise,start.z+(end.z-start.z)*u);
      },null,piece);
      return;
    }
    const key=event.r+','+event.c,p=this.position(event.r,event.c),piece=this.meshes.get(key);if(piece){const target=piece.position.clone(),start=event.from?squareRC(event.from):event.fromCell?[event.fromCell.r,event.fromCell.c]:null,origin=start?this.position(...start):p;this.animate(430,t=>{const progress=ease(t);piece.position.set(origin.x+(target.x-origin.x)*progress,target.y+Math.sin(Math.PI*t)*(start?.7:.55),origin.z+(target.z-origin.z)*progress);});}
    if(event.capture||event.flips){this.burst(event.r,event.c,event.capture?36:14);this.shake(event.capture?1:.4);}
    for(const [index,cell] of (event.flipped||[]).entries()){const stone=this.meshes.get(cell.r+','+cell.c);if(stone)this.animate(480+index*30,t=>{stone.rotation.x=Math.PI*2*ease(t);stone.position.y=.25+Math.sin(Math.PI*t)*.4;});}
    if(event.castle){const r=event.r,fromC=event.c===6?7:0,toC=event.c===6?5:3,rook=this.meshes.get(r+','+toC);if(rook){const start=this.position(r,fromC),end=this.position(r,toC);this.animate(430,t=>{rook.position.x=start.x+(end.x-start.x)*ease(t);rook.position.y=.25+Math.sin(Math.PI*t)*.25;});}}
  }
  shake(strength=1){this.animate(420,t=>{const decay=(1-t)**2;this.root.position.x=Math.sin(t*75)*.1*decay*strength;this.root.position.y=Math.sin(t*48)*.045*decay*strength;this.root.rotation.z=Math.sin(t*60)*.012*decay*strength;},()=>{this.root.position.set(0,0,0);this.root.rotation.set(0,0,0);});}
  burst(r,c,count=32){const p=this.position(r,c);for(let i=0;i<count;i++){const angle=i/count*TAU,velocity=.7+Math.random()*1.3;const particle=this.mesh(this.geom('spark',()=>new T.OctahedronGeometry(.065)),this.material(i%3?'#d0a65d':'#eee6c2',.6,.3),this.particles,p.x,.45,p.z);this.animate(650+Math.random()*300,t=>{particle.position.set(p.x+Math.cos(angle)*velocity*t,.4+Math.sin(Math.PI*t)*(.7+velocity)-t*.3,p.z+Math.sin(angle)*velocity*t);particle.rotation.set(t*10,t*12,t*5);particle.scale.setScalar((1-t)*1.3);},()=>particle.removeFromParent());}}
  celebrate(){let i=0;for(const piece of this.meshes.values()){const delay=(i++%8)*35;this.animate(1200+delay,t=>{const phase=Math.max(0,(t*(1200+delay)-delay)/1200);piece.position.y=.25+Math.sin(phase*Math.PI*3)**2*(1-phase)*.5;},()=>{piece.position.y=.25;});}this.kind==='tiaoqi'?this.burst(8,8,45):this.burst(3,3,45);}
  resetEffects(){this.tweens=[];this.finishAccent?.();this.clear(this.particles);this.root.position.set(0,0,0);this.root.rotation.set(0,0,0);for(const [key,piece] of this.meshes){const [r,c]=key.split(',').map(Number),position=this.position(r,c);piece.position.set(position.x,key===this.selectedKey?.35:.25,position.z);if(this.kind==='reversi')piece.rotation.x=0;}this.draw();}
}
