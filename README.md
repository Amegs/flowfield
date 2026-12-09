# Flowfield

Generative music for focus, relaxation, meditation and sleep. Every track is composed live in the browser with the Web Audio API, and amplitude modulation is added at a rate matched to a brainwave band: beta for focus, alpha for relaxing, theta for meditation, delta for sleep.

No downloads, no accounts, no audio files. Runs offline.

## Features

- **4 modes, 40 activity presets.** Each activity sets the genre, modulation rate, tempo and density, and sometimes the intensity, background sounds or a timer.
- **Neural effect** set to Low, Medium or High, plus an ADHD mode. A short quiz picks your starting level.
- **6 genres:** Soft Electronic, Ambient, Lo-fi, Piano, Acoustic (Karplus-Strong guitar) and Atmospheric.
- **200-track library:** 50 named tracks per mode. Tracks run 22–45 minutes and change progression and key every few minutes.
- **Favorites and recently played.** A track is defined by its seed, so it replays exactly.
- **17 layerable soundscapes:** rain, thunderstorm, crashing waves, ocean, stream, waterfall, forest, birdsong, crickets, wind, fireplace, café, train, fan, and white, pink and brown noise. Includes 7 one-click mixes.
- **Guided sessions with spoken voice and captions:** Guided Sleep, Body Scan, Visualization, Breathwork (with a visual pacer), Gratitude, Loving-Kindness, Mindfulness and Morning Intention.
- **Timers:** infinite, countdown and intervals (focus/break rounds with relaxing music in breaks). Sleep and Wake and Power Nap wake you gently.
- **Visuals:** a WebGL aurora background and an audio-reactive particle sphere, a timer progress ring, and an immersive fullscreen mode.
- **Task focus:** set what you're working on and check it off.
- **Stats:** daily time per mode, weekly chart and streaks.
- **Mobile:** a phone layout with a bottom tab bar, installable as an app (PWA), offline support, lock-screen media controls, and the screen stays awake in immersive mode.

## Run it

**On Windows:** double-click `Flowfield.bat`. It opens the app in its own window using Microsoft Edge. Run `make-shortcut.ps1` once to add a desktop shortcut with an icon.

**On a phone:** open the hosted page (GitHub Pages), then use *Add to Home Screen* (Safari on iPhone) or *Install app* (Chrome on Android).

**Locally from any browser:** serve the folder, e.g. `python -m http.server`, then open `http://localhost:8000`.

## Keyboard

`Space` play/pause · `N` skip · `H` favorite · `Z` immersive mode · `1`–`4` modes · `↑` `↓` volume

## Project layout

| File | What it does |
|---|---|
| `index.html` | Markup |
| `css/app.css` | Styles, including the phone layout |
| `js/data.js` | Modes, activities, genres, sounds, guided scripts, quiz |
| `js/music.js` | Deterministic track planner and the 200-track library |
| `js/engine.js` | Audio engine: instruments, scheduler, neural modulation, soundscapes |
| `js/viz.js` | WebGL background and particle sphere |
| `js/app.js` | UI, timers, voice guide, favorites, stats |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable offline app |

When you change files, bump `VERSION` in `sw.js` so installed phones pick up the update.
