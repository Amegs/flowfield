'use strict';
/* ============ Audio engine: generative music + neural amplitude modulation + soundscapes ============ */
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

class Engine {
  constructor(){
    this.ctx = null; this.running = false; this.track = null; this.bus = null; this.pauseToken = 0;
    this.cfg = { mode:'focus', activity:'deep', genre:'electronic', effect:'med', adhd:false };
    this.layers = {}; this.layerLevels = {}; this.volumeLevel = .8; this.ksCache = new Map();
    this.onTrack = () => {}; this.pickReal = () => null; this.onRealError = () => {};
    this.realFails = 0; this.REAL_LEVEL = .8;
    this.applyParams(true);
  }

  /* ---------------- graph ---------------- */
  init(){
    if (this.ctx) return;
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint:'playback' });
    const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.master = G(this.volumeLevel ** 2);
    this.fade = G(0); this.am = G(1); this.duckG = G(1);
    this.lfo = ctx.createOscillator(); this.lfo.frequency.value = 10;
    this.lfoAmt = G(0); this.lfo.connect(this.lfoAmt); this.lfoAmt.connect(this.am.gain); this.lfo.start();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.ratio.value = 3; this.comp.knee.value = 10; this.comp.attack.value = .02; this.comp.release.value = .3;
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = .8;
    this.musicBus = G(.9);
    this.verbSend = G(.4); this.reverb = ctx.createConvolver(); this.reverb.buffer = this.makeIR(4.2, 2.6);
    this.delayIn = G(1); this.delay = ctx.createDelay(2); this.delay.delayTime.value = .45;
    this.delayLp = ctx.createBiquadFilter(); this.delayLp.type = 'lowpass'; this.delayLp.frequency.value = 2600;
    this.delayFb = G(.38); this.delayOut = G(.55);
    this.delayIn.connect(this.delay); this.delay.connect(this.delayLp); this.delayLp.connect(this.delayFb); this.delayFb.connect(this.delay);
    this.delayLp.connect(this.delayOut); this.delayOut.connect(this.am); this.delayOut.connect(this.verbSend);
    this.noiseBus = G(1); this.vinyl = G(0);
    // music -> AM (neural modulation) -> duck -> fade -> analyser -> master -> compressor -> speakers
    this.musicBus.connect(this.am);
    this.musicBus.connect(this.verbSend); this.verbSend.connect(this.reverb); this.reverb.connect(this.am);
    this.am.connect(this.duckG); this.duckG.connect(this.fade);
    this.noiseBus.connect(this.fade); this.vinyl.connect(this.fade);          // soundscapes are not modulated
    this.fade.connect(this.analyser); this.analyser.connect(this.master);
    this.master.connect(this.comp); this.comp.connect(ctx.destination);
    this.chimeBus = G(.6); this.chimeBus.connect(this.master);

    this.white = this.makeNoise('white', 4); this.pink = this.makeNoise('pink', 9); this.brown = this.makeNoise('brown', 9);
    const cr = ctx.createBufferSource(); cr.buffer = this.makeCrackle(5, 14, .006); cr.loop = true; cr.connect(this.vinyl); cr.start();
    this.applyParams(true);
    for (const [id, v] of Object.entries(this.layerLevels)) this.setLayer(id, v);
    setInterval(() => this.eventTick(), 200);
  }

  /* ---------------- buffers ---------------- */
  makeNoise(type, secs){
    const ctx = this.ctx, sr = ctx.sampleRate, len = Math.floor(sr * secs), buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++){
      const d = buf.getChannelData(ch); let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0,last=0;
      for (let i = 0; i < len; i++){
        const w = Math.random() * 2 - 1;
        if (type === 'white') d[i] = w * .5;
        else if (type === 'pink'){
          b0=.99886*b0+w*.0555179; b1=.99332*b1+w*.0750759; b2=.969*b2+w*.153852; b3=.8665*b3+w*.3104856; b4=.55*b4+w*.5329522; b5=-.7616*b5-w*.016898;
          d[i] = (b0+b1+b2+b3+b4+b5+b6+w*.5362) * .11; b6 = w*.115926;
        } else { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
      }
      // equal-power crossfade so loops (loopStart = 0.5s) are seamless
      const N = Math.floor(sr * .5);
      for (let i = 0; i < N; i++){ const x = i / N; d[len-N+i] = d[len-N+i] * Math.sqrt(1-x) + d[i] * Math.sqrt(x); }
    }
    return buf;
  }
  makeCrackle(secs, perSec, hiss, big = 1){
    const ctx = this.ctx, sr = ctx.sampleRate, len = Math.floor(sr * secs), buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++){
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random()*2-1) * hiss;
      for (let p = 0; p < secs * perSec; p++){
        const at = Math.floor(Math.random() * (len - 400)), amp = rnd(.05, .45) * big * (Math.random() < .5 ? 1 : -1), dk = rnd(3, 6 * big);
        for (let k = 0; k < 300; k++) d[at+k] += amp * Math.exp(-k / dk) * (Math.random()*2-1);
      }
    }
    return buf;
  }
  dropsBuf(){
    if (this._drops) return this._drops;
    const ctx = this.ctx, sr = ctx.sampleRate, len = sr * 6, buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++){
      const d = buf.getChannelData(ch);
      for (let p = 0; p < 260; p++){
        const at = Math.floor(Math.random() * (len - 2000)), f = rnd(1800, 5200), a = rnd(.02, .12), dk = sr * rnd(.002, .006);
        for (let k = 0; k < 1500; k++) d[at+k] += a * Math.sin(2 * Math.PI * f * k / sr) * Math.exp(-k / dk);
      }
    }
    return this._drops = buf;
  }
  makeIR(secs, decay){
    const ctx = this.ctx, sr = ctx.sampleRate, len = Math.floor(sr * secs), buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++){ const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random()*2-1) * Math.pow(1 - i/len, decay); }
    return buf;
  }
  ks(midi){ // Karplus-Strong plucked string, cached per note
    if (this.ksCache.has(midi)) return this.ksCache.get(midi);
    const ctx = this.ctx, sr = ctx.sampleRate, f = mtof(midi), N = Math.max(2, Math.floor(sr / f - .5));
    const len = Math.floor(sr * 3.2), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    let prev = 0; for (let i = 0; i <= N; i++){ prev += .55 * ((Math.random()*2-1) - prev); d[i] = prev; }
    const decay = clamp(.9985 - Math.max(0, midi - 55) * .00012, .994, .9985);
    for (let i = N + 1; i < len; i++) d[i] = decay * .5 * (d[i-N] + d[i-N-1]);
    let peak = 0; for (let i = 0; i < len; i += 7) peak = Math.max(peak, Math.abs(d[i]));
    const k = .9 / (peak || 1); for (let i = 0; i < len; i++) d[i] *= k;
    const entry = { buf, rate: f / (sr / (N + .5)) };
    this.ksCache.set(midi, entry);
    return entry;
  }

  /* ---------------- parameters ---------------- */
  ramp(param, v, secs){ const t = this.ctx.currentTime; param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.linearRampToValueAtTime(v, t + Math.max(.01, secs)); }
  get effectiveDepth(){ const c = this.cfg; if (c.mode === 'wake') return .35; if (c.adhd && c.mode === 'focus') return EFFECT.adhd; return EFFECT[c.effect] ?? .55; }
  applyParams(immediate, slowTc){
    const c = this.cfg, act = actDef(c.mode, c.activity), d = this.effectiveDepth;
    this.rate = act.rate; this.density = clamp(act.density + (c.adhd && c.mode === 'focus' ? .15 : 0), 0, 1);
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = 1 / (1 - d / 4), tc = immediate ? .01 : (slowTc || .6);
    this.am.gain.setTargetAtTime(k * (1 - d/2), t, tc);
    this.lfoAmt.gain.setTargetAtTime(k * d/2, t, tc);
    this.lfo.frequency.setTargetAtTime(act.rate, t, immediate ? .01 : (slowTc || 1.5));
  }
  configure(cfg, opts = {}){
    const old = this.cfg;
    this.cfg = { ...cfg };
    const regen = opts.seed != null || opts.entry || opts.regen || old.mode !== cfg.mode || old.genre !== cfg.genre || old.source !== cfg.source;
    this.applyParams(false);
    if (regen){
      if (this.ctx) this.newTrack({ seed:opts.seed, entry:opts.entry, xfade: this.running ? (opts.xfade ?? 4) : 0 });
      else { this.pendingSeed = opts.seed; this.pendingEntry = opts.entry; this.track = null; }
    }
  }
  setVolume(v){ this.volumeLevel = v; if (this.ctx) this.master.gain.setTargetAtTime(v * v, this.ctx.currentTime, .05); }
  duck(on){ if (this.ctx) this.duckG.gain.setTargetAtTime(on ? .5 : 1, this.ctx.currentTime, .3); }

  /* ---------------- transport ---------------- */
  async play(){
    this.init();
    const tok = ++this.pauseToken;
    if (this.ctx.state !== 'running') await this.ctx.resume();
    if (tok !== this.pauseToken) return false;
    this.unlockDecks();
    if (!this.track) this.newTrack({ seed:this.pendingSeed, entry:this.pendingEntry }); this.pendingSeed = this.pendingEntry = null;
    if (!this.bus) this.bus = this.makeBus(1);
    this.running = true;
    if (this.track?.real && this.deck) this.deck.el.play().catch(() => {});
    this.ramp(this.fade.gain, 1, 1.5);
    this.nextTime = this.ctx.currentTime + .1;
    if (!this.timer) this.timer = setInterval(() => this.tick(), 100);
    return true;
  }
  pause(secs = .8){
    if (!this.running) return;
    this.running = false;
    this.ramp(this.fade.gain, 0, secs);
    this.retireBus(this.bus, secs); this.bus = this.makeBus(1);     // notes already scheduled ahead fade away
    const tok = ++this.pauseToken;
    setTimeout(() => { if (tok === this.pauseToken && !this.running){ this.decks?.forEach(d => d.el.pause()); this.ctx.suspend(); } }, secs * 1000 + 400);
  }
  makeBus(v){
    const main = this.ctx.createGain(), send = this.ctx.createGain();
    main.gain.value = v; send.gain.value = v; main.connect(this.musicBus); send.connect(this.delayIn);
    return { main, send };
  }
  retireBus(b, secs){
    if (!b) return;
    this.ramp(b.main.gain, 0, secs); this.ramp(b.send.gain, 0, secs);
    setTimeout(() => { b.main.disconnect(); b.send.disconnect(); }, secs * 1000 + 300);
  }
  wake(minutes = 4){
    if (!this.ctx) return;
    this.cfg = { ...this.cfg, mode:'wake', activity:'wake' };
    this.applyParams(false, 20);
    this.newTrack({ xfade:10 });
    const t = this.ctx.currentTime, g = this.fade.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(Math.min(g.value, .12), t); g.linearRampToValueAtTime(1, t + minutes * 60);
  }

  /* ---------------- tracks ---------------- */
  newTrack({ seed, entry, xfade = 0 } = {}){
    if (!this.ctx){ this.pendingSeed = seed; this.pendingEntry = entry; return; }
    if (this.cfg.source && this.cfg.source !== 'gen' && seed == null && this.realFails < 4){
      const e = entry || this.pickReal(this.cfg, this.track);
      if (e) return this.startReal(e, xfade);
    }
    this.stopReal(Math.max(.3, xfade));
    if (seed == null) seed = (Math.random() * 4294967296) >>> 0;
    const c = this.cfg, T = this.track = planTrack(seed, c.mode, c.activity, c.genre);
    this.R = T.R;
    this.stepDur = 240 / T.bpm / 16; this.step = 0; this.walk = 3;
    const now = this.ctx.currentTime;
    this.delay.delayTime.setTargetAtTime(this.stepDur * 3, now, .1);
    if (this.running && xfade > 0){
      const old = this.bus; this.bus = this.makeBus(0);
      this.ramp(this.bus.main.gain, 1, xfade); this.ramp(this.bus.send.gain, 1, xfade);
      this.retireBus(old, xfade);
    } else { this.retireBus(this.bus, .3); this.bus = this.makeBus(1); }
    this.nextTime = now + .1;
    this.vinyl.gain.setTargetAtTime(T.genre === 'lofi' ? .5 : 0, now, .8);
    this.onTrack(T);
  }
  get position(){ return !this.track ? 0 : this.track.real ? (this.deck?.el.currentTime || 0) : this.step * this.stepDur; }
  get duration(){ const T = this.track; if (!T) return 0; if (!T.real) return T.lengthSec; const d = this.deck?.el.duration; return isFinite(d) && d > 0 ? d : T.lengthSec; }

  /* ---------------- real recordings: <audio> -> neural modulation (no reverb, they're already mixed) ---------------- */
  makeDeck(){
    const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'auto'; el.setAttribute('playsinline', '');
    const g = this.ctx.createGain(); g.gain.value = 0;
    this.ctx.createMediaElementSource(el).connect(g); g.connect(this.am);
    const d = { el, g };
    el.addEventListener('playing', () => { if (d === this.deck) this.realFails = 0; });
    el.addEventListener('ended', () => { if (d === this.deck && this.running) this.newTrack({ xfade:0 }); });
    el.addEventListener('error', () => {
      if (d !== this.deck || !el.getAttribute('src')) return;
      this.realFails++; this.onRealError(this.track, this.realFails);
      setTimeout(() => { if (d === this.deck) this.newTrack({ xfade:0 }); }, 600);
    });
    return d;
  }
  unlockDecks(){ // iOS only lets an <audio> play later if it was started inside a tap once
    if (!this.decks) this.decks = [this.makeDeck(), this.makeDeck()];
    for (const d of this.decks) if (!d.unlocked){ d.unlocked = true; if (!d.el.getAttribute('src')){ d.el.src = SILENT_WAV; d.el.play().then(() => { if (d.el.src === SILENT_WAV) d.el.pause(); }).catch(() => {}); } }
  }
  startReal(e, xfade){
    const now = this.ctx.currentTime, x = Math.max(.05, xfade);
    if (!this.decks) this.decks = [this.makeDeck(), this.makeDeck()];
    if (!this.track?.real){ this.retireBus(this.bus, Math.max(.3, xfade)); this.bus = this.makeBus(1); }  // fade out generative notes
    this.vinyl.gain.setTargetAtTime(0, now, .8);
    const old = this.deck, d = this.deck = this.decks[this.deckIdx = (this.deckIdx ? 0 : 1)];
    if (old && old !== d){ this.ramp(old.g.gain, 0, Math.max(.3, xfade)); setTimeout(() => { if (this.deck !== old) old.el.pause(); }, Math.max(.3, xfade) * 1000 + 200); }
    d.g.gain.cancelScheduledValues(now); d.g.gain.setValueAtTime(0, now); d.g.gain.linearRampToValueAtTime(this.REAL_LEVEL, now + x);
    d.el.src = e.url;
    if (this.running) d.el.play().catch(() => {});
    this.xfading = false;
    this.track = { ...e, real:true, name:e.title, lengthSec:e.dur, mode: e.mode || (MODES[this.cfg.mode] ? this.cfg.mode : 'relax') };
    this.onTrack(this.track);
  }
  stopReal(secs){
    if (!this.deck) return;
    const d = this.deck; this.deck = null;
    this.ramp(d.g.gain, 0, secs); setTimeout(() => { if (this.deck !== d) d.el.pause(); }, secs * 1000 + 200);
  }
  degSemi(n){ const s = this.track.scale; return s[((n % 7) + 7) % 7] + 12 * Math.floor(n / 7); }
  chordNotes(deg){
    const out = [], top = this.root + 28;
    for (let k = 0; k < 4; k++){ let m = this.root + 12 + this.degSemi(deg + 2 * k); while (m > top) m -= 12; out.push(m); }
    return [...new Set(out)].sort((a, b) => a - b);
  }
  bassNote(deg){ let m = this.root - 12 + this.degSemi(deg); while (m > 45) m -= 12; while (m < 31) m += 12; return m; }

  /* ---------------- scheduler ---------------- */
  tick(){
    if (!this.running || !this.track) return;
    if (this.track.real){   // start the crossfade into the next recording a few seconds before this one ends
      const el = this.deck?.el;
      if (el && !this.xfading && isFinite(el.duration) && el.duration > 20 && el.duration - el.currentTime < 6){ this.xfading = true; this.newTrack({ xfade:6 }); }
      return;
    }
    const now = this.ctx.currentTime;
    if (this.nextTime < now - .2) this.nextTime = now + .05;   // recovered from timer throttling
    while (this.nextTime < now + 2){
      if (this.step >= this.track.totalBars * 16){ this.newTrack({ xfade:8 }); return; }
      this.scheduleStep(this.step, this.nextTime);
      this.step++; this.nextTime += this.stepDur;
    }
  }
  scheduleStep(s, t){
    const T = this.track, R = this.R, pos = s % 16, bar = Math.floor(s / 16), sd = this.stepDur;
    const sec = T.sections[Math.floor(bar / 8)] || T.sections[T.sections.length - 1], mv = T.movements[sec.mv];
    this.root = T.root + mv.shift;
    const cs = T.chordBars * 16, deg = mv.prog[Math.floor(s / cs) % mv.prog.length];
    const chordStart = s % cs === 0, chordDur = cs * sd;
    const act = actDef(T.mode, this.cfg.mode === T.mode ? this.cfg.activity : T.activity);
    const adhd = this.cfg.adhd && T.mode === 'focus';
    const dens = Math.min(1, this.density * sec.energy);
    const drumsOK = (sec.drums || (act.drive && bar >= 8 && s < (T.totalBars - 8) * 16) || (adhd && sec.energy > .8 && bar >= 8))
                    && (T.mode === 'focus' || (T.mode === 'relax' && act.groove));
    if (T.swing && pos % 2 === 1) t += sd * T.swing;
    const chord = this.chordNotes(deg), tones = chord.concat(chord.map(m => m + 12));
    const walkNote = () => { this.walk = clamp(this.walk + R.pick([-2,-1,-1,0,1,1,2]), 0, tones.length - 1); return tones[this.walk]; };
    const fast = T.mode === 'focus' || T.mode === 'wake';

    switch (T.genre){
      case 'ambient':
        if (chordStart){ if (sec.pad) this.pad(t, chord, chordDur, .05); if (sec.bass) this.bass(t, this.bassNote(deg), chordDur, .11, .8); }
        if (sec.lead && pos % 2 === 0 && R.chance(dens * .35)) this.pluck(t, walkNote() + 12, R.rand(.035, .07), 1.8);
        if (drumsOK && T.pulse){ if (pos === 0 || pos === 8) this.kick(t, .16); if (pos % 4 === 2 && R.chance(.7)) this.hat(t, .018); }
        break;
      case 'electronic': {
        if (chordStart && sec.pad) this.pad(t, chord, chordDur, .035);
        if (sec.bass){
          const b = this.bassNote(deg);
          if (fast && (drumsOK || dens > .5)){ if (pos % 2 === 0) this.synthBass(t, b + (pos % 8 === 6 ? 12 : 0), sd * 1.6, .1); }
          else if (chordStart) this.bass(t, b, chordDur, .1, .6);
        }
        const every = fast ? (dens > .72 ? 1 : 2) : 4;
        if (sec.lead && pos % every === 0){
          const idx = Math.floor(s / every) % mv.arp.length;
          if (R.chance(.55 + dens * .4)) this.synthPluck(t, tones[mv.arp[idx] % tones.length] + 12, R.rand(.022, .04));
        }
        if (drumsOK){
          const four = act.drive || adhd || sec.energy > .95;
          if (pos % 4 === 0 && (four || pos % 8 === 0)) this.kick(t, .26);
          if (pos % 4 === 2) this.hat(t, .028); else if (pos % 2 === 1 && R.chance(.3)) this.hat(t, .012);
          if (act.drive && (pos === 4 || pos === 12)) this.clap(t, .07);
        }
        break; }
      case 'lofi':
        if (pos === 0 && sec.pad) chord.forEach((m, i) => this.keys(t + i * .014, m, .045, sd * 14));
        if (pos === 10 && sec.pad && R.chance(.35)) chord.forEach((m, i) => this.keys(t + i * .012, m, .03, sd * 5));
        if (sec.bass){
          const r = this.bassNote(deg);
          if (pos === 0) this.bass(t, r, sd * 6, .14, .02);
          else if (pos === 7 && R.chance(.45)) this.bass(t, r, sd * 2.5, .1, .02);
          else if (pos === 10 && R.chance(.6)) this.bass(t, r + (R.chance(.5) ? 7 : 12), sd * 4, .11, .02);
        }
        if (drumsOK){
          if (pos === 0 || (pos === 10 && R.chance(.7)) || (pos === 7 && R.chance(.2))) this.kick(t, .3);
          if (pos === 4 || pos === 12) this.snare(t, .1);
          if (pos % 2 === 0) this.hat(t, pos % 4 === 0 ? .03 : .02); else if (R.chance(.18)) this.hat(t, .012);
        }
        if (sec.lead && [2,3,6,11,14].includes(pos) && R.chance(dens * .3)) this.keys(t, walkNote() + 12, .04, sd * 5);
        break;
      case 'piano': {
        const every = fast ? 2 : 4;
        if (chordStart){ const b = this.bassNote(deg) + 12; this.piano(t, b, .08); this.piano(t + .03, b + 7, .045); if (sec.pad) this.pad(t, chord, chordDur, .022); }
        if (pos % every === 0){ const idx = Math.floor(s / every) % mv.arp.length; if (R.chance(.5 + dens * .5)) this.piano(t, tones[mv.arp[idx] % tones.length], R.rand(.035, .065)); }
        if (sec.lead && pos === 8 && R.chance(dens * .4)) this.piano(t, walkNote() + 12, .04);
        break; }
      case 'acoustic': {
        const b = this.bassNote(deg), gv = [b + 12, ...chord];
        if (chordStart){ if (sec.pad) this.pad(t, chord, chordDur, .016); if (sec.bass) this.bass(t, b, sd * 7, .1, .03); }
        if (sec.bass && pos === 8) this.bass(t, b + this.degSemi(deg + 4) - this.degSemi(deg), sd * 6, .08, .03);
        const every = fast ? 2 : 4;
        if (pos % every === 0){
          const k = [0,3,2,3,1,3,2,3][Math.floor(pos / every) % 8];
          const note = gv[Math.min(k, gv.length - 1)];
          if (k === 0 ? (pos === 0 || R.chance(.5)) : R.chance(.6 + dens * .4)) this.guitar(t, note, k === 0 ? .2 : R.rand(.11, .16));
        }
        if (chordStart && sec.energy > .9 && R.chance(.5)) gv.forEach((m, i) => this.guitar(t + i * .018, m, .09));
        if (sec.lead && (pos === 6 || pos === 14) && R.chance(dens * .35)) this.guitar(t, walkNote() + 12, .13);
        if (drumsOK && pos % 2 === 0) this.shaker(t, pos % 4 === 2 ? .03 : .018);
        break; }
      case 'atmos':
        if (chordStart){
          this.pad(t, chord, chordDur, .05);
          this.pad(t + .5, [chord[0] + 12, chord[chord.length - 1] + 12], chordDur, .018);
          if (sec.bass) this.bass(t, this.bassNote(deg), chordDur, .1, 1.5);
        }
        if ((pos === 0 || pos === 8) && R.chance(dens * .45)) this.bell(t, walkNote() + 12, .035);
        break;
    }
  }

  /* ---------------- instruments (route to the current track bus) ---------------- */
  out(pan, send = 0){
    const ctx = this.ctx, p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.bus.main);
    if (send){ const g = ctx.createGain(); g.gain.value = send; p.connect(g); g.connect(this.bus.send); }
    return p;
  }
  get soft(){ const m = this.track ? this.track.mode : this.cfg.mode; return m === 'sleep' || m === 'meditate'; }
  pad(t, midis, dur, level){
    const ctx = this.ctx, soft = this.soft, atk = Math.min(dur * .35, soft ? 3 : 1.8), rel = soft ? 4 : 2.5;
    const cut = (soft ? 750 : 1300) * this.track.bright, lvl = soft ? level * 1.5 : level;
    midis.forEach(m => {
      const f = mtof(m), g = ctx.createGain(), flt = ctx.createBiquadFilter(), v = lvl / Math.sqrt(midis.length);
      flt.type = 'lowpass'; flt.Q.value = .6;
      flt.frequency.setValueAtTime(cut * .5, t); flt.frequency.linearRampToValueAtTime(cut, t + atk + dur * .3);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.setValueAtTime(v, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + rel);
      flt.connect(g); g.connect(this.out(rnd(-.5, .5)));
      for (const s of [-1, 1]){
        const o = ctx.createOscillator(); o.type = soft ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.detune.value = s * rnd(4, 9);
        o.connect(flt); o.start(t); o.stop(t + dur + rel + .05);
      }
    });
  }
  bass(t, m, dur, v, atk){
    const ctx = this.ctx, f = mtof(m), g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
    const o1 = ctx.createOscillator(); o1.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f; const g2 = ctx.createGain(); g2.gain.value = .35;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(this.out(0));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.setValueAtTime(v, t + Math.max(atk, dur - .1)); g.gain.linearRampToValueAtTime(0, t + dur + .3);
    o1.start(t); o2.start(t); o1.stop(t + dur + .35); o2.stop(t + dur + .35);
  }
  synthBass(t, m, dur, v){
    const ctx = this.ctx, o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = mtof(m); lp.type = 'lowpass'; lp.Q.value = 4;
    lp.frequency.setValueAtTime(900 * this.track.bright, t); lp.frequency.exponentialRampToValueAtTime(180, t + .18);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(this.out(0)); o.start(t); o.stop(t + dur + .05);
  }
  synthPluck(t, m, v){
    const ctx = this.ctx, f = mtof(m), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.setValueAtTime(3200 * this.track.bright, t); lp.frequency.exponentialRampToValueAtTime(500, t + .3);
    for (const [type, det] of [['square', -6], ['sawtooth', 6]]){ const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + .7); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + .6);
    lp.connect(g); g.connect(this.out(rnd(-.5, .5), .4));
  }
  pluck(t, m, v, decay){
    const ctx = this.ctx, f = mtof(m), g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800 * this.track.bright;
    const o1 = ctx.createOscillator(); o1.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = .18;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(this.out(rnd(-.6, .6), .25));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + decay);
    o1.start(t); o2.start(t); o1.stop(t + decay + .05); o2.stop(t + decay + .05);
  }
  keys(t, m, v, dur){
    const ctx = this.ctx, f = mtof(m), g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    lp.connect(g); g.connect(this.out(rnd(-.3, .3)));
    [[1, 1, 1], [2, .25, .5], [3, .06, .25]].forEach(([mul, amp, dk]) => {
      const o = ctx.createOscillator(); o.frequency.value = f * mul; o.detune.value = rnd(-3, 3);
      const og = ctx.createGain(); og.gain.setValueAtTime(amp, t); og.gain.exponentialRampToValueAtTime(amp * .02 + .0001, t + dur * dk + .05);
      o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + .1);
    });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(v * .35, t + .4); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  }
  piano(t, m, v){
    const ctx = this.ctx, f = mtof(m), decay = clamp(5.5 - (m - 40) * .07, 1.6, 5), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(650, t + 1.6);
    const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.frequency.value = f; o2.detune.value = 4; const g2 = ctx.createGain(); g2.gain.value = .7;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(this.out(clamp((m - 60) / 30, -.5, .5)));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + decay);
    o1.start(t); o2.start(t); o1.stop(t + decay + .05); o2.stop(t + decay + .05);
  }
  guitar(t, m, v){
    const ctx = this.ctx, { buf, rate } = this.ks(m), src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; src.playbackRate.value = rate; lp.type = 'lowpass'; lp.frequency.value = 3000 * this.track.bright; g.gain.value = v;
    src.connect(lp); lp.connect(g); g.connect(this.out(clamp((m - 58) / 28, -.45, .45), .08)); src.start(t); src.stop(t + 3.2);
  }
  bell(t, m, v, dest){
    const ctx = this.ctx, f = mtof(m), p = dest || this.out(rnd(-.6, .6), .2);
    [[1, 1, 4.5], [2.76, .35, 2.6], [5.4, .14, 1.5], [8.93, .05, .8]].forEach(([mul, amp, dk]) => {
      const o = ctx.createOscillator(); o.frequency.value = f * mul;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * amp, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dk);
      o.connect(g); g.connect(p); o.start(t); o.stop(t + dk + .05);
    });
  }
  kick(t, v){
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(44, t + .12);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .42);
    o.connect(g); g.connect(this.out(0)); o.start(t); o.stop(t + .45);
  }
  noiseHit(t, v, type, freq, q, decay, dest){
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.white; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + decay);
    src.connect(f); f.connect(g); g.connect(dest || this.out(rnd(-.25, .25))); src.start(t, Math.random() * 3, decay + .05);
  }
  snare(t, v){ this.noiseHit(t, v, 'bandpass', 1700, .7, .17); }
  hat(t, v){ this.noiseHit(t, v, 'highpass', 7500, .5, .035); }
  shaker(t, v){ this.noiseHit(t, v, 'bandpass', 6000, 1, .07); }
  clap(t, v){ this.noiseHit(t, v * .7, 'bandpass', 1300, .8, .03); this.noiseHit(t + .012, v * .7, 'bandpass', 1300, .8, .03); this.noiseHit(t + .024, v, 'bandpass', 1200, .7, .14); }
  chime(){
    if (!this.ctx) return;
    const tok = ++this.pauseToken;
    this.ctx.resume().then(() => {
      const t = this.ctx.currentTime + .05;
      this.bell(t, 84, .25, this.chimeBus); this.bell(t + .35, 91, .2, this.chimeBus);
      setTimeout(() => { if (tok === this.pauseToken && !this.running) this.ctx.suspend(); }, 6000);
    });
  }

  /* ---------------- soundscape layers ---------------- */
  setLayer(id, level){
    this.layerLevels[id] = level;
    if (!this.ctx) return;
    let L = this.layers[id];
    if (!L){ if (level <= 0) return; L = this.layers[id] = this.buildLayer(id); }
    L.out.gain.setTargetAtTime(level, this.ctx.currentTime, .25);
  }
  /* recorded soundscapes (CC0 field recordings). Each sound ships as sounds/<id>.js holding base64 MP3, so it
     loads the same way from file:// (the PC app), from GitHub Pages, and offline from the service worker cache. */
  buildLayer(id){
    if (typeof SFX === 'undefined' || !SFX[id]) return this.buildSynthLayer(id);
    const ctx = this.ctx, out = ctx.createGain(); out.gain.value = 0; out.connect(this.noiseBus);
    const L = { out, ev:null };
    this.loadSfx(id).then(buf => {
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; s.loop = true; s.loopStart = buf.xfade; s.loopEnd = buf.duration; g.gain.value = SFX[id].gain || 1;
      s.connect(g); g.connect(out); s.start(0, buf.xfade + Math.random() * Math.max(0, buf.duration - buf.xfade - 1));
    }).catch(() => {   // couldn't load the recording (e.g. first run offline): use the synthesized version
      const F = this.buildSynthLayer(id); F.out.disconnect(); F.out.gain.value = 1; F.out.connect(out); L.ev = F.ev;
    });
    return L;
  }
  loadSfx(id){
    this.sfxCache = this.sfxCache || {};
    return this.sfxCache[id] || (this.sfxCache[id] = new Promise((res, rej) => {
      const sc = document.createElement('script'); sc.src = SFX[id].file; sc.async = true;
      sc.onload = () => {
        const b64 = window.SFX_DATA && window.SFX_DATA[id]; sc.remove();
        if (!b64){ delete this.sfxCache[id]; return rej(new Error('no data')); }
        delete window.SFX_DATA[id];
        const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        this.ctx.decodeAudioData(u.buffer).then(buf => res(this.loopify(buf)), e => { delete this.sfxCache[id]; rej(e); });
      };
      sc.onerror = () => { sc.remove(); delete this.sfxCache[id]; rej(new Error('load failed')); };
      document.head.appendChild(sc);
    }));
  }
  loopify(buf, secs = 2.5){ // equal-power crossfade of the tail into the head so the loop has no seam
    const sr = buf.sampleRate, N = Math.min(Math.floor(sr * secs), Math.floor(buf.length / 4));
    for (let ch = 0; ch < buf.numberOfChannels; ch++){
      const d = buf.getChannelData(ch), len = d.length;
      for (let i = 0; i < N; i++){ const x = i / N; d[len - N + i] = d[len - N + i] * Math.sqrt(1 - x) + d[i] * Math.sqrt(x); }
    }
    buf.xfade = N / sr; return buf;
  }
  buildSynthLayer(id){
    const ctx = this.ctx, out = ctx.createGain(); out.gain.value = 0; out.connect(this.noiseBus);
    const L = { out, ev:null };
    const loop = (buf, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = .5; s.loopEnd = buf.duration; s.playbackRate.value = rate; s.start(0, .5 + Math.random() * (buf.duration - 1)); return s; };
    const filt = (type, f, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const lfo = (f, amt, param) => { const o = ctx.createOscillator(); o.frequency.value = f; const g = gain(amt); o.connect(g); g.connect(param); o.start(); };
    const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i+1]); return n[n.length - 1]; };
    switch (id){
      case 'rain':
        chain(loop(this.pink), filt('highpass', 450), filt('lowpass', 7000), gain(.9), out);
        chain(loop(this.dropsBuf()), gain(.8), out); break;
      case 'thunder':
        chain(loop(this.pink, .92), filt('highpass', 350), filt('lowpass', 5000), gain(.65), out);
        chain(loop(this.brown), filt('lowpass', 140), gain(.35), out);
        L.ev = { fn:t => this.thunderClap(t, out), gap:[8, 22], first:4 }; break;
      case 'waves':
        chain(loop(this.brown), filt('lowpass', 380), gain(.3), out);
        L.ev = { fn:t => this.wave(t, out), gap:[5.5, 9.5], first:.5 }; break;
      case 'ocean': { const sw = gain(.6); chain(loop(this.brown), filt('lowpass', 750), sw, out); lfo(.075, .45, sw.gain); break; }
      case 'stream': { const bp = filt('bandpass', 900, .5); chain(loop(this.pink), bp, gain(1.5), out); lfo(.31, 250, bp.frequency); lfo(.17, 180, bp.frequency); chain(loop(this.white), filt('highpass', 3500), gain(.06), out); break; }
      case 'waterfall':
        chain(loop(this.pink), filt('lowpass', 3500), gain(1), out);
        chain(loop(this.white), filt('bandpass', 1800, .4), gain(.12), out);
        chain(loop(this.brown), filt('lowpass', 150), gain(.6), out); break;
      case 'forest': {
        const bp = filt('bandpass', 500, .5), g = gain(.8); chain(loop(this.brown), bp, g, out); lfo(.05, 220, bp.frequency); lfo(.09, .35, g.gain);
        const lv = gain(.12); chain(loop(this.pink), filt('highpass', 2500), lv, out); lfo(.13, .08, lv.gain);
        L.ev = { fn:t => this.birdPhrase(t, out, .3), gap:[4, 12], first:3 }; break; }
      case 'birds':
        chain(loop(this.pink), filt('highpass', 3000), gain(.025), out);
        L.ev = { fn:t => this.birdPhrase(t, out, 1), gap:[1.2, 5], first:1 }; break;
      case 'crickets':
        chain(loop(this.pink), filt('highpass', 2000), gain(.02), out);
        L.ev = { fn:t => this.cricket(t, out), gap:[.2, .8], first:.3 }; break;
      case 'wind': {
        const bp = filt('bandpass', 600, .8), g = gain(.9); chain(loop(this.brown), bp, g, out);
        lfo(.07, 350, bp.frequency); lfo(.11, .45, g.gain); lfo(.031, .3, g.gain);
        const hiss = gain(.05); chain(loop(this.pink), filt('highpass', 1800), hiss, out); lfo(.07, .04, hiss.gain); break; }
      case 'fire':
        chain(loop(this.brown), filt('lowpass', 300), gain(.9), out);
        if (!this._fire) this._fire = this.makeCrackle(6, 9, .003, 2.2);
        chain(loop(this._fire), filt('highpass', 700), gain(1), out); break;
      case 'cafe':
        for (const [f, q, r] of [[350, 1.2, 4.1], [700, 1.5, 5.3], [1300, 1.8, 6.7], [2400, 2, 3.7]]){
          const bp = filt('bandpass', f, q), g = gain(1); chain(loop(this.pink), bp, g, out);
          lfo(r, .3, g.gain); lfo(r * .37, .2, g.gain); lfo(.3 + Math.random() * .4, f * .15, bp.frequency);
        }
        chain(loop(this.brown), filt('lowpass', 250), gain(.25), out);
        L.ev = { fn:t => this.clink(t, out), gap:[1.5, 6], first:2 }; break;
      case 'train':
        chain(loop(this.brown), filt('lowpass', 180), gain(1), out);
        chain(loop(this.pink), filt('bandpass', 500, .6), gain(.3), out);
        L.ev = { fn:t => this.clack(t, out), gap:[1.55, 1.65], first:.3 }; break;
      case 'fan': chain(loop(this.pink), filt('lowpass', 1400), gain(.9), out); break;
      case 'white': chain(loop(this.white), filt('lowpass', 12000), gain(.3), out); break;
      case 'pink': chain(loop(this.pink), gain(.8), out); break;
      case 'brown': chain(loop(this.brown), filt('lowpass', 1200), gain(.8), out); break;
    }
    return L;
  }
  eventTick(){
    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;
    for (const [id, L] of Object.entries(this.layers)){
      if (!L.ev || (this.layerLevels[id] || 0) < .01) continue;
      if (!L.ev.next || L.ev.next < now) L.ev.next = now + .1 + Math.random() * (L.ev.first ?? 2);
      while (L.ev.next < now + .6){ L.ev.fn(L.ev.next); L.ev.next += rnd(L.ev.gap[0], L.ev.gap[1]); }
    }
  }
  panTo(dest, pan, v){ const p = this.ctx.createStereoPanner(), g = this.ctx.createGain(); p.pan.value = pan; g.gain.value = v; p.connect(g); g.connect(dest); return p; }
  wave(t, out){
    const ctx = this.ctx, src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.pink; src.loop = true; src.loopStart = .5; src.loopEnd = this.pink.duration;
    const build = rnd(2.5, 4), crash = rnd(.25, .45), wash = rnd(4, 6.5), peak = rnd(.7, 1.15), end = t + build + crash + wash;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(250, t); lp.frequency.exponentialRampToValueAtTime(1300, t + build);
    lp.frequency.exponentialRampToValueAtTime(5500, t + build + crash); lp.frequency.exponentialRampToValueAtTime(500, end);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak * .3, t + build);
    g.gain.linearRampToValueAtTime(peak, t + build + crash); g.gain.exponentialRampToValueAtTime(.0001, end);
    src.connect(lp); lp.connect(g); g.connect(this.panTo(out, rnd(-.45, .45), 1.4));
    src.start(t, .5 + Math.random() * 6); src.stop(end + .1);
  }
  thunderClap(t, out){
    const ctx = this.ctx, src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.brown; src.loop = true; src.loopStart = .5; src.loopEnd = this.brown.duration;
    const atk = rnd(.05, 1), peak = rnd(.6, 1.3), dk = rnd(4, 8);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(80, t + atk + dk);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + atk); g.gain.exponentialRampToValueAtTime(.0001, t + atk + dk);
    src.connect(lp); lp.connect(g); g.connect(this.panTo(out, rnd(-.6, .6), 2.2));
    src.start(t, Math.random() * 6); src.stop(t + atk + dk + .1);
    if (Math.random() < .4) this.noiseHit(t, .35, 'highpass', 1500, .5, .35, out);
  }
  birdPhrase(t, out, vol){
    const ctx = this.ctx, p = this.panTo(out, rnd(-.8, .8), rnd(.25, .6) * vol), type = Math.floor(Math.random() * 3);
    const chirp = (at, f0, f1, dur, v) => {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(v, at + dur * .2); e.gain.exponentialRampToValueAtTime(.0001, at + dur);
      o.connect(e); e.connect(p); o.start(at); o.stop(at + dur + .02);
    };
    if (type === 0){ const n = 3 + Math.floor(Math.random() * 4), f = rnd(2600, 4200), gap = rnd(.09, .13); for (let k = 0; k < n; k++) chirp(t + k * gap, f, f * rnd(1.25, 1.5), .07, .12); }
    else if (type === 1){ const f = rnd(1700, 2300); chirp(t, f, f * 1.35, .22, .1); chirp(t + .28, f * 1.3, f * .9, .3, .1); }
    else { const n = 8 + Math.floor(Math.random() * 7), f = rnd(4200, 5600); for (let k = 0; k < n; k++) chirp(t + k * .045, f, f * .85, .035, .06); }
  }
  cricket(t, out){
    const ctx = this.ctx, p = this.panTo(out, rnd(-.85, .85), rnd(.3, 1)), f = rnd(4300, 4900), n = 3 + Math.floor(Math.random() * 2);
    for (let k = 0; k < n; k++){
      const at = t + k * .03, o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = f;
      e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(.05, at + .004); e.gain.exponentialRampToValueAtTime(.0001, at + .018);
      o.connect(e); e.connect(p); o.start(at); o.stop(at + .02);
    }
  }
  clink(t, out){ this.bell(t, 96 + Math.floor(Math.random() * 8), .05, this.panTo(out, rnd(-.7, .7), 1)); }
  clack(t, out){
    for (const dt of [0, .11]){
      this.noiseHit(t + dt, .22, 'bandpass', 2200, 1.5, .06, out);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = 70;
      g.gain.setValueAtTime(.3, t + dt); g.gain.exponentialRampToValueAtTime(.0001, t + dt + .12);
      o.connect(g); g.connect(out); o.start(t + dt); o.stop(t + dt + .15);
    }
  }
}
