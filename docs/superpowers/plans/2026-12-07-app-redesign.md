# App redesign (Home, Library 2.0, modular shell): implementation plan

Spec: `docs/superpowers/specs/2026-12-07-app-redesign-design.md`

## Global constraints
- Expo SDK 58 and expo-router. Routes live in `src/app/`; everything else lives outside it.
- No new native dependencies, so no APK risk beyond what is already built.
- Keep every existing test id. The suites that assume launch opens a song switch to `/write` via `START` in `e2e/nav.cjs`.
- The AI never writes lyrics. Blocks only show the writer's own words.
- Run `npx tsc --noEmit` and `npx vitest run` before each commit. Commit to v1.1 with the session trailer.

## Interfaces
- `core/home/blocks.ts`:
  - `type BlockKind = 'continue'|'quick'|'recent'|'pinned'|'status'|'idea'|'inbox'|'sets'|'stats'|'goals'|'made'`
  - `interface Block { kind: BlockKind; size: 'small'|'large'; hidden: boolean }`
  - `type HomeLayout = Block[]`
  - `BLOCK_INFO: Record<BlockKind,{ name; blurb; sizes: boolean }>`
  - `HOME_PRESETS: { id; name; blurb; layout: HomeLayout }[]`
  - `DEFAULT_HOME` (the Writer preset), `normalizeHome(raw): HomeLayout`
  - `moveBlock(l, kind, dir)`, `toggleBlock(l, kind)`, `sizeBlock(l, kind)`, `presetLayout(id)`
- `core/library/view.ts`:
  - `type LibView = 'list'|'grid'|'board'|'shelves'`
  - `type LibSort = 'recent'|'title'|'newest'|'progress'`
  - `type LibGroup = 'none'|'status'|'folder'`
  - `interface SavedView { id; name; query; status; tag; folder; view; sort; group }`
  - `interface LibraryPrefs { view; sort; group; saved: SavedView[] }`
  - `DEFAULT_LIBRARY`, `normalizeLibraryPrefs(raw)`
  - `sortSongs(items, sort)`, `groupSongs(items, by, folders) → { key; title; items }[]`, `boardColumns(items) → { status; items }[]`
  - `nextStatus(s)`, `progressScore(item.progress)`
- `repo.SongListItem` gains `createdAt: number`.
- Settings:
  - `startScreen: 'home'|'write'`
  - `home: HomeLayout`
  - `library: LibraryPrefs`
  - `navLabels: boolean`

## Tasks

### Task 1: Home blocks model
- [ ] Write `src/core/home/blocks.test.ts`:
  - the default has every kind exactly once
  - `normalizeHome` on garbage, unknown kinds, duplicates or a missing kind keeps known kinds in order, drops unknown kinds and duplicates, and appends missing kinds as hidden
  - `moveBlock` moves up and down and clamps at the ends
  - `toggleBlock` flips hidden
  - `sizeBlock` flips size only for kinds with sizes
  - every preset normalises to itself (all 11 kinds)
- [ ] Run it and expect FAIL. Implement it, then expect PASS. Commit `feat(home): block layout model`.

### Task 2: Library view logic
- [ ] Write `src/core/library/view.test.ts`:
  - sort recent / title (case-insensitive, Untitled last) / newest / progress (most finished first, ties broken by recent)
  - group by status keeps the order idea, draft, finished and drops empty groups
  - group by folder uses folder names, with "No folder" last
  - `boardColumns` always returns three columns
  - `nextStatus` cycles idea → draft → finished → idea
  - `normalizeLibraryPrefs` cleans garbage and caps saved views at 20
- [ ] Add `createdAt` to `SongListItem` (`created_at` column).
- [ ] Run, implement, run. Commit `feat(library): sort, group and board logic`.

### Task 3: Settings and six new looks
- [ ] Add the settings fields with defaults, and sanitise them in `load` with `normalizeHome` and `normalizeLibraryPrefs`.
- [ ] Add six looks (forest, sunset, ocean, mono, rose, studio), each with a light and a dark variant. The themeEngine contrast test covers every look. Run it and expect PASS. Commit.

### Task 4: Routes and shell
- [ ] Write the failing e2e `e2e/home.e2e.cjs`, as listed in the spec's Testing section.
- [ ] Add `START` (`/write`) to `nav.cjs`. Change every suite's `page.goto(BASE)` to `page.goto(BASE + START)`.
- [ ] Add `src/app/write.tsx` with the old index logic. `src/app/index.tsx` becomes the Home screen, or redirects to `/write` when `startScreen === 'write'`.
- [ ] Add `src/ui/AppNav.tsx`.
  - Test ids: `nav-home`, `nav-songs`, `nav-capture`, `nav-inbox`, `nav-sets`.
  - It goes on Home, Library, Inbox and Setlists.
- [ ] On the song page header, add `open-home`.

### Task 5: Home screen and blocks
- [ ] Add `src/features/home/HomeScreen.tsx`, plus `blocks/*.tsx`, one per kind.
- [ ] Test ids:
  - `home`, `block-<kind>`, `home-edit`, `home-done`
  - `block-up-<kind>`, `block-down-<kind>`, `block-hide-<kind>`, `block-size-<kind>`
  - `home-preset-<id>`, `home-reset`
  - `continue-open`, `quick-new`, `quick-record`, `quick-import`, `quick-search`
  - `recent-<i>`, `status-<s>`
- [ ] Data for the blocks:
  - one `useHomeData()` hook runs on focus and loads songs, ideas, setlists, goals, videos and the writing log
  - the stats block reuses `WritingStats`
  - the idea block reuses `IdeaCard`

### Task 6: Library 2.0
- [ ] Add `ViewBar`, with test ids `lib-view-<v>`, `lib-sort-<s>`, `lib-group-<g>`, `lib-save-view` and `lib-view-chip-<i>`.
- [ ] Add `SongGrid` (`grid-<title>`), `SongBoard` (`board-col-<status>`, `board-status-<title>` cycles the status) and `Shelves` (`shelf-<folderName>`).
- [ ] Keep the list view's `song-<title>` ids.
- [ ] Home's status block opens `/library?status=<s>`.

### Task 7: Appearance → Layout
- [ ] Add the Layout section with these test ids: `start-home`, `start-write`, `home-layout-<preset>`, `edit-home`, `lib-default-<view>` and `nav-labels`.

### Task 8: Verify and ship
- [ ] Run the home e2e and every suite, plus tsc and vitest. Update STATUS.md. Commit `feat: Home, Library 2.0 and app shell`, push, and build the APK.

## Review focus
- The settings migration: old saved prefs have no `home` or `library`, and garbage in either must not crash the app on launch.
- Back navigation from a song: `router.back()` with an empty history falls back to Home.
- The Home data hook must not refetch in a loop. It loads on focus only.
