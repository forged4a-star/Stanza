# Lyric Video ("Edit") Maker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A lyric-video editor in Stanza that times lyrics to a sung take, animates them (entrances, word accents, look shifts, an intensity slider that drives effects), cuts the writer's clips automatically, and exports a vertical MP4 (or a CapCut overlay) on Android and on the PC.

**Architecture:**
- Pure TypeScript in `src/core/video/` turns a saved *video project* into a *render plan*: one entry per frame at 30 fps, holding the clip, transform, word states and flash. That plan is the only source of truth.
- The in-app preview draws the plan with React Native views.
- The PC export draws it on a canvas and encodes with WebCodecs through Mediabunny.
- The Android export is a local Expo module in Kotlin. It composes the clips with Media3 Transformer and draws the lyric layer from the same plan with Android Canvas.

**Tech Stack:** Expo SDK 58 (CNG), React Native 0.88, TypeScript, Vitest, Playwright, SQLite (expo-sqlite / node:sqlite in tests), expo-image-picker, expo-media-library, expo-video, expo-video-thumbnails, mediabunny 1.66.3 (web), AndroidX Media3 Transformer and Effect 1.8.0 (Kotlin).

**Spec:** `docs/superpowers/specs/2026-12-07-lyric-video-design.md`

## Global Constraints

- **Output:**
  - 1080×1920 at 30 fps, at most 90 seconds. Longer selections are refused with a message.
  - Finished video and the green and black overlays: H.264 video with AAC audio in an MP4.
  - Transparent overlay: PC only, VP9 with alpha in a WebM, with Opus audio.
- Offline only. Nothing uploads.
- Nothing writes, completes or suggests lyrics. The video reads the song and never changes it.
- Expo CNG: never create or edit `android/` or `ios/`. Native code lives in `modules/stanza-video/`.
- **Installing packages:** `npx expo install` is blocked in this environment. Install with npm at exactly these versions:
  - expo-image-picker `~58.0.10`
  - expo-media-library `~58.0.14`
  - expo-video `~58.0.14`
  - expo-video-thumbnails `~58.0.3`
  - mediabunny `1.66.3`

  Then check that `git diff package-lock.json` only adds those packages and their own dependencies, and run `npm ci --dry-run --legacy-peer-deps`. If npm rewrites unrelated entries, restore the lockfile and add only the new entries.
