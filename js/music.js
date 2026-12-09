'use strict';
/* ============ Deterministic track planner + track library ============
   Every track is defined by (seed, mode, genre). The same seed always produces the
   same composition, so favorites and library tracks replay exactly. */
function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hashStr(s){ let h = 2166136261; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function makeRng(seed){
  const r = mulberry32(seed);
  return { r, rand:(a, b) => a + r() * (b - a), pick:a => a[Math.floor(r() * a.length)], chance:p => r() < p };
}

function planTrack(seed, mode, activity, genre){
  const R = makeRng(seed), M = modeDef(mode), act = actDef(mode, activity);
  const name = R.pick(ADJ) + ' ' + R.pick(NOUN);
  const scaleName = R.pick(M.scales), root = 45 + Math.floor(R.r() * 12);
  const bpm = Math.round(R.rand(M.bpm[0], M.bpm[1])) + (act.bpm || 0);
  const barDur = 240 / bpm, minutes = R.rand(M.trackMin[0], M.trackMin[1]);
  const nSec = Math.max(6, Math.round(minutes * 60 / (8 * barDur) / 2) * 2);   // sections of 8 bars, even count
  const movements = [], sections = [];
  let i = 0;
  while (i < nSec){
    // a "movement" is a 64–112 bar chapter with its own progression, arpeggio and key centre
    const len = Math.min(nSec - i, 2 * Math.floor(R.rand(4, 8)));
    movements.push({ prog:R.pick(PROGS), arp:R.pick(ARPS), shift: movements.length ? R.pick([0, 5, -5, 7, -2, 2, 3, -3]) : 0 });
    for (let j = 0; j < len; j++, i++){
      const x = len > 1 ? j / (len - 1) : .5;
      const e = .62 + .45 * Math.sin(Math.PI * x) + R.rand(-.06, .06);
      const n = (e - .6) / .45;
      const s = { energy:e, mv:movements.length - 1, pad:R.chance(.88), bass:R.chance(.85), drums:R.chance(.35 + .55 * n), lead:R.chance(.45 + .4 * n) };
      if (!s.pad && !s.lead) s.pad = true;
      sections.push(s);
    }
  }
  Object.assign(sections[0], { energy:.55, drums:false, bass:false });
  Object.assign(sections[nSec - 1], { energy:.5, drums:false, lead:false, pad:true });
  return {
    seed, name, scaleName, scale:SCALES[scaleName], root, bpm, movements, sections,
    totalBars:nSec * 8, chordBars:M.chordBars, bright:R.rand(.8, 1.25),
    swing: genre === 'lofi' ? R.rand(.18, .32) : 0, pulse:R.chance(.6),
    genre, mode, activity, lengthSec:nSec * 8 * barDur, R,
  };
}

/* 50 named tracks per mode, spread evenly across the six genres */
const LIBRARY = {};
for (const mode of Object.keys(MODES)){
  const list = [], names = new Set();
  for (let i = 0; list.length < 50; i++){
    const seed = hashStr(mode + ':' + i), genre = GENRES[list.length % GENRES.length].id;
    const p = planTrack(seed, mode, MODES[mode].activities[0].id, genre);
    if (names.has(p.name)) continue;
    names.add(p.name);
    list.push({ seed, mode, genre, name:p.name, key:NOTE[p.root % 12] + ' ' + p.scaleName, bpm:p.bpm, minutes:Math.round(p.lengthSec / 60) });
  }
  LIBRARY[mode] = list;
}
