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

Jed's seven rules (December 2026) come first. Every new screen follows them, and `tests/spacing.test.ts` checks them:

1. **Spacing scale:** only 4, 8, 16, 24 and 48px. 4 between a label and its control, 8 inside a group, 16 for card padding and the page margin, 24 between groups, 48 at the end of a page.
2. **One typeface, three weights, one type scale:** Inter at 500, 600 and 700. Sizes come from the tokens `--f1` to `--f8` (12, 14, 16, 20, 28, 48, 72, 112px); the last two are only for the tuner's note. The stage text follows the size the user picked, and tab uses a monospace font only so its columns line up.
3. **Neutral base and one accent:** near-black navy page, slate-navy cards, light text. Orange (`--main`, default `#FF7A4F`, changed in Settings) is the only accent: what acts, plays or is switched on. Where you are and what is chosen is neutral: a lighter fill with a light border (`--chosen`, `--chosen-line`). Red (recording, clipping, errors) and green (in tune, right, a good level) are signals, never decoration. No colour per track or knob. The one exception is the Sequencer in Jam (Jed's choice): kick, snare, hi-hat, open hat, perc/clap and bass each have their own colour (`--p-kick` to `--p-bass`), which the accent slider does not change.
4. **Soft shadows:** one shadow (`--lift`), only on what floats above the page. Small blur, low opacity. No glows.
5. **One radius family:** `--r` (8px) for cards, controls and pop-ups, `--r-s` (4px) for small marks inside them, `--r-full` for round controls.
6. **Icons for recognition, not decoration:** the bars, the tool list, transport buttons, instruments and warnings. No icon beside words that already say it.
7. **Align to a visible grid, every time:** parts of a screen share the same left and right edges. On a laptop the top search, tabs, bottom buttons and cards all sit on the two-column (Home: four-column) grid.

- Dark only, no cream look. Keep the UI compact and the header fixed. No colour sweeps. Buttons on cards are a shade lighter than the card. Colours in components come only from the tokens at the top of `src/style.css`.
- The logo (`public/mark.svg`) is redrawn from the same picture: a light gray pick with a guitar. The app icons and `public/launch/` pictures are drawn from it, so change them together.
- Laptop: search is in the top bar (Ctrl K or ⌘K, `TopSearch` in `src/ui/Finder.tsx`) and Settings is also at the bottom of the side menu. Phone: search is on Home.
- One margin for everything. Equal padding on every side of a card. 8px between buttons.
- Cards and buttons in one group are the same size (Jed's rule): equal heights in a row, equal widths.
- **No big buttons on desktop (Jed's rule):** a button is as wide as its words (at least 120px, 160px for the main one), 40px tall, and starts at the left edge. Buttons in one group share a width. Only list rows, tabs and tiles fill a column. Phones keep the full-width main button.
- Buttons need a 48px touch area. Most are drawn 40px tall with an invisible 4px extension, because the first version looked too big on a phone.
- Animation: always ease-out, never linear. 200 to 300ms. List items appear a few milliseconds apart. Buttons press to 0.96 and spring back. Menus open from the button tapped; a full-width pop-up on a phone slides up from the bottom and back down.
- **Motion that helps while playing** (`tests/motion.test.ts`): a beat flashes on the click, larger on an accent; a string pulses once when it gets in tune (`landed`); a new chord comes up from "Next", which lights up a beat before (`NowChord`); the stage light blinks at the song's tempo; a Sequencer hit pops as it sounds. Beats take their time from the sound's clock, and only `transform` and `opacity` move. No confetti, bouncing icons or counting numbers.
- **Lists and tabs:** the highlight of `Seg` slides from the option it leaves. A deleted item fades while the rest closes the gap, and Undo brings it back the same way (`src/lib/glide.ts`, run by `useUndo`). The delete itself is never delayed: only a leftover is drawn. Practice's week bars grow once when it opens.
- Wide screens (960px and up, at least 560px tall): the tools are a side menu and screens marked `split` show two `.col` columns. Below that, the phone layout; check both.
- A phone on its side (at least 640px wide, under 560px tall): the tools move to the left edge, and split screens keep two columns. The Tuner's strings and the Metronome's beats must fit above the bottom button.
- On a phone the top bar shows the logo and the name of the tool; KLÉVO is written there only on Home. A laptop keeps KLÉVO there and has a page title.
- Laptop lists with details (Exercises) show the list on the left and the chosen item on the right.
- No generic AI-template looks (Jed's standard): every element has a job; each section is one card (`.block`), not boxes inside boxes; no decoration, stats or motion that do nothing. The background is a quiet navy shade, not flat (phone and laptop) and without coloured glows.
- **Background and cards (Jed's choice):** four faint bass strings sway slowly behind every screen (`src/ui/Backdrop.tsx`), and cards are see-through (`--glass`, 55% solid) so they show. Small gray text straight on the page uses the lighter `--loose`, because a string can pass right behind it; brighter strings or clearer cards than this make text hard to read, and `tests/spacing.test.ts` checks it. This is the one motion that never stops, so it eases in and out over 10 seconds or more, moves only by `transform` (no work for the sound's thread) and stops with Reduce Motion. Pop-ups and the mixer stay solid.
- **Frosted bars:** the top bar, a phone's bottom bar and the bar of buttons above it are `--bar` with an 8px blur; side menus stay solid. Write only `backdrop-filter`: with `-webkit-backdrop-filter` beside it, the build drops the standard one and the blur is gone.
- Cards and bars turn solid with Reduce Transparency or Increase Contrast. An iPhone only tells websites about Increase Contrast.
- **Letter spacing goes with the size:** `--s1` to `--s8`, next to `--f1` to `--f8`. Exceptions: tab, KLÉVO and the band's code.
- The phone's bottom bar holds at most five tools (Jed's rule): Home, Tuner, Metronome, Band, Songs. Jam and Practice are reached from Home; the laptop side menu lists all seven.
- Simple words in the UI, and errors that say what to do next.

## Things that are easy to break

- **Launch animation** (`index.html`, `src/main.tsx`): iPhone shows its own still picture first, so the animation waits until the page is visible, plus 450ms when installed. After a self-refresh it is skipped only if it already played. Reduce Motion turns it off on purpose.
- **Addresses** (`src/lib/route.ts`): each screen has one (`#songs/book`; Home has none), so Back, Refresh and the browser tab's name work. Tools are pushed to the history; tabs inside a tool replace each other. Back closes the top pop-up first, through its `cancel` event, so typed text is still asked about. New screens go in `NAV`.
- **A screen that crashes** shows `Guard` (`src/ui/Guard.tsx`), and the rest of the app keeps working.
- **Never lose work:** leaving the Recorder keeps the take (`leave` in `src/ui/Studio.tsx`, never `halt`). Sheets with typed text pass `dirty`. Every delete uses `Delete` or `useUndo`, which offer Undo; a delete outside the store returns how to put it back.
- **Dragging a pop-up down** closes it on a phone (`src/lib/drag.ts`, `Sheet` in `src/ui/kit.tsx`). Sliders, text fields, necks and scrolled content keep their own touches, and typed text is still asked about.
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
- Dragging pop-ups closed on real phones: tested only with made-up touches in a browser.
- Band count-in and redoing a part on real phones: tested only in a browser with made-up sound. Phones with Bluetooth sound will hear the click late.
- Key and tempo of searched songs: needs the repository variable `GETSONG_KEY` (see the README), then a new publish run. Built from the service's documentation and never tried with a real key.
- YouTube results inside the app: needs the repository variable `YOUTUBE_KEY` (see the README), then a new publish run.

## Ideas offered, not approved

Ask before building any of these: foot pedal for stage mode, sharing songs and setlists by link, backing tracks that change key on each repeat, export to audio, MIDI or PDF, a bass tab player for the user's own files, a beginner bass course.
