# Protect saved data Implementation Plan

**Goal:** ask the browser to keep saved recordings and songs, and show the result in Settings.
**Architecture:** `src/lib/storage.ts` wraps the Storage API; `files().put` calls it after a successful save; Settings reads it.
**Spec:** docs/superpowers/specs/2026-12-24-protect-saved-data-design.md

## Global Constraints
- The request never delays or breaks a save. No Storage API: nothing new shown.
- Saved data and its format do not change.

## Review Focus
- Storage API missing or throwing: saves work, Settings hides the group.
- An empty multitrack project: no request.
- iPhone, saved in Safari, then installed: the installed app starts empty, so the advice says to download first.

## Task 1: storage helpers (test: tests/storage.test.ts)
- `protect(): Promise<void>`, `storageInfo(): Promise<{ used: number; kept: boolean } | null>`, `worthKeeping(x: object): boolean`, `sizeText(bytes: number): string`
- [x] Failing tests, implement, pass, commit

## Task 2: save hook, Settings group, README, version 2.4.0
- [x] `files().put` calls `protect()` after the save when `worthKeeping(x)`
- [x] "Storage" group in Settings; asks on open if files were already saved
- [x] `npm test`, `npm run build`, check in the browser, commit, push
