# One Stanza Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Merge the piano chord app into Stanza as one app, with each world's background styling everything inside it.

**Architecture:** The chord app's pure code (theory, notation, drills, lessons, review plan, share codes) is ported to `src/core/studio/`. Its state lives in one `studio` record in the settings table with an add-only merge, so sync can combine devices. Screens are new React Native code. The theme is derived from the current world's background and keeps the existing `Theme` shape, so every existing screen follows it.

**Tech Stack:** Expo SDK 58, React Native 0.88, TypeScript, expo-router, zustand, SQLite, react-native-svg, react-native-audio-api, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-25-one-stanza-design.md`

## Global Constraints
- Package `app.stanza.songwriter`; migrations only add; never edit `ios/` or `android/`.
- Text contrast at least 4.5:1 on every background, light or dark.
- The app never writes lyrics, prose or dialogue.
- Codes `MTS1.`, `stanza-strum/`, `stanza-card/` still open.
- No new native modules.
- `src/stress.test.ts` has time limits: run it on its own, not beside a build.

## Review Focus
- A share code cut short or changed by a chat app: refused with a message, nothing saved.
- A world whose photo background was deleted from the phone: falls back to its colour.
- Leaving a screen or the app with a key or macro held: the note stops.
- Syncing two devices that each made progress: nothing goes backwards; deleted macros stay deleted.
- A song with repeats exported, transposed, or played by the band: same length everywhere.

### Task 1: Music core
**Files:** Create `src/core/studio/{theory,staff,plan,picker,drills,tune}.ts`, `src/core/studio/content/{lessons,glossary,tips}.ts`; tests beside them.
**Produces:** `T` (theory), `staffSvg(opts, colors): string`, `Plan`, `Picker.next`, `DRILLS`, `LESSONS`, `UNITS`, `GLOSSARY`, `TIPS`.
- [ ] Failing tests: `T.detect([60,64,67]).title === 'C'`, `[52,60,67]` → `C/E`; `LESSONS.length === 44`, 132 end questions, 85 glossary, 56 tips; every lesson note string parses and every `see` heading exists; `Plan.hit` waits 1, 3, 7, 16, 35 days; staff SVG for every lesson example has no `NaN` or `undefined`.
- [ ] Port, pass, commit.

### Task 2: Studio state and share codes
**Files:** Create `src/core/studio/progress.ts`, `src/store/studio.ts`, `src/core/share/code.ts`; modify `src/sync/syncFile.ts`.
**Produces:** `Studio` record; `mergeStudio(a, b): Studio`; `encodeShare({macros, songs, strums, cards}): string` (`STZ1.` prefix); `decodeShare(text): Shared | {error} | null`.
- [ ] Failing tests: an `MTS1.` code made by the old app opens; a changed character gives `{error}`; a code inside a longer message, with line breaks added, opens; merge keeps the higher score, the later review and the deletions.
- [ ] Implement, sync file round trip, commit.

### Task 3: World backgrounds and theme
**Files:** Modify `src/db/schema.ts` (migration 12: `worlds.background TEXT NOT NULL DEFAULT ''`), `src/db/worlds.ts`, `src/ui/theme.ts`, `src/ui/themeEngine.ts`; create `src/core/worlds/background.ts`, `src/ui/Backdrop.tsx`.
**Produces:** `Background = {kind:'preset'|'color'|'photo', …}`; `parseBackground(raw, worldId)`; `themeFromBackground(bg, custom, palette): Theme`; `<Backdrop>`.
- [ ] Failing tests: every ready-made background and 200 random colours pass contrast; junk text gives the world's default; upgrade from schema 11 keeps all worlds.
- [ ] Implement, commit.

### Task 4: Opening, world page, no bars
**Files:** Rewrite `src/app/{index,worlds,home}.tsx`, `src/app/world/[id]/index.tsx`; replace the bottom bar.
- [ ] Browser test `e2e/one.e2e.cjs`: opens on worlds; painting one world changes it and not another; the colour follows into a song; no bottom bar.
- [ ] Implement, look at screenshots, commit.

### Task 5: Live sound, piano, macros
**Files:** Create `src/audio/live.ts`, `src/features/piano/{Keyboard,PianoDock,Macros}.tsx`; modify `src/core/audio/synth.ts` (add `epiano`, `organ`, `strings`), `src/app/_layout.tsx`.
**Produces:** `noteOn(id, midi, vel)`, `noteOff(id)`, `allOff()`; `usePiano().open({onChord, onNotes})`.
- [ ] Failing tests: re-striking an id stops the old voice; `allOff` leaves no voices; each new sound is finite and starts and ends at silence.
- [ ] Implement; browser test for naming, macros, and adding a chord to a song; commit.

### Task 6: Play page (scales and loop grid)
**Files:** Create `src/app/play.tsx`, `src/features/play/*`, `src/core/studio/loop.ts`.
- [ ] Tests: loop to melody notes, swing timing, undo. Implement, commit.

### Task 7: Songs take in the chord app's songs
**Files:** Migration 13 (`sections.repeats INTEGER NOT NULL DEFAULT 1`, `songs.feel TEXT NOT NULL DEFAULT ''`); `src/core/model.ts`, `src/db/repo.ts`, band, exports, transport; import sheet; `src/core/audio/patterns.ts` (add `charleston`, `offbeat`, `ballad`).
- [ ] Tests: ×2 doubles length in player, band, MIDI and overview; paste box takes a share code; commit.

### Task 8: One chord picker and one progression list
- [ ] Tests: 21+ types all parse and play; no duplicate progressions. Add inversions, mood, staff and tap pads. Commit.

### Task 9: Learn
**Files:** Create `src/app/learn/{index,lesson/[id],ear,review,tips}.tsx`, `src/features/learn/*`.
- [ ] Browser test: finish a lesson; a miss comes back in review; each of the 9 exercises runs a round. Commit.

### Task 10: Appearance, search, progress, daily card
- [ ] One Appearance page; remove old styles, looks and layout screens with their tests. One search including lessons and glossary. One progress page. Commit.

### Task 11: Verify and release
- [ ] Type check, all unit tests, all browser suites, screenshots of each new screen, upgrade test from a v1.1 database, STATUS.md. Push, then build the APK on GitHub.
