'use strict';
/* ============ Static data: modes, activities, genres, sounds, guided scripts, quiz ============ */
const NOTE = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const SCALES = { major:[0,2,4,5,7,9,11], minor:[0,2,3,5,7,8,10], dorian:[0,2,3,5,7,9,10], lydian:[0,2,4,6,7,9,11], mixolydian:[0,2,4,5,7,9,10] };
const PROGS = [[0,5,3,4],[0,3,5,4],[0,4,5,3],[5,3,0,4],[0,3,0,4],[0,2,3,4],[0,5,1,4],[0,3,1,4],[3,4,0,5],[0,6,5,4],[0,1,3,4],[3,0,4,5]];
const ARPS = [[0,1,2,3,4,3,2,1],[0,2,1,3,2,4,3,5],[0,1,2,4,3,2,1,2],[0,2,4,6,7,6,4,2],[0,3,1,4,2,5,3,6],[0,4,2,5,3,6,4,7],[0,2,3,5,4,3,2,1]];
const ADJ = ['Amber','Velvet','Quiet','Lucid','Silver','Hollow','Distant','Gentle','Northern','Soft','Golden','Paper','Glass','Slow','Indigo','Cedar','Lunar','Still','Open','Clear','Warm','Pale','Deep','Faint','Hidden','Electric','Woven','Coastal','Upper','Morning','Copper','Opal','Drifting','Evening','Kinetic','Linen','Midnight','Polar','Saffron','Tidal'];
const NOUN = ['Drift','Current','Harbor','Signal','Orbit','Meadow','Circuit','Lantern','Horizon','Tide','Garden','Static','Ember','Atlas','Field','Cascade','Haze','Bloom','Window','Archive','River','Pattern','Engine','Shore','Canopy','Prism','Valley','Thread','Compass','Aurora','Bridge','Mirror','Grove','Satellite','Delta','Spiral','Lagoon','Summit','Fjord','Nebula'];

