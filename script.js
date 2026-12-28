const hz=m=>440*2**((m-69)/12);
const smooth=(param,val,ctx)=>param.setTargetAtTime(val,ctx.currentTime,.018);
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
class Engine {
  constructor(tracks){
    this.ctx=new (window.AudioContext||window.webkitAudioContext)();
    const c=this.ctx;this.master=c.createGain();this.master.gain.value=.65;
    this.limiter=c.createDynamicsCompressor();Object.assign(this.limiter.threshold,{value:-8});this.limiter.ratio.value=8;this.master.connect(this.limiter).connect(c.destination);
    this.channels=new Map();this.active=new Set();
    this.noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const n=this.noise.getChannelData(0);for(let i=0;i<n.length;i++)n[i]=Math.random()*2-1;
    this.impulse=c.createBuffer(2,c.sampleRate*1.7,c.sampleRate);for(let ch=0;ch<2;ch++){const d=this.impulse.getChannelData(ch);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length)**3;}
    for(const t of tracks)this.createChannel(t);
  }
  createChannel(t){
    const c=this.ctx,input=c.createGain(),filter=c.createBiquadFilter(),shape=c.createWaveShaper(),level=c.createGain(),duck=c.createGain(),pan=c.createStereoPanner(),delay=c.createDelay(2),fb=c.createGain(),delayWet=c.createGain(),verb=c.createConvolver(),verbWet=c.createGain();
    filter.type='lowpass';filter.Q.value=.7;shape.oversample='2x';fb.gain.value=.27;verb.buffer=this.impulse;
    input.connect(filter).connect(shape).connect(level).connect(duck).connect(pan);
    pan.connect(this.master);pan.connect(delay);delay.connect(fb).connect(delay);delay.connect(delayWet).connect(this.master);pan.connect(verb).connect(verbWet).connect(this.master);
    this.channels.set(t.id,{input,filter,shape,level,duck,pan,delay,delayWet,verbWet,drive:null});this.update(t,128,false);
  }
  update(t,bpm,silent=false){
    const n=this.channels.get(t.id),c=this.ctx;
    smooth(n.filter.frequency,t.cutoff,c);smooth(n.level.gain,silent?0:t.level,c);smooth(n.pan.pan,t.pan,c);
    smooth(n.delay.delayTime,60/bpm*.75,c);smooth(n.delayWet.gain,t.delay,c);smooth(n.verbWet.gain,t.reverb,c);
    if(n.drive!==t.drive){const curve=new Float32Array(2048),k=t.drive*12;for(let i=0;i<curve.length;i++){const x=i/(curve.length-1)*2-1;curve[i]=Math.tanh(x*(1+k))/Math.tanh(1+k);}n.shape.curve=curve;n.drive=t.drive;}
  }
  output(t){return this.channels.get(t.id).input;}
  setMaster(v){smooth(this.master.gain,v,this.ctx);}
  start(node,time,end){this.active.add(node);node.onended=()=>{this.active.delete(node);node.disconnect();};node.start(time);node.stop(end);}
  osc(type,f,time,dur,volume,out,attack=.006,endF=null){
    const c=this.ctx,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(Math.max(10,f),time);if(endF)o.frequency.exponentialRampToValueAtTime(Math.max(10,endF),time+dur*.85);
    g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),time+Math.min(attack,dur*.35));g.gain.exponentialRampToValueAtTime(.0001,time+dur);
    o.connect(g).connect(out);this.start(o,time,time+dur+.01);
  }
  noiseVoice(time,dur,volume,out,type,f,q=1){
    const c=this.ctx,s=c.createBufferSource(),b=c.createBiquadFilter(),g=c.createGain();s.buffer=this.noise;b.type=type;b.frequency.value=f;b.Q.value=q;
    g.gain.setValueAtTime(Math.max(.0002,volume),time);g.gain.exponentialRampToValueAtTime(.0001,time+dur);s.connect(b).connect(g).connect(out);this.start(s,time,time+dur+.01);
  }
  call(kind,time,midi,t,velocity){
    const c=this.ctx,out=this.output(t),m=t.morph,natural=1-m;
    const base=kind==='wheek'?930:kind==='chirp'?1550:148, tuned=hz(midi)*(kind==='purr'?.5:1);
    const f=clamp(base*natural+tuned*m,75,2800)*2**(t.pitch*natural/12);
    const count=kind==='wheek'?2:kind==='chirp'?3:1;
    for(let i=0;i<count;i++){
      const start=time+i*(kind==="chirp"?.065:.125),dur=(kind==='purr'?.52:kind==='wheek'?.17:.072)*(0.65+t.decay*.95);
      const carrier=c.createOscillator(),vibrato=c.createOscillator(),mod=c.createGain(),env=c.createGain(),formant=c.createBiquadFilter();
      carrier.type='sawtooth';const peak=f*(1.12+i*.055);carrier.frequency.setValueAtTime(f*.66,start);carrier.frequency.exponentialRampToValueAtTime(peak,start+dur*.30);carrier.frequency.setValueAtTime(peak*.97,start+dur*.53);carrier.frequency.exponentialRampToValueAtTime(f*.73,start+dur);
      vibrato.frequency.value=kind==='purr'?29:kind==='chirp'?57:23;mod.gain.value=f*(.035+natural*.075);vibrato.connect(mod).connect(carrier.frequency);
      formant.type='bandpass';formant.frequency.value=kind==='purr'?420:clamp(f*2.7,1100,4800);formant.Q.value=kind==='purr'?1.5:2.1;
      env.gain.setValueAtTime(.0001,start);env.gain.exponentialRampToValueAtTime((kind==='purr'?.15:.19)*velocity,start+dur*.13);env.gain.exponentialRampToValueAtTime(.0001,start+dur);
      carrier.connect(formant).connect(env).connect(out);this.start(carrier,start,start+dur+.01);this.start(vibrato,start,start+dur+.01);
      this.osc('sine',f*.85,start,dur,.065*velocity,out,.012,f*.7);
      this.noiseVoice(start,dur*.85,.025*velocity,out,'bandpass',kind==='purr'?550:2400,2);
    }
  }
  trigger(t,event,time,bpm,energy){
    const v=event.velocity,out=this.output(t),f=hz(event.midi),d=t.decay;
    if(t.id==='kick'){
      this.osc('sine',150,time,.30+d*.12,.72*v,out,.003,43);this.noiseVoice(time,.025,.085*v,out,'highpass',2100);
      for(const id of ['bass','stab','wheek','chirp','purr']){const p=this.channels.get(id).duck.gain;p.cancelScheduledValues(time);p.setValueAtTime(.42,time);p.linearRampToValueAtTime(1,time+60/bpm*.55);}
    }else if(t.id==='clap'){
      for(let i=0;i<3;i++)this.noiseVoice(time+i*.009,.055,.12*v,out,'bandpass',1700,1.1);this.noiseVoice(time+.024,.15+d*.12,.17*v,out,'highpass',1100);
    }else if(t.id==='hat'){
      this.noiseVoice(time,.035+d*.13,.20*v,out,'highpass',6800,.8);
    }else if(t.id==='bass'){
      this.osc(t.wave,f,time,.08+d*.27,.26*v,out,.006);this.osc('sine',f*.5,time,.10+d*.23,.21*v,out,.008);this.osc('sawtooth',f*1.005,time,.06+d*.18,.075*v,out,.004);
    }else if(t.id==='stab'){
      for(const ratio of [1,2**(3/12),2**(7/12),2])this.osc(t.wave,f*ratio,time,.12+d*.44,.068*v,out,.008);
    }else this.call(t.id,time,event.midi,t,v);
  }
  stop(){for(const node of this.active){try{node.stop();}catch{}}this.active.clear();this.master.gain.cancelScheduledValues(this.ctx.currentTime);this.master.gain.setValueAtTime(0,this.ctx.currentTime);for(const n of this.channels.values()){n.duck.gain.cancelScheduledValues(this.ctx.currentTime);n.duck.gain.setValueAtTime(1,this.ctx.currentTime);}}
}
const $=id=>document.getElementById(id)
const labels=[['Бочка','Хлопок','Хэты','Бас','Лид','Плак','Пэд'],['Писк','Щебет','Урчание','Стучание'],['Эхо','Реверб','Фильтр','Драйв','Хорус','Пульс','Дробь']]
const palette=['#ff879d','#c885ff','#89b2ff','#ffdb76','#7cffdf','#ffa87d']
const pins=[],historyStack=[]
const initial=()=>[[27,43],[43,72],[33,69],[21,92]]
let links=initial(),picked=null,drag=null,engine=null,timer,stepNo,nextTime,run=0
const hint='Соедини точки разных панелей. Правее — сильнее. Повтори соединение, чтобы снять провод.'
const say=t=>$('info').textContent=t
labels.forEach((rows,c)=>{
 const panel=document.createElement('section')
 panel.innerHTML='<h2>'+['Синтезатор','Морские свинки','Эффекты'][c]+'</h2>'
 rows.forEach((name,r)=>{
 const row=document.createElement('article');row.innerHTML='<span>'+name+'</span>'
 for(let k=0;k<6;k++){
 const el=document.createElement('button'),id=pins.length,title=name+' · '+(k+1)+'/6'
 pins.push({el,id,c,r,k,title});el.dataset.id=id;el.title=title;el.setAttribute('aria-label',title)
 el.onclick=ev=>{if(!ev.detail)choose(id)}
 el.onpointerdown=ev=>{if(ev.button!==0||drag)return;ev.preventDefault();drag={id,x:ev.clientX,y:ev.clientY};el.setPointerCapture(ev.pointerId)}
 row.append(el)
 }
 panel.append(row)
 });document.querySelector('main').append(panel)
})
function choose(i){
 if(picked===null||pins[picked].c===pins[i].c){picked=picked===i?null:i;say(picked===null?hint:pins[i].title+' — выбери другую панель');draw();return}
 const [a,b]=[picked,i].sort((a,b)=>a-b);picked=null
 historyStack.push(links.slice())
 const found=links.some(([x,y])=>x===a&&y===b)
 links=links.filter(([x,y])=>!(pins[x].c===pins[a].c&&pins[x].r===pins[a].r&&pins[y].c===pins[b].c&&pins[y].r===pins[b].r))
 if(!found)links.push([a,b])
 say((found?'Снято · ':'')+pins[a].title+' → '+pins[b].title);update()
}
window.onpointermove=ev=>{if(drag){drag.to=[ev.clientX,ev.clientY];draw()}}
window.onpointerup=ev=>{if(!drag)return;const from=drag.id;drag=null;const dst=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-id]');if(dst){const i=+dst.dataset.id;if(i!==from)picked=from;choose(i)}else draw()}
window.onpointercancel=()=>{drag=null;draw()}
$('undo').onclick=()=>{if(historyStack.length)links=historyStack.pop();picked=null;update();say(hint)}
$('reset').onclick=()=>{historyStack.push(links.slice());links=initial();picked=null;$('tempo').value=130;$('beat').selectedIndex=0;update();say(hint)}
function ctxFor(id){const c=$(id);c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio;c.style.width=innerWidth+'px';c.style.height=innerHeight+'px';const g=c.getContext('2d');g.scale(devicePixelRatio,devicePixelRatio);return g}
let pen
function resize(){
 pen=ctxFor('wires');const g=ctxFor('sky')
 for(let i=1;i<=53;i++){
 const x=(i*.618%1)*innerWidth,y=(i*i*.1329%1)*innerHeight,r=(i%5+1)*innerWidth*.012
 const f=g.createRadialGradient(x,y,0,x,y,r);f.addColorStop(0,'#fff');f.addColorStop(.21,'#ffdfff');f.addColorStop(.36,'#dc83ff89');f.addColorStop(1,'#755aff00');g.fillStyle=f;g.fillRect(x-r,y-r,2*r,2*r)
 }draw()
}
function center(i){const a=pins[i].el.getBoundingClientRect();return [a.left+a.width/2,a.top+a.height/2]}
function wire([x,y],[u,v],a,b){
 const g=pen,h=Math.min(innerHeight-12,Math.max(y,v)+innerHeight*.19)
 const f=g.createLinearGradient(x,y,u,v);f.addColorStop(0,a);f.addColorStop(1,b)
 g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x,h,u,h,u,v);g.lineWidth=Math.max(3,innerWidth*.005);g.lineCap='round';g.strokeStyle=f;g.shadowColor='#210d2d88';g.shadowBlur=6;g.stroke()
}
function draw(){
 if(!pen)return;pen.clearRect(0,0,innerWidth,innerHeight)
 pins.forEach(p=>{p.el.style.removeProperty('--lit');p.el.classList.toggle('pick',picked===p.id)})
 links.forEach(([a,b],i)=>{const color=palette[i%6],end=palette[(i+1)%6];pins[a].el.style.setProperty('--lit',color);pins[b].el.style.setProperty('--lit',end);wire(center(a),center(b),color,end)})
 if(drag?.to)wire(center(drag.id),drag.to,'#fff','#ff8ebc')
}
window.onresize=resize;resize();say(hint)
const tracks=['kick','clap','hat','bass','lead','pluck','pad','wheek','chirp','purr','teeth'].map((id,i)=>({id,level:[.88,.59,.56,.81,.62,.48,.46,.54,.42,.64,.6][i],pan:[0,0,.2,0,0,-.28,.19,.3,-.4,.15,-.15][i],decay:.33,morph:.12,pitch:0,drive:0,delay:0,reverb:0,cutoff:15000}))
const bpm=()=>Math.min(165,Math.max(90,+$('tempo').value||130))
function update(){
 draw()
 tracks.forEach((t,i)=>{
 const fx=Array(7).fill(0);t.calls=[]
 for(const [a,b] of links){
 const x=pins[a],y=pins[b]
 if(x.r+x.c*7!==i)continue
 if(y.c===1)t.calls.push([7+y.r,(x.k+1)/6,(y.k+1)/6])
 else fx[y.r]=(x.k+1)*(y.k+1)/36
 }
 t.delay=(i===4?.11:0)+fx[0]*.85;t.reverb=(i===6?.33:i===4?.16:.025)+fx[1]*1.3
 t.cutoff=[15000,14000,18000,930,5300,6100,2200,11500,11000,3500,10000][i]*.035**fx[2]
 t.drive=fx[3]*.9;t.pump=fx[5];t.repeat=fx[6]
 if(engine){engine.update(t,bpm());smooth(engine.channels.get(t.id).chorus.gain,fx[4]*.95,engine.ctx)}
 })
}
$('tempo').onchange=()=>{$('tempo').value=bpm();update()}
function playStep(n,time){
 const e=engine,c=e.ctx,s=n%16,b=Math.floor(n/16)%8,d=15/bpm(),mode=$('beat').selectedIndex
 const root=[40,36,43,38,40,36,45,38][b],f=hz(root)
 const hit=[[0,4,8,12],[0,3,7,10,14],[0,10]][mode].includes(s)
 const j=[0,2,5,7,10,11,14].indexOf(s),melody=[[7,12,10,3,5,7,2],[3,7,14,12,10,5,7],[12,7,5,2,3,10,7],[5,2,7,10,3,2,0]][b%4]
 const notes=[hit,mode===2?s===8:s===4||s===12,s%4===2||s%4===3&&mode!==2,[2,6,9,10,14].includes(s),j>=0,[3,6,9,13,15].includes(s),s===0]
 const duck=(t,amt)=>{const p=e.channels.get(t.id).duck.gain;p.cancelScheduledValues(time);p.setValueAtTime(1-amt,time);p.linearRampToValueAtTime(1,time+d*2.35)}
 tracks.forEach((t,i)=>{if(hit&&i>=3)duck(t,.38+.6*t.pump);else if(t.pump&&s%4===0)duck(t,.94*t.pump)})
 function animal(i,when,v,m){
 const t=tracks[i],out=e.output(t)
 if(i===10){for(let k=0;k<5;k++)e.noiseVoice(when+k*.032,.028,.37*v,out,'bandpass',3400,4)}
 else e.call(t.id,when,m,t,v)
 }
 notes.forEach((active,i)=>{
 if(!active)return
 const t=tracks[i],out=e.output(t),m=64+(melody[j]||0),h=hz(m),vel=s%4===3?.65:1
 const voice=(w,q,len,g,attack=.005,dest=out)=>e.osc(w,q,time,len,g*vel,dest,attack)
 if(i===0){
 const o=c.createOscillator(),a=c.createGain();o.frequency.setValueAtTime(168,time);o.frequency.exponentialRampToValueAtTime(55,time+.036);o.frequency.exponentialRampToValueAtTime(47,time+.29);a.gain.setValueAtTime(.001,time);a.gain.linearRampToValueAtTime(.82,time+.003);a.gain.exponentialRampToValueAtTime(.26,time+.135);a.gain.exponentialRampToValueAtTime(.0001,time+.37);o.connect(a).connect(out);e.start(o,time,time+.38);e.noiseVoice(time,.032,.13,out,'highpass',2100)
 }else if(i<3)e.trigger(t,{velocity:vel,midi:m},time,bpm(),1)
 else if(i===3){voice('sine',f,.39,.45);voice('sawtooth',f*2.003,.26,.18)}
 else if(i===4){
 for(const sign of [-1,1]){const p=c.createStereoPanner();p.pan.value=sign*.63;p.connect(out);voice('sawtooth',h*(1+sign*.004),.53,.092,.008,p)}
 voice('triangle',h,.64,.13);voice('sine',h*2,.19,.058)
 }else if(i===5){const q=f*[8,12,16,12,9][[3,6,9,13,15].indexOf(s)];voice('sine',q,.37,.19);voice('sine',q*3.012,.09,.095)}
 else for(const z of [0,[0,4,6].includes(b)?3:4,7,14])for(const det of [.995,1.005])voice('sawtooth',f*4*2**(z/12)*det,d*23,.048,.22)
 for(const [a,density,amount] of t.calls){
 if(((n*17+i*7+b*11)%31)/31<density){
 animal(a,time,amount*1.65,m);if(tracks[a].repeat)animal(a,time+d*.75,amount*tracks[a].repeat,m)
 }}
 if(t.repeat){for(let k=1;k<=2;k++){const when=time+d*k/3;if(i<3)e.trigger(t,{velocity:t.repeat*.55,midi:m},when,bpm(),1);else e.osc('triangle',i===3?f:i===4?h:f*8,when,d*.7,.19*t.repeat,out)}}
 })
 for(let i=7;i<11;i++)if(!tracks.slice(0,7).some(t=>t.calls.some(a=>a[0]===i))&&links.some(([a])=>pins[a].c===1&&pins[a].r===i-7)&&s===[6,11,0,14][i-7]){animal(i,time,1,76);if(tracks[i].repeat)animal(i,time+d,.7,76)}
}
function pump(){const now=engine.ctx.currentTime;if(nextTime<now-.2)nextTime=now+.04;while(nextTime<now+.09){playStep(stepNo++,nextTime);nextTime+=15/bpm()}}
function stop(){run++;clearInterval(timer);if(engine){engine.stop();engine.ctx.close();engine=null}$('play').textContent='▶ Играть'}
async function toggle(){
 if(engine)return stop()
 try{
 const token=++run;engine=new Engine(tracks);const c=engine.ctx
 for(const n of engine.channels.values()){
 const delay=c.createDelay(),lfo=c.createOscillator(),depth=c.createGain();n.chorus=c.createGain();n.chorus.gain.value=0;delay.delayTime.value=.019;lfo.frequency.value=.68;depth.gain.value=.005;lfo.connect(depth).connect(delay.delayTime);lfo.start();n.pan.connect(delay).connect(n.chorus).connect(engine.master)
 }
 await c.resume();if(token!==run)return;update();stepNo=0;nextTime=c.currentTime+.06;pump();timer=setInterval(pump,25);$('play').textContent='■ Стоп'
 }catch(err){stop();say(err.message)}
}
$('play').onclick=toggle
window.onkeydown=ev=>{if(ev.key==='Escape'){picked=null;drag=null;draw();say(hint)}if(ev.code==='Space'&&ev.target===document.body&&!ev.repeat){ev.preventDefault();toggle()}}
update()
