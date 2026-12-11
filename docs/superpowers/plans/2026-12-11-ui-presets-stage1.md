# UI presets, stage 1: implementation plan

**Goal:** a preset engine, the Poster + Tabs preset (default), Legacy (today's app), and Settings → Interface style.

**Spec:** `docs/superpowers/specs/2026-12-11-ui-presets-design.md`

**Architecture:** a preset is data (`src/ui/presets.ts`). `resolveAppTheme()` turns either Legacy (the old look pipeline, unchanged) or a preset into the same `Theme`, plus a new `theme.preset` block with layouts, line weight, shadow kind, halftone, label font and space accents. Kit components and the two world screens read `theme.preset`. When `preset.legacy` is true, every branch takes today's path.

## Global constraints

- Legacy looks exactly as it does today. The existing e2e suites run on Legacy: the e2e build sets `EXPO_PUBLIC_DEFAULT_PRESET=legacy`.
- Contrast for every preset: text 7:1 on bg and surface; dim text and accentText on accent 4.5:1.
- No screen loses a control or a testID in any preset.
- Fonts come only from what is bundled.

## Review focus

1. Saved prefs from older versions (no `preset` key) load as Poster + Tabs and show the one-time note. An unknown preset id falls back to the default.
2. A sync file from Legacy carries `preset: 'legacy'`, and "use the other device's look" applies it.
3. Light/dark on a dark-only preset: the preset wins, whatever the phone's setting.
4. Accent and font tweaks still apply on a preset. Radius, density and surface tweaks don't (the preset fixes its structure).
5. World home tabs: Story and Comics tabs say "coming in the next update"; Songs still opens the Songs workspace.

## Tasks

1. **Engine**
   - Build `presets.ts`: `Preset`, `PRESETS`, `presetById`, `DEFAULT_PRESET='poster-tabs'` and `LEGACY_PRESET='legacy'`.
   - Add `resolveAppTheme(presetId, lookId, dark, custom, palette)`. Extend `Theme` with `preset`.
   - Add settings `preset` and `presetNoteSeen`, plus load normalisation.
   - `useTheme` and `useIsDark` follow the preset.
   - Sync: add `preset` to `LOOK_KEYS` and `cleanLook`.
   - Tests: contrast per preset, legacy unchanged (deep-equal to `resolveTheme` apart from the preset block), tweak filtering, fallback.
2. **Kit restyle**, gated on `!t.preset.legacy`:
   - cards: square, line border, no shadow (offset shadow when the kind is offset)
   - buttons: square; plain buttons get an outline
   - chips: square
   - Segmented: edge-to-edge tabs with a 2px accent underline
   - SectionTitle: mono label in the accent colour
   - AppNav: a square capture button and an active underline
3. **Worlds posters layout**:
   - a 2-column grid; the last-opened world becomes a full-width tile; poster gradient from the world colour plus halftone
   - the one-time "New look" note with "Got it" and "Use Legacy"
   - same testIDs as today
4. **World home tabs layout**:
   - a poster header
   - tabs: Songs (open, with songs and ideas), Story, Comics (each "coming in the next update"), Cast (summary plus a link to the full page)
   - Organise and Edit stay
   - same testIDs as today
5. **Interface style gallery**:
   - `src/app/style.tsx`, opened from Settings (testID `open-style`); a thumbnail per preset (`preset-<id>`); tapping applies it
   - Look & feel shows the looks gallery and light/dark only on Legacy; on a preset it keeps the accent and font tweaks
6. **e2e and ship**:
   - `e2e/presets.e2e.cjs` covers the gallery, posters, tabs, a reload keeping the preset, and back to Legacy
   - build the e2e bundle with the legacy env and run every suite
   - update the docs and build the APK
