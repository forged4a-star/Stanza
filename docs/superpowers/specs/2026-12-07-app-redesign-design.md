# Stanza redesign: Home, Library 2.0 and a modular app shell

Date: 2026-12-07 · Branch: v1.1 · Status: approved by the standing instruction ("PLAN TASK 3 THOROUGHLY" / "NOW START BUILDING TASK 3"). The owner was asleep, so the calls below are mine and are listed under "Decisions".

## What the writer asked for

> "I want you to redesign the whole app library design I mean completely change how the app functions from GUI UI and other things like that."
> "…extremely customizable and modular. Same with the redesign."
> "…make sure that it's very practical, in later versions we can expand on it."

## Where the app is today

- Opening the app drops you straight into the last song's lyric page (`src/app/index.tsx`). Everything else hangs off that page: the library is a back-arrow screen, and the inbox, scrapyard and setlists are shortcuts inside the library.
- There is no home, no overview of your work and no app-wide navigation. Every top-level screen has its own back button.
- The library is one fixed list: search, status, tag and folder chips, and cards sorted by recent. There is no grid, no board, no sorting and no saved views.
- Appearance is already strong: 6 looks plus tweaks (accent, radius, density, fonts, background and surface style). Layout itself cannot be customised at all.

## The new shape of the app

### 1. App shell
- `/` is now **Home**. `/write` opens the last song, or a new one when there is none: the old start behaviour, kept as a destination.
- A setting **Start on: Home | Last song** defaults to Home. Writers who want the old instant-write behaviour flip it.
- A **bottom navigation bar** (`AppNav`) on the top-level screens gives one tap to Home, Songs, Capture (the record screen), Inbox and Sets.
  - It is hidden inside a song, where the song's own tab bar is in charge.
  - Labels can be turned off (icons only), and it follows the look.
- The song page header gains a **Home** button next to the existing library button. The `open-library` button keeps its id and still goes to Songs.

### 2. Home: a dashboard built from blocks
- Home is a vertical list of **blocks**. Each block is a self-contained module with:
  - an id and a kind
  - an optional size (`small` | `large`)
  - a hidden flag
- Block catalogue (v1, 11 kinds):
  1. **continue**: "Continue writing" with the last song's title, its progress ring and its first lines. One tap reopens it.
  2. **quick**: quick actions: New song, Record idea, Import, Search.
  3. **recent**: recent songs as a sideways row of cards (small = 4 songs, large = 8).
  4. **pinned**: pinned songs.
  5. **status**: counts per status (idea / draft / finished). Tapping one opens Songs filtered by it.
  6. **idea**: the idea of the day (reuses `IdeaCard`; prompts only).
  7. **inbox**: unsorted ideas and takes, with a count and the newest three.
  8. **sets**: setlists, with a count and the next one.
  9. **stats**: the writing streak and words this week (reuses `features/stats`).
  10. **goals**: songs with a goal and how close each one is.
  11. **made**: lyric videos and cards you made recently.
- **Edit home** mode lets you:
  - move a block up or down
  - show or hide it
  - switch its size where it has one
  - reset
- **Layout presets** (one tap each, editable afterwards):
  - **Writer**: continue, quick, recent, idea, stats.
  - **Performer**: continue, sets, pinned, recent.
  - **Producer**: continue, made, inbox, recent, status.
  - **Minimal**: continue, recent.
- The layout is stored in settings (`home`) and sanitised on load: unknown kinds are dropped and missing kinds are added hidden. Adding a block kind in a later version is therefore one catalogue entry.

### 3. Library 2.0 ("Songs")
- **Views**:
  - **List**: today's cards, tightened.
  - **Grid**: two or three columns of compact tiles with a colour edge, the progress ring and the title.
  - **Board**: columns Idea, Draft and Finished. Move a song with its menu or by tapping its status pill, which cycles it.
  - **Shelves**: grouped by folder, each folder a sideways row.
- **Sort**: Recent (edited), Title A–Z, Newest (created), Progress (how finished).
- **Group** (list and grid only): none, by status or by folder, with section headers.
- **Saved views ("shelves")**: save the current search, filters, view and sort under a name. They show as chips at the top and can be deleted with a long press.
- The current view, sort and group are remembered (`library` in settings).
- The search, filter chips, trash, import and new-song controls stay, and so do their test ids.

### 4. Customisation hub
- Appearance (`/appearance`) gets a **Layout** section:
  - start screen
  - home preset, plus a link to edit Home
  - default library view
  - navigation labels on or off
- **Six new looks**, for 12 in total: Forest, Sunset, Ocean, Mono, Rose and Studio. Each has a light and a dark variant, uses the existing look structure, and passes the existing contrast test.

## Architecture
- Pure logic in `src/core/home/blocks.ts`:
  - `BLOCK_KINDS`, `HOME_PRESETS`, `normalizeHome(raw)`, `moveBlock`, `toggleBlock`, `sizeBlock`
- Pure logic in `src/core/library/view.ts`:
  - `sortSongs(items, sort)`, `groupSongs(items, by, folders)`, `boardColumns(items)`, `normalizeLibraryPrefs(raw)`, `nextStatus(s)`
  - saved views: `saveView` and `deleteView` (pure list operations)
- Both modules are unit-tested.
- UI:
  - `src/features/home/*`: one file per block plus `HomeScreen`
  - `src/features/library/*`: `SongGrid`, `SongBoard`, `Shelves`, `ViewBar`
  - `src/ui/AppNav.tsx`
- Routes:
  - `src/app/index.tsx` becomes Home, or redirects to `/write` when the start setting is Last song.
  - `src/app/write.tsx` is new and holds the old index logic.
- Settings gain `startScreen`, `home`, `library`, `navLabels`. They are all sanitised in `useSettings.load`.
- The data needs one new repo query, `listSongs` with `createdAt` and a progress figure. It is computed from the list item (`songProgress` already exists), so there is no schema migration.

## Testing
- Unit:
  - `blocks.test.ts`: normalising garbage input, presets valid, move, hide and size.
  - `view.test.ts`: every sort, every group, board columns, status cycling, saved views.
  - Looks: the 12-look contrast check (the existing themeEngine test loops over `LOOKS`).
- e2e `e2e/home.e2e.cjs`:
  - the first launch shows Home with the default blocks
  - Continue reopens the song
  - edit mode hides a block and moves another, and both persist after a reload
  - a preset changes the order
  - nav bar to Songs, then grid, board (cycle a status) and shelves
  - sort by title orders A–Z
  - save a view and reapply it
  - start setting Last song makes `/` open the song
- Existing suites start at `/write` (they assume launch opens a song). This is a one-line change per suite, made through a shared `START` constant in `nav.cjs`.

## Decisions (made while the owner slept)
1. **Default start screen is Home, not the last song.** The ask was to completely change how the app functions, and a home is the biggest practical change. Cost if wrong: one setting flip, which is in Appearance → Layout.
2. **A custom bottom bar, not an expo-router Tabs layout.** Moving routes into a `(tabs)` group would change every URL the app and the tests use. The bar is a component on the top-level screens. Cost: tab state is not preserved per tab (each tab is a stack push or replace), which is acceptable on a phone.
3. **Board moves happen by menu and tap, not drag.** Drag across columns on a phone in a ScrollView is fiddly and hard to test. Cost: one more tap. It can be added later.
4. **Saved views live in settings, not a new table.** They are tiny and per-device. Cost: they do not sync, and settings do not sync today anyway.
5. **No block drag-reorder.** Up and down buttons in edit mode are reliable on web and phone. Cost: slower reordering of long layouts (there are only 11 blocks).
