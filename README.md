# TunogLata

A practice toolkit for bass players and other musicians. It runs in the browser, installs on Android and iPhone, and works offline.

| Tab | What it does |
| --- | --- |
| Tuner | Microphone tuner and reference tones for 4, 5 and 6-string bass, guitar, ukulele and your own tunings |
| Metronome | Tap tempo, time signatures, accents, subdivisions, speed trainer, silent bars |
| Detect | Finds the key and chords live, and turns a played bassline into tab |
| Jam | Fretboard explorer, groove builder, backing tracks |
| Songs | Play along (loop, speed, key change, bass level, chord detection, chords to a backing track), songbook with setlists and stage mode, recorder |
| Practice | Timer, streaks, exercises with tabs and microphone scoring, fretboard and ear-training games |

## Website

Every push to `main` tests, builds and publishes the site through `.github/workflows/pages.yml`. In the repository, set **Settings > Pages > Source** to **GitHub Actions**. On GitHub's free plan the repository must be public.

## Install

- **Android:** open the site in Chrome and tap Install at the top, or menu > Install app.
- **iPhone:** open the site in Safari, then Share > Add to Home Screen.

## Data

There is no account or server. Everything stays on the device. Settings > Save backup exports everything except recordings and audio files.

## Development

```
npm install
npm run dev
npm test
npm run build
```
