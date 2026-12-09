'use strict';
/* ============ App: state, UI, timers, guidance, library, stats, quiz ============ */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const merge = (d, s) => { const o = structuredClone(d); if (!isObj(s)) return o; for (const k in s) o[k] = isObj(d[k]) ? merge(d[k], s[k]) : s[k]; return o; };
const load = (k, d) => { try { return merge(d, JSON.parse(localStorage.getItem(k) || 'null')); } catch { return structuredClone(d); } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const fmt = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const MODE_COLORS = { focus:['#5b7cff','#a05cff'], relax:['#2dd4bf','#3b82f6'], meditate:['#fbbf24','#f43f5e'], sleep:['#818cf8','#7c3aed'] };
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';

/* ---------------- persistent state ---------------- */
const DEFAULTS = {
  mode:'focus',
  activity:{ focus:'deep', relax:'unwind', sleep:'deepsleep', meditate:'unguided' },
  genre:{ focus:'electronic', relax:'piano', sleep:'ambient', meditate:'atmos' },
  effect:{ focus:'med', relax:'med', sleep:'low', meditate:'low' },
  adhd:false,
  timer:{ kind:'inf', minutes:30, work:25, brk:5, rounds:4, breakMusic:true },
  layers:{}, volume:.8, voice:{ on:true, name:'', volume:.9 },
  profile:null, intent:'', tab:'session', libGenre:'all',
  source:'real', realGenre:{ focus:'any', relax:'any', sleep:'any', meditate:'any' },
};
const state = load('flowfield2.settings', DEFAULTS);
const lib = load('flowfield2.library', { favs:[], recent:[] });
const stats = load('flowfield.stats', { days:{}, genres:{}, tasks:{}, sessions:0 });
const saveState = () => save('flowfield2.settings', state);
const saveLib = () => save('flowfield2.library', lib);
let statsDirty = false;
setInterval(() => { if (statsDirty){ save('flowfield.stats', stats); statsDirty = false; } }, 15000);
addEventListener('beforeunload', () => { save('flowfield.stats', stats); saveState(); saveLib(); });

window.engine = new Engine();
engine.setVolume(state.volume);
for (const [id, v] of Object.entries(state.layers)) engine.setLayer(id, v);

const curAct = () => actDef(state.mode, state.activity[state.mode]);
const cfgFromState = () => ({ mode:state.mode, activity:curAct().id, genre:state.genre[state.mode], effect:state.effect[state.mode], adhd:state.adhd && state.mode === 'focus', source:state.source });

/* ---------------- real recordings + your own music ---------------- */
const REAL_GENRE_NAME = { electronic:'Electronic', ambient:'Ambient & calm', lofi:'Lo-fi beats', jazz:'Jazz', piano:'Piano & classical', acoustic:'Acoustic & orchestral', atmos:'Drone & atmospheric', mine:'Your music' };
const SOURCES = { real:'Real recordings', gen:'Generative', mine:'My music' };
const CATALOG = {}, CAT_BY_ID = {};
for (const [m, rows] of Object.entries(CATALOG_RAW)) CATALOG[m] = rows.map(([src, file, dur, title, album, genre]) => {
  const S = CATALOG_SRC[src], id = src + ':' + file;
  return CAT_BY_ID[id] = CAT_BY_ID[id] || { real:true, id, url:`https://archive.org/download/${S.item}/${file}`, dur, title, album, genre, mode:m, artist:S.artist, license:S.license };
});
const MINE = [];
const realGenres = m => { const c = {}; for (const e of CATALOG[m] || []) c[e.genre] = (c[e.genre] || 0) + 1; return c; };
const realGenreOf = m => { const g = state.realGenre[m] || 'any'; return g !== 'any' && !(realGenres(m)[g] >= 3) ? 'any' : g; };
function realPool(mode){
  if (state.source === 'mine') return MINE;
  const m = CATALOG[mode] ? mode : 'relax', all = CATALOG[m], g = CATALOG[mode] ? realGenreOf(m) : 'any';
  const f = g === 'any' ? all : all.filter(e => e.genre === g);
  return f.length ? f : all;
}
function sourceGenreName(m){
  if (state.source === 'mine') return 'Your music';
  if (state.source === 'real'){ const g = realGenreOf(m); return g === 'any' ? 'Real recordings' : REAL_GENRE_NAME[g]; }
  return genreName(state.genre[m]);
}
/* your own files live only on this device (IndexedDB), never uploaded */
const mineDB = (() => { let p; return () => p || (p = new Promise((res, rej) => {
  const r = indexedDB.open('flowfield-mine', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath:'id' });
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
})); })();
const idb = (mode, fn) => mineDB().then(db => new Promise((res, rej) => { const tx = db.transaction('tracks', mode), q = fn(tx.objectStore('tracks')); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); }));
const mineEntry = t => ({ real:true, mine:true, id:t.id, title:t.name, dur:t.dur || 0, genre:'mine', album:'', artist:'Your music', url:URL.createObjectURL(t.blob) });
async function mineLoad(){
  try { const all = await idb('readonly', st => st.getAll()); MINE.length = 0; all.sort((a, b) => a.added - b.added).forEach(t => MINE.push(mineEntry(t))); }
  catch { /* private mode / storage blocked */ }
  renderSession(); renderLibrary(); renderNow();
}
const probeDur = file => new Promise(res => { const a = new Audio(), u = URL.createObjectURL(file); a.preload = 'metadata'; a.onloadedmetadata = () => { res(isFinite(a.duration) ? a.duration : 0); URL.revokeObjectURL(u); }; a.onerror = () => { res(0); URL.revokeObjectURL(u); }; a.src = u; });
async function mineAdd(files){
  let n = 0;
  for (const f of files){
    if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i.test(f.name)) continue;
    const t = { id:'mine:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name:f.name.replace(/\.[^.]+$/, ''), blob:f, dur:await probeDur(f), added:Date.now() };
    try { await idb('readwrite', st => st.put(t)); MINE.push(mineEntry(t)); n++; } catch { toast('Could not save that file on this device'); break; }
  }
  if (n){ toast(`Added ${n} track${n > 1 ? 's' : ''} to My music`); if (state.source !== 'mine') setSource('mine'); }
  renderSession(); renderLibrary();
}
async function mineRemove(id){
  const i = MINE.findIndex(e => e.id === id); if (i < 0) return;
  URL.revokeObjectURL(MINE[i].url); MINE.splice(i, 1);
  try { await idb('readwrite', st => st.delete(id)); } catch {}
  lib.favs = lib.favs.filter(f => f.id !== id); lib.recent = lib.recent.filter(f => f.id !== id); saveLib();
  if (engine.track?.id === id) engine.newTrack({ xfade:1.5 });
  renderLibrary();
}
function setSource(src){
  if (src === 'mine' && !MINE.length){ toast('Add your own music files first'); state.tab = 'library'; saveState(); renderTabs(); if (matchMedia('(max-width:760px)').matches) openSheet('library'); setTimeout(() => $('#mineAdd')?.scrollIntoView({ block:'center' }), 80); return; }
  state.source = src; saveState(); engine.realFails = 0;
  applyEngine({ regen:true, xfade:3 });
  renderAll();
}