- **Web tests:** `.web.ts` files are used by the web build only. Vitest tests import only `src/core/**` and `src/db/**`.
- **Commits:** every commit message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01V5wgDqrXHNzmTiN2XYFqku
  ```
  Commit and push to branch `v1.1`.
- **Before declaring a task done:** `npx tsc --noEmit` and `npx vitest run` pass. UI tasks also pass their e2e suite against `EXPO_OFFLINE=1 CI=1 npx expo export --platform web --output-dir dist-e2e`, served by `node e2e/serve.mjs dist-e2e 8081`.
- **Copy:** plain words in the UI, no jargon: "Time my lyrics", "Lyric video", "Overlay for CapCut", "Green screen", "Black (Screen blend)", "Transparent (PC only)".

## Review Focus

1. **Audio with no singing** (silence, or noise only), or a take shorter than the lyrics: timing returns every unmatched line flagged as untimed, with no crash. The editor shows "We couldn't hear these lines" with a Place by hand button. *(Task 3 test `untimed lines when the take stops early`, Task 3 test `silence gives no timings`.)*
2. **A selection longer than 90 seconds:** setup refuses it with "Pick up to 90 seconds" and never builds a plan. *(Task 7 test `refuses more than 90 seconds`.)*
3. **A clip file that is missing or cannot be decoded at export:** that clip is skipped and the neighbouring clips cover its time. The export finishes and lists the skipped clip. *(Task 5 test `cuts skip unavailable clips`; Task 12 e2e step.)*
4. **Finished video with zero clips:** the background falls back to the look's solid colour instead of failing. *(Task 7 test `no clips falls back to solid background`.)*
5. **A line or single word too wide for the frame:** it wraps, or shrinks down to 60% of the size. It never draws outside the 1080-pixel width minus 80 pixels of margin on each side. *(Task 6 test `long word shrinks to fit`.)*

---

## File structure

| File | Responsibility |
|---|---|
| `src/core/video/types.ts` | All video-project and plan types |
| `src/core/video/lyrics.ts` | Lines and words of the chosen sections; keeping timings when lyrics change |
| `src/core/video/align.ts` | Timing lyrics to sung audio |
| `src/core/video/draft.ts` | Automatic accents and intensity |
| `src/core/video/intensity.ts` | Intensity bands → effects; resolving line and word intensity |
| `src/core/video/cuts.ts` | Clip cut list (line or beat mode, rapid bursts, seeded randomness) |
| `src/core/video/looks.ts` | Looks, entrances, accents → per-frame word state; the shared line-layout rule |
| `src/core/video/plan.ts` | `buildPlan` (project → frames) and `planForNative` (compact JSON) |
| `src/db/schema.ts`, `src/db/repo.ts` | Migration 4: the `videos` table, plus list, get, save and delete |
| `src/video/media.ts` / `media.web.ts` | Pick, copy, resolve and delete clips and imported audio |
| `src/video/exporter.ts` / `exporter.web.ts` | `exportVideo()`: the native module on the phone, Mediabunny on the web |
| `src/video/drawFrame.web.ts` | Canvas drawing of one plan frame (web export) |
| `src/store/video.ts` | Zustand store for the open video project (load, edit, autosave) |
| `src/app/video/[id].tsx` | Video editor route |
| `src/features/video/*` | `SetupStep`, `Preview`, `Timeline`, `WordSheet`, `LineSheet`, `ClipsPanel`, `LookPanel`, `ExportSheet`, `VideoList` |
| `modules/stanza-video/` | Expo module: `expo-module.config.json`, `android/build.gradle`, `index.ts`, Kotlin in `android/src/main/java/app/stanza/video/` |
| `e2e/video.e2e.cjs` | Browser suite for setup, timing, editing, preview and PC export |

---

### Task 1: Video project model and storage

**Files:**
- Create: `src/core/video/types.ts`
- Modify: `src/db/schema.ts` (append migration 4), `src/db/repo.ts` (append a videos section)
- Test: `src/db/repo.test.ts` (append), `src/core/video/types.test.ts`

**Interfaces:**
- Produces, in `types.ts`:
  ```ts
  export type Entrance = 'pop' | 'slide' | 'type' | 'fade' | 'bounce';
  export type Accent = 'grow' | 'shake' | 'glow' | 'flash' | 'alone';
  export type LookId = 'bold' | 'clean' | 'hand' | 'mono' | 'big';
  export type Background = 'clips' | 'green' | 'black' | 'transparent';
  export interface WordTiming { lineId: string; word: number; start: number; end: number }   // seconds from sound start
  export interface LineState { lineId: string; entrance?: Entrance; intensity?: number; untimed?: boolean; confidence?: number; text: string }
  export interface WordState { lineId: string; word: number; accent?: Accent; intensity?: number }
  export interface Shift { at: number; look: LookId }
  export interface ClipRef { id: string; kind: 'video' | 'photo'; file: string; duration: number; pinnedLineId?: string; missing?: boolean }
  export interface SoundRef { kind: 'take' | 'file'; recordingId?: string; file: string; start: number; end: number }
  export interface VideoProject {
    id: string; songId: string; title: string;
    sectionIds: string[]; sound: SoundRef | null;
    timings: WordTiming[]; lines: LineState[]; words: WordState[];
    look: LookId; shifts: Shift[];
    clips: ClipRef[]; cutMode: 'lines' | 'bars'; barsPerCut: 1 | 2; beatOffset: number; bpm: number | null; seed: number;
    background: Background;
    createdAt: number; updatedAt: number;
  }
  export const MAX_SECONDS = 90; export const FPS = 30; export const WIDTH = 1080; export const HEIGHT = 1920;
  export function newProject(songId: string, title: string, now?: number): VideoProject
  export function parseProject(json: string): VideoProject | null   // drops unknown fields, clamps intensities 0..100
  ```
- Produces, in `repo.ts`:
  `listVideos(d, songId): Promise<{id,title,updatedAt}[]>`, `getVideo(d, id): Promise<VideoProject|null>`, `saveVideo(d, p: VideoProject): Promise<void>` (upsert; sets `updatedAt`), `deleteVideo(d, id): Promise<VideoProject|null>` (returns the deleted project so the caller can remove its clip files).

- [ ] **Step 1: Write failing tests.**
  - `types.test.ts`:
    - `newProject defaults`: `look 'bold'`, `cutMode 'lines'`, `barsPerCut 2`, `background 'clips'`, `seed` an integer, `sound null`.
    - `parseProject clamps and rejects`: an intensity of 140 becomes 100 and −5 becomes 0; `parseProject('nope')` returns `null`.
  - `repo.test.ts` `describe('videos')`:
    - save, then list, then get round-trips.
    - deleting returns the project, and `getVideo` is then null.
    - deleting the song cascades.
    - `user_version` is ≥ 4.
- [ ] **Step 2: Run** `npx vitest run src/core/video/types src/db` and expect FAIL.
- [ ] **Step 3: Implement.**
  - Migration 4:
    ```sql
    CREATE TABLE videos (
      id TEXT PRIMARY KEY NOT NULL,
      song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT '',
      data TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX videos_song ON videos(song_id, updated_at);
    ```
  - Repo functions as in the Interfaces block. Store JSON in `data`.
  - Update the existing `user_version` assertion from ≥3 to ≥4.
- [ ] **Step 4: Run** the same command and expect PASS.
- [ ] **Step 5: Commit:** `feat(video): project model and videos table`.

### Task 2: Lyrics of the chosen sections, and keeping timings when lyrics change

**Files:**
- Create: `src/core/video/lyrics.ts`
- Test: `src/core/video/lyrics.test.ts`

**Interfaces:**
- Consumes: `SongDoc` and `analyzeLine(text) → { words: { text, firstSyl, sylCount }[], syllables }` from `src/core/phonetics/line.ts`.
- Produces:
  ```ts
  export interface VideoLine { lineId: string; sectionId: string; text: string; words: { text: string; syllables: number }[] }
  export function videoLines(doc: SongDoc, sectionIds: string[]): VideoLine[]            // only non-empty lines, song order
  export function consecutive(doc: SongDoc, sectionIds: string[]): boolean               // ids form one unbroken run
  export function reconcile(p: VideoProject, lines: VideoLine[]): VideoProject             // keep/flag
  ```
  `reconcile` rules:
  - A line whose word list (case-insensitive, punctuation stripped) equals its stored `LineState.text` words keeps its timings.
  - A changed line loses its `WordTiming`s and `WordState`s and gets `untimed: true`.
  - A line no longer in the song is removed.
  - A new line is added with `untimed: true`.

- [ ] **Step 1: Write failing tests.**
  - `videoLines skips blank lines and keeps order`
  - `words carry syllable counts`: "beautiful day" gives `[3, 1]`.
  - `consecutive`: true for `[v1, ch]`; false for `[v1, v2]` with a chorus between them.
  - `reconcile keeps unchanged lines`
  - `reconcile flags an edited line and drops its timings`
  - `reconcile adds new lines as untimed`
  - `reconcile ignores case and punctuation changes`: "Fall, again!" matches "fall again".
- [ ] **Step 2: Run** `npx vitest run src/core/video/lyrics` and expect FAIL.
- [ ] **Step 3: Implement** the three functions with the signatures above.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit:** `feat(video): lyric lines and timing reconcile`.

### Task 3: Timing lyrics to sung audio

**Files:**
- Create: `src/core/video/align.ts`
- Test: `src/core/video/align.test.ts`, with a synthetic singer in `src/core/video/testSinger.ts` (test-only helper)

**Interfaces:**
- Consumes: `VideoLine[]` (Task 2); `pitchTrack` from `src/core/dsp/pitch.ts`; `onsetEnvelope` from `src/core/dsp/analyze.ts`; `resample` from `src/core/dsp/fft.ts`.
- Produces:
  ```ts
  export interface AlignResult {
    timings: WordTiming[];
    lines: { lineId: string; confidence: number; untimed: boolean }[];
    /** per-word loudness 0..1 and held length in seconds, for the draft */
    wordFeatures: { lineId: string; word: number; loudness: number; held: number; pitch: number | null }[];
  }
  export function alignLyrics(lines: VideoLine[], samples: Float32Array, sampleRate: number): AlignResult
  ```
- `testSinger.ts`:
  ```ts
  export function sing(plan: { line: { syllableStarts: number[]; syllableLen: number }[] }, sr?: number): Float32Array
  ```
  Each syllable is a voiced tone (a 220 Hz harmonic tone with a 15 ms attack) of `syllableLen` seconds, starting at the given times. Everything else is silence.

**Algorithm (decided here):**
1. Resample to 16 kHz.
2. Pitch track with a hop of 10 ms. Voiced frames have `freq > 0`.
3. Onset envelope with hop 160. Candidate syllable starts are local maxima above the median plus 0.5 × MAD, inside voiced regions or within 30 ms before one. Pitch jumps of more than 1.5 semitones inside a voiced run are also candidates.
4. Gaps are silences of at least 180 ms.
5. Dynamic programming over (syllable i, candidate j), monotonic.
   - Cost of a match: `1 − strength(j)`.
   - Skipping a candidate costs 0.3.
   - Leaving a syllable unmatched costs 2.0.
   - A line's first syllable landing right after a gap gets a bonus of −0.5.
   - A syllable shorter than 60 ms (to the next candidate) costs 0.5.
6. A word's start is its first syllable's matched time. Its end is the next word's start, capped at the end of its voiced run.
7. A line's confidence is the mean of `strength` over its matched syllables, multiplied by the fraction of its syllables matched.
8. A line is `untimed` if under half of its syllables matched, or if the audio ran out. Untimed lines get no timings.
9. Silence, meaning no voiced frames at all, returns every line untimed.

- [ ] **Step 1: Write failing tests** using `sing()`:
  - `places every word within 80 ms`: three lines totalling 14 syllables, 0.25 s apart, 0.6 s gaps between lines.
  - `line starts land after the gaps`
  - `untimed lines when the take stops early`: four lyric lines, but audio for only two. Lines 3 and 4 are untimed and have no timings.
  - `silence gives no timings`
  - `word ends are not after the next word's start`
  - `wordFeatures marks the held syllable`: one syllable is 1.2 s long, so its `held` is greater than 1.0.
