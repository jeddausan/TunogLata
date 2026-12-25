# KLÉVO: notes for Claude

Installable web app (PWA) for musicians, mainly bass guitarists. Developer: Jed Dausan. The README lists the screens.

- Live site: https://jeddausan.github.io/TunogLata/
- A push to `main` runs the tests, builds and publishes in about a minute (`.github/workflows/pages.yml`). Raise `version` in `package.json` with each release; Settings shows it.
- Before pushing: `npm test` and `npm run build` (this also type-checks).
- Jed asked for finished changes to be committed, pushed and published without asking: once tests and build pass, merge into `main`, push, and check that the publish run succeeded. This doesn't cover starting ideas that aren't approved.

The app was called TunogLata, then KYVON. The repository, web address, storage keys, database, backup marker and pairing prefix keep the old name so saved data and old backups still work: don't rename them.

## Stack

React, TypeScript, Vite, vite-plugin-pwa, vitest, Web Audio. No server, accounts, database, UI library or Tailwind (Play together uses PeerJS's public service only to pair devices). English only.

- `src/lib/`: logic without UI. `src/ui/`: screens; `kit.tsx` has the shared controls. `src/style.css`: all design tokens are at the top.
- Settings and saved items: localStorage `tunoglata.v1`. Every field goes through `clean()` in `src/lib/store.ts`, so add new fields there or they are lost. Never break data people already saved.
- Saving goes through `sync()`, which merges with what another open tab saved (`src/lib/merge.ts`): a new saved list or record must be added to `LISTS` or `RECORDS` there. Sound and tempo settings stay per tab. The last good data is kept in `tunoglata.v1.last`, unreadable data in `tunoglata.v1.damaged`.
- Recordings and song files: IndexedDB `tunoglata`, version 2 (`takes`, `tracks`, `projects`).

## Design rules

- The look follows the laptop picture Jed sent (December 2026): near-black navy page, slate-navy cards with a thin border, blue and orange each with one job. Dark only, no cream look, font Inter. Keep the UI compact and the header fixed.
- Blue (`--blue`) is where you are and what is chosen: the current tool, tab, accented beat, daily goal. Orange (`--main`, default `#FF7A4F`) is what acts, plays or is switched on. Settings changes only the orange, never the blue. No colour sweeps or glows. Buttons on cards are a shade lighter than the card.
- The logo (`public/mark.svg`) is redrawn from the same picture: a light gray pick with a guitar. The app icons and `public/launch/` pictures are drawn from it, so change them together.
- Laptop: search is in the top bar (Ctrl K or ⌘K, `TopSearch` in `src/ui/Finder.tsx`) and Settings is also at the bottom of the side menu. Phone: search is on Home.
- Spacing: only 8, 16 and 24px. 8px inside a group, 24px between groups. One margin for everything. Equal padding on every side of a card. 8px between buttons.
- Cards and buttons in one group are the same size (Jed's rule): equal heights in a row, equal widths, 8px corners. Only pop-ups have 16px corners.
- Buttons need a 48px touch area. Most are drawn 40px tall with an invisible 4px extension, because the first version looked too big on a phone.
- Animation: always ease-out, never linear. 200 to 300ms. List items appear a few milliseconds apart. Buttons press to 0.96 and spring back. Menus open from the button tapped.
- Wide screens (960px and up, at least 560px tall): the tools are a side menu and screens marked `split` show two `.col` columns. Below that, the phone layout; check both.
- `tests/spacing.test.ts` checks many of these rules.
- No generic AI-template looks (Jed's standard): every element has a job; each section is one card (`.block`), not boxes inside boxes; no decoration, stats or motion that do nothing. The background is a quiet navy shade, not flat (phone and laptop) and without coloured glows.
- The phone's bottom bar holds at most five tools (Jed's rule): Home, Tuner, Metronome, Band, Songs. Jam and Practice are reached from Home; the laptop side menu lists all seven.
- Simple words in the UI, and errors that say what to do next.

## Things that are easy to break

- **Launch animation** (`index.html`, `src/main.tsx`): iPhone shows its own still picture first, so the animation waits until the page is visible, plus 450ms when installed. After a self-refresh it is skipped only if it already played. Reduce Motion turns it off on purpose.
- **Never lose work:** leaving the Recorder keeps the take (`leave` in `src/ui/Studio.tsx`, never `halt`). Sheets with typed text pass `dirty`. Every delete uses `Delete` or `useUndo`, which offer Undo; a delete outside the store returns how to put it back.
- **Updates:** the page reloads itself for a new version only within 20 seconds of opening and if nothing was touched.
- **iPhone audio:** sound must start from a tap. The count-in plays and pauses the song during the tap so that it may start later (`unlock` in `src/ui/PlayAlong.tsx`).
- **One microphone:** phones silence the first stream when a second opens. Always go through `openMic`, which shares one (`borrowInput` in `src/lib/input.ts`).
- **Click with a song:** mixed into the recording (`src/lib/beats.ts`), not played beside it, so it cannot drift. It assumes four beats to a bar.
- **Band count-in** (`src/lib/countin.ts`): the leader sends the start time and tempo, and each device clicks on its own clock. Recording starts 0.1 seconds before beat 1 (`EARLY`), so early notes keep their start. A metronome that is already playing is the click, so there is never a second one.
- **Redo a part** (Recorder and Band, Recordings, under Edit): replaces only the chosen part, at the old part's loudness, with Undo. Leaving half way or a silent microphone must keep the old part.
- **Keys of searched songs:** GetSongBPM gives key and tempo, never chords (`src/lib/songkey.ts`). Its key goes in the address, because a header is refused from a website. It requires the links back to it (Settings, results, README, `index.html`): removing them closes the account. Likely chords come from the key alone, so always call them likely.
- **YouTube:** plays only in its own player. The app cannot hear it, so there are no chords, key change, bass level or click. Speeds are 50, 75, 100 and 125%. Never download its audio.
- **Audius:** no key needed. Songs are held in memory only, never saved, and the artist is always credited with a link.

## Not confirmed yet

- YouTube playback on a real phone. YouTube refused to play in the test browser.
- The count-in starting a song by itself on an iPhone.
- Tuner, recorder timing and exercise scoring with a real bass.
- The Band tab (mixer, inputs and outputs, recording) on real phones, instruments and the real pairing service.
- Band count-in and redoing a part on real phones: tested only in a browser with made-up sound. Phones with Bluetooth sound will hear the click late.
- Key and tempo of searched songs: needs the repository variable `GETSONG_KEY` (see the README), then a new publish run. Built from the service's documentation and never tried with a real key.
- YouTube results inside the app: needs the repository variable `YOUTUBE_KEY` (see the README), then a new publish run.

## Ideas offered, not approved

Ask before building any of these: foot pedal for stage mode, sharing songs and setlists by link, backing tracks that change key on each repeat, export to audio, MIDI or PDF, a bass tab player for the user's own files, a beginner bass course.