/* ---------------- runtime ---------------- */
const timer = { elapsed:0, phase:'work', phaseElapsed:0, round:1, breakSilent:false };
let started = false, waking = false;
const breathClock = { acc:0, since:null };
const breathTime = () => (breathClock.acc + (breathClock.since ? performance.now() - breathClock.since : 0)) / 1000;

function applyEngine(opts = {}){
  if (timer.phase === 'break' || waking) return;   // applied when the break / wake-up ends
  engine.configure(cfgFromState(), opts);
}

/* ---------------- toast & caption ---------------- */
let toastT, capT;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3000); }
function showCaption(text, ms = 7000){
  const c = $('#caption'); clearTimeout(capT);
  if (!text){ c.classList.remove('show'); return; }
  c.classList.remove('show');
  setTimeout(() => { c.textContent = text; c.classList.add('show'); }, 250);
  capT = setTimeout(() => c.classList.remove('show'), ms);
}

/* ---------------- voice guide ---------------- */
const hasSpeech = 'speechSynthesis' in window;
function englishVoices(){ return hasSpeech ? speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)) : []; }
function pickVoice(){
  const vs = englishVoices();
  return vs.find(v => v.name === state.voice.name)
    || vs.find(v => /natural/i.test(v.name) && /(aria|jenny|ava|emma|sonia|libby|michelle|natasha)/i.test(v.name))
    || vs.find(v => /natural/i.test(v.name)) || vs.find(v => /(zira|hazel|susan|samantha)/i.test(v.name)) || vs[0];
}
const Guide = {
  id:null, t:0, idx:0, done:false,
  start(id){ this.stop(); this.id = id; this.t = 0; this.idx = 0; this.done = false; },
  stop(){ this.id = null; this.silence(); showCaption(''); },
  silence(){ if (hasSpeech) speechSynthesis.cancel(); engine.duck(false); },
  tick(dt){
    if (!this.id || this.done) return;
    this.t += dt;
    const L = GUIDES[this.id].lines;
    while (this.idx < L.length && L[this.idx][0] <= this.t){ this.say(L[this.idx][1]); this.idx++; }
    if (this.idx >= L.length && this.t > L[L.length - 1][0] + 15){ this.done = true; toast(`${GUIDES[this.id].title} complete — the music continues`); }
  },
  say(text, force){
    showCaption(text, Math.max(6500, text.length * 85));
    if (!hasSpeech || (!state.voice.on && !force)) return;
    const u = new SpeechSynthesisUtterance(text), v = pickVoice();
    if (v){ u.voice = v; u.lang = v.lang; }
    u.rate = .85; u.pitch = .95; u.volume = state.voice.volume;
    u.onstart = () => engine.duck(true); u.onend = u.onerror = () => engine.duck(false);
    speechSynthesis.speak(u);
  },
};
function syncGuide(){
  const a = curAct();
  if (a.guide){ if (Guide.id !== a.guide) Guide.start(a.guide); }
  else if (Guide.id) Guide.stop();
}

/* breathing pacer drawn by the sphere */
const BREATH = [['Breathe in', 4], ['Hold', 4], ['Breathe out', 6], ['Rest', 2]];
Viz.setBreathFn(() => {
  if (!(state.mode === 'meditate' && curAct().breath && started && timer.phase === 'work')) return null;
  let x = breathTime() % 16;
  for (const [l, d] of BREATH){
    if (x < d){ const e = .5 - .5 * Math.cos(Math.PI * x / d); return { v: l === 'Breathe in' ? e : l === 'Hold' ? 1 : l === 'Breathe out' ? 1 - e : 0, l }; }
    x -= d;
  }
  return null;
});

/* ---------------- transport ---------------- */
async function play(){
  if (!started){ started = true; $('#stage').classList.remove('idle'); syncGuide(); requestAnimationFrame(() => Viz.layout()); }
  if (timer.breakSilent){ endBreak(); return; }
  keepAlive.play().catch(() => {});
  const ok = await engine.play();
  if (ok && breathClock.since == null) breathClock.since = performance.now();
  renderPlay(); updateMediaSession();
}
function pause(secs){
  engine.pause(secs); Guide.silence(); keepAlive.pause();
  setTimeout(updateMediaSession, 50);
  if (breathClock.since != null){ breathClock.acc += performance.now() - breathClock.since; breathClock.since = null; }
  if (timer.phase === 'break') timer.breakSilent = true;
  renderPlay();
}
const togglePlay = () => engine.running ? pause() : play();
function startStream(m){
  setMode(m, true);
  play();
}

/* ---------------- tracks, favorites, library ---------------- */
const trackKey = e => e.real ? 'real:' + e.id : `${e.mode}:${e.genre}:${e.seed}`;
const trackEntry = T => T.real
  ? { real:true, mine:!!T.mine, id:T.id, mode:T.mode, genre:T.genre, name:T.title || T.name, artist:T.artist, album:T.album || '', minutes:Math.max(1, Math.round((T.dur || engine.duration) / 60)) }
  : { seed:T.seed, mode:T.mode, genre:T.genre, activity:T.activity, name:T.name, key:NOTE[T.root % 12] + ' ' + T.scaleName, bpm:T.bpm, minutes:Math.round(T.lengthSec / 60) };
