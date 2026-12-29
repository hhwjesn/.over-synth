const $=id=>document.getElementById(id)
const labels=[['Бит','Бас','Лид','Хэты','Фон'],['Радио','Лепет','Посадка'],['Эхо','Бездна','Радио','Перегруз','Тюнер','Пульс','Дробь']]
const palette=['#131526','#808bcc','#cbc8e1']
const pins=[]
let depth=0,lastTap=null
const initial=()=>[[0,33],[4,40],[7,25],[9,18],[12,28],[18,37]]
let links=initial(),picked=null,drag=null,timer
labels.forEach((rows,c)=>{
 const panel=document.createElement('section')
 panel.innerHTML='<h2>'+['НЕОПОЗНАННОСТЬ?','СИГНАЛ?','ИСТОЧНИК?'][c]+'</h2><i></i><div class="grid"></div>'
 rows.forEach((name,r)=>{
 const row=document.createElement('article');row.innerHTML='<span>'+name+'</span>'
 if(c<2){const el=row.firstChild;el.tabIndex=0;el.role='button';el.title=c?'Прослушать':'Соло';el.onclick=()=>listen(c,r,el);el.onkeydown=ev=>{if(ev.key==='Enter')el.click()}}
 for(let k=0;k<3;k++){
 const el=document.createElement('button'),id=pins.length,title=c===1?name+' · '+['Исходный','Низкий','Дробный'][k]:name+' · '+(c===0?['I','II','III']:['мягко','средне','сильно'])[k]
 pins.push({el,id,c,r,k,title});el.dataset.id=id;el.title=title;el.setAttribute('aria-label',title)
 el.onclick=ev=>{if(!ev.detail)choose(id)}
 el.onpointerdown=ev=>{if(ev.button!==0||drag)return;ev.preventDefault();drag={pointer:ev.pointerId,id,x:ev.clientX,y:ev.clientY};el.setPointerCapture(ev.pointerId)}
 row.append(el)
 }
 panel.lastChild.append(row)
 });document.querySelector('main').append(panel)
})
function choose(i){
 if(picked===null||pins[picked].c===pins[i].c){picked=picked===i?null:i;draw();return}
 const [a,b]=[picked,i].sort((a,b)=>a-b);picked=null
 if(links.some(([x,y])=>x===a&&y===b)){draw();return}
 solo=-1
 links=links.filter(([x,y])=>!(x===a&&pins[y].c===pins[b].c&&pins[y].r===pins[b].r))
 links.push([a,b])
 update([a,b])
}
function disconnect(index){
 if(index<0)return
 links.splice(index,1);picked=null;solo=-1;lastTap=null;update()
}
function unplugPin(id){
 for(let i=links.length-1;i>=0;i--)if(links[i].includes(id)){disconnect(i);return}
}
window.onpointermove=ev=>{
 if(drag&&drag.pointer===ev.pointerId){
 if(Math.hypot(ev.clientX-drag.x,ev.clientY-drag.y)>6)drag.to=[ev.clientX,ev.clientY]
 if(drag.to)draw()
 }}
