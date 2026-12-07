# Lyric Card Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the four-theme lyric card with a modular Card Studio: at least 300 presets, every module adjustable, user styles with share codes, PNG and carousel export.

**Architecture:**
- Pure TypeScript in `src/core/cards/` builds a scene from a card spec plus content: spec → layout → list of drawing operations.
- The preview and the phone export draw the scene with react-native-svg.
- The web export draws the same scene on a canvas.
- Presets are generated as families × palettes.

**Tech Stack:** TypeScript, react-native-svg, expo-image-picker / expo-media-library (already installed), SQLite, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-lyric-card-studio-design.md`

## Global Constraints

- Offline; no new native modules.
- Card width is always 1080 px.
- Heights by shape:

  | Shape | Height (px) |
  |---|---|
  | square | 1080 |
  | portrait | 1350 |
  | story | 1920 |
  | landscape | 608 |
  | 3:4 | 1440 |

- At least 300 presets, unique ids `family.palette`, every one valid under `parseSpec`.
- Text never leaves its box. With automatic size, it shrinks down to 34 px, then cuts with "…" and sets `truncated`.
- Content (lines and highlights) is never changed by picking a preset or a style.
- The style code format is `stanza-card/1/<base64url JSON>`.
- **Commits:** end with
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01V5wgDqrXHNzmTiN2XYFqku
  ```
  Push to `v1.1`.
- **Each task is done when:** `npx tsc --noEmit` and `npx vitest run` pass. UI tasks also pass `node e2e/cards.e2e.cjs`.

## Review Focus

1. **A selection longer than any card holds:** cut with "…" and the "Use a carousel" hint, never overflowing. *(Task 3 test `cuts with an ellipsis when even the smallest size overflows`.)*
2. **A single very long word:** wraps by hyphenating, never wider than the box. *(Task 3 test `hyphenates a word wider than the box`.)*
3. **A photo background whose file is gone:** falls back to the spec's base colour. *(Task 4 test `missing photo falls back to the base colour`.)*
4. **An imported style code that is junk, or from a newer version:** refused with a message; nothing changes. *(Task 1 test `decodeStyle rejects junk and future versions`.)*
5. **Highlighted words on a line that was edited:** the highlights are dropped quietly, never pointed at the wrong word. *(Task 3 test `drops highlights whose word no longer exists`.)*

---

## File structure

| File | Responsibility |
|---|---|
| `src/core/cards/spec.ts` | `CardSpec` and `CardContent` types, defaults, `parseSpec`, `encodeStyle` / `decodeStyle` |
| `src/core/cards/palettes.ts` | Named palettes (bg, bg2, fg, sub, accent, highlight), grouped by mood |
| `src/core/cards/presets.ts` | Families, preset generation, categories, search |
| `src/core/cards/layout.ts` | Fitting text into the box, wrapping, emphasis runs, chords, carousel pages |
| `src/core/cards/scene.ts` | `buildScene(spec, content, layout)` → `Op[]` |
| `src/features/cards/SceneSvg.tsx` | `Op[]` → react-native-svg elements (preview, thumbnails, phone PNG) |
| `src/features/cards/sceneCanvas.web.ts` | `Op[]` → canvas → PNG bytes (web) |
| `src/features/cards/exportCard.ts` / `.web.ts` | PNG export, carousel, save to the gallery or download |
| `src/db/schema.ts`, `src/db/repo.ts` | Migration 5: `card_styles`, `song_cards` |
| `src/store/cardStudio.ts` | Studio state, undo/redo, autosave per song |
| `src/app/card/[songId].tsx` | Card Studio route |
| `src/features/cards/studio/*` | `PresetGallery`, `TextPanel`, `BackgroundPanel`, `ExtrasPanel`, `CreditsPanel`, `LinePicker`, `ExportPanel` |
| `e2e/cards.e2e.cjs` | Browser suite |

---

### Task 1: Spec, defaults, validation, style codes

**Files:** Create `src/core/cards/spec.ts`; test `src/core/cards/spec.test.ts`.