const resolveReal = e => e.mine ? MINE.find(m => m.id === e.id) : CAT_BY_ID[e.id];
function trackMeta(T){
  if (!T) return '';
  const time = `${fmt(engine.position)} / ${fmt(engine.duration)}`;
  if (T.real) return `${T.artist}${T.album ? ' · ' + T.album : ''} · ${time}`;
  return `${genreName(T.genre)} · ${NOTE[T.root % 12]} ${T.scaleName} · ${T.bpm} BPM · ${time}`;
}
const isFav = e => lib.favs.some(f => trackKey(f) === trackKey(e));
function toggleFav(e){
  if (!e || !MODES[e.mode]) return;
  const k = trackKey(e), i = lib.favs.findIndex(f => trackKey(f) === k);
  if (i >= 0){ lib.favs.splice(i, 1); toast('Removed from favorites'); }
  else { lib.favs.unshift(e); toast(`♥ Saved “${e.name}” to favorites`); }
  saveLib(); renderNow(); renderLibrary();
}
function playTrack(e){
  if (e.real){
    const full = resolveReal(e);
    if (!full) return toast('That track is no longer available');
    state.source = e.mine ? 'mine' : 'real';
    if (!e.mine && MODES[e.mode]) state.mode = e.mode;
    saveState(); syncGuide(); engine.realFails = 0;
    if (timer.phase === 'break' || waking) return toast('Available after the break');
    engine.configure(cfgFromState(), { entry:full, xfade:2.5 });
    renderAll();
    if (!engine.running) play();
    return;
  }
  if (!MODES[e.mode]) return;
  state.source = 'gen';
  state.mode = e.mode; state.genre[e.mode] = e.genre;
  if (e.activity && MODES[e.mode].activities.some(a => a.id === e.activity)) state.activity[e.mode] = e.activity;
  saveState(); syncGuide();
  applyEngine({ seed:e.seed, xfade:2.5 });
  renderAll();
  if (!engine.running) play();
}
engine.pickReal = (cfg, prev) => {
  const pool = realPool(cfg.mode); if (!pool.length) return null;
  const avoid = new Set(lib.recent.slice(0, Math.min(10, pool.length - 1)).map(r => r.id));
  if (prev) avoid.add(prev.id);
  const cand = pool.filter(e => !avoid.has(e.id)), list = cand.length ? cand : pool;
  return list[Math.floor(Math.random() * list.length)];
};
engine.onRealError = (T, n) => toast(n >= 4 ? 'Can’t reach the music server — switching to generative music for now' : `Couldn’t load “${T ? T.name : 'track'}” — skipping`);
engine.onTrack = T => {
  if (MODES[T.mode]){
    const e = trackEntry(T);
    lib.recent = [e, ...lib.recent.filter(r => trackKey(r) !== trackKey(e))].slice(0, 15); saveLib();
  }
  const h = $('#trackName'); h.textContent = T.name; h.classList.remove('swap'); void h.offsetWidth; h.classList.add('swap');
  document.title = `${T.name} · Flowfield`;
  renderNow(); renderLibrary(); updateMediaSession();
};

