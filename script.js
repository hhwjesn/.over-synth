(() => {
  "use strict";

  const STEPS = 16;
  const PATTERNS = 4;
  const BARS = 8;
  const BPM_DEFAULT = 148;
  const $ = (s) => document.querySelector(s);

  const tracks = [
    { id: "kick", name: "Бочка", type: "sample", sample: "BT7A0D0.WAV", fallback: "kick", volume: 0.95 },
    { id: "snare", name: "Малый барабан", type: "sample", sample: "ST0T3S7.WAV", fallback: "snare", volume: 0.75 },
    { id: "clap", name: "Хлопок", type: "sample", sample: "CLOP2.WAV", fallback: "clap", volume: 0.55 },
    { id: "closedHat", name: "Закрытый хэт", type: "sample", sample: "HHCD4.WAV", fallback: "hat", volume: 0.48 },
    { id: "openHat", name: "Открытый хэт", type: "sample", sample: "HHOD4.WAV", fallback: "openHat", volume: 0.42 },
    { id: "ride", name: "Райд / перкуссия", type: "sample", sample: "RIDED4.WAV", fallback: "ride", volume: 0.28 },
    { id: "bass", name: "Бас", type: "synth", voice: "bass", volume: 0.72 },
    { id: "chords", name: "Аккорды", type: "synth", voice: "chords", volume: 0.34 },
    { id: "lead", name: "Мелодия", type: "synth", voice: "lead", volume: 0.28 }
  ];

  const state = {
    bpm: BPM_DEFAULT, master: 0.8, pattern: 0, bar: 0, follow: true,
    playing: false, step: 0, nextTime: 0, timer: null, audio: null,
    patterns: [], volumes: Object.fromEntries(tracks.map(t => [t.id, t.volume])),
    muted: Object.fromEntries(tracks.map(t => [t.id, false])),
    fx: { reverb: 0.12, delay: 0.12, drive: 0.18, reverbOn: true, delayOn: false, driveOn: false }
  };

  function blankBar() {
    return Object.fromEntries(tracks.map(t => [t.id, Array(STEPS).fill(false)]));
  }
  state.patterns = Array.from({ length: PATTERNS }, () =>
    Array.from({ length: BARS }, blankBar)
  );

  // Starter groove: breakbeat-oriented, deliberately editable.
  function setHits(pattern, bar, track, positions) {
    positions.forEach(i => { state.patterns[pattern][bar][track][i % STEPS] = true; });
  }
  for (let p = 0; p < PATTERNS; p++) {
    for (let b = 0; b < BARS; b++) {
      setHits(p,b,"kick", p === 0 ? [0,5,8,11,14] : [0,3,7,8,11,14]);
      setHits(p,b,"snare", [4,12]);
      setHits(p,b,"clap", p === 1 ? [4,12] : [12]);
      setHits(p,b,"closedHat", [2,6,10,14]);
      if ((b + p) % 2 === 0) setHits(p,b,"closedHat",[0,4,8,12]);
      setHits(p,b,"openHat", [7,15]);
      if (p === 2) setHits(p,b,"ride",[2,6,10,14]);
      if (p === 3) setHits(p,b,"ride",[3,7,11,15]);
      setHits(p,b,"bass", p === 0 ? [0,3,7,8,11,14] : [0,2,6,8,10,14]);
      setHits(p,b,"chords",[0,8]);
      setHits(p,b,"lead", p === 3 ? [3,7,11,15] : [6,14]);
    }
  }

  function buildUI() {
    const patternHost = $("#pattern-buttons");
    for (let i=0;i<PATTERNS;i++) {
      const btn = document.createElement("button");
      btn.textContent = String.fromCharCode(65+i);
      btn.dataset.pattern = i;
      btn.addEventListener("click", () => { state.pattern=i; renderBank(); renderSteps(); });
      patternHost.append(btn);
    }
    const barHost = $("#bar-buttons");
    for (let i=0;i<BARS;i++) {
      const btn = document.createElement("button");
      btn.textContent = String(i+1);
      btn.dataset.bar = i;
      btn.addEventListener("click", () => { state.bar=i; renderBank(); renderSteps(); });
      barHost.append(btn);
    }

    const seq = $("#sequencers");
    tracks.forEach(track => {
      const card = document.createElement("section");
      card.className = "track";
      card.innerHTML = `<div class="track-head">
        <span class="track-name">${track.name}</span>
        <div class="track-tools">
          <button class="mute" type="button">Выкл.</button>
          <label>Громкость <input class="level" type="range" min="0" max="100" value="${Math.round(track.volume*100)}"></label>
        </div>
      </div><div class="steps"></div>`;
      card.dataset.track = track.id;
      card.querySelector(".mute").addEventListener("click", e => {
        state.muted[track.id] = !state.muted[track.id];
        e.currentTarget.setAttribute("aria-pressed", String(state.muted[track.id]));
        e.currentTarget.textContent = state.muted[track.id] ? "Вкл." : "Выкл.";
      });
      card.querySelector(".level").addEventListener("input", e => {
        state.volumes[track.id] = Number(e.target.value)/100;
      });
      const grid = card.querySelector(".steps");
      for (let s=0;s<STEPS;s++) {
        const btn = document.createElement("button");
        btn.className = "step";
        btn.type = "button";
        btn.setAttribute("aria-label", `${track.name}, шаг ${s+1}`);
        btn.addEventListener("click", () => {
          const hits = state.patterns[state.pattern][state.bar][track.id];
          hits[s] = !hits[s];
          btn.classList.toggle("on", hits[s]);
        });
        grid.append(btn);
      }
      seq.append(card);
    });

    const mixer = $("#mixer-controls");
    tracks.forEach(t => {
      const row = document.createElement("label");
      row.className = "mix-row";
      row.innerHTML = `<span>${t.name}</span><input type="range" min="0" max="100" value="${Math.round(t.volume*100)}"><output>${Math.round(t.volume*100)}</output>`;
      const slider = row.querySelector("input"), out = row.querySelector("output");
      slider.addEventListener("input", () => {
        state.volumes[t.id] = Number(slider.value)/100;
        out.value = slider.value;
        const matching = document.querySelector(`[data-track="${t.id}"] .level`);
        if (matching) matching.value = slider.value;
      });
      mixer.append(row);
    });
    renderBank(); renderSteps();
  }

  function renderBank() {
    document.querySelectorAll("[data-pattern]").forEach(b => {
      b.classList.toggle("active", Number(b.dataset.pattern)===state.pattern);
      b.setAttribute("aria-pressed", String(Number(b.dataset.pattern)===state.pattern));
    });
    document.querySelectorAll("[data-bar]").forEach(b => {
      b.classList.toggle("active", Number(b.dataset.bar)===state.bar);
      b.setAttribute("aria-pressed", String(Number(b.dataset.bar)===state.bar));
    });
    $("#follow").setAttribute("aria-pressed", String(state.follow));
    $("#follow").textContent = `Автопереход: ${state.follow ? "вкл." : "выкл."}`;
  }
  function renderSteps() {
    tracks.forEach(t => {
      const host = document.querySelector(`[data-track="${t.id}"] .steps`);
      if (!host) return;
      [...host.children].forEach((btn,i) => {
        btn.classList.toggle("on", state.patterns[state.pattern][state.bar][t.id][i]);
        btn.classList.remove("current");
      });
    });
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const master = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.18;
    master.gain.value = state.master;
    master.connect(compressor).connect(ctx.destination);

    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const convolver = ctx.createConvolver();
    const impulse = ctx.createBuffer(2, ctx.sampleRate*1.6, ctx.sampleRate);
    for (let ch=0;ch<2;ch++) {
      const data=impulse.getChannelData(ch);
      for(let i=0;i<data.length;i++) data[i]=(Math.random()*2-1)*Math.pow(1-i/data.length,2.4);
    }
    convolver.buffer=impulse;
    dry.gain.value=1; wet.gain.value=state.fx.reverbOn ? state.fx.reverb : 0;
    convolver.connect(wet).connect(master);
    dry.connect(master);

    const delay = ctx.createDelay(1);
    const feedback = ctx.createGain();
    const delayWet = ctx.createGain();
    delay.delayTime.value=0.24; feedback.gain.value=0.28; delayWet.gain.value=0;
    delay.connect(feedback).connect(delay);
    delay.connect(delayWet).connect(master);

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDriveCurve(state.fx.driveOn ? 18 : 0);
    shaper.oversample="4x";
    shaper.connect(dry);
    shaper.connect(convolver);
    shaper.connect(delay);

    state.audio = {ctx, master, dry, wet, convolver, delay, delayWet, shaper, buffers:{}};
    loadSamples(ctx, state.audio);
    return state.audio;
  }

  function makeDriveCurve(amount) {
    const n=44100, curve=new Float32Array(n), k=amount*2;
    for(let i=0;i<n;i++){ const x=i*2/n-1; curve[i]=(1+k)*x/(1+k*Math.abs(x)); }
    return curve;
  }

  async function loadSamples(ctx, audio) {
    const names = [...new Set(tracks.filter(t=>t.type==="sample").map(t=>t.sample))];
    await Promise.all(names.map(async name => {
      try {
        const response=await fetch(`samples/roland_tr_909/${encodeURIComponent(name)}`);
        if(!response.ok) throw new Error("not found");
        audio.buffers[name]=await ctx.decodeAudioData(await response.arrayBuffer());
      } catch (_) {
        audio.buffers[name]=null;
      }
    }));
  }

  function outputNode(audio, trackId) {
    const gain=audio.ctx.createGain();
    gain.gain.value=state.volumes[trackId] ?? 0.5;
    gain.connect(audio.shaper);
    return gain;
  }

  function noiseBuffer(ctx, seconds=0.25) {
    const b=ctx.createBuffer(1,Math.floor(ctx.sampleRate*seconds),ctx.sampleRate);
    const d=b.getChannelData(0);
    for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    return b;
  }

  function synthFallback(kind, time, gain, ctx) {
    if (kind==="kick") {
      const osc=ctx.createOscillator(), amp=ctx.createGain();
      osc.type="sine"; osc.frequency.setValueAtTime(130,time);
      osc.frequency.exponentialRampToValueAtTime(42,time+0.13);
      amp.gain.setValueAtTime(0.9,time); amp.gain.exponentialRampToValueAtTime(0.001,time+0.42);
      osc.connect(amp).connect(gain); osc.start(time); osc.stop(time+0.44);
    } else if (kind==="snare" || kind==="clap" || kind==="hat" || kind==="openHat" || kind==="ride") {
      const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), amp=ctx.createGain();
      src.buffer=noiseBuffer(ctx,kind==="ride"?0.7:0.22);
      filter.type="highpass";
      filter.frequency.value=kind==="snare"?1100:kind==="clap"?1500:kind==="ride"?4500:6500;
      const duration=kind==="openHat"?0.32:kind==="ride"?0.48:kind==="snare"?0.19:kind==="clap"?0.16:0.055;
      amp.gain.setValueAtTime(kind==="ride"?0.2:0.55,time);
      amp.gain.exponentialRampToValueAtTime(0.001,time+duration);
      src.connect(filter).connect(amp).connect(gain); src.start(time); src.stop(time+duration+0.02);
    }
  }

  function noteFrequency(note) {
    const map={C:0,"C#":1,D:2,"D#":3,E:4,F:5,"F#":6,G:7,"G#":8,A:9,"A#":10,B:11};
    const m=note.match(/^([A-G]#?)(-?\d)$/);
    if(!m) return 110;
    return 440*Math.pow(2,(map[m[1]]+(Number(m[2])+1)*12-69)/12);
  }
  // Мелодический мотив в центре аранжировки: минорная, воздушная
  // арпеджированная фраза с паузами и повторяющимися опорными нотами.
  // Ноты ориентированы на гармонический материал оригинального фрагмента
  // (D# minor / B major); это музыкальная реконструкция по слуху, не MIDI-копия.
  const leadBars = [
    ["D#5",null,"F#5",null,"A#5",null,"F#5",null,"D#5",null,"C#5",null,"A#4",null,"C#5",null],
    ["D#5",null,"F#5",null,"A#5",null,"C#6",null,"A#5",null,"F#5",null,"D#5",null,"C#5",null],
    ["B4",null,"D#5",null,"F#5",null,"A#5",null,"F#5",null,"D#5",null,"C#5",null,"A#4",null],
    ["C#5",null,"F#5",null,"A#5",null,"F#5",null,"D#5",null,"C#5",null,"A#4",null,"F#4",null],
    ["D#5",null,"F#5",null,"A#5",null,"F#5",null,"D#5",null,"C#5",null,"A#4",null,"C#5",null],
    ["F#5",null,"A#5",null,"C#6",null,"A#5",null,"F#5",null,"D#5",null,"C#5",null,"A#4",null],
    ["B4",null,"D#5",null,"F#5",null,"A#5",null,"F#5",null,"D#5",null,"C#5",null,"A#4",null],
    ["C#5",null,"D#5",null,"F#5",null,"A#5",null,"F#5",null,"D#5",null,"C#5",null,"D#5",null]
  ];
  const chordBars = [
    ["B3","D#4","F#4"], ["F#3","A#3","C#4"],
    ["G#3","B3","D#4"], ["E3","G#3","B3"],
    ["B3","D#4","F#4"], ["F#3","A#3","C#4"],
    ["G#3","B3","D#4"], ["E3","G#3","B3"]
  ];
  const bassBars = ["B1","F#1","G#1","E1","B1","F#1","G#1","E1"];

  function synthVoice(trackId, time, audio, step) {
    const ctx=audio.ctx, out=outputNode(audio,trackId);
    const bar=state.bar % 8;
    let chosen=[], wave="sine", duration=0.28, peak=0.16, cutoff=4200;
    if(trackId==="bass") {
      if (![0,3,6,8,11,14].includes(step)) return;
      chosen=[bassBars[bar]]; wave="triangle"; duration=0.34; peak=0.22; cutoff=700;
    } else if(trackId==="chords") {
      if (![0,8].includes(step)) return;
      chosen=chordBars[bar]; wave="triangle"; duration=1.35; peak=0.075; cutoff=2200;
    } else {
      const note=leadBars[bar][step];
      if(!note) return;
      chosen=[note]; wave="sine"; duration=0.34; peak=0.17; cutoff=5200;
    }
    chosen.forEach((note)=>{
      const osc=ctx.createOscillator(), amp=ctx.createGain(), filter=ctx.createBiquadFilter();
      osc.type=wave; osc.frequency.value=noteFrequency(note);
      filter.type="lowpass"; filter.frequency.value=cutoff;
      amp.gain.setValueAtTime(0.0001,time);
      amp.gain.exponentialRampToValueAtTime(peak,time+0.018);
      amp.gain.exponentialRampToValueAtTime(0.0001,time+duration);
      osc.connect(filter).connect(amp).connect(out);
      osc.start(time); osc.stop(time+duration+0.02);
    });
  }

  function trigger(track, time, step) {
    if (state.muted[track.id]) return;
    const audio=state.audio, ctx=audio.ctx;
    if(track.type==="sample") {
      const buffer=audio.buffers[track.sample];
      if(buffer) {
        const source=ctx.createBufferSource(), gain=outputNode(audio,track.id);
        source.buffer=buffer; source.connect(gain); source.start(time);
      } else {
        const gain=outputNode(audio,track.id);
        synthFallback(track.fallback,time,gain,ctx);
      }
    } else synthVoice(track.id,time,audio,step);
  }

  function scheduleStep(step, time) {
    const barData=state.patterns[state.pattern][state.bar];
    tracks.forEach(t => { if(barData[t.id][step]) trigger(t,time,step); });
    const visualDelay=Math.max(0,(time-state.audio.ctx.currentTime)*1000);
    window.setTimeout(() => {
      if(!state.playing) return;
      document.querySelectorAll(".step").forEach(el=>el.classList.remove("current"));
      tracks.forEach(t=>{
        const el=document.querySelector(`[data-track="${t.id}"] .steps`).children[step];
        if(el) el.classList.add("current");
      });
    },visualDelay);
  }

  function scheduler() {
    const audio=state.audio, interval=0.025, ahead=0.12;
    while(state.nextTime<audio.ctx.currentTime+ahead) {
      scheduleStep(state.step,state.nextTime);
      const stepDuration=60/state.bpm/4;
      state.nextTime+=stepDuration;
      state.step++;
      if(state.step>=STEPS) {
        state.step=0;
        if(state.follow) {
          state.bar=(state.bar+1)%BARS;
          renderBank(); renderSteps();
        }
      }
    }
  }

  async function play() {
    const audio=ensureAudio();
    await audio.ctx.resume();
    if(state.playing) return;
    state.playing=true;
    state.step=0; state.nextTime=audio.ctx.currentTime+0.05;
    state.timer=window.setInterval(scheduler,25);
    $("#play").setAttribute("aria-pressed","true");
    $("#status").textContent="Воспроизведение";
  }
  function stop() {
    state.playing=false;
    if(state.timer) clearInterval(state.timer);
    state.timer=null;
    $("#play").setAttribute("aria-pressed","false");
    document.querySelectorAll(".step").forEach(el=>el.classList.remove("current"));
    $("#status").textContent="Остановлено";
  }

  $("#play").addEventListener("click",play);
  $("#stop").addEventListener("click",stop);
  $("#tempo").addEventListener("input",e=>{
    state.bpm=Number(e.target.value); $("#tempo-value").value=state.bpm;
  });
  $("#master").addEventListener("input",e=>{
    state.master=Number(e.target.value)/100;
    $("#master-value").value=e.target.value;
    if(state.audio) state.audio.master.gain.setTargetAtTime(state.master,state.audio.ctx.currentTime,0.02);
  });
  $("#follow").addEventListener("click",()=>{state.follow=!state.follow;renderBank();});
  $("#clear").addEventListener("click",()=>{
    state.patterns[state.pattern][state.bar]=blankBar(); renderSteps();
  });
  $("#randomize").addEventListener("click",()=>{
    tracks.forEach(t=>{
      const row=state.patterns[state.pattern][state.bar][t.id];
      row.forEach((_,i)=>row[i]=Math.random()<(t.id==="kick"?0.32:t.id==="snare"?0.13:0.2));
    });
    renderSteps();
  });
  $("#reverb").addEventListener("input",e=>{
    state.fx.reverb=Number(e.target.value)/100;
    if(state.audio) state.audio.wet.gain.setTargetAtTime(state.fx.reverb,state.audio.ctx.currentTime,0.02);
  });
  $("#reverb-on").addEventListener("change",e=>{
    state.fx.reverbOn=e.target.checked;
    if(state.audio) state.audio.wet.gain.setTargetAtTime(state.fx.reverbOn?state.fx.reverb:0,state.audio.ctx.currentTime,0.02);
  });
  $("#delay").addEventListener("input",e=>{
    state.fx.delay=Number(e.target.value)/100;
    if(state.audio) state.audio.delayWet.gain.setTargetAtTime(state.fx.delay,state.audio.ctx.currentTime,0.02);
  });
  $("#delay-on").addEventListener("change",e=>{
    state.fx.delayOn=e.target.checked;
    if(state.audio) state.audio.delayWet.gain.setTargetAtTime(state.fx.delayOn?state.fx.delay:0,state.audio.ctx.currentTime,0.02);
  });
  $("#drive").addEventListener("input",e=>{
    state.fx.drive=Number(e.target.value)/100;
    if(state.audio) state.audio.shaper.curve=makeDriveCurve(Number(e.target.value));
  });
  $("#drive-on").addEventListener("change",e=>{
    state.fx.driveOn=e.target.checked;
    if(state.audio) {
      // Drive is bypassed by setting the curve close to linear.
      state.audio.shaper.curve=makeDriveCurve(state.fx.driveOn?Number($("#drive").value):0);
    }
  });

  buildUI();
})();