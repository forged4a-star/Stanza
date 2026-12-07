# Task 4 features: implementation plan

Spec: `docs/superpowers/specs/2026-12-07-task4-features-design.md`

## Global constraints
- No new native dependencies.
- The AI never writes lyrics. The caption only joins the writer's own title, credits and hashtags.
- TDD: core modules are tested first.
- Each feature gets one browser test, added to `scripts/e2e.sh`.
- Before every commit, run tsc and vitest. Commit to v1.1 with the session trailer.

## Interfaces
- **Migration 6** creates three tables:
  - `song_kits(song_id PK, data, updated_at)`
  - `coach_runs(id PK, song_id, section_id, score, data, created_at)`
  - `song_bands(song_id PK, data, updated_at)`
- **repo**:
  - `getKit`, `saveKit`
  - `addCoachRun`, `listCoachRuns(songId, sectionId?)`
  - `getBand`, `saveBand`
- **`core/kit/plan.ts`**:
  - `interface KitChoices { hook: boolean; sections: boolean; carousel: boolean; story: boolean; video: boolean; caption: boolean }`
  - `interface Kit { style: { presetId: string | null; spec: CardSpec | null }; choices: KitChoices; hashtags: string; checklist: { id: string; label: string; done: boolean }[]; postDate: string | null }`
  - `defaultKit()`, `parseKit(raw)`
  - `hookSection(doc) → Section | null`
  - `kitItems(doc, kit) → KitItem[]`, where `KitItem = { id; kind: 'card' | 'carousel' | 'story' | 'video' | 'caption'; name; sectionId?; lineIds: string[]; shape?: Shape }`
  - `videoLookFor(spec)`
  - `captionText(doc, kit, artist, handle)`
- **`core/coach/score.ts`**:
  - `interface Target { midi: number; start: number; end: number; line: number }`
  - `centsOff(hz, midi)` (octave-folded, range −600..600)
  - `melodyTargets(section, bpm, beatsPerBar)`
  - `keyTargets(keyName)` → the pitch classes in the key
  - `scoreRun(frames: { t; hz | 0 }[], targets) → { score; notes: NoteScore[]; lines: { line; score }[] }`
  - `scoreKeyRun(frames, pcs)`
  - `weakest(result, n)`
- **`core/band/*`**:
  - `Feel`, `Energy = 'low' | 'mid' | 'high'`
  - `renderDrum(kind, sr) → Float32Array`
  - `GROOVES[feel][energy] → { steps: 16; kick; snare; hat; open }`
  - `bassLine(chords, energy, bar)`
  - `arrange(doc, band) → { length; drums: { time; kind; gain }[]; notes: MixNote[] }`
  - `bounce(arr, sr, parts) → Float32Array`
  - `interface BandSettings { feel; energy: Record<sectionId, Energy>; mute: { drums; bass; chords }; level: {...} }`
  - `defaultBand(doc)`, `parseBand(raw)`

## Tasks
1. **Migration 6 and the repo functions.**
   - First write the failing repo tests: kit, coach runs and band round-trip, plus cascade on song delete.
2. **Release Kit core.**
   - Write the failing tests first: the hook pick (chorus, then most repeated, then first), the items for each choice, the video look mapping, a caption with the writer's text only (an empty hashtags field gives no trailing junk), and `parseKit` on garbage.
3. **Release Kit UI.**
   - Route `/kit/[songId]`, with `KitScreen` and a "Release kit" button in the Song tab's Export section.
   - It makes the cards through `exportCards`. Every item renders as a SceneSvg on the screen, so the phone's toDataURL can turn it into a PNG.
   - The video draft uses `useVideo.create(songId, { recordingId })` plus `timeLyrics`.
   - e2e `kit.e2e.cjs` checks:
     - the kit opens
     - the defaults are ticked
     - Make → downloads: hook, one card per section, carousel PNGs
     - the caption is copied and contains the title and the hashtags
     - the checklist ticks persist
4. **Coach core.**
   - Write the failing tests first: cents octave folding; a perfect synthetic singer scores ≥ 95; a singer detuned by 80 cents scores lower and lands in the "amber" band; silence scores 0 with coverage 0; key mode scores in-key notes ≥ 90; `weakest` orders correctly.
5. **Coach UI.**
   - The Coach sheet (`coach-*` ids) has a part picker, a lane view with target bars and the live pitch, results, and a history chart.
   - "Score a take" uses the same code.
   - e2e `coach.e2e.cjs` uses a fake mic WAV file, made by the test from a known melody, to sing a section with a drawn melody, and checks that a score appears and is saved in the history.
6. **Band core.**
   - Write the failing tests first: drums are finite and peak below 1, and the kick's energy is low-frequency; grooves have 16 steps and High is busier than Low; the bass follows chord roots; arrange's length equals bars × the bar length; bounce is finite, peaks at ≤ 0.98, and a muted part leaves silence where only it played.
7. **Band UI.**
   - The Band sheet in the Music tab (`band-*` ids) has feel chips, energy per part, mute and level controls, Play/Stop through the mixdown chunks, and "Bounce to a take".
   - e2e `band.e2e.cjs`: pick a feel → bounce → a take named "Band – <feel>" appears in Takes, and the WAV's duration is about the song's length.
8. **Verify and ship.**
   - Run every suite, tsc and vitest. Update STATUS.md, commit and push, then build the APK.

## Review focus
- The kit on a phone saves N cards in a row (gallery permission is asked once).
- Coach scoring under real microphone noise. Unvoiced frames must not count as misses.
- Band bounce memory for a 4-minute song: about 10 M samples at 44.1 kHz mono, which is fine. Render in chunks.
