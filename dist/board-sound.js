// Resonant modes of the contact surface, in Hz, and the length of the decay.
const materials={
  classic:{modes:[390,845,1460],decay:.125},
  jade:{modes:[740,1670,2410],decay:.225},
  porcelain:{modes:[1050,2175,3420],decay:.19},
  ink:{modes:[245,490,815],decay:.105}
};
export function soundProfile(theme,event,column,columns,random=Math.random){
  const base=Object.hasOwn(materials,theme)?materials[theme]:materials.classic;
  const pan=Number.isFinite(column)&&columns>1 ? .35*Math.max(-1,Math.min(1,2*column/(columns-1)-1)) : 0;
  const variation=()=>.97+.06*random();
  const capture=event==='capture',chord=event==='victory';
  const modes=chord?[293.66,369.99,440]:event==='check'?[147,223,410]:base.modes;
  const tone=variation()*(capture ? .76 : 1);
  const duration=(chord ? .52 : event==='check' ? .24 : base.decay*(capture ? .7 : 1))*variation();
  return {pan,duration,frequencies:modes.map(f=>f*tone),
    levels:chord?[.068,.055,.045]:capture?[.18,.068,.028]:[.11,.05,.022]};
}

export class BoardSound {
  constructor(Context=globalThis.AudioContext||globalThis.webkitAudioContext){
    this.Context=Context;
  }
  mute(){
    if(this.context){
      this.output.gain.setTargetAtTime(0,this.context.currentTime,.006);
      const previous=this.context;
      setTimeout(()=>previous.close().catch(()=>{}),45);
      this.output=null;
      this.context=null;
    }
  }
  play(theme,event,column,columns){
    if(!this.Context)return;
    try{
      if(!this.context){
        const ctx=new this.Context();
        const limiter=ctx.createWaveShaper(),output=ctx.createGain();
        limiter.curve=Float32Array.from({length:1025},(_,i)=>.8*Math.tanh((i/512-1)*1.25));
        limiter.connect(output).connect(ctx.destination);
        this.context=ctx;
        this.limiter=limiter;
        this.output=output;
      }
      const ctx=this.context;
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      const {pan,duration,frequencies,levels}=soundProfile(theme,event,column,columns);
      const stereo=ctx.createStereoPanner?.();
      if(stereo){stereo.pan.value=pan;stereo.connect(this.limiter);}
      const start=ctx.currentTime+.004;
      // A short, damped contact transient precedes the resonant tail.
      if(event==='move'||event==='capture'){
        const noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.009),ctx.sampleRate);
        const samples=noise.getChannelData(0);
        let filtered=0;
        for(let i=0;i<samples.length;i++){
          const t=i/samples.length;
          filtered=.63*filtered+.37*(Math.random()*2-1);
          samples[i]=filtered*Math.min(t*25,1)*(1-t)**3*(event==='capture' ? .17 : .10);
        }
        const tap=ctx.createBufferSource();
        tap.buffer=noise;
        tap.connect(stereo||this.limiter);
        tap.start(start);
      }
      frequencies.forEach((hz,i)=>{
        const osc=ctx.createOscillator(),env=ctx.createGain();
        const end=start+duration*(event==='victory'?1:1-i*.18);
        osc.frequency.setValueAtTime(hz,start);
        if(event!=='victory')osc.frequency.exponentialRampToValueAtTime(hz*(event==='check' ? .66 : .95),end);
        env.gain.setValueAtTime(0,start);
        env.gain.linearRampToValueAtTime(levels[i],start+(event==='victory' ? .016 : .0015));
        env.gain.exponentialRampToValueAtTime(.0001,end);
        env.gain.linearRampToValueAtTime(0,end+.004);
        osc.connect(env).connect(stereo||this.limiter);
        osc.start(start);
        osc.stop(end+.006);
      });
    }catch{/* Optional in embedded browsers without Web Audio. */}
  }
}