/* Each activity presets the music: modulation rate, density, tempo offset, and a preset genre (+ optional effect / sounds). */
const MODES = {
  focus: { label:'Focus', wave:'Beta', bpm:[78,92], chordBars:2, trackMin:[22,32], scales:['dorian','major','lydian','mixolydian','minor'],
    activities:[
      { id:'deep', name:'Deep Work', rate:16, density:.55, genre:'electronic', desc:'Sustained, distraction-resistant concentration for hard problems.' },
      { id:'creative', name:'Creativity', rate:12, density:.7, genre:'piano', desc:'A looser, more open state for ideas, writing and design.' },
      { id:'learn', name:'Learning', rate:14, density:.45, genre:'piano', desc:'Calmer music that stays out of the way of reading and studying.' },
      { id:'light', name:'Light Work', rate:18, density:.8, genre:'lofi', desc:'Brighter energy for email, admin and chores.' },
      { id:'motivation', name:'Motivation', rate:18, density:.95, bpm:12, drive:true, genre:'electronic', desc:'Driving, upbeat music to get started and keep momentum.' },
      { id:'coding', name:'Coding', rate:16, density:.62, genre:'electronic', desc:'Steady, repetitive grooves that keep you in flow while programming.' },
      { id:'writing', name:'Writing', rate:14, density:.38, genre:'piano', desc:'Sparse, wordless music that leaves room for language.' },
      { id:'reading', name:'Reading', rate:13, density:.32, genre:'ambient', desc:'Soft and slow so the words stay in front.' },
      { id:'problem', name:'Problem Solving', rate:15, density:.5, genre:'atmos', desc:'Spacious textures for thinking through something tricky.' },
      { id:'hyperfocus', name:'Hyperfocus', rate:18, density:.75, genre:'electronic', effect:'high', desc:'Maximum stimulation for long, locked-in sessions.' },
      { id:'gaming', name:'Gaming', rate:18, density:.85, bpm:8, drive:true, genre:'electronic', desc:'Energetic and pulsing without lyrics to compete with game audio.' },
      { id:'exam', name:'Exam Prep', rate:15, density:.42, genre:'acoustic', desc:'Warm, even music for long revision sessions.' },
      { id:'study', name:'Study Beats', rate:14, density:.55, genre:'lofi', layers:{ rain:.12 }, desc:'Lo-fi hip hop beats to study to, with soft rain on the window.' },
    ]},
  relax: { label:'Relax', wave:'Alpha', bpm:[64,76], chordBars:4, trackMin:[25,35], scales:['major','lydian','dorian'],
    activities:[
      { id:'unwind', name:'Unwind', rate:9, density:.35, genre:'piano', desc:'Let go of the day and slow down.' },
      { id:'destress', name:'Destress', rate:8, density:.25, bpm:-6, genre:'ambient', desc:'Slower, deeper alpha to bring stress levels down.' },
      { id:'recharge', name:'Recharge', rate:10, density:.4, genre:'acoustic', desc:'A restorative break between work blocks.' },
      { id:'chill', name:'Chill', rate:10, density:.5, groove:true, genre:'lofi', desc:'Easy-going, laid-back grooves.' },
      { id:'leisure', name:'Leisure Reading', rate:10, density:.3, genre:'piano', desc:'Gentle background for a good book.' },
      { id:'yoga', name:'Yoga & Stretch', rate:9, density:.3, genre:'atmos', layers:{ stream:.25 }, desc:'Flowing, unhurried music for movement and stretching.' },
      { id:'slowmorning', name:'Slow Morning', rate:10, density:.45, groove:true, genre:'acoustic', layers:{ birds:.2 }, desc:'Coffee, sunlight and nowhere to be.' },
      { id:'evening', name:'Evening Calm', rate:8, density:.3, genre:'ambient', layers:{ crickets:.2 }, desc:'Settle in as the day gets dark.' },
      { id:'hobbies', name:'Hobbies & Crafts', rate:10, density:.5, groove:true, genre:'lofi', desc:'Relaxed company for drawing, cooking or tinkering.' },
      { id:'anxiety', name:'Anxiety Relief', rate:8, density:.22, bpm:-8, genre:'ambient', effect:'low', desc:'Very slow and soft to steady your breathing.' },
      { id:'cafe', name:'Lo-fi Café', rate:10, density:.5, groove:true, genre:'lofi', layers:{ cafe:.16, rain:.1 }, desc:'Chill lo-fi beats in a cozy café on a rainy day.' },
    ]},
  sleep: { label:'Sleep', wave:'Delta', bpm:[48,56], chordBars:4, trackMin:[35,45], scales:['major','lydian'],
    activities:[
      { id:'guided', name:'Guided Sleep', rate:3, density:.2, guide:'sleep', genre:'ambient', desc:'A spoken wind-down that relaxes you into sleep, then music through the night.' },
      { id:'deepsleep', name:'Deep Sleep', rate:2, density:.15, genre:'ambient', desc:'Very slow delta-rate modulation to stay asleep.' },
      { id:'sleepwake', name:'Sleep and Wake', rate:2, density:.16, wake:true, timer:90, genre:'piano', desc:'Sleep music, then a gradual wake-up with brightening music and birdsong when the timer ends.' },
      { id:'wind', name:'Wind Down', rate:4, density:.26, genre:'piano', desc:'A transition from awake to drowsy.' },
      { id:'nap', name:'Power Nap', rate:3, density:.22, wake:true, timer:20, genre:'atmos', desc:'A short rest with a gentle wake-up. Timer defaults to 20 minutes.' },
      { id:'backtosleep', name:'Back to Sleep', rate:2, density:.13, genre:'ambient', layers:{ brown:.3 }, desc:'Woke up at 3am? Very quiet music to drift off again.' },
      { id:'racing', name:'Racing Mind', rate:3, density:.18, genre:'atmos', layers:{ rain:.35 }, desc:'For when you cannot switch off. Rain and slow, heavy textures.' },
      { id:'travel', name:'Travel Rest', rate:3, density:.2, genre:'ambient', layers:{ brown:.45 }, desc:'Masks engine and cabin noise on planes, trains and buses.' },
    ]},
  meditate: { label:'Meditate', wave:'Theta', bpm:[54,62], chordBars:4, trackMin:[30,40], scales:['lydian','dorian','major'],
    activities:[
      { id:'unguided', name:'Unguided', rate:6, density:.3, genre:'atmos', desc:'Open awareness. Steady, spacious music and nothing else.' },
      { id:'bodyscan', name:'Body Scan', rate:6, density:.22, guide:'bodyscan', genre:'ambient', desc:'Guided: move attention slowly through the body, releasing tension.' },
      { id:'visual', name:'Visualization', rate:5, density:.25, guide:'visual', genre:'atmos', layers:{ forest:.2 }, desc:'Guided: a calm walk to a still mountain lake.' },
      { id:'breath', name:'Breathwork', rate:6, density:.25, guide:'breath', breath:true, genre:'ambient', desc:'Guided: follow the sphere. In 4, hold 4, out 6.' },
      { id:'gratitude', name:'Gratitude', rate:6, density:.28, guide:'gratitude', genre:'piano', desc:'Themed: notice what you are thankful for.' },
      { id:'kindness', name:'Loving-Kindness', rate:6, density:.28, guide:'kindness', genre:'piano', desc:'Themed: offer warmth to yourself and others.' },
      { id:'mindful', name:'Mindfulness', rate:6, density:.26, guide:'mindful', genre:'atmos', desc:'Guided: rest attention on the breath and the present moment.' },
      { id:'morning', name:'Morning Intention', rate:7, density:.32, guide:'morning', genre:'acoustic', layers:{ birds:.2 }, desc:'Themed: set a clear intention for the day ahead.' },
      { id:'deepcalm', name:'Deep Calm', rate:5, density:.2, genre:'ambient', desc:'Slower and sparser for deeper stillness.' },
      { id:'soundbath', name:'Sound Bath', rate:6, density:.4, genre:'atmos', desc:'Washes of bells and drones to sink into.' },
    ]},
};
const WAKE = { label:'Wake', wave:'Alpha', bpm:[70,82], chordBars:2, trackMin:[30,40], scales:['major','lydian','mixolydian'],
  activities:[{ id:'wake', name:'Wake Up', rate:11, density:.55 }] };
