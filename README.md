# KLÉVO

A practice toolkit for bass players and other musicians. It runs in the browser, installs on Android and iPhone, and works offline.

| Screen | What it does |
| --- | --- |
| Home | Tuner, metronome and practice at a glance, and every tool listed by what it is for. Search is on Home on a phone and in the top bar on a laptop (Ctrl K or ⌘K) |
| Tuner | Live wave, 20 cent gauge, Auto Mode, mic gain, reference tones, custom tunings |
| Metronome | Tempo ring, beat counter, divisions, swing, four sounds, setlist mode, speed trainer, silent bars |
| Jam | Chords and scales with voicings and a progression builder, 16 or 32 step beat sequencer with finger drumming, backing tracks |
| Songs | Play along, songbook with setlists and stage mode, multi-track recorder where you can redo one part of a take |
| Band | Mixer for every member, one count-in on all devices, a track recorded for each player, takes to edit and mix |
| Practice | Daily goal, routine, history, exercises with microphone scoring, games |
| Effects and EQ (headphones button) | 10-band EQ, reverb, delay, compressor, limiter, meters |
| Detect (from Home) | Key and chords live, saved to the songbook with one tap, bassline to tab |

## Play together

Settings > Play together connects devices with a 6-digit code. The leader's metronome and open song show on the others, and songs, setlists and grooves can be sent across. [PeerJS](https://peerjs.com)'s free service introduces the devices; no account or database. Pairing needs internet.

The leader also has a band mixer (each player's preset, EQ, compressor, reverb and volume) and can record every player at once; each device records its own instrument and sends it over, and the tracks arrive in Band > Recordings. Recordings there and in Songs > Recorder can be edited: choose a part to keep, silence, fade or make louder, set a track's pan, bass, treble and timing, and undo, plus compressor, reverb, echo, three-band tone, low cut, noise removal and presets. Players must switch on permission to be recorded or have their sound set.

The **Band** tab has a channel strip for each member: input, output, pad, low cut, gain, high, mid, low, reverb, pan, peak light and volume. A strip changes what that member hears on their own device; sound is not sent between devices. Choosing the output works in Chrome and Edge on computers, not on iPhone. **Test delay** in the mixer measures how late a player's sound would reach the leader.

## Website

Every push to `main` tests, builds and publishes the site through `.github/workflows/pages.yml`. In the repository, set **Settings > Pages > Source** to **GitHub Actions**. On GitHub's free plan the repository must be public.

## Install

- **Android:** open the site in Chrome and tap Install at the top, or menu > Install app.
- **iPhone:** open the site in Safari, then Share > Add to Home Screen.

## Data

There is no account or server. Everything stays on the device. Settings also changes the accent color, and picks which input to listen to (a cable or audio interface). Settings > Save backup exports everything except recordings and audio files. Once a recording or song is saved, the app asks the browser not to clear it when space runs low; Settings > Storage shows whether it agreed.

## Development

```
npm install
npm run dev
npm test
npm run build
```

## Song search

Play along can search [Audius](https://audius.co) without any setup, and plays YouTube videos from a pasted link. To search YouTube inside the app, make a YouTube Data API v3 key in Google Cloud, limit it to the site's address and to that API, and save it in this repository under Settings > Secrets and variables > Actions > Variables as `YOUTUBE_KEY`. The key ends up in the public website, so the limits matter. Google allows about 100 searches a day by default.

Search can also show the key, tempo and likely chords of a song, with data from [GetSongBPM](https://getsongbpm.com). Ask for a free key at [getsongbpm.com/api](https://getsongbpm.com/api) and save it in the same place as `GETSONG_KEY`. The service requires the link back to it in Settings, in the results and here, so keep them. It allows 3000 requests an hour for everyone together, and one search uses up to four.

## Developer

Developed by Jed Dausan.