**Interfaces (Produces):**
```ts
export type Shape = 'square' | 'portrait' | 'story' | 'landscape' | 'threeFour';
export const SHAPE_HEIGHT: Record<Shape, number>;  // 1080,1350,1920,608,1440
export type FontId = 'system' | 'sans' | 'serif' | 'display' | 'hand' | 'mono' | 'grotesk';   // same ids as src/ui/fontFamilies.ts
export type BgKind = 'solid' | 'linear' | 'radial' | 'pattern' | 'photo';
export type Pattern = 'dots' | 'grid' | 'stripes' | 'checker' | 'waves';
export type EmphasisStyle = 'colour' | 'marker' | 'underline' | 'box' | 'bold';
export type Frame = 'none' | 'thin' | 'double' | 'rounded' | 'corners';
export interface CardSpec {
  version: 1; presetId: string | null;
  canvas: { shape: Shape; padding: number /*48..200*/ };
  background: { kind: BgKind; base: string; stops: string[] /*2-3*/; angle: number; pattern: Pattern; patternColour: string; photo: string | null; dim: number /*0..0.8*/; tint: string | null; grain: number /*0..1*/; vignette: number /*0..1*/ };
  text: { font: FontId; weight: 1 | 2 | 3; case: 'asis' | 'upper' | 'lower' | 'title'; align: 'left' | 'center' | 'right'; vertical: 'top' | 'middle' | 'bottom'; size: 'auto' | number; lineSpacing: number /*1..2*/; letterSpacing: number /*-0.05..0.3 em*/; colour: string; chords: boolean; chordColour: string };
  emphasis: { style: EmphasisStyle; colour: string };
  decor: { quotes: boolean; frame: Frame; frameColour: string; accentBar: boolean; divider: boolean; sectionLabel: boolean; effect: 'none' | 'shadow' | 'outline' | 'glow'; effectColour: string };
  credits: { title: boolean; artist: boolean; handle: boolean; footer: string; place: 'top' | 'bottom'; colour: string; align: 'left' | 'center' | 'right' };
}
export interface CardContent { lineIds: string[]; lines: { id: string; text: string; chords: { syl: number; chord: string }[] }[]; highlights: string[] /* `${lineId}:${wordIndex}` */; title: string; artist: string; handle: string; sectionLabel: string }
export const DEFAULT_SPEC: CardSpec;
export function parseSpec(raw: unknown): CardSpec      // merges onto DEFAULT_SPEC, clamps numbers, drops unknown keys, invalid colours → default
export function encodeStyle(s: CardSpec, name: string): string     // 'stanza-card/1/' + base64url(JSON {name, spec}); photo stripped
export function decodeStyle(code: string): { ok: true; name: string; spec: CardSpec } | { ok: false; error: string }
export const isColour: (s: unknown) => s is string   // #rgb, #rrggbb, #rrggbbaa
```

- [ ] **Step 1: Write failing tests.**
  - `parseSpec fills defaults for an empty object`
  - `parseSpec clamps padding, dim, spacing and size`
  - `parseSpec replaces a bad colour with the default`
  - `encode/decode round-trips, and the photo is not shared`
  - `decodeStyle rejects junk and future versions`: `'hello'`, `'stanza-card/2/…'` and `'stanza-card/1/!!!'` all give `ok: false` with a readable error.
- [ ] **Step 2: Run** `npx vitest run src/core/cards/spec` and expect FAIL (module missing).
- [ ] **Step 3: Implement.** Write the types and functions above. For base64url, use `btoa`/`atob`, which exist in Node 20+ and browsers, with UTF-8 handled through `TextEncoder`.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit:** `feat(cards): card spec, defaults and style codes`.

### Task 2: Palettes, families and 300+ presets

**Files:** Create `src/core/cards/palettes.ts` and `src/core/cards/presets.ts`; test `src/core/cards/presets.test.ts`.