const modeDef = m => MODES[m] || WAKE;
const actDef = (m, a) => { const M = modeDef(m); return M.activities.find(x => x.id === a) || M.activities[0]; };

const GENRES = [
  { id:'electronic', name:'Soft Electronic', desc:'Warm synths, gentle pulses and echoing arpeggios.' },
  { id:'ambient', name:'Ambient', desc:'Slow-moving pads and floating melodies.' },
  { id:'lofi', name:'Lo-fi', desc:'Dusty keys, swung beats and vinyl crackle.' },
  { id:'piano', name:'Piano', desc:'Flowing piano arpeggios over soft strings.' },
  { id:'acoustic', name:'Acoustic', desc:'Fingerpicked guitar, upright bass and shaker.' },
  { id:'atmos', name:'Atmospheric', desc:'Wide, cinematic textures with distant bells.' },
];
const genreName = id => (GENRES.find(g => g.id === id) || GENRES[0]).name;
const EFFECT = { low:.3, med:.55, high:.8, adhd:.95 };
const EFFECT_NAME = { low:'Low', med:'Medium', high:'High' };
const band = r => r < 4 ? 'Delta' : r < 8 ? 'Theta' : r < 12 ? 'Alpha' : 'Beta';

/* ---------- Background sounds (all synthesized live) ---------- */
const S = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
  rain:`<path ${S} d="M7 14a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1.6A3.3 3.3 0 0 1 17 14H7zM8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5"/>`,
  thunder:`<path ${S} d="M7 13a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.6 1.6A3.3 3.3 0 0 1 17 13M12.5 12l-2.5 4h3l-2 5"/>`,
  waves:`<path ${S} d="M2 16c3 0 3-2 6-2s3 2 6 2 3-2 6-2M4 12c0-4 4-7 8-6-3 1-4 3-3 5 1 1.5 3 1 3 1"/>`,
  ocean:`<path ${S} d="M2 10c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/>`,
  stream:`<path ${S} d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>`,
  waterfall:`<path ${S} d="M4 3h16M7 3v12M12 3v14M17 3v12M4 20c2-1.5 4-1.5 6 0s4 1.5 6 0 3-1 4-.5"/>`,
  forest:`<path ${S} d="M12 2l5 7h-3l4 6H6l4-6H7zM12 15v6"/>`,
  birds:`<path ${S} d="M3 9c2-2 4-2 5 0 1-2 3-2 5 0M11 15c2-2 4-2 5 0 1-2 3-2 5 0"/>`,
  crickets:`<path ${S} d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5zM17 4v2M16 5h2"/>`,
  wind:`<path ${S} d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>`,
  fire:`<path ${S} d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5 0 2 1 3 2 3-1-3 0-6 .5-9z"/>`,
  cafe:`<path ${S} d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M8 2.5c-.5 1 .5 2 0 3M12 2.5c-.5 1 .5 2 0 3"/>`,
  train:`<path ${S} d="M6 3h12a2 2 0 0 1 2 2v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zM4 10h16M8 21l2-4M16 21l-2-4"/><circle cx="8.5" cy="13.5" r=".8" fill="currentColor"/><circle cx="15.5" cy="13.5" r=".8" fill="currentColor"/>`,
  fan:`<circle cx="12" cy="12" r="1.6" fill="currentColor"/><path ${S} d="M12 10.4C11 6 13 3 15.5 4.5S14 10 12 10.4zM13.4 12.8c4.3 1.4 5.6 4.9 3 5.9s-4-4-3-5.9zM10.6 12.8c-3.3 3-7 2.4-6.6-.4s5.2-1.8 6.6.4z"/>`,
  white:`<path ${S} d="M3 12h1l1-6 1.5 12L8 5l1.5 14L11 6l1.5 12L14 7l1.5 10L17 6l1.5 12L20 9l1 3"/>`,
  pink:`<path ${S} d="M3 12h2l1.5-5 2 10 2-12 2 11 2-8 2 6 1.5-3H21"/>`,
  brown:`<path ${S} d="M3 12c2 0 2-4 4.5-4S10 16 12.5 16 15 9 17.5 9 19 12 21 12"/>`,
};
const LAYERS = [
  { id:'rain', name:'Rain' }, { id:'thunder', name:'Thunderstorm' }, { id:'waves', name:'Crashing Waves' },
  { id:'ocean', name:'Gentle Ocean' }, { id:'stream', name:'Stream' }, { id:'waterfall', name:'Waterfall' },
  { id:'forest', name:'Forest' }, { id:'birds', name:'Birdsong' }, { id:'crickets', name:'Night Crickets' },
  { id:'wind', name:'Wind' }, { id:'fire', name:'Fireplace' }, { id:'cafe', name:'Café' },
  { id:'train', name:'Train Ride' }, { id:'fan', name:'Fan' }, { id:'white', name:'White Noise' },
  { id:'pink', name:'Pink Noise' }, { id:'brown', name:'Brown Noise' },
];
const SOUNDSCAPES = [
  { name:'Rainy Café', layers:{ rain:.45, cafe:.45 } },
  { name:'Stormy Night', layers:{ rain:.5, thunder:.6, wind:.2 } },
  { name:'Beach', layers:{ waves:.6, wind:.15, birds:.08 } },
  { name:'Campfire', layers:{ fire:.6, crickets:.35, wind:.1 } },
  { name:'Deep Forest', layers:{ forest:.45, birds:.35, stream:.25 } },
  { name:'Night Train', layers:{ train:.55, rain:.2 } },
  { name:'Waterfall Hike', layers:{ waterfall:.45, birds:.25 } },
];