- [ ] **Step 2: Run** `npx vitest run src/core/video/align` and expect FAIL.
- [ ] **Step 3: Implement** `alignLyrics` per the algorithm above, and `sing` per its contract.
- [ ] **Step 4: Run** and expect PASS. Also run the existing `src/core/dsp` tests and expect PASS.
- [ ] **Step 5: Commit:** `feat(video): time lyrics to sung audio`.

### Task 4: Intensity bands and the automatic draft

**Files:**
- Create: `src/core/video/intensity.ts`, `src/core/video/draft.ts`
- Test: `src/core/video/intensity.test.ts`, `src/core/video/draft.test.ts`

**Interfaces:**
- Produces, in `intensity.ts`:
  ```ts
  export type Band = 'low' | 'mid' | 'max';
  export const bandOf = (v: number): Band  // 0–30 low, 31–70 mid, 71–100 max
  export interface Effects { cut: 'slow' | 'beat' | 'burst'; crossfade: number; textWeight: 1 | 2 | 3; textScale: number; punch: boolean; shake: number; flash: boolean }
  export function effectsFor(v: number): Effects
  export function intensityOf(p: VideoProject, lineId: string, word?: number): number   // word override ?? line ?? 40
  ```
  `effectsFor` values per band:

  | Band | cut | crossfade (s) | textWeight | textScale | punch | shake | flash |
  |---|---|---|---|---|---|---|---|
  | low | slow | 0.4 | 1 | 1.0 | false | 0 | false |
  | mid | beat | 0 | 2 | 1.1 | true | 0 | false |
  | max | burst | 0 | 3 | 1.25 | true | 18 | true |