**Interfaces (Produces):**
```ts
export interface Palette { id: string; name: string; mood: 'light' | 'dark' | 'neon' | 'pastel' | 'earthy' | 'mono' | 'vivid'; bg: string; bg2: string; fg: string; sub: string; accent: string; highlight: string }
export const PALETTES: Palette[];   // ≥ 40
export type Category = 'Minimal' | 'Bold' | 'Gradient' | 'Neon' | 'Vintage' | 'Paper' | 'Film' | 'Handwritten' | 'Typewriter' | 'Poster' | 'Pastel' | 'Dark' | 'Photo' | 'Quote' | 'Polaroid' | 'Magazine';
export interface Family { id: string; name: string; category: Category; moods: Palette['mood'][]; make: (p: Palette) => CardSpec }
export const FAMILIES: Family[];    // ≥ 16, one or more per category
export interface Preset { id: string; name: string; category: Category; tags: string[]; spec: CardSpec }
export function allPresets(): Preset[]          // memoised; families × palettes whose mood fits
export function presetById(id: string): Preset | null
export function searchPresets(q: string, category?: Category): Preset[]   // matches name, family, palette, tags; case-insensitive
export function shufflePreset(category: Category | null, seed: number): Preset
export function remixColours(spec: CardSpec, seed: number): CardSpec   // same layout, another palette of the same family moods
```

- [ ] **Step 1: Write failing tests.**
  - `there are at least 300 presets with unique ids and names`
  - `every preset is valid`: `parseSpec(p.spec)` deep-equals `p.spec`.
  - `every category has at least 8 presets`
  - `text is readable on every preset`: the contrast between `text.colour` and the background base is at least 3:1. Use a WCAG relative-luminance helper inside the test, and for photo families check against the dim colour.
  - `search finds by palette and category`
  - `shuffle stays in its category and is repeatable for a seed`
  - `remixColours keeps layout fields and changes colours`
- [ ] **Step 2: Run** `npx vitest run src/core/cards/presets` and expect FAIL.
- [ ] **Step 3: Implement.**
  - The families have clearly different layouts and decor. The "Photo" family uses `background.kind 'photo'` with `photo: null`, so it shows a dimmed base until the writer picks a picture.
  - Palette moods must match each family's list.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit:** `feat(cards): palettes, families and 300+ presets`.

### Task 3: Layout

**Files:** Create `src/core/cards/layout.ts`; test `src/core/cards/layout.test.ts`.

**Interfaces:**
- Consumes: `estimateWidth(text, size, font, bold)` from `src/core/video/measure.ts`. Extend it so the font can also be a `FontId`; map `FontId` to its family the same way `src/ui/fontFamilies.ts` does.
- Produces:
  ```ts
  export interface Run { text: string; x: number; y: number; width: number; size: number; emphasis: boolean; lineId: string; word: number }
  export interface ChordMark { chord: string; x: number; y: number; size: number }
  export interface CardLayout { width: number; height: number; box: { x: number; y: number; w: number; h: number }; size: number; runs: Run[]; chords: ChordMark[]; rows: number; truncated: boolean; credits: { title?: Run; artist?: Run; handle?: Run; footer?: Run }; label?: Run }
  export function layoutCard(spec: CardSpec, content: CardContent): CardLayout
  export function paginate(spec: CardSpec, content: CardContent, minSize?: number /*44*/): CardContent[]   // carousel pages
  ```

- [ ] **Step 1: Write failing tests.**
  - `short lyrics get big text, centred in the box`
  - `left, centre and right alignment place rows correctly`
  - `top, middle and bottom vertical place the block`
  - `automatic size shrinks to fit and never overflows the box`
  - `cuts with an ellipsis when even the smallest size overflows`
  - `hyphenates a word wider than the box`
  - `UPPER and Title case change the text and are measured as such`
  - `letter spacing widens runs`
  - `highlighted words become their own emphasis runs`
  - `drops highlights whose word no longer exists`
  - `chords sit above their syllable's word when on`
  - `credits go at the top or the bottom and leave the text box clear`
  - `paginate splits 20 lines into pages that each fit at 44 px or more, keeping order`
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
  - The box is the canvas minus `padding`, minus the credits band (90 px when any credit is shown), minus 120 px for quote marks when they are on.
  - Rows are 1.0 × `size` × `lineSpacing` apart.
  - For automatic size, search from 120 down to 34 in steps of 2.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit:** `feat(cards): card layout and carousel paging`.

