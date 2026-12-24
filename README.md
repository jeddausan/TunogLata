# TunogLata

A practice toolkit for bass players and other musicians. It runs in the browser, installs on Android and iPhone, and works offline.

| Screen | What it does |
| --- | --- |
| Home | Search, filters and quick access to every tool |
| Tuner | Live wave, 20 cent gauge, Auto Mode, mic gain, reference tones, custom tunings |
| Metronome | Tempo ring, beat counter, divisions, swing, four sounds, setlist mode, speed trainer, silent bars |
| Jam | Chords and scales with voicings and a progression builder, 16 or 32 step beat sequencer with finger drumming, backing tracks |
| Songs | Play along, songbook with setlists and stage mode, multi-track recorder |
| Practice | Daily goal, routine, history, exercises with microphone scoring, games |
| Effects and EQ (headphones button) | 10-band EQ, reverb, delay, compressor, limiter, meters |
| Detect (from Home) | Key and chords live, bassline to tab |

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

## Developer

Developed by Jed Dausan.