- Produces, in `draft.ts`:
  ```ts
  export function draftIntensity(features: AlignResult['wordFeatures'], lineIds: string[]): Record<string, number>   // per line 15..95
  export function draftAccents(features: AlignResult['wordFeatures']): WordState[]   // ≤1 per line
  export function applyDraft(p: VideoProject, a: AlignResult, opts: { keepEdits: boolean }): VideoProject
  ```
  - **Intensity:** a line's mean loudness and mean pitch, each min-max scaled across the section, weighted 0.65 and 0.35, then mapped to the range 15 to 95.
  - **Accent:** the line's word with the largest of (`held` ≥ 0.6 s, or `loudness` ≥ line mean + 0.25). Held words get `'grow'`; loud words get `'flash'` if their line is in the max band, otherwise `'grow'`.
  - **`keepEdits`:** does not overwrite any line or word field the writer set (fields already present on `p`).

- [ ] **Step 1: Write failing tests.**
  - `bands split at 30 and 70`: 30 is low, 31 mid, 70 mid, 71 max.
  - `max band shakes and flashes`
  - `word override wins over line`
  - `default intensity is 40`
  - `louder, higher lines draft hotter`
  - `at most one accent per line`
  - `held note gets grow`
  - `applyDraft with keepEdits keeps a writer's intensity`
- [ ] **Step 2: Run** `npx vitest run src/core/video/intensity src/core/video/draft` and expect FAIL.
- [ ] **Step 3: Implement** the functions above.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit:** `feat(video): intensity bands and automatic draft`.

### Task 5: Clip cut list

**Files:**
- Create: `src/core/video/cuts.ts`
- Test: `src/core/video/cuts.test.ts`

**Interfaces:**
- Consumes: `VideoProject`, `WordTiming[]`, and `effectsFor` and `intensityOf` from Task 4.
- Produces:
  ```ts
  export interface Cut { clip: number; start: number; end: number; sourceStart: number; photoZoom: boolean }  // seconds in video time; clip = index in p.clips
  export function rng(seed: number): () => number   // mulberry32
  export function planCuts(p: VideoProject, duration: number, timings: WordTiming[]): Cut[]
  ```
  Rules:
  - **Cut points:**
    - `'lines'` mode: at each timed line start.
    - `'bars'` mode: every `barsPerCut` bars, using `bpm` (or 90 if it is null), from `beatOffset`.
    - Low-band lines merge with the next cut if a cut would be shorter than 1.5 s.
  - **Bursts:** at every max-band word or line start, a burst of cuts every 3 frames (0.1 s) lasting `min(1.0, time to the next word start)`.
  - **Clip choice:**
    - Clips are taken in order and cycled.
    - A clip pinned to a line takes that line's main cut.
    - Within a burst, clips cycle through all clips, never the same clip twice in a row when there are 2 or more.
  - **Source time:** a video clip starts at `rng() * max(0, duration − cutLength)`, a photo at 0 with `photoZoom: true`. The same seed always gives the same cuts.
  - **Unavailable clips:** a clip with `missing: true` is never used. No clips at all gives `[]`.

- [ ] **Step 1: Write failing tests.**
  - `line mode cuts at line starts`
  - `bars mode cuts every 2 bars at 120 bpm` gives starts at 0, 4, 8 …
  - `max-band word starts a burst of 0.1 s cuts`
  - `burst never repeats a clip back to back`
  - `pinned clip takes its line`
  - `same seed same cuts`
  - `cuts skip unavailable clips`
  - `cuts cover the whole duration without gaps or overlaps`
  - `no clips gives no cuts`
- [ ] **Step 2: Run** `npx vitest run src/core/video/cuts` and expect FAIL.
- [ ] **Step 3: Implement** the functions above.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit:** `feat(video): automatic clip cuts with bursts`.

### Task 6: Looks, entrances, accents, and the line-layout rule

**Files:**
- Create: `src/core/video/looks.ts`
- Test: `src/core/video/looks.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Look { id: LookId; name: string; font: 'Inter' | 'Lora' | 'Caveat' | 'JetBrainsMono' | 'SpaceGrotesk'; size: number /*px at 1080 wide*/; colour: string; accentColour: string; shadow: boolean; y: number /*0..1 line centre*/; entrance: Entrance }
  export const LOOKS: Record<LookId, Look>
  export interface WordDraw { line: number; word: number; dx: number; dy: number; scale: number; alpha: number; rot: number; colour: string; glow: number; weight: 1 | 2 | 3 }
  export function wordState(args: { t: number; start: number; end: number; lineStart: number; lineEnd: number; entrance: Entrance; accent?: Accent; fx: Effects; look: Look; wordIndex: number }): Omit<WordDraw, 'line' | 'word'> | null   // null = not visible
  export interface Placed { x: number; y: number; width: number; size: number; row: number }
  export function layoutLine(words: string[], measure: (w: string, size: number) => number, look: Look, frameWidth?: number): Placed[]
  ```