### Task 4: Scene

**Files:** Create `src/core/cards/scene.ts`; test `src/core/cards/scene.test.ts`.

**Interfaces (Produces):**
```ts
export type Op =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string; rx?: number; opacity?: number; stroke?: string; strokeWidth?: number }
  | { kind: 'linear'; x: number; y: number; w: number; h: number; angle: number; stops: string[] }
  | { kind: 'radial'; cx: number; cy: number; r: number; stops: string[]; opacity?: number }
  | { kind: 'pattern'; pattern: Pattern; colour: string; x: number; y: number; w: number; h: number; scale: number }
  | { kind: 'image'; uri: string; x: number; y: number; w: number; h: number }
  | { kind: 'path'; d: string; stroke?: string; fill?: string; strokeWidth?: number; opacity?: number }
  | { kind: 'text'; text: string; x: number; y: number; size: number; font: FontId; weight: 1 | 2 | 3; fill: string; letterSpacing: number; anchor: 'start' | 'middle' | 'end'; effect?: { kind: 'shadow' | 'outline' | 'glow'; colour: string }; italic?: boolean }
export function buildScene(spec: CardSpec, content: CardContent, layout: CardLayout, opts?: { photoUri?: string | null; page?: { n: number; of: number } }): Op[]
```

- [ ] **Step 1: Write failing tests.**
  - `paints background first and text last`
  - `linear and radial gradients carry the spec stops`
  - `pattern op sits over the base`
  - `missing photo falls back to the base colour`
  - `dim and tint add overlay rects`
  - `marker emphasis draws a rect behind the word; underline draws a path under it`
  - `frame styles each produce their shape`
  - `credits and page number are drawn when on`
  - `every text op stays inside the canvas`
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** `buildScene`.
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit:** `feat(cards): scene builder`.

### Task 5: Storage

**Files:** Modify `src/db/schema.ts` (migration 5) and `src/db/repo.ts`; test `src/db/repo.test.ts` (append).

**Interfaces (Produces):**
`listCardStyles(d)`, `saveCardStyle(d, name, spec) → id`, `deleteCardStyle(d, id)`, `getSongCard(d, songId) → { spec, content } | null`, `saveSongCard(d, songId, spec, content)`.

