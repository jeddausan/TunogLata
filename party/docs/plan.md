# Salubong implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Test first.

**Goal:** the app in `docs/design.md`. **Architecture:** pure logic in `src/lib/`, React screens in `src/ui/`, hash addresses. **Tech:** React, TypeScript, Vite, vite-plugin-pwa, vitest. **Spec:** `docs/design.md`

## Global constraints
Works offline; no server or accounts; English; saved data under `salubong.v1`; 48px touch areas; Reduce Motion stops fireworks.

## Review Focus
1. A game code typed or linked in lower case or with spaces gives the same card.
2. A broken saved state or blocked storage must not blank the app.
3. Raffle names with blank lines or repeats are cleaned.
4. The countdown on 1 January shows the greeting, not 364 days.
5. Timers stay right after the phone sleeps (use end times, not ticks).

## Tasks
- [x] 1. Bingo: `cardFor(game: string, card: number): number[][]` (5 columns, 0 = free), `hasBingo(card, called: number[]): boolean`, `drawOrder(rand): number[]`, `cleanCode(s): string`. Tests: `tests/bingo.test.ts`.
- [x] 2. Time and raffle: `countdown(now: Date): {newYear: boolean, year: number, days, hours, minutes, seconds}`, `names(text): string[]`, `pick(all, drawn, rand): string | null`. Tests: `tests/party.test.ts`.
- [x] 3. Screens, saved state, offline, icons.
- [x] 4. Check in a real browser at phone and laptop sizes; fix; commit and push.