window.onpointerup=ev=>{
 if(!drag||drag.pointer!==ev.pointerId)return
 const {id,x,y}=drag;drag=null
 const dst=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-id]')
 if(!dst){
   if(Math.hypot(ev.clientX-x,ev.clientY-y)>12)unplugPin(id)
   picked=null;lastTap=null;draw();return
 }
 const i=+dst.dataset.id,now=performance.now()
 if(i!==id){lastTap=null;picked=id;choose(i);return}
 if(lastTap&&lastTap.id===i&&now-lastTap.time<340){
   lastTap=null;picked=null;unplugPin(i);draw();return
 }
 lastTap={id:i,time:now};choose(i)
}
window.onpointercancel=()=>{drag=null;draw()}
window.ondblclick=ev=>{
 if(ev.target.closest('button,input,header'))return
 for(let j=links.length-1;j>=0;j--){
   const [a,b]=links[j]
   const path=cable(center(a),center(b))
   pen.save();pen.resetTransform();pen.lineWidth=20
   const hit=pen.isPointInStroke(path,ev.clientX,ev.clientY);pen.restore()
   if(hit){disconnect(j);return}
 }
}
function cable([x,y],[u,v]){
 const path=new Path2D()
 const floor=$('frame').getBoundingClientRect().bottom-10*scale
 const drop=Math.min(floor-Math.max(y,v),scale*210+Math.abs(x-u)*.13)
 const h=Math.max(y,v)+drop*1.32
 path.moveTo(x,y);path.bezierCurveTo(x,h,u,h,u,v);return path
}
function ctxFor(id){const c=$(id);c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio;c.style.width=innerWidth+'px';c.style.height=innerHeight+'px';const g=c.getContext('2d');g.scale(devicePixelRatio,devicePixelRatio);return g}
let pen,scale
function resize(){
 scale=Math.min(innerWidth/2048,innerHeight/1096)
 const sy=Math.min(innerHeight/1096,scale*1.19)
 Object.assign($('frame').style,{left:(innerWidth-2048*scale)/2+'px',top:(innerHeight-1096*sy)/2+'px',transform:'scale('+scale+','+sy+')'})
 pen=ctxFor('wires')
 draw()
}
function center(i){const a=pins[i].el.getBoundingClientRect();return [a.left+a.width/2,a.top+a.height/2]}
function wire([x,y],[u,v],a,b){
 const g=pen
 const f=g.createLinearGradient(x,y,u,v);f.addColorStop(0,a);f.addColorStop(1,b)
 g.lineWidth=Math.max(1.6,scale*5.7);g.lineCap='round';g.strokeStyle=f;g.shadowColor='#33386533';g.shadowBlur=scale*2;g.stroke(cable([x,y],[u,v]))
}
function draw(){
 if(!pen)return;pen.clearRect(0,0,innerWidth,innerHeight)
 pins.forEach(p=>{p.el.style.removeProperty('--lit');p.el.classList.toggle('pick',picked===p.id)})
 links.forEach(([a,b],i)=>{const color=palette[pins[a].c],end=palette[pins[b].c];pins[a].el.style.setProperty('--lit',color);pins[b].el.style.setProperty('--lit',end);wire(center(a),center(b),color,end)})
 if(drag?.to){
   const target=document.elementFromPoint(...drag.to)?.closest('[data-id]')
   const start=palette[pins[drag.id].c]
   wire(center(drag.id),drag.to,start,target?palette[pins[target.dataset.id].c]:start)
 }
}
window.onresize=resize;resize();
let ctx,master,impulse,alien,channels=[],solo=-1,playing=false,busy=false,clock,beat=0,noise
$('clear').onclick=()=>{endPreview();links=[];picked=null;solo=-1;update();}
const decode=str=>ctx.decodeAudioData(Uint8Array.from(atob(str),ch=>ch.charCodeAt(0)).buffer)
const set=(p,v)=>p.setTargetAtTime(v,ctx.currentTime,.028)
function gain(value=1){const g=ctx.createGain();g.gain.value=value;return g}
let voiceBus,voiceSpace,musicRoom,alienRoom
const voiceLevel=.65
function setupVoices(){
 voiceBus=gain()
 const low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),soft=ctx.createBiquadFilter()
 low.type='highpass';low.frequency.value=145;low.Q.value=.7
 high.type='lowpass';high.frequency.value=4800;high.Q.value=.65
 soft.type='peaking';soft.frequency.value=2750;soft.Q.value=.86;soft.gain.value=-3
 const comp=ctx.createDynamicsCompressor()
 comp.threshold.value=-21;comp.knee.value=9;comp.ratio.value=3
 comp.attack.value=.008;comp.release.value=.18
 voiceSpace=gain(.84)
 const voiceOut=gain(voiceLevel)
 voiceBus.connect(low).connect(high).connect(soft).connect(comp).connect(voiceSpace).connect(voiceOut).connect(master)
 const tail=ctx.createConvolver();tail.buffer=impulse
 voiceOut.connect(tail).connect(gain(.18)).connect(master)
}
function duckVoice(time){
 const level=voiceSpace.gain
 level.cancelScheduledValues(time)
 level.setTargetAtTime(.48,time,.007)
 level.setTargetAtTime(.84,time+.055,.065)
}
function channel(i){
 const bus=i>=5?voiceBus:master
 const input=gain(),tone=ctx.createBiquadFilter(),shape=ctx.createWaveShaper(),gate=gain(),pan=ctx.createStereoPanner(),volume=gain(),echo=ctx.createDelay(2),fb=gain(.44),wet=gain(0),room=gain(0)
 echo.delayTime.value=45/130
 const clean=gain(),dirty=gain(0)
 shape.curve=Float32Array.from({length:2049},(_,i)=>Math.tanh((i/1024-1)*3.2)*.52)
 input.connect(tone).connect(clean).connect(gate)
 tone.connect(shape).connect(dirty).connect(gate)
 gate.connect(pan)
 pan.connect(volume).connect(bus);pan.connect(echo);echo.connect(fb).connect(echo);echo.connect(wet).connect(bus)
 pan.connect(room).connect(i>=5?alienRoom:musicRoom)
 const tuned=gain(0),carrier=ctx.createOscillator(),mod=gain(0),rect=ctx.createWaveShaper(),env=ctx.createBiquadFilter()
 rect.curve=new Float32Array([1,0,1]);env.frequency.value=35;carrier.type='triangle';carrier.frequency.value=110
 input.connect(rect).connect(env).connect(mod.gain);carrier.connect(mod).connect(tuned).connect(gate);carrier.start()
 return {input,tone,clean,dirty,shape,gate,pan,volume,echo,wet,room,tuned,carrier,fx:[],i}
}
async function init(){
 if(!ctx){
 ctx=new AudioContext({latencyHint:"balanced"});master=gain(.72)
 const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-9;limiter.ratio.value=12;limiter.attack.value=.002;const ceiling=ctx.createWaveShaper()
 ceiling.curve=Float32Array.from({length:4097},(_,i)=>{
 const x=i/2048-1
 return Math.abs(x)<.68?x:Math.sign(x)*(.68+.2*Math.tanh((Math.abs(x)-.68)/.2))
 })
 master.connect(limiter).connect(ceiling).connect(ctx.destination)
 impulse=ctx.createBuffer(2,Math.floor(ctx.sampleRate*2.7),ctx.sampleRate)
 for(let i=0;i<2;i++){const y=impulse.getChannelData(i);for(let n=0;n<y.length;n++)y[n]=(Math.random()*2-1)*(1-n/y.length)**3}
 noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const data=noise.getChannelData(0);for(let n=0;n<data.length;n++)data[n]=Math.random()*2-1
 setupVoices()
 musicRoom=ctx.createConvolver();musicRoom.buffer=impulse;musicRoom.connect(master)
 alienRoom=ctx.createConvolver();alienRoom.buffer=impulse;alienRoom.connect(voiceBus)
 channels=Array.from({length:14},(_,i)=>channel(i));update()
 }
 await ctx.resume()
 if(!alien){
 if(!loading)loading=Promise.all(files.map(async (name,i)=>{
 if(window.embeddedSounds)return decode(window.embeddedSounds[i])
 const response=await fetch('sounds/'+name+'.mp3')
 if(!response.ok)throw Error('Ошибка загрузки '+name)
 return ctx.decodeAudioData(await response.arrayBuffer())
 })).catch(err=>{loading=null;throw err})
 alien=await loading
 }
}
function update(pair){
 document.querySelectorAll('section:first-child article span').forEach((el,i)=>el.classList.toggle('active',solo===i))
 draw();if(!ctx)return
 channels.forEach(ch=>{ch.fx=Array(7).fill(0);ch.routes=[];ch.patterns=new Set();ch.active=false})
 for(const [a,b] of links){
 const x=pins[a],y=pins[b],ch=channels[x.c===1?a-10:x.r],k=[.32,.68,1][y.k]
 ch.active=true;ch.patterns.add(x.k);if(y.c===1)channels[b-10].active=true
 if(y.c===2)ch.fx[y.r]=Math.max(ch.fx[y.r],k)
 else ch.routes.push({r:b-15,strength:.83,pattern:x.k})
 }
 for(const ch of channels){
 const [echo,room,radio,drive,tune]=ch.fx
 set(ch.wet.gain,echo*1.15);set(ch.tuned.gain,tune*1.6)
 set(ch.clean.gain,1-drive);set(ch.dirty.gain,drive)
 ch.tone.type=radio?'bandpass':'lowpass';ch.tone.Q.value=radio?4:.7
 }
 spatial()
 if(pair&&playing){
 const [x,y]=pair.map(i=>pins[i])
 if(y.c===1)call(pair[1]-15,ctx.currentTime+.015,1)
 if(x.c===1)call(pair[0]-15,ctx.currentTime+.015,1)
 }
}
function space(){$('amount').textContent=depth+'%';if(ctx)spatial()}
function spatial(){
 const z=depth/100
 for(const ch of channels){
 const {i,fx}=ch,phase=ctx.currentTime*(.53+i*.085)+i*2.37,far=z*(.5+.5*Math.cos(phase)),audible=ch.active&&(solo<0||solo===i)
 set(ch.pan.pan,Math.sin(phase)*z*(i===0?.19:.97))
 set(ch.volume.gain,audible?(1-far*.74)*(1-.55*fx[1])*(1-.33*fx[4])*(ch.routes.length?.79:1):0)
 set(ch.room.gain,audible?fx[1]*1.65+far*.95:0)
 set(ch.wet.gain,audible?fx[0]*1.15:0)
 set(ch.tone.frequency,fx[2]?[115,180,960,4700,730,690,540,1120,1900,1360,2450,1200,820,1700][i]*(1.55-fx[2]):19000*Math.pow(.045,far))
 }
}
window.addEventListener('wheel',ev=>{
 if(ev.ctrlKey||!ev.deltaY)return
 ev.preventDefault()
 const delta=ev.deltaY*(ev.deltaMode===1?32:ev.deltaMode===2?120:1)
 depth=Math.min(100,Math.max(0,depth-Math.sign(delta)*Math.min(12,Math.ceil(Math.abs(delta)*.1))))
 space()
},{passive:false})
let calls=new Set()
const files=["alien-radio-frequency", "alien-sound4", "sound-effects-library-ufo-alien-ship-landing"]
let loading,preview
const levels=[.155,.47,.30]
const slices=[[0,2,4,6],[.8,2.4,4.5,6],[0,.6,1.25,1.85]]
const positions=Array(9).fill(0)
function call(id,t,k){
 if(!alien)return
 const r=Math.floor(id/3),variant=id%3,ch=channels[5+id]
 if(t-ch.lastVoice<.095)return
 ch.lastVoice=t
 const offset=slices[r][positions[id]++%4]
 const rate=[1,.667,1.5][variant]*(ch.fx[4]?2**([0,3,-2,7][beat%4]/12):1)
 const hits=variant===2?[0,2,3,6]:[0]
 hits.forEach((step,j)=>{
 const src=ctx.createBufferSource(),g=gain(0),start=t+step*unit
 const len=variant===2?(j===1?.101:.19):variant===1?unit*15:Math.min(1.86/rate,.55+k*.97)
 const peak=levels[r]*k*(variant===2?[1,.62,.86,.54][j]:variant===1?.93:1)
 src.buffer=alien[r];src.playbackRate.value=rate
 g.gain.setValueAtTime(0,start)
 g.gain.linearRampToValueAtTime(peak,start+(variant===2?.009:.055))
 g.gain.exponentialRampToValueAtTime(peak*.85,start+len*.78);g.gain.linearRampToValueAtTime(0,start+len)
 src.connect(g).connect(ch.input)
 src.start(start,offset+j*.083);src.stop(start+len)
 calls.add(src);src.onended=()=>calls.delete(src)
 })
}
async function listen(c,r,el){
 if(!c){if(!links.some(([a])=>pins[a].c===0&&pins[a].r===r)){return}solo=solo===r?-1:r;update();return}
 try{
 await init()
 if(preview){const same=preview.el===el;endPreview();if(same)return}
 const src=ctx.createBufferSource()
 const fade=gain(0)
 src.buffer=alien[r];src.connect(fade).connect(voiceBus)
 fade.gain.linearRampToValueAtTime(levels[r],ctx.currentTime+.018)
 preview={src,el,fade};el.classList.add('active')
 src.onended=()=>{if(preview&&preview.src===src){el.classList.remove('active');preview=null}}
 src.start()
 }catch(err){alert(err.message)}
}
function endPreview(){
 if(!preview)return
 preview.el.classList.remove('active');preview.fade.gain.setTargetAtTime(0,ctx.currentTime,.004);preview.src.stop(ctx.currentTime+.03);preview=null
}
const unit=15/130
const patterns=[
 [[0,4,8,12],[0,3,7,10,14],[0,6,9,12,15]],
 [[2,6,10,14],[2,5,7,10,13,15],[0,3,6,11,14]],
 [[0,7,10],[2,6,9,14],[0,3,5,8,11,13]],
 [[2,6,10,14],[1,3,6,9,11,14,15],[0,2,3,5,6,7,9,10,11,13,14,15]],
 [[0],[0,8],[0,6,12]]
]
const hz=n=>440*2**((n-69)/12)
function sound(out,t,f,type,v,len,attack,release,pan=0,end=f,cut=0){
 const o=type==='noise'?ctx.createBufferSource():ctx.createOscillator(),a=gain(0),p=ctx.createStereoPanner()
 if(type==='noise')o.buffer=noise
 else{o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+Math.min(len,.065))}
 if(cut){const b=ctx.createBiquadFilter();b.type=cut<0?'highpass':'lowpass';b.frequency.setValueAtTime(Math.abs(cut),t);if(cut>0)b.frequency.exponentialRampToValueAtTime(cut*.29,t+len);b.Q.value=1.6;o.connect(b).connect(a)}
 else o.connect(a)
 p.pan.value=pan;a.connect(p).connect(out)
 a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(v,t+attack);a.gain.linearRampToValueAtTime(v*.58,t+len);a.gain.exponentialRampToValueAtTime(.00001,t+len+release)
 o.start(t);o.stop(t+len+release+.005);calls.add(o);o.onended=()=>calls.delete(o)
}
function tick(n,t){
 const s=n%16,bar=Math.floor(n/16),root=[29,29,25,25,32,28,29,29][bar%8],f=hz(root)
 for(const ch of channels){
 const {i,fx,patterns:keys,input}=ch
 if(!ch.active)continue
 if(s%4===0){
 const p=ch.gate.gain;p.cancelScheduledValues(t);p.setTargetAtTime(fx[5]?.03:1,t,.004)
 if(fx[5]){p.setValueAtTime(.03,t+.022);p.linearRampToValueAtTime(1,t+unit*(1+2.7*fx[5]))}
 if(fx[6]){const k=fx[6]>.8?8:fx[6]>.5?4:2;for(let j=0;j<k;j++){const v=t+j*4*unit/k;p.setTargetAtTime(1,v,.002);p.setTargetAtTime(.001,v+unit*1.6/k,.004)}}
 ch.carrier.frequency.setTargetAtTime(hz(root+12+[0,7,3,10][s/4]),t,.009)
 }
 if(i>=5){
 if(s===0&&!channels.some(x=>x.routes.some(a=>a.r===i-5)))call(i-5,t,.85)
 continue
 }
 const emit=(...args)=>sound(input,t,...args)
 if(i===0&&(s===4||s===12)){
 emit(0,'noise',.13,.027,.001,.16,.09,0,-1400);emit(205,'triangle',.17,.029,.001,.09,0,138)
 }
 for(const k of keys){
 const pos=patterns[i][k].indexOf(s);if(pos<0)continue
 const scale=1/Math.sqrt(keys.size)
 if(i===0){
 duckVoice(t)
 emit(146,'sine',.72*scale,.105,.002,.22,0,51)
 emit(0,'noise',.105*scale,.007,.001,.022,0,0,-2700)
 }else if(i===1){
 const q=f*(k===2&&pos%2?2:1),l=unit*[1.8,1.35,2.1][k]
 emit(q,'sine',.34*scale,l,.009,.085)
 emit(q*2,'sawtooth',.16*scale,l,.004,.12,0,q*2,780+k*280)
 }else if(i===2){
 const seq=[[12,19,15],[7,10,12,3],[15,12,10,7,3,7]][k],h=hz(root+12+seq[pos]+(bar%4===3&&pos===0?7:0))
 const l=unit*[4.9,2.5,1.35][k]
 for(const sign of [-1,1])emit(h*(1+sign*.018),'sawtooth',.105*scale,l,.018,.32,sign*.77,h*(1+sign*.004),1650+900*Math.sin(n*.27))
 emit(h/2,'triangle',.123*scale,l,.017,.19)
 emit(h*2.013,'sine',.054*scale,.038,.002,.14)
 }else if(i===3){
 emit(0,'noise',(s%4===2?.094:.047)*scale,.014,.001,s%4===2?.145:.043,pos%2?.36:-.34,0,-6700)
 }else{
 const l=unit*[15.7,7.3,3.8][k]
 for(const z of [[0,7,15],[0,7,13],[3,10,14]][k])for(const sign of [-1,1]){
 const h=hz(root+12+z)*(1+.005*sign)
 emit(h,'sawtooth',.042*scale,l,.23,.69,sign*.93,h,1250)
 }
 }
 for(const route of ch.routes)if(route.pattern===k&&(pos===0||pos===3&&k===2))call(route.r,t,route.strength)
 }
 }
}
function pulse(){
 const t=ctx.currentTime
 if(clock<t)clock=t+.015
 while(clock<t+.16){tick(beat++,clock);clock+=unit}
}
function stop(){
 endPreview();playing=false;clearInterval(timer);calls.forEach(o=>o.stop(ctx.currentTime+.035));calls.clear()
 master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(0,ctx.currentTime,.005)
 const old=ctx;setTimeout(()=>old.close(),65);ctx=null;channels=[];document.body.classList.remove('running')
}
async function play(){
 if(busy)return
 if(playing){stop();return}
 busy=true
 try{
 await init();endPreview();update();playing=true;beat=0;clock=ctx.currentTime+.06
 pulse();timer=setInterval(pulse,25);document.body.classList.add('running')
 
 }catch(err){if(ctx)stop();alert(err.message)}finally{busy=false}
}
$('play').onclick=()=>{if(!playing)play()}
$('pause').onclick=()=>{if(playing)play()}
window.onkeydown=ev=>{if(ev.key==='Escape'){picked=null;drag=null;draw();}if(ev.code==='Space'&&ev.target===document.body&&!ev.repeat){ev.preventDefault();play()}}
setInterval(()=>{if(ctx&&ctx.state==='running'&&depth)spatial()},45)