/* ---------------- stats ---------------- */
function addStat(mode, secs, genre){
  const k = dayKey(new Date()), d = stats.days[k] || (stats.days[k] = {});
  d[mode] = (d[mode] || 0) + secs;
  const g = stats.genres[mode] || (stats.genres[mode] = {}); g[genre] = (g[genre] || 0) + secs;
  statsDirty = true;
}
const dayTotal = k => Object.values(stats.days[k] || {}).reduce((a, b) => a + b, 0);
function streak(){
  let n = 0; const d = new Date(); if (dayTotal(dayKey(d)) < 300) d.setDate(d.getDate() - 1);
  while (dayTotal(dayKey(d)) >= 300){ n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------------- rendering ---------------- */
function renderModes(){
  const nav = $('#modes');
  if (!nav.querySelector('button')){
    for (const [id, m] of Object.entries(MODES)){ const b = document.createElement('button'); b.textContent = m.label; b.dataset.m = id; b.onclick = () => setMode(id); nav.appendChild(b); }
  }
  let active;
  nav.querySelectorAll('button').forEach(b => { const on = b.dataset.m === state.mode; b.classList.toggle('active', on); if (on) active = b; });
  if (active){ const pill = $('#modePill'); pill.style.left = active.offsetLeft + 'px'; pill.style.width = active.offsetWidth + 'px'; }
}
function chips(el, items, activeId, onClick){
  el.innerHTML = '';
  for (const it of items){
    const b = document.createElement('button'); b.className = 'chip' + (it.id === activeId ? ' active' : '');
    b.innerHTML = esc(it.name) + (it.tag ? `<span class="tagv">${it.tag}</span>` : '');
    if (it.title) b.title = it.title;
    b.onclick = () => onClick(it.id); el.appendChild(b);
  }
}
function renderSession(){
  const M = MODES[state.mode], a = curAct();
  chips($('#activityChips'), M.activities.map(x => ({ id:x.id, name:x.name, tag:x.guide ? (x.guide === 'breath' ? '◎' : '♪') : '', title:x.desc })), a.id, selectActivity);
  $('#actCount').textContent = `${M.activities.length} presets`;
  $('#actDesc').innerHTML = `${esc(a.desc)}<br><span style="color:var(--dim)">Presets ${state.source === 'real' ? REAL_GENRE_NAME[a.genre] || 'music' : state.source === 'mine' ? 'your music' : genreName(a.genre || state.genre[state.mode])}${a.effect ? ', ' + EFFECT_NAME[a.effect] + ' effect' : ''}${a.layers ? ', ' + Object.keys(a.layers).map(id => LAYERS.find(l => l.id === id).name).join(' + ') : ''}${a.guide ? ', voice guidance' : ''}${a.timer ? `, ${a.timer} min timer` : ''}</span>`;
  $$('#sourceSeg button').forEach(b => b.classList.toggle('active', b.dataset.v === state.source));
  $('#sourceHint').textContent = state.source === 'real' ? `Human-made recordings — ${CATALOG[state.mode].length} tracks for ${M.label.toLowerCase()}, streamed from the Internet Archive. The neural effect is applied live.`
    : state.source === 'mine' ? `${MINE.length} of your own file${MINE.length === 1 ? '' : 's'}, shuffled, with the neural effect applied. They stay on this device.`
    : 'Endless music composed live on your device, never the same twice.';
  $('#genreGroup').style.display = state.source === 'mine' ? 'none' : '';
  if (state.source === 'real'){
    const c = realGenres(state.mode), cur = realGenreOf(state.mode);
    chips($('#genreChips'), [{ id:'any', name:'Any', tag:CATALOG[state.mode].length }, ...Object.keys(REAL_GENRE_NAME).filter(g => c[g] >= 3).map(g => ({ id:g, name:REAL_GENRE_NAME[g], tag:c[g] }))], cur, selectRealGenre);
    $('#genreDesc').textContent = cur === 'any' ? 'A mix of every style that suits this mode.' : `${c[cur]} ${REAL_GENRE_NAME[cur].toLowerCase()} tracks.`;
  } else {
    chips($('#genreChips'), GENRES, state.genre[state.mode], selectGenre);
    $('#genreDesc').textContent = GENRES.find(g => g.id === state.genre[state.mode]).desc;
  }
  const eff = state.effect[state.mode], adhdOn = state.adhd && state.mode === 'focus';
  $$('#effectSeg button').forEach(b => b.classList.toggle('active', b.dataset.v === eff));
  $('#effectSeg').classList.toggle('disabled', adhdOn);
  $('#adhd').checked = state.adhd; $('#adhdRow').classList.toggle('disabled', state.mode !== 'focus');
  const depth = adhdOn ? EFFECT.adhd : EFFECT[eff];
  $('#effectHint').textContent = `${band(a.rate)}-wave enhanced: ${a.rate} Hz amplitude modulation at ${Math.round(depth * 100)}% depth${adhdOn ? ' (ADHD mode)' : ''}.`;
  // timer
  const T = state.timer;
  $$('#timerKind button').forEach(b => b.classList.toggle('active', b.dataset.v === T.kind));
  $('#countBox').classList.toggle('show', T.kind === 'count'); $('#intervalBox').classList.toggle('show', T.kind === 'interval');
  chips($('#countChips'), [15,25,30,45,60,90,120,480].map(m => ({ id:m, name: m >= 60 ? (m / 60) + 'h' : m + 'm' })), T.minutes, m => { T.minutes = m; timerChanged(); });
  $('#countMin').value = T.minutes; $('#ivWork').value = T.work; $('#ivBreak').value = T.brk; $('#ivRounds').value = T.rounds; $('#breakMusic').checked = T.breakMusic;
  $('#timerHint').textContent = T.kind === 'inf' ? 'Counts up until you stop.'
    : T.kind === 'count' ? (a.wake ? `Sleeps for ${T.minutes} min, then gently wakes you with brightening music and birdsong.` : `Music fades out after ${T.minutes} min.`)
    : `${T.rounds} × (${T.work} min focus + ${T.brk} min break) — ${fmt(T.rounds * (T.work + T.brk) * 60)} total.`;
}
function renderSounds(){
  const mx = $('#mixer');
  if (!mx.children.length){
    for (const L of LAYERS){
      const d = document.createElement('div'); d.className = 'layer'; d.dataset.id = L.id;
      d.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[L.id]}</svg><span>${L.name}</span><input type="range" min="0" max="1" step="0.01"><i class="lvl"></i>`;
      const r = d.querySelector('input');
      d.onclick = e => { if (e.target === r) return; setLayer(L.id, (state.layers[L.id] || 0) > 0 ? 0 : .4); };
      r.oninput = () => setLayer(L.id, +r.value, true);
      mx.appendChild(d);
    }
    chips($('#scapeChips'), SOUNDSCAPES.map((s, i) => ({ id:i, name:s.name })), -1, i => applyScape(SOUNDSCAPES[i]));
  }
  for (const d of mx.children){
    const v = state.layers[d.dataset.id] || 0;
    d.classList.toggle('on', v > 0); d.querySelector('input').value = v; d.querySelector('.lvl').style.width = (v * 100) + '%';
  }
  if (typeof SFX !== 'undefined' && !$('#sfxCredits').childNodes.length)
    $('#sfxCredits').innerHTML = 'Field recordings from <a href="https://freesound.org" target="_blank" rel="noopener">Freesound</a>, all CC0 (public domain): ' +
      Object.entries(SFX).map(([id, s]) => `${esc(LAYERS.find(l => l.id === id)?.name || id)}: <a href="${esc(s.url)}" target="_blank" rel="noopener">“${esc(s.title)}”</a> by ${esc(s.author)}`).join(' · ') +
      '. Fan and white, pink and brown noise are synthesized.';
  $('#volume').value = state.volume; $('#voiceOn').checked = state.voice.on; $('#voiceVol').value = state.voice.volume;
}
function renderVoices(){
  const sel = $('#voiceSel'), vs = englishVoices();
  sel.innerHTML = `<option value="">Auto — best available voice</option>` + vs.map(v => `<option value="${esc(v.name)}">${esc(v.name.replace(/^Microsoft /, '').replace(/ Online \(Natural\)/, ' (natural)'))}</option>`).join('');
  sel.value = state.voice.name;
  if (!hasSpeech) sel.disabled = true;
}
function artStyle(e){ const h = (e.real ? hashStr(e.id) : e.seed) % 360, c = MODE_COLORS[e.mode] || MODE_COLORS.focus; return `background:linear-gradient(135deg,hsl(${h} 70% 58%),${c[1]})`; }
function itemHTML(e, current, removable){
  const sub = e.real ? `${e.mine ? 'Your file' : esc(e.artist)}${e.mine ? '' : ' · ' + REAL_GENRE_NAME[e.genre]} · ${e.minutes} min`
    : `${MODES[e.mode].label} · ${genreName(e.genre)} · ${esc(e.key)} · ${e.bpm} BPM · ${e.minutes} min`;
  return `<div class="item${current ? ' current' : ''}" data-k="${trackKey(e)}"><div class="art" style="${artStyle(e)}">${PLAY}</div>
    <div class="t"><b>${esc(e.name)}</b><small>${sub}</small></div>
    ${removable ? `<button class="hb rm" title="Remove from this device">×</button>` : ''}<button class="hb${isFav(e) ? ' on' : ''}" title="Favorite">${HEART}</button></div>`;
}
function bindList(el, entries){
  el.querySelectorAll('.item').forEach((it, i) => {
    const e = entries[i];
    it.onclick = ev => { if (ev.target.closest('.rm')) mineRemove(e.id); else if (ev.target.closest('.hb')) toggleFav(e); else playTrack(e); };
  });
}
const realItem = e => ({ real:true, mine:!!e.mine, id:e.id, mode:e.mode || state.mode, genre:e.genre, name:e.title, artist:e.artist, album:e.album, minutes:Math.max(1, Math.round(e.dur / 60)) });
function renderLibrary(){
  const T = engine.track, curK = T ? trackKey(T) : '';
  // for you
  $('#forYou').innerHTML = Object.keys(MODES).map(m => {
    const a = actDef(m, state.activity[m]), c = MODE_COLORS[m];
    return `<button class="fy" data-m="${m}" style="--c1:${c[0]};--c2:${c[1]}"><em>${MODES[m].wave}</em><b>Your ${MODES[m].label} stream</b><small>${a.name} · ${sourceGenreName(m)}</small></button>`;
  }).join('');
  $$('#forYou .fy').forEach(b => b.onclick = () => startStream(b.dataset.m));
  // favorites
  $('#favCount').textContent = lib.favs.length ? lib.favs.length : '';
  $('#favList').innerHTML = lib.favs.length ? lib.favs.map(e => itemHTML(e, trackKey(e) === curK)).join('') : '<div class="empty">Tap ♥ on a track you like to save it here.</div>';
  bindList($('#favList'), lib.favs);
  // my music (files on this device)
  const mine = MINE.map(realItem);
  $('#mineCount').textContent = MINE.length || '';
  $('#mineList').innerHTML = mine.length ? mine.map(e => itemHTML(e, trackKey(e) === curK, true)).join('') : '<div class="empty">Add MP3, M4A, WAV, OGG or FLAC files. They stay on this device and play with the neural effect.</div>';
  bindList($('#mineList'), mine);
  // library: real recordings or generative tracks
  const q = $('#libSearch').value.trim().toLowerCase();
  const gen = state.source === 'gen';
  const all = gen ? LIBRARY[state.mode] : CATALOG[state.mode].map(realItem);
  const gl = gen ? GENRES : Object.keys(realGenres(state.mode)).map(id => ({ id, name:REAL_GENRE_NAME[id] }));
  if (state.libGenre !== 'all' && !gl.some(g => g.id === state.libGenre)) state.libGenre = 'all';
  const list = all.filter(e => (state.libGenre === 'all' || e.genre === state.libGenre) && (!q || [e.name, e.key, e.artist, e.album].some(x => x && x.toLowerCase().includes(q))));
  $('#libTitle').textContent = `${MODES[state.mode].label} · ${gen ? 'generative' : 'real recordings'}`;
  $('#libCount').textContent = `${list.length} of ${all.length}`;
  chips($('#libGenres'), [{ id:'all', name:'All' }, ...gl], state.libGenre, g => { state.libGenre = g; saveState(); renderLibrary(); });
  $('#libList').innerHTML = list.map(e => itemHTML(e, trackKey(e) === curK)).join('') || '<div class="empty">No tracks match.</div>';
  bindList($('#libList'), list);
  // recent
  $('#recentList').innerHTML = lib.recent.length ? lib.recent.slice(0, 10).map(e => itemHTML(e, trackKey(e) === curK)).join('') : '<div class="empty">Nothing yet.</div>';
  bindList($('#recentList'), lib.recent.slice(0, 10));
}
function renderStats(){
  const today = new Date(), tk = dayKey(today), t = stats.days[tk] || {};
  const days = []; for (let i = 6; i >= 0; i--){ const d = new Date(today); d.setDate(d.getDate() - i); days.push(d); }
  const weekSecs = days.reduce((a, d) => a + dayTotal(dayKey(d)), 0);
  $('#today').innerHTML = `Today <b>${Math.floor((t.focus || 0) / 60)}m</b> focus`;
  $('#tiles').innerHTML = [
    ['Focus today', Math.floor((t.focus || 0) / 60), 'min'], ['This week', (weekSecs / 3600).toFixed(1), 'h'],
    ['Streak', streak(), streak() === 1 ? 'day' : 'days'], ['Tasks done today', stats.tasks[tk] || 0, ''],
  ].map(([l, v, u]) => `<div class="tile"><small>${l}</small><b>${v}<span>${u}</span></b></div>`).join('');
  const max = Math.max(1800, ...days.map(d => dayTotal(dayKey(d))));
  $('#week').innerHTML = days.map((d, i) => {
    const dd = stats.days[dayKey(d)] || {}, tot = dayTotal(dayKey(d));
    const segs = Object.keys(MODES).map(m => `<i style="height:${(dd[m] || 0) / max * 100}px;background:${MODE_COLORS[m][0]}"></i>`).join('');
    return `<div class="${i === 6 ? 'today-col' : ''}" title="${Math.round(tot / 60)} min"><div class="stack">${segs}</div><small>${'SMTWTFS'[d.getDay()]}</small></div>`;
  }).join('');
  $('#legend').innerHTML = Object.keys(MODES).map(m => `<span style="--c:${MODE_COLORS[m][0]}">${MODES[m].label}</span>`).join('');
  const totals = {}; for (const d of Object.values(stats.days)) for (const m in d) totals[m] = (totals[m] || 0) + d[m];
  let topG = null, topV = 0; for (const m in stats.genres) for (const g in stats.genres[m]) if (stats.genres[m][g] > topV){ topV = stats.genres[m][g]; topG = g; }
  const tasks = Object.values(stats.tasks).reduce((a, b) => a + b, 0);
  $('#allTime').innerHTML = [
    ...Object.keys(MODES).map(m => [MODES[m].label, `${((totals[m] || 0) / 3600).toFixed(1)} h`]),
    ['Favorite genre', topG ? genreName(topG) : '—'], ['Completed sessions', stats.sessions || 0], ['Tasks completed', tasks],
  ].map(([k, v]) => `<div class="item"><div class="t"><b>${k}</b></div><span class="sub">${v}</span></div>`).join('');
}
function renderNow(){
  const T = engine.track, a = curAct(), M = MODES[state.mode];
  const breakNow = timer.phase === 'break';
  const rate = breakNow ? 10 : waking ? 11 : a.rate;
  $('#waveTag').innerHTML = `<b>${band(rate)}</b>-wave enhanced · ${rate} Hz`;
  $('#actLabel').textContent = breakNow ? 'Break · Recharge' : waking ? 'Waking up' : `${M.label} · ${a.name}`;
  if (T){
    $('#trackMeta').textContent = trackMeta(T);
    $('#favBtn').classList.toggle('on', isFav(trackEntry(T)));
  }
  $('#heroTitle').textContent = `Start your ${M.label.toLowerCase()} stream`;
  $('#heroSub').textContent = `${a.name} · ${sourceGenreName(state.mode)} · ${state.adhd && state.mode === 'focus' ? 'ADHD' : EFFECT_NAME[state.effect[state.mode]]} effect${state.profile && !state.profile.skipped && state.mode === 'focus' ? ' · tuned to you' : ''}`;
  const hr = new Date().getHours();
  $('#greet').textContent = hr < 5 ? 'Still up?' : hr < 12 ? 'Good morning.' : hr < 18 ? 'Good afternoon.' : 'Good evening.';
  $('#heroAlt').innerHTML = 'or start ' + Object.keys(MODES).filter(m => m !== state.mode).map(m => `<button data-m="${m}">${MODES[m].label}</button>`).join('');
  $$('#heroAlt button').forEach(b => b.onclick = () => startStream(b.dataset.m));
}
function renderPlay(){
  $('#playIcon').innerHTML = engine.running ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>';
  Viz.setActive(engine.running);
}
function renderIntent(){
  const set = !!state.intent;
  $('#intent').classList.toggle('set', set);
  $('#intentText').textContent = state.intent;
}
function renderTabs(){
  const open = document.body.classList.contains('sheet-open');
  $$('#ptabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  $$('#mnav button').forEach(b => b.classList.toggle('active', open && b.dataset.tab === state.tab));
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === state.tab));
}
/* phone: the side panel becomes a bottom sheet */
function openSheet(tab){
  const body = document.body;
  if (body.classList.contains('sheet-open') && state.tab === tab){ closeSheet(); return; }
  state.tab = tab; saveState(); body.classList.add('sheet-open'); renderTabs();
  $('.pbody').scrollTop = 0;
}
function closeSheet(){ document.body.classList.remove('sheet-open'); renderTabs(); }

/* lock-screen / system media controls + iOS silent-switch fix: a silent looping <audio> element */
const keepAlive = (() => {
  const sr = 8000, n = sr, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  const a = new Audio(URL.createObjectURL(new Blob([b], { type:'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', '');
  return a;
})();
function updateMediaSession(){
  if (!('mediaSession' in navigator)) return;
  const T = engine.track;
  if (T) navigator.mediaSession.metadata = new MediaMetadata({
    title: T.name, artist: T.real ? T.artist : `Flowfield · ${MODES[state.mode].label} · ${curAct().name}`, album: T.real ? (T.album || `Flowfield · ${MODES[state.mode].label}`) : genreName(T.genre),
    artwork: [{ src:'icons/icon-192.png', sizes:'192x192', type:'image/png' }, { src:'icons/icon-512.png', sizes:'512x512', type:'image/png' }],
  });
  navigator.mediaSession.playbackState = engine.running ? 'playing' : 'paused';
}
if ('mediaSession' in navigator){
  navigator.mediaSession.setActionHandler('play', () => play());
  navigator.mediaSession.setActionHandler('pause', () => pause());
  navigator.mediaSession.setActionHandler('nexttrack', () => $('#skipBtn').onclick());
}

/* keep the screen on in immersive mode */
let wakeLock = null;
async function setWakeLock(on){
  try {
    if (on && 'wakeLock' in navigator && !wakeLock){ wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    else if (!on && wakeLock){ await wakeLock.release(); wakeLock = null; }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && document.body.classList.contains('zen')) setWakeLock(true); });
function renderTimer(){
  const T = state.timer, a = curAct();
  let clock, sub, prog = null;
  if (waking){ clock = new Date().toLocaleTimeString([], { hour:'numeric', minute:'2-digit' }); sub = 'Waking up'; }
  else if (T.kind === 'count'){ const tot = T.minutes * 60; clock = fmt(tot - timer.elapsed); sub = a.wake ? 'Until wake-up' : 'Remaining'; prog = timer.elapsed / tot; }
  else if (T.kind === 'interval'){
    const tot = (timer.phase === 'work' ? T.work : T.brk) * 60;
    clock = fmt(tot - timer.phaseElapsed); sub = `${timer.phase === 'work' ? 'Focus' : 'Break'} · round ${timer.round} of ${T.rounds}`; prog = timer.phaseElapsed / tot;
  } else { clock = fmt(timer.elapsed); sub = 'Session'; }
  $('#clock').textContent = clock; $('#clockSub').textContent = sub;
  Viz.setProgress(started ? prog : null);
}
function renderAll(){
  document.body.dataset.mode = state.mode;
  renderModes(); renderSession(); renderSounds(); renderLibrary(); renderStats(); renderNow(); renderPlay(); renderIntent(); renderTabs(); renderTimer();
  requestAnimationFrame(() => Viz.setColors());
}

/* ---------------- actions ---------------- */
function setMode(m, force){
  if (m === state.mode && !force) return;
  const changed = m !== state.mode;
  state.mode = m; saveState();
  if (changed || !engine.track) applyEngine({ regen:true });
  if (started) syncGuide();
  renderAll();
}
function selectActivity(id){
  const a = actDef(state.mode, id);
  state.activity[state.mode] = id;
  if (a.genre){ state.genre[state.mode] = a.genre; state.realGenre[state.mode] = realGenres(state.mode)[a.genre] >= 3 ? a.genre : 'any'; }
  if (a.effect) state.effect[state.mode] = a.effect;
  if (a.layers) for (const [lid, v] of Object.entries(a.layers)) setLayer(lid, v, true);
  if (a.timer && state.timer.kind !== 'count'){ state.timer.kind = 'count'; state.timer.minutes = a.timer; resetTimer(); toast(`Timer set to ${a.timer} min${a.wake ? ' — you will be woken gently' : ''}`); }
  saveState();
  applyEngine({ regen:true, xfade:4 });
  if (started) syncGuide();
  renderAll();
}
function selectGenre(id){ state.genre[state.mode] = id; saveState(); applyEngine({ regen:true }); renderAll(); }
function selectRealGenre(id){ state.realGenre[state.mode] = id; saveState(); applyEngine({ regen:true }); renderAll(); }
function setLayer(id, v, quiet){ state.layers[id] = v; if (!v) delete state.layers[id]; engine.setLayer(id, v); saveState(); renderSounds(); void quiet; }
function applyScape(s){ for (const L of LAYERS) setLayer(L.id, s.layers[L.id] || 0); toast(`Soundscape: ${s.name}`); }
function timerChanged(){ saveState(); resetTimer(); renderSession(); }
function resetTimer(){
  if (timer.phase === 'break'){ timer.phase = 'work'; timer.breakSilent = false; engine.configure(cfgFromState(), { regen:true, xfade:4 }); }
  Object.assign(timer, { elapsed:0, phase:'work', phaseElapsed:0, round:1, breakSilent:false });
  renderTimer(); renderNow();
}

/* ---------------- timer engine ---------------- */
function endCountdown(){
  const a = curAct();
  timer.elapsed = 0;
  if (state.mode === 'sleep' && a.wake){ startWake(a); return; }
  const sleepy = state.mode === 'sleep';
  pause(sleepy ? 30 : 8);
  if (!sleepy){ engine.chime(); if (state.mode === 'focus') Viz.celebrate(); }
  stats.sessions = (stats.sessions || 0) + 1; statsDirty = true;
  toast('Session complete');
}
function startBreak(){
  const T = state.timer;
  engine.chime();
  if (timer.round >= T.rounds){
    pause(8); Viz.celebrate(); stats.sessions = (stats.sessions || 0) + 1; statsDirty = true;
    toast(`All ${T.rounds} rounds complete — great work!`);
    Object.assign(timer, { elapsed:0, phase:'work', phaseElapsed:0, round:1, breakSilent:false });
    return;
  }
  timer.phase = 'break'; timer.phaseElapsed = 0; Guide.silence();
  if (T.breakMusic){ engine.configure({ mode:'relax', activity:'recharge', genre:state.genre.relax, effect:'low', adhd:false, source:state.source }, { regen:true, xfade:5 }); }
  else { engine.pause(3); timer.breakSilent = true; }
  toast(`Break time — ${T.brk} minutes. Stand up and stretch.`);
  renderNow();
}
function endBreak(){
  engine.chime();
  timer.phase = 'work'; timer.phaseElapsed = 0; timer.round++; timer.breakSilent = false;
  engine.configure(cfgFromState(), { regen:true, xfade:5 });
  if (!engine.running) engine.play().then(renderPlay);
  toast(`Round ${timer.round} — back to focus`);
  renderNow();
}
function startWake(a){
  waking = true;
  engine.wake(a.id === 'nap' ? 2 : 5);
  engine.setLayer('birds', Math.max(state.layers.birds || 0, .3));
  $('#wakeTime').textContent = new Date().toLocaleTimeString([], { hour:'numeric', minute:'2-digit' });
  setTimeout(() => { if (waking){ $('#wakeOv').classList.add('show'); Guide.say('Good morning. Take your time.', false); } }, (a.id === 'nap' ? 60 : 120) * 1000);
  renderNow();
}
function endWake(stop){
  waking = false; $('#wakeOv').classList.remove('show');
  engine.setLayer('birds', state.layers.birds || 0);
  if (stop){ pause(3); setTimeout(() => engine.configure(cfgFromState(), { regen:true }), 3500); }
  renderNow();
}
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(2, (now - lastTick) / 1000); lastTick = now;
  const T = state.timer;
  if (engine.running){
    addStat(timer.phase === 'break' ? 'relax' : state.mode, dt, engine.cfg.genre);
    if (timer.phase === 'work' && !waking){ timer.elapsed += dt; Guide.tick(dt); }
  }
  if (T.kind === 'count' && engine.running && !waking && timer.elapsed >= T.minutes * 60) endCountdown();
  if (T.kind === 'interval'){
    if (timer.phase === 'work' && engine.running){ timer.phaseElapsed += dt; if (timer.phaseElapsed >= T.work * 60) startBreak(); }
    else if (timer.phase === 'break' && (engine.running || timer.breakSilent)){ timer.phaseElapsed += dt; if (timer.phaseElapsed >= T.brk * 60) endBreak(); }
  }
  renderTimer();
  if (engine.track && started) $('#trackMeta').textContent = trackMeta(engine.track);
}, 250);
setInterval(renderStats, 20000);

/* ---------------- quiz ---------------- */
let quizAns = {};
function openQuiz(){ quizAns = {}; renderQuiz(0); $('#quiz').classList.add('show'); }
function closeQuiz(){ $('#quiz').classList.remove('show'); }
function renderQuiz(i){
  const card = $('#quizCard');
  if (i >= QUIZ.length) return renderQuizResult();
  const q = QUIZ[i];
  card.innerHTML = `<div class="q-progress">${QUIZ.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="q-step">Question ${i + 1} of ${QUIZ.length}</div><h2>${q.q}</h2>
    <div class="answers">${q.a.map((x, k) => `<button data-k="${k}">${x[0]}</button>`).join('')}</div>
    <button class="skip" id="quizSkip">Skip for now</button>`;
  card.querySelectorAll('.answers button').forEach(b => b.onclick = () => { quizAns[q.key] = q.a[+b.dataset.k][1]; renderQuiz(i + 1); });
  $('#quizSkip').onclick = () => { if (!state.profile) state.profile = { skipped:true }; saveState(); closeQuiz(); };
}
function renderQuizResult(){
  const s = quizAns.distract + quizAns.adhd + quizAns.sens;
  const effect = s <= 1 ? 'low' : s <= 3 ? 'med' : 'high';
  const adhd = quizAns.adhd === 2 || s >= 5;
  state.profile = { ...quizAns, effect, adhdMode:adhd, at:Date.now() };
  state.effect.focus = effect; state.adhd = adhd; state.activity.focus = quizAns.use; state.genre.focus = quizAns.genre;
  saveState();
  if (state.mode === 'focus') applyEngine({ regen:true });
  renderAll();
  $('#quizCard').innerHTML = `<div class="center" style="text-align:center"><div class="result-orb"></div>
    <div class="q-step">Your focus profile</div><h2>We tuned Flowfield for you</h2></div>
    <div class="result-list">
      <div><small>Neural effect</small><b>${EFFECT_NAME[effect]}</b></div>
      <div><small>ADHD mode</small><b>${adhd ? 'On' : 'Off'}</b></div>
      <div><small>Activity</small><b>${actDef('focus', quizAns.use).name}</b></div>
      <div><small>Genre</small><b>${genreName(quizAns.genre)}</b></div>
    </div>
    <p class="hint" style="text-align:center">${adhd ? 'ADHD mode uses the strongest modulation and denser, more stimulating music for when attention is hardest to hold.' :effect === 'low' ? 'A gentler effect suits sound-sensitive listeners. You can raise it any time.' : 'You can fine-tune the level any time in the Session panel.'}</p>
    <div class="modal-actions"><button class="btn primary" id="qStart">Start my focus stream</button><button class="btn" id="qClose">Close</button></div>`;
  $('#qStart').onclick = () => { closeQuiz(); startStream('focus'); };
  $('#qClose').onclick = closeQuiz;
}

/* ---------------- immersive mode ---------------- */
const zenExit = document.createElement('button'); zenExit.className = 'icon-btn zen-exit'; zenExit.title = 'Exit immersive mode (Esc)';
zenExit.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>';
document.body.appendChild(zenExit);
let calmT;
function setZen(on){
  document.body.classList.toggle('zen', on);
  if (on){ closeSheet(); document.documentElement.requestFullscreen?.().catch(() => {}); poke(); }
  else { document.body.classList.remove('calm'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  setWakeLock(on);
  setTimeout(() => Viz.layout(), 120);
}
function poke(){ document.body.classList.remove('calm'); clearTimeout(calmT); if (document.body.classList.contains('zen')) calmT = setTimeout(() => document.body.classList.add('calm'), 3000); }
addEventListener('mousemove', poke);
addEventListener('touchstart', poke, { passive:true });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('zen')) setZen(false); });

/* ---------------- event wiring ---------------- */
$('#playBtn').onclick = togglePlay;
$('#heroBtn').onclick = () => startStream(state.mode);
$('#skipBtn').onclick = () => { if (!started) return play(); engine.newTrack({ xfade: engine.running ? 2.5 : 0 }); };
$('#favBtn').onclick = () => engine.track && toggleFav(trackEntry(engine.track));
$('#effectSeg').onclick = e => { const v = e.target.dataset.v; if (!v) return; state.effect[state.mode] = v; saveState(); applyEngine(); renderSession(); renderNow(); };
$('#adhd').onchange = e => { state.adhd = e.target.checked; saveState(); applyEngine(); renderSession(); renderNow(); toast(state.adhd ? 'ADHD mode on — maximum neural effect' : 'ADHD mode off'); };
$('#retakeQuiz').onclick = openQuiz; $('#quizBtn').onclick = openQuiz;
$('#zenBtn').onclick = () => setZen(true); zenExit.onclick = () => setZen(false);
$('#timerKind').onclick = e => { const v = e.target.dataset.v; if (!v) return; state.timer.kind = v; timerChanged(); };
const numInput = (id, key, lo, hi) => { $(id).onchange = e => { state.timer[key] = clamp(Math.round(+e.target.value || lo), lo, hi); timerChanged(); }; };
numInput('#countMin', 'minutes', 1, 720); numInput('#ivWork', 'work', 1, 180); numInput('#ivBreak', 'brk', 1, 60); numInput('#ivRounds', 'rounds', 1, 20);
$('#breakMusic').onchange = e => { state.timer.breakMusic = e.target.checked; saveState(); };
$('#volume').oninput = e => { state.volume = +e.target.value; engine.setVolume(state.volume); saveState(); };
$('#clearLayers').onclick = () => { for (const L of LAYERS) setLayer(L.id, 0); };
$('#voiceOn').onchange = e => { state.voice.on = e.target.checked; saveState(); if (!state.voice.on) Guide.silence(); };
$('#voiceSel').onchange = e => { state.voice.name = e.target.value; saveState(); };
$('#voiceVol').oninput = e => { state.voice.volume = +e.target.value; saveState(); };
$('#voiceTest').onclick = () => Guide.say('Take a slow breath in... and let it go.', true);
$('#libSearch').oninput = renderLibrary;
$('#sourceSeg').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v && v !== state.source) setSource(v); };
$('#mineAdd').onclick = () => $('#mineInput').click();
$('#mineInput').onchange = e => { mineAdd([...e.target.files]); e.target.value = ''; };
$$('#ptabs button').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; saveState(); renderTabs(); });
$$('#mnav button').forEach(b => b.onclick = () => openSheet(b.dataset.tab));
$('#sheetBackdrop').onclick = closeSheet; $('#sheetHandle').onclick = closeSheet;
{ // swipe the sheet down to close it
  let y0 = null; const panel = $('#panel');
  panel.addEventListener('touchstart', e => { y0 = ($('.pbody').scrollTop <= 0) ? e.touches[0].clientY : null; }, { passive:true });
  panel.addEventListener('touchmove', e => { if (y0 != null && e.touches[0].clientY - y0 > 90){ y0 = null; closeSheet(); } }, { passive:true });
}
$('#intentInput').onkeydown = e => { if (e.key === 'Enter' && e.target.value.trim()){ state.intent = e.target.value.trim(); e.target.value = ''; e.target.blur(); saveState(); renderIntent(); if (!engine.running) play(); } };
$('#intentDone').onclick = () => {
  const k = dayKey(new Date()); stats.tasks[k] = (stats.tasks[k] || 0) + 1; statsDirty = true;
  Viz.celebrate(); toast(`✓ ${state.intent} — nice work!`); state.intent = ''; saveState(); renderIntent(); renderStats();
};
$('#intentClear').onclick = () => { state.intent = ''; saveState(); renderIntent(); };
$('#wakeStop').onclick = () => endWake(true); $('#wakeKeep').onclick = () => endWake(false);
if (hasSpeech){ speechSynthesis.onvoiceschanged = renderVoices; }
addEventListener('resize', renderModes);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('zen')) return setZen(false);
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if ($('#quiz').classList.contains('show')) return;
  const k = e.key.toLowerCase();
  if (e.key === ' '){ e.preventDefault(); started ? togglePlay() : startStream(state.mode); }
  else if (k === 'n') $('#skipBtn').onclick();
  else if (k === 'h') $('#favBtn').onclick();
  else if (k === 'z') setZen(!document.body.classList.contains('zen'));
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown'){ e.preventDefault(); state.volume = clamp(state.volume + (e.key === 'ArrowUp' ? .05 : -.05), 0, 1); engine.setVolume(state.volume); saveState(); renderSounds(); toast(`Volume ${Math.round(state.volume * 100)}%`); }
  else if ('1234'.includes(e.key)) setMode(Object.keys(MODES)[+e.key - 1]);
});

/* ---------------- boot ---------------- */
engine.configure(cfgFromState());
renderVoices();
renderAll();
mineLoad().then(() => { if (state.source === 'mine' && !MINE.length){ state.source = 'real'; saveState(); applyEngine({ regen:true }); renderAll(); } });
document.fonts?.ready.then(renderModes);
if (!state.profile) setTimeout(openQuiz, 700);
// installable + offline when served over http(s), e.g. GitHub Pages
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
