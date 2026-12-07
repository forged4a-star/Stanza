# Lyric Card Studio — design

Date: 2026-12-07
Status: planned from the writer's request; built after the lyric video ("Task 2" in the writer's queue)
Writer's words: "a hugeee overhaul and expansion of the lyrics card thing — I want 100's of presets and I want it to be extremely customizable and modular."

## Intent

Today's lyric card is one fixed layout with four colour themes and two shapes. The writer wants a full card maker: hundreds of ready-made looks to start from, and every part of a card adjustable, built from parts that can be swapped independently (modular). The cards are for posting (Instagram feed, stories, carousels), the same audience as the lyric video.

## Goals

- **Hundreds of presets** (at least 300), browsable by category, searchable, with favourites. Every preset is only data, so making more later is cheap.
- **Modular cards.** A card is a stack of independent modules, each with its own settings: Canvas, Background, Lyrics text, Emphasis, Decorations, Credits. A preset is a filled-in set of modules. Changing one module never resets the others.
- **Extremely customizable.** Within each module:
  - **Canvas:**
    - shape: square 1:1, portrait 4:5, story 9:16, landscape 16:9, or 3:4
    - padding.
  - **Background:**
    - kind: solid; linear gradient (angle, 2–3 stops); radial gradient; pattern (dots, grid, stripes, checker, waves) over a base colour; or a photo from the gallery (fit, dim and tint)
    - optional grain
    - optional vignette.
  - **Lyrics:**
    - which lines: any lines from anywhere in the song (default: the section picked)
    - font: the app's six bundled families plus system
    - weight, case (as written, UPPER, lower, Title)
    - alignment (left, centre, right) and vertical place (top, middle, bottom)
    - size: automatic fit or fixed
    - line spacing, letter spacing, colour
    - optional chords above the words.
  - **Emphasis:** tap words to highlight them, in one of five styles: colour, marker, underline, box or bold.
  - **Decorations:** quote marks, frame (thin, double, rounded, corner brackets), accent bar, divider, section label, and a shadow, outline or glow on the text.
  - **Credits:** song title, artist name, handle and a custom footer, each on or off, placed at the top or the bottom.
- **Fast paths:**
  - "Shuffle" gives a random preset from the current category.
  - "Remix colours" keeps the layout and swaps the palette.
  - Undo and redo.
- **Your own styles:**
  - Save a card's look as a named style, and reuse it on any song.
  - Share a style as a text code, and import one.
- **Export:**
  - a PNG at full resolution (1080 wide)
  - a **carousel**: a long section split into several cards numbered 1/3, 2/3, 3/3, saved together
  - copy the text.
  - On the phone, save to the gallery or share.
- The last card made for each song is remembered and reopens as it was.

## Non-goals

- Animated cards; that is the video's job.
- Drawing freehand, stickers, or importing fonts.
- Any lyric writing or suggestions. Cards show the writer's own words.

## Anti-goals

- A card where text runs off the edge or overlaps the credits. Automatic fit must always keep text inside its box.
- Export that differs from the preview.
- A preset gallery so slow to scroll that browsing hurts. Thumbnails must be cheap.
- Choosing a preset silently throwing away the lines and highlights the writer picked.

## Constraints

- Offline. Same stack as the app: Expo SDK 58, React Native and react-native-svg, Vitest and Playwright.
- No new native modules except those already added for the video (expo-image-picker for photos, expo-media-library for saving).
- Presets are generated from data in code (families × palettes), not stored as 300 hand-written files.

## Approaches considered

1. **A scene graph rendered two ways (chosen).** Pure code turns a card spec and its lyrics into a flat list of drawing operations (rectangles, gradients, patterns, image, text runs, paths).
   - The on-screen preview and the phone export draw the list with react-native-svg; the phone exports the PNG from that view.
   - The web export draws the same list on a canvas, which uses the page's loaded fonts.
   - Layout (wrapping and fit) happens once, in the pure code, so all renderers agree.
2. **SVG string only.** On the web, an SVG drawn into a canvas cannot use the app's fonts, so the export would fall back to Georgia (today's behaviour). Rejected.
3. **Off-screen screenshot of a styled React view.** Hard to make exact and identical across platforms, and it can't be tested in pure code. Rejected.

## How it works

- **Spec** (`CardSpec`): one object per module (`canvas`, `background`, `text`, `emphasis`, `decor`, `credits`), plus `presetId` and `version`. Validated and clamped when read; unknown fields are dropped.
- **Content** (`CardContent`): the chosen line ids, the highlighted words as `lineId:wordIndex`, the song title, the artist and handle (from Settings), and the section label. Content is kept apart from the spec, so presets and styles never touch it.
- **Presets:**
  - About 16 families, each a partial spec with its own layout, type and decoration personality.
  - Each family is paired with the palettes that suit it (light, dark, neon, pastel, earthy, and so on).
  - Each preset gets a stable id (`family.palette`), a name, a category and search tags.
  - At least 300 in all.
- **Layout:**
  - Font-aware width estimates, reusing `src/core/video/measure.ts`, extended with letter spacing and case.
  - Words wrap inside the text box. Automatic size searches from large to small until everything fits, with a floor; below the floor, text is cut with "…" and flagged.
  - Alignment and vertical placement as set.
  - Each emphasised word becomes its own run with a box, so markers and underlines draw exactly under that word.
  - With chords on, a chord row sits above each line.
  - Carousel paging splits lines into pages that each fit at a readable minimum size.
- **Scene:** `buildScene(spec, layout)` returns the operations in paint order: background, pattern, photo, tint, grain, vignette, frame, accent, quote marks, emphasis shapes, text runs, credits, and the page number.
- **Saving:**
  - A new table `card_styles` holds named user styles.
  - A new table `song_cards` holds the last spec and content per song.
  - The style code is `stanza-card/1/<base64 JSON>`.
- **UI: a full-screen "Card studio" page.**
  - Preview on top.
  - Below it, tabs: Presets (category chips, search, favourites, a grid of live thumbnails), Text, Colours and background, Extras, Credits.
  - Export button.
  - It opens from Song tab → Export → "Lyric card", replacing the old sheet, and from a section's menu ("Make a card").

## Calls made by the designer (the writer can change these)

- 16 families and at least 300 presets. Categories: Minimal, Bold, Gradient, Neon, Vintage, Paper, Film, Handwritten, Typewriter, Poster, Pastel, Dark, Photo, Quote, Polaroid, Magazine.
- Five canvas shapes. The default is portrait 4:5, Instagram's best feed shape.
- Emphasis styles: colour, marker, underline, box and bold.
- Artist name and handle live in Settings and fill the credits automatically.
- Photo backgrounds come from the gallery (copied into the app like video clips).
- Carousel pages are each at least 44 px text at 1080 wide.
- The old card sheet is replaced; its test id `open-card-image` opens the studio.

## Left to the builder

- The exact family designs and palette values, within the categories above.
- Thumbnail rendering details: thumbnails use the same scene at a small size.
- Undo depth (20 steps is plenty).
