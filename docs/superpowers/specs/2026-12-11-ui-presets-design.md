# UI presets: design

Status: requested 2026-12-11. The writer said: "Add all as options of UI presets. Like all the ones we've talked about and add a legacy UI option".

## Intent

The writer looked at a dozen mockups and liked several of them. Instead of choosing one overhaul, every direction becomes a **UI preset** they can switch between at any time. The current app stays available as **Legacy**.

The default for new installs and for this update is the **Poster + Tabs** mix, which they picked from the mockups ("Mix of 3 and 4").

## What a preset is

A preset is more than colours. It sets:

1. **Tokens**:
   - the background, surface, line, text, dim-text and accent colours (three accents for Songs, Story and Comics)
   - always dark, or light
   - fonts: display, body and script/mono
   - corner radius: square or rounded
   - line weight: hairline, 2px or 3px
   - shadows: none, soft or offset
   - halftone texture: off, faint or strong
2. **Layouts** for the screens that change shape:
   - **Worlds**: posters (a 2-column grid with a big last-opened tile), cards (a stacked list), editorial (a numbered list with serif type) or console (boxed rows in mono type)
   - **World home**: tabs (a poster on top, then Songs / Story / Comics / Cast tabs), tiles (big launcher tiles), editorial (a numbered list) or console (boxes with progress bars)
   - **Lists**: edge to edge (full-width rows with dividers) or cards (floating rounded cards)
   - **Bottom bar**: full-width bar or floating pill
3. Everything else (the song editor, sheets, dialogs, buttons) reads the tokens, so every screen follows the preset without a layout of its own.

## The presets

| # | Preset | From mockup | Look |
|---|---|---|---|
| 1 | **Poster + Tabs** (default) | "3 + 4 mix" | muted dark, sand accent, square, posters → tabs, edge-to-edge lists |
| 2 | Poster Grid | styles #3 | muted dark, posters → tiles |
| 3 | Workspace Tabs | styles #4 | cool dark, list worlds → tabs |
| 4 | Editorial | styles #1 | warm dark, serif display, editorial layouts |
| 5 | Studio Console | styles #2 | all mono, sage accent, console layouts |
| 6 | Launcher | A | deep dark, glowing gradient covers, big tiles |
| 7 | Launcher Edge | A edge to edge | as 6, square and full width |
| 8 | Ink & Paper | B | light paper, 3px black rules, offset shadows, loud flat colour |
| 9 | Ink & Paper Edge | B edge to edge | as 8, full-width rules |
| 10 | Soft | C | light, rounded floating cards, floating bar |
| 11 | Soft Edge | C edge to edge | as 10, square rows, full bar |
| 12 | Ink & Paper Dark | "Ink & Paper · Dark" | dark, cream rules, yellow/cyan/coral, halftone |
| 13 | Graphite & Amber | quiet set 1 | near-black, amber, hairlines |
| 14 | Ink & Slate | quiet set 2 | cool charcoal, dusty blue/teal/rose |
| 15 | Newsprint | quiet set 3 | brown-black, cream 2px rules, ochre/olive/brick |
| 16 | **Legacy** | today's app | the existing looks gallery, light/dark setting and rounded cards, exactly as before |

## How it works for the writer

- Settings has **Interface style**, a gallery of preset thumbnails. Tapping one applies it straight away.
- The first launch after this update starts on Poster + Tabs, and a one-time note says "New look. Prefer the old one? Settings → Interface style → Legacy."
- Choosing Legacy brings back the Look & feel gallery (the 16 bold and 16 quiet looks), the light/dark setting and the existing tweaks.
- The non-legacy presets take the accent and font tweaks on top, but fix their own structure.
- The preset goes in the settings and travels in the sync file's look and layout prefs.

## Constraints

- Contrast in every preset must pass the same checks as the looks: text 7:1, dim text and buttons 4.5:1.
- Fonts must be bundled for offline use. Already in the app: Inter, Fraunces, JetBrains Mono, Space Grotesk, Lora and Caveat. Inter Tight, Archivo Black and Manrope are mapped to Inter (heavy weights) and Space Grotesk unless an SDK-compatible package installs cleanly.
- No screen loses a function in any preset. The layout changes; the controls stay.
- Legacy must look exactly as it does today. The existing e2e suites run against Legacy, and a new suite covers the presets.

## Build order (an APK after each)

1. **Preset engine and Poster + Tabs**: tokens, the four layout switches, the Worlds and World home layouts, a restyle of the shared kit (cards, rows, tabs, buttons, sheets, bar), the Interface style gallery, and Legacy.
2. The other 14 presets, mostly as data, plus the editorial and console layouts.
3. Comics/Manga (with attached art), built on the preset kit.
4. Story.
5. Cross-links, exports and sync of the new data.

## My calls

- One preset at a time for the whole app, not one per world. A world's cover colour or cover art still personalises its poster.
- Within a world, Songs keeps today's song screens, restyled by tokens; the world home's Songs tab lists songs and ideas and opens them.
- "Cast" becomes a tab in the world home for the tab layouts, and stays a button elsewhere.