The migration:
```sql
CREATE TABLE card_styles (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  spec TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE song_cards (
  song_id TEXT PRIMARY KEY NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  spec TEXT NOT NULL,
  content TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

- [ ] **Step 1: Write failing tests.**
  - `styles save, list newest first, delete`
  - `song card saves, replaces, and goes with its song`
  - `user_version is at least 5`
- [ ] **Steps 2–5:** run and expect FAIL, implement, run and expect PASS, then commit `feat(cards): saved styles and last card per song`.

### Task 6: Renderers and export

**Files:** Create `src/features/cards/SceneSvg.tsx`, `src/features/cards/sceneCanvas.web.ts`, `src/features/cards/exportCard.ts` and `src/features/cards/exportCard.web.ts`.

**Interfaces (Produces):**
```ts
export function SceneSvg(props: { ops: Op[]; width: number; height: number; scale: number; svgRef?: Ref<unknown>; testID?: string }): JSX.Element
export async function cardPng(ops: Op[], width: number, height: number, svgRef?: { current: unknown }): Promise<Uint8Array>   // web: canvas; phone: svg toDataURL
export async function exportCards(pages: { ops: Op[]; width: number; height: number; ref?: { current: unknown } }[], name: string): Promise<{ saved: number }>   // web: downloads; phone: save all to the gallery, or share one
```
The web canvas uses the loaded web fonts: `document.fonts.load` first, then `ctx.font = "<weight> <size>px <family>"`, with letter spacing via `ctx.letterSpacing`.

- [ ] **Step 1:** Implement. The e2e in Task 7 checks it; there is no unit test, because both renderers are thin loops over `Op`.
- [ ] **Step 2: Verify.** `npx tsc --noEmit` is clean and the web export builds.
- [ ] **Step 3: Commit:** `feat(cards): renderers and PNG export`.

### Task 7: Card Studio UI

**Files:** Create `src/store/cardStudio.ts`, `src/app/card/[songId].tsx`, `src/features/cards/studio/*` and `e2e/cards.e2e.cjs`.
- In `SongSheet.tsx`: the `open-card-image` button routes to `/card/<songId>`.
- In `sheets.tsx`: add "Make a card" to the section menu.
- In `app/song/[id].tsx`: remove `CardImageSheet`.
- In `e2e/batch3.e2e.cjs`: the lyric card check moves to cards.e2e.
- Add `cards` to `scripts/e2e.sh`.
- In `settings.ts` and `settings.tsx`: `artistName`, `handle`.

**Interfaces:** `useCardStudio` holds `{ spec, content, history, future, applyPreset(id), set(patch by module), undo(), redo(), load(songId), save() }`. Picking a preset replaces the spec and keeps the content.

**Test ids:**
- `card-studio`, `card-preview`
- tabs: `tab-presets`, `tab-text`, `tab-colours`, `tab-extras`, `tab-credits`
- `preset-<id>`, `cat-<Category>`, `preset-search`, `fav-<id>`
- `shuffle`, `remix`, `undo`, `redo`
- `pick-lines`, `line-<id>`, `word-<lineId>-<i>`
- `font-<id>`, `case-<c>`, `align-<a>`, `vertical-<v>`, `size-auto`, `size-slider`
- `bg-<kind>`, `pattern-<p>`, `pick-photo`
- `emph-<style>`, `frame-<f>`, `effect-<e>`, `quotes`, `chords`
- `credit-title`, `credit-artist`, `credit-handle`, `credit-place`
- `save-style`, `style-code`, `import-style`
- `export-png`, `export-carousel`, `copy-text`

- [ ] **Step 1: Write the failing e2e** `e2e/cards.e2e.cjs`:
  - Make a song with a verse of six lines. Song tab → Export → `open-card-image` opens `card-studio`.
  - The preview shows the verse's first line.
  - There are at least 300 `preset-*` items in the gallery's data (`aria-label` count via `cat-All`). Picking `cat-Neon` shows only Neon presets, and searching "sunset" finds at least one.
  - Pick a preset: the preview background changes, and the lines stay the same.
  - Text tab: UPPER case makes the preview text uppercase. Highlight `word-<line0>-1` with marker: a marker rect appears behind it.
  - Colours tab: a linear gradient puts a `linearGradient` in the preview. Pattern dots works too.
  - Extras: frame double and quotes on.
  - Credits: artist off hides it.
  - Undo twice brings the artist back and turns quotes off.
  - Save style "Mine": `style-code` starts with `stanza-card/1/`. Import that code on a second song applies the same background.
  - `export-png` downloads `*.png`. Its decoded size is 1080×1350 (portrait default), and its pixel at (20, 20) matches the background.
  - `export-carousel` on a 20-line section downloads at least 2 PNGs.
  - Reopening the studio restores the last spec and the highlights.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** the store, route and panels. Thumbnails are `SceneSvg` at scale 0.12 over a short sample text ("your words here" / the first line), rendered lazily in a virtualised grid (`FlatList`, three columns).
- [ ] **Step 4: Run** the e2e and every suite and expect PASS. Run tsc and vitest and expect PASS.
- [ ] **Step 5: Commit:** `feat(cards): Card Studio`.

### Task 8: Docs, regression, APK

- [ ] Update `docs/STATUS.md` (what is new, what is phone-untested: gallery save of carousels, photo backgrounds on the phone).
- [ ] Run every e2e suite on an idle machine, then build the APK through the workflow.
- [ ] Commit: `docs: card studio status`.