- **Visibility:**
  - A line is visible from `lineStart − 0.15` to `lineEnd + 0.25`. A word is visible from its own `start`.
  - Entrances run for 0.18 s:
    - `pop`: scale 0.6 → 1.08 → 1
    - `slide`: dy 40 → 0
    - `type`: alpha 0 → 1 at the start
    - `fade`: alpha 0 → 1
    - `bounce`: dy −30 → 0 with overshoot
- **Accents** last from the word's start to its end:
  - `grow`: scale up to 1.35
  - `shake`: rot ±4° at 12 Hz
  - `glow`: glow 1
  - `flash`: colour is `accentColour`
  - `alone`: other words in the line get alpha 0.15
- **Effects:** `fx.textScale` multiplies scale, and `fx.textWeight` sets weight.
- **Layout:**
  - The usable width is the frame width minus 80 px margins on each side (1080 → 920).
  - Words are centred on rows, wrapping when a row is full.
  - A single word wider than the usable width shrinks its own `size` to fit, down to 60% of the size. Below that it is clipped at the margin.
  - Rows stack around `look.y × 1920` with a gap of 1.25 × size.

- [ ] **Step 1: Write failing tests.**
  - `word hidden before its start`
  - `pop overshoots then settles`: at 0.09 s the scale is greater than 1; at 0.3 s it is exactly 1.
  - `grow accent peaks while sung`
  - `alone dims the rest of the line`
  - `max band makes text bigger and heaviest`
  - `layout centres a short line`
  - `long line wraps into two rows inside the margins`
  - `long word shrinks to fit`: every `x + width` ≤ 1000 and `x` ≥ 80.
- [ ] **Step 2: Run** `npx vitest run src/core/video/looks` and expect FAIL.
- [ ] **Step 3: Implement.** Define the five `LOOKS` with distinct fonts drawn from the app's bundled font families. The `bold` look is Inter with weight 3, white, `y: 0.62`, shadow on.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit:** `feat(video): looks, entrances, accents and line layout`.

### Task 7: The render plan

**Files:**
- Create: `src/core/video/plan.ts`
- Test: `src/core/video/plan.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 4, 5 and 6.
- Produces:
  ```ts
  export interface FramePlan { clip: { index: number; sourceTime: number; zoom: number; tx: number; ty: number; rot: number; fadeFrom?: { index: number; sourceTime: number; amount: number } } | null; words: WordDraw[]; flash: number }
  export interface RenderPlan { width: number; height: number; fps: number; frames: FramePlan[]; duration: number; background: Background; solid: string; lines: { lineId: string; words: string[]; look: LookId }[]; clips: ClipRef[]; sound: SoundRef | null }
  export type PlanError = { error: 'too-long' | 'no-sound' | 'nothing-timed' }
  export function buildPlan(p: VideoProject, lines: VideoLine[]): RenderPlan | PlanError
  export function planForNative(plan: RenderPlan): string   // JSON with numbers rounded to 3 decimals
  ```
  Rules:
  - **Duration** is `sound.end − sound.start`. More than 90 s gives `too-long`.
  - **Background colour:** `background 'green'` makes `solid '#00FF00'`; `'black'` makes `'#000000'`; `'transparent'` makes `'transparent'`. In each of these the clip is null on every frame.
  - **No clips:** `'clips'` with no usable clips falls back to `solid` set to the look's background colour (`#111111`).
  - **The look at time t** is the last shift at or before t, otherwise `p.look`.
  - **Zoom and movement:**
    - Photo zoom grows from 1.0 to 1.08 over the cut.
    - A punch (mid and max bands) adds 0.06 to the zoom, decaying over 0.2 s from each accented word start.
    - Shake moves `tx` and `ty` by `fx.shake` pixels with a deterministic 25 Hz pattern from the seed.
  - **Flash:** 0.9 at a max-band accented word start, decaying to 0 over 0.15 s.
  - **Crossfade:** low-band cuts get `fadeFrom` over `fx.crossfade` seconds.

- [ ] **Step 1: Write failing tests.**
  - `one frame per 1/30 s`: a 10 s sound gives 300 frames.
  - `refuses more than 90 seconds`
  - `no clips falls back to solid background`
  - `green and black overlays have no clips`
  - `words appear on their frames`: a word starting at 1.0 s is absent at frame 29 and present at frame 31.
  - `shift changes the look from its time`
  - `flash peaks on a max accented word`
  - `low band crossfades between clips`
  - `planForNative round-trips through JSON with the same frame count`
- [ ] **Step 2: Run** `npx vitest run src/core/video` and expect FAIL.
- [ ] **Step 3: Implement** `buildPlan` and `planForNative`.
- [ ] **Step 4: Run** `npx vitest run` (the whole suite) and expect PASS. Run `npx tsc --noEmit` and expect it to be clean.
- [ ] **Step 5: Commit:** `feat(video): render plan`.

### Task 8: Clips and sound files on the device

**Files:**
- Modify: `package.json`, `package-lock.json` (expo-image-picker, expo-media-library, expo-video, expo-video-thumbnails, mediabunny; follow the install rule in Global Constraints); `app.json` (add plugins `expo-image-picker` with `photosPermission`, `expo-media-library` with `savePhotosPermission` and `isAccessMediaLocationEnabled: false`, and `expo-video`)
- Create: `src/video/media.ts`, `src/video/media.web.ts`