/* ---------- Guided scripts: [secondsFromStart, line] ---------- */
const GUIDES = {
  sleep: { title:'Guided Sleep', lines:[
    [3,'Welcome. Settle into bed and let yourself get comfortable.'],
    [13,'Let your eyes close whenever they are ready.'],
    [22,'Take a slow breath in through your nose... and let it out slowly.'],
    [34,'Again. Breathe in... and out. Feel your body getting heavier with each breath.'],
    [50,'There is nothing you need to do now. The day is done.'],
    [64,'Bring your attention to your feet. Let them soften and grow warm.'],
    [82,'Let that warmth rise into your legs. Your knees. Your hips. Everything loosening.'],
    [102,'Let your belly rise and fall on its own. No effort at all.'],
    [122,'Soften your shoulders. Let them sink away from your ears.'],
    [142,'Relax your arms, your hands, each finger.'],
    [162,'Unclench your jaw. Let your tongue rest. Smooth the space between your eyebrows.'],
    [188,'If thoughts arrive, that is fine. Watch them drift past like clouds, and let them go.'],
    [218,'Picture somewhere safe and quiet. Maybe a warm room, with rain on the window.'],
    [248,'With every breath out, sink a little deeper into the bed.'],
    [280,'Count slowly backward with your breath. Ten... nine... eight...'],
    [300,'Seven... six... five...'],
    [320,'Four... three... two... one.'],
    [346,'You can let go now. The music will stay with you through the night.'],
    [372,'Sleep well.'],
  ]},
  bodyscan: { title:'Body Scan', lines:[
    [3,'Welcome to this body scan. Find a comfortable position, sitting or lying down.'],
    [14,'Let your eyes close, or rest your gaze softly on the floor.'],
    [24,'Take three slow breaths. In through the nose... and out through the mouth.'],
    [44,'Now let your breathing return to its own natural rhythm.'],
    [58,'Bring your attention to the top of your head. Notice any sensation there. Tingling, warmth, or nothing at all. All of it is fine.'],
    [86,'Let your attention move down to your forehead, your eyes, your cheeks. Let each part soften as you notice it.'],
    [116,'Notice your jaw. If it is holding tension, let it go slack.'],
    [140,'Move down into your neck and shoulders. Breathe into them, and on the out breath, let them settle.'],
    [175,'Feel your arms, all the way down to your fingertips. Notice their weight.'],
    [205,'Bring awareness to your chest. Feel it rise and fall with each breath.'],
    [235,'Move to your belly. Let it be soft. No need to hold it in.'],
    [265,'Notice your lower back and hips. Let the surface beneath you take your full weight.'],
    [300,'Move down through your thighs, your knees, your calves.'],
    [330,'Finally, your feet. Notice your heels, the soles, each toe.'],
    [360,'Now widen your attention to hold your whole body at once. Breathing. Present. Here.'],
    [400,'Rest in this awareness for as long as you like. The music will continue.'],
  ]},
  visual: { title:'Visualization', lines:[
    [3,'Welcome. Settle in and let your eyes gently close.'],
    [14,'Take a deep breath in... and let it go.'],
    [26,'Imagine you are walking along a quiet forest path in the early morning.'],
    [42,'The air is cool and fresh. You can smell pine needles and damp earth.'],
    [60,'Sunlight comes through the trees in soft beams. Each step is unhurried.'],
    [82,'Ahead, the path opens onto a still mountain lake.'],
    [100,'The water is perfectly calm, like glass, reflecting the peaks and the sky.'],
    [125,'Find a place to sit at the edge of the water. Feel the smooth stone beneath you.'],
    [150,'Watch the surface of the lake. Your mind can be like this water. Still and clear.'],
    [180,'When a thought appears, picture it as a small ripple. Watch it spread... and fade... until the surface is smooth again.'],
    [220,'Notice the quiet. A bird somewhere far away. A light breeze on your skin.'],
    [255,'Breathe in the calm of this place. Breathe out anything you no longer need.'],
    [295,'Know that you can return to this lake whenever you want.'],
    [330,'Stay here as long as you like. The music will hold the space for you.'],
  ]},
  breath: { title:'Breathwork', lines:[
    [3,'Welcome to breathwork. Follow the sphere as it grows and shrinks.'],
    [14,'Breathe in as it expands. Hold gently at the top. Breathe out slowly as it shrinks.'],
    [32,'In for four. Hold for four. Out for six.'],
    [62,'Let the out breath be the longest part. That is what tells your body to relax.'],
    [112,'If your mind wanders, simply come back to the next breath.'],
    [172,'Notice your shoulders lowering with each exhale.'],
    [242,'Keep following the rhythm. Slow and steady.'],
    [332,'You are doing well. Stay with the breath for as long as you like.'],
  ]},
  gratitude: { title:'Gratitude', lines:[
    [3,'Welcome to this gratitude meditation. Get comfortable and close your eyes.'],
    [14,'Take a few slow breaths, and let your body settle.'],
    [32,'Bring to mind something simple you are grateful for today. A warm drink. A comfortable chair. A moment of quiet.'],
    [60,'Notice how it feels to appreciate it. Maybe a softening in your chest.'],
    [90,'Now think of a person who has helped you, recently or long ago.'],
    [115,'Picture their face. Silently thank them for what they gave you.'],
    [150,'Think of something about your own body you are thankful for. Your breath. Your hands. Your ability to rest.'],
    [185,'Think of a challenge that taught you something. You do not have to be glad it happened. Just notice what it gave you.'],
    [225,'Let all of these settle together. A quiet sense of enough.'],
    [265,'Carry this feeling with you into the rest of your day.'],
  ]},
  kindness: { title:'Loving-Kindness', lines:[
    [3,'Welcome to this loving-kindness meditation. Sit comfortably and let your eyes close.'],
    [14,'Breathe naturally. Let your face soften.'],
    [28,'Begin with yourself. Silently repeat: may I be well. May I be at peace.'],
    [55,'May I be kind to myself. May I be free from worry.'],
    [85,'Now picture someone you love. See them clearly.'],
    [105,'Offer them the same wishes. May you be well. May you be at peace.'],
    [140,'Now picture someone you barely know. A neighbor. Someone you passed today.'],
    [160,'May you be well. May you be at peace.'],
    [195,'If you are ready, picture someone you find difficult. Go gently.'],
    [215,'Even for them: may you be well. May you be free from suffering.'],
    [255,'Finally, let these wishes spread outward, to everyone, everywhere.'],
    [280,'May all beings be well. May all beings be at peace.'],
    [320,'Rest here in this warmth for as long as you like.'],
  ]},
  mindful: { title:'Mindfulness', lines:[
    [3,'Welcome. Sit upright but relaxed, and let your hands rest.'],
    [14,'Close your eyes, or lower your gaze.'],
    [24,'Notice that you are breathing. You do not need to change it. Just notice.'],
    [44,'Feel the air at the tip of your nose. Cool on the way in. Warmer on the way out.'],
    [70,'Your mind will wander. That is what minds do.'],
    [90,'Each time you notice you have drifted, gently return to the breath. That return is the practice.'],
    [130,'Now let your attention widen to include sounds. Near and far. Arriving and fading.'],
    [170,'Notice the feeling of your body sitting here. The weight of it. The contact with the seat.'],
    [210,'Let thoughts come and go like traffic passing on a street. You do not need to follow any of them.'],
    [255,'Come back to the breath once more. In... and out.'],
    [300,'Stay with this simple awareness for as long as you like.'],
  ]},
  morning: { title:'Morning Intention', lines:[
    [3,'Good morning. Sit comfortably and take a moment to arrive.'],
    [14,'Take a deep breath in, filling your lungs... and let it out.'],
    [30,'Notice how your body feels right now. Rested, tired, somewhere in between. No judgment.'],
    [55,'Think about the day ahead. Not the whole to-do list. Just the shape of it.'],
    [80,'Ask yourself: what matters most today?'],
    [105,'Choose one thing. One task, or one way of being. Patient. Focused. Kind.'],
    [135,'Picture yourself later today, having done it. Notice how that feels.'],
    [170,'Say your intention silently to yourself, in a few simple words.'],
    [200,'Take one more full breath, and let it fill you with energy.'],
    [225,'When you are ready, open your eyes and begin your day.'],
  ]},
};

const QUIZ = [
  { key:'distract', q:'How easily do you get distracted when you work?', a:[['Rarely',0],['Sometimes',1],['All the time',2]] },
  { key:'adhd', q:'Do you have ADHD, or think you might?', a:[['No',0],['Not sure',1],['Yes',2]] },
  { key:'sens', q:'How sensitive are you to sound?', a:[['Very — pulsing sounds bother me',0],['Somewhat',1],['Not at all',2]] },
  { key:'use', q:'What do you want focus music for most?', a:[['Deep work','deep'],['Coding','coding'],['Creative work','creative'],['Studying','learn'],['Writing','writing'],['Admin and chores','light']] },
  { key:'genre', q:'Which sound do you like best?', a:[['Soft electronic','electronic'],['Piano','piano'],['Acoustic guitar','acoustic'],['Ambient','ambient'],['Lo-fi beats','lofi'],['Atmospheric','atmos']] },
];