**Interfaces:**
- Produces, on both platforms:
  ```ts
  export async function pickClips(): Promise<ClipRef[]>          // multiple; copies each into storage; reads duration (photos: 0)
  export async function pickSoundFile(): Promise<{ file: string; duration: number } | null>
  export async function clipUri(file: string): Promise<string>  // playable URI (native file://, web blob: URL)
  export async function clipExists(file: string): Promise<boolean>
  export async function deleteClipFiles(files: string[]): Promise<void>
  export const MAX_CLIP_BYTES: number   // web: 200 MB; refuse bigger with toast "That clip is too big (over 200 MB)"
  ```
  - **Phone:** `expo-image-picker` `launchImageLibraryAsync({ mediaTypes: ['images','videos'], allowsMultipleSelection: true, quality: 1 })`. Copy each file into `Paths.document/clips/<newId>.<ext>` with `expo-file-system` `File.copy`.
  - **Web:** a hidden `<input type=file multiple accept="video/*,image/*">`. Store bytes in the existing `blobs` table (the same pattern as `src/audio/storage.web.ts`), and read the duration from a `<video>` element.
  - **Sound file:** audio from `expo-document-picker` (`audio/*`), stored through the existing `writeAudio`.

- [ ] **Step 1: Install the packages** per the Global Constraints rule.
  Run `git diff --stat package-lock.json` and expect only additions for these packages and their dependencies. Run `npm ci --dry-run --legacy-peer-deps` and expect success.
- [ ] **Step 2: Implement** both files to the interfaces above.
- [ ] **Step 3: Verify.** Run `npx tsc --noEmit` and expect it to be clean. Run `EXPO_OFFLINE=1 CI=1 npx expo export --platform web --output-dir dist-e2e` and expect success. Behaviour is exercised in Task 9's e2e.
- [ ] **Step 4: Commit:** `feat(video): pick and store clips and sound files`.

### Task 9: Set-up, entry points, and the video store

**Files:**
- Create: `src/store/video.ts`, `src/app/video/[id].tsx`, `src/features/video/SetupStep.tsx`, `src/features/video/VideoList.tsx`, `e2e/video.e2e.cjs`
- Modify:
  - `src/features/song/SongSheet.tsx`, Export tab: add a "Lyric video" section with a "Make a lyric video" button (`testID make-video`) and a `VideoList` of saved videos (each item has `testID video-<title>`).
  - `VideoList`: long-press a video → "Delete video" asks "Also delete its clips from Stanza?", then calls `deleteVideo` and then `deleteClipFiles`.
  - `src/features/takes/TakesSheet.tsx`: add a take-menu item "Make a video from this take" (value `video`).
  - `e2e/nav.cjs`: add `'make-video': 'open-song-sheet'` to `WHERE`.
  - `scripts/e2e.sh`: add `video` to the suite list.

**Interfaces:**
- Consumes: Tasks 1–3 and Task 8; `decodeStored(file)` from `src/audio/decode.ts`.
- Produces:
  ```ts
  // src/store/video.ts
  export const useVideo: UseBoundStore<{ project: VideoProject | null; lines: VideoLine[]; plan: RenderPlan | null; status: 'idle'|'timing'|'ready'; open(id: string): Promise<void>; create(songId: string, opts?: { recordingId?: string }): Promise<string>; update(patch: Partial<VideoProject>): void; timeLyrics(opts?: { onlyLineIds?: string[] }): Promise<void> }>
  ```
  - `update` re-runs `buildPlan`, and autosaves 600 ms after the last change through `saveVideo`.
  - `timeLyrics` decodes the sound, cuts out `start..end`, and runs `alignLyrics`, then `applyDraft(…, { keepEdits: true })`. With `onlyLineIds` it re-times just those lines and leaves the others' timings untouched.
  - `timeLyrics` also sets `bpm` from `detectTempo(samples, sr)` (`src/core/dsp/analyze.ts`) when its confidence is ≥ 0.3, otherwise from the song's `bpm`.
  - `open(id)` runs `reconcile(project, videoLines(doc, sectionIds))`, so lyric edits since the last visit are flagged. E2e: edit a timed line's words and reopen. That line shows as untimed (`line-untimed-<i>`), and the other lines keep their chips.
- `SetupStep`:
  - **Section chips:** multi-select. They must form a consecutive run; otherwise show "Pick sections that follow each other".
  - **Sound:** a list of the song's takes, plus "Import an audio file".
  - **Trim:** a waveform with draggable in and out handles. Duration over 90 s shows "Pick up to 90 seconds" and disables the button.
  - **Button:** "Time my lyrics" (`testID time-lyrics`). While it runs, it shows "Listening to your take…".
  - **When done:** go to the editor step, and list untimed lines under "We couldn't hear these lines" with Place by hand.
- **Route:** `/video/[id]` loads the project. If there is no sound yet it shows `SetupStep`, otherwise the editor (Task 10).

- [ ] **Step 1: Write the failing e2e** `e2e/video.e2e.cjs`, launched with the fake mic `humWav()` like `batch4`:
  - Make a song with a verse of four lines, and record a take of about 8 s with `section-0-record`.
  - Go to Song tab → Export → `make-video`. Expect `video-setup`.
  - Pick the Verse chip and the take. Tap `time-lyrics`, then wait for `video-editor` (timeout 30 s).
  - The editor shows `timeline-words` with at least one `word-*` chip.
  - Leave and come back via `video-<title>`: the project reopens in the editor.
- [ ] **Step 2: Run** `node e2e/video.e2e.cjs` against a fresh web export and expect FAIL.
- [ ] **Step 3: Implement** the store, route, `SetupStep`, `VideoList` and entry points per the interfaces. Use a placeholder editor body that renders `testID video-editor` and `timeline-words` with one chip per timed word; Task 10 fills it in.
- [ ] **Step 4: Run** the e2e and expect PASS. Run `npx tsc --noEmit` and `npx vitest run` and expect PASS.
- [ ] **Step 5: Commit:** `feat(video): set-up, timing and saved videos`.

### Task 10: Preview and timeline editor

**Files:**
- Create: `src/features/video/Preview.tsx`, `src/features/video/Timeline.tsx`, `src/features/video/WordSheet.tsx`, `src/features/video/LineSheet.tsx`, `src/features/video/LookPanel.tsx`, `src/features/video/ClipsPanel.tsx`
- Modify: `src/app/video/[id].tsx` (the editor body), `e2e/video.e2e.cjs` (append checks)

**Interfaces:**
- Consumes: `useVideo` (Task 9), `RenderPlan` and `FramePlan` (Task 7), `layoutLine` and `LOOKS` (Task 6), `pickClips` and `clipUri` (Task 8).
- `Preview({ plan, time, playing })`:
  - **Text:** draws `plan.frames[round(time*30)]`, with text from `layoutLine` using the app's loaded fonts measured by `onLayout`.
  - **Clips:** expo-video players, a pool of 3, preloaded for the next cut.
  - **Bursts:** during cuts shorter than 0.2 s, shows still frames from `expo-video-thumbnails` taken at the cut's `sourceTime`.
  - **Overlays:** a flash overlay. The green and black backgrounds show as solid colours, and transparent shows as a checkerboard.
  - **Clock:** the sound plays through expo-audio, and the audio player's `currentTime` is the clock.
- `Timeline`, with lanes as `testID`s:
  - `timeline-clips`
  - `timeline-words`: chips `word-<lineIndex>-<wordIndex>`.
    - Dragging a chip moves its start, clamped between its neighbours' starts.
    - Dragging its right edge sets its end.
    - 1 px is 0.01 s at zoom 1. Pinch or the zoom buttons change the zoom.
  - `timeline-intensity`: a step curve; tapping it selects the line under the playhead.
  - `timeline-look`: shift diamonds `shift-<i>`; long-press to add one at the playhead.
- `WordSheet` (tap a word chip): accent choices with `testID accent-<name>`, plus None, and an intensity slider (`testID word-intensity`) with "Use the line's".
- `LineSheet` (tap a line label): entrance choices `entrance-<name>`, an intensity slider `line-intensity`, and "Time this line again" (calls `timeLyrics({ onlyLineIds: [id] })`).
- `LookPanel`: the five looks as tappable previews `look-<id>`.
- `ClipsPanel`:
  - Add clips (`add-clips`), and a list with up/down/remove for each clip.
  - "Pin to line…".
  - Cut mode `cut-lines` / `cut-bars`, and bars per cut 1 or 2.
  - A "Shuffle" button that changes `seed`.
  - In bars mode, a "First beat" nudge (−/+ 0.05 s, `beat-offset`) sets `beatOffset`.
- Lines whose `confidence` is under 0.5 show a "check this line" dot on their timeline label (`check-line-<i>`).

- [ ] **Step 1: Append failing e2e checks.**
  - Play for 2 s and expect `preview-time` to advance.
  - Drag `word-0-1` right by 50 px. Expect its start to grow by about 0.5 s (within 0.1), read from its accessibility label "starts at 1.23 s".
  - Tap `word-0-1`, then `accent-grow`. Expect the label to include "grow".
  - Set `line-intensity` to 100, then expect the preview at that line's first word to show the flash overlay `preview-flash` with opacity above 0.3.
  - Add a shift with the look `big`.
  - Switch the background to Green. Expect the preview background to be `rgb(0, 255, 0)`.
- [ ] **Step 2: Run** `node e2e/video.e2e.cjs` and expect FAIL.
- [ ] **Step 3: Implement** the components per the interfaces above.
- [ ] **Step 4: Run** the e2e and expect PASS. Run tsc and vitest and expect PASS.
- [ ] **Step 5: Commit:** `feat(video): preview and timeline editor`.

### Task 11: Export sheet and PC export

**Files:**
- Create: `src/features/video/ExportSheet.tsx`, `src/video/exporter.web.ts`, `src/video/drawFrame.web.ts`, `src/video/exporter.ts` (a stub that throws "Phone export arrives in the next update" until Task 12)
- Modify: `e2e/video.e2e.cjs` (append)

**Interfaces:**
- Produces:
  ```ts
  export interface ExportResult { uri: string; name: string; mime: string; skipped: string[] }
  export async function exportVideo(plan: RenderPlan, onProgress: (f: number) => void, signal: AbortSignal): Promise<ExportResult>
  export function canExport(background: Background): boolean   // native: false for 'transparent'
  ```
- **Web:**
  - Mediabunny `Output` with `Mp4OutputFormat` for H.264 and AAC, or with `WebMOutputFormat` for VP9 with alpha and Opus when the background is `'transparent'`.
  - A `CanvasSource` at 1080×1920, 30 fps, bitrate 8 Mbps. Audio from the decoded sound through an `AudioBufferSource`.
  - Frames are drawn by `drawFrame(ctx, frame, plan, videos)`. Clips are `<video>` elements seeked with `requestVideoFrameCallback`.
  - A clip that fails to load is added to `skipped`, and its cuts draw the previous clip.
- `ExportSheet`:
  - Choices: "Video" (`export-video`); and "Overlay for CapCut" (`export-overlay`) with "Green screen", "Black (Screen blend)" and "Transparent (PC only)", where transparent is hidden on the phone.
  - A progress bar `export-progress` and a Cancel button.
  - When done: "Save to gallery" on the phone (expo-media-library `saveToLibraryAsync`) or a download on the web, and "Share".
  - If any clip was skipped: "Skipped 1 clip that couldn't be read".

- [ ] **Step 1: Append failing e2e checks.**
  - The Video export downloads a file named `*.mp4`. Load it into a `<video>` element via a blob URL. `videoWidth` is 1080, `videoHeight` 1920, and the duration is within 0.2 s of the trimmed sound.
  - The Transparent export downloads `*.webm`.
  - The Green export's first frame, drawn to a canvas, has its centre pixel at green ≥ 240, red ≤ 20 and blue ≤ 20.
- [ ] **Step 2: Run** the e2e and expect FAIL.
- [ ] **Step 3: Implement** the export sheet and the web exporter.
- [ ] **Step 4: Run** the e2e and expect PASS. Run the whole browser suite (`scripts/e2e.sh` pattern) and expect every suite to PASS.
- [ ] **Step 5: Commit:** `feat(video): export sheet and PC export`.

### Task 12: Android export module

**Files:**
- Create:
  - `modules/stanza-video/expo-module.config.json`: `{"platforms":["android"],"android":{"modules":["app.stanza.video.StanzaVideoModule"]}}`
  - `modules/stanza-video/android/build.gradle`: the Expo module template, plus `androidx.media3:media3-transformer:1.8.0`, `androidx.media3:media3-effect:1.8.0` and `androidx.media3:media3-common:1.8.0`
  - `modules/stanza-video/index.ts`: `requireNativeModule('StanzaVideo')`
  - Kotlin in `modules/stanza-video/android/src/main/java/app/stanza/video/`: `StanzaVideoModule.kt`, `PlanJson.kt`, `LyricOverlay.kt`, `ClipMotion.kt`
  - `src/video/exporter.ts`: replaces the stub
- Modify: `docs/STATUS.md`

**Interfaces:**
- **Native module:**
  ```
  AsyncFunction export(planJson: String, outPath: String, fontPaths: Map<String,String>) → String (outPath)
  Function cancel()
  Events: "progress" { fraction: Double }
  ```
- **Kotlin:**
  - `PlanJson.parse(String): Plan` mirrors `planForNative` output.
  - **Composition:**
    - Video sequence: one `EditedMediaItem` per `Cut`, clipped with `ClippingConfiguration` from `sourceStart` for the cut length. Photos use `setDurationUs` and `setFrameRate(30)`.
    - Effects: `Presentation.createForWidthAndHeight(1080, 1920, LAYOUT_SCALE_TO_FIT_WITH_CROP)`, and `ClipMotion : MatrixTransformation` reading zoom, tx, ty and rot per presentation time.
    - Audio sequence: the sound file clipped to `start..end`.
    - Composition-level `OverlayEffect` with `LyricOverlay : BitmapOverlay`, which redraws a 1080×1920 bitmap each frame from `frames[round(t*30)]`. It uses `layoutLine` rules ported from `looks.ts` (centred rows, 80 px margins, shrink to 60%), the fonts from `fontPaths`, and the flash rect.
  - **Overlay modes:** a single solid-colour image item (`#00FF00` or `#000000`) for the whole duration, instead of clips.
  - **Encoding:** `Transformer.Builder(context).setVideoMimeType(MimeTypes.VIDEO_H264).setAudioMimeType(MimeTypes.AUDIO_AAC)`. Progress is polled every 250 ms with `getProgress`.
- `src/video/exporter.ts`:
  - Writes to `Paths.cache/<title>.mp4`.
  - Resolves font paths with `Asset.fromModule(require(...)).downloadAsync()` for the Google font files the app bundles.
  - Implements `exportVideo` and `canExport` (`false` for `'transparent'`).

- [ ] **Step 1: Implement the module files** to the interfaces above.
- [ ] **Step 2: Verify it compiles in CI.** Commit and push, then run `gh workflow run android-apk.yml --ref v1.1 -R forged4a-star/Stanza`. Wait with `gh run watch`. Expect `success`. On failure, read the job log (`gh run view --log-failed`), fix, and repeat.
- [ ] **Step 3: Update `docs/STATUS.md`** with what is phone-untested: export speed, rapid bursts on real clips, and font matching between preview and export. Also give a tester checklist: export a 15 s video with 5 clips at max intensity on one line, check sync, check that it saves to the gallery, and export green and black overlays.
- [ ] **Step 4: Commit:** `feat(video): Android export with Media3`.

### Task 13: Final regression and hand-off

- [ ] **Step 1: Run** `npx tsc --noEmit`, `npx vitest run`, and every browser suite (`phase1 … batch4 video`) on an idle machine. Expect all PASS.
- [ ] **Step 2: Rebuild the APK** with `gh workflow run android-apk.yml --ref v1.1` and expect success. Record the run link in `docs/STATUS.md`.
- [ ] **Step 3: Commit:** `docs: lyric video status and phone checklist`.
