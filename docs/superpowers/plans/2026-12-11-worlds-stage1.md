# Worlds stage 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app opens on a world chooser, then a three-card launcher (Songs live, Story and Comics/Manga marked "next update"). Worlds hold characters and places, Open World gets organising tools, and songs, ideas and setlists belong to one world each.

**Architecture:** Migration 7 adds `worlds`, `world_entities`, `collections`, `collection_items` and a `world_id` column (default `'open-world'`) on songs, ideas and setlists. World data access lives in a new `src/db/worlds.ts`. The existing list and create repo functions take an optional `world` (undefined = every world, so existing callers and tests keep working); screens pass the current world from settings. New routes live in `src/app/worlds.tsx` and `src/app/world/[id]/…`.

**Tech Stack:** Expo SDK 58, expo-router, SQLite through the existing driver, zustand settings, vitest with node:sqlite, Playwright e2e on the web export.

**Spec:** `docs/superpowers/specs/2026-12-11-worlds-stories-comics-design.md`

## Global Constraints

- Open World has id `'open-world'` and name `Open World`. It can't be deleted or renamed away from existing.
- All existing songs, ideas and setlists start in Open World, untouched. Deleting a world moves its contents to Open World. It never deletes songs.
- Stale drafts are those untouched for 30 days.
- The AI never writes lyrics, prose, dialogue or plot.
- Calm screens: essentials first, extras under More.
- Never edit a shipped migration. Migration 7 is index 6 in `MIGRATIONS`.
- No new native modules.
- Commit to `v1.1` only, with the session trailer.

## Review Focus

1. **Existing users upgrading.** After migration 7, every old song, idea and setlist must show in Open World, and Home/Library must look the same as before inside Open World. (Test: Task 1, `migration keeps existing rows in Open World`.)
2. **Deleting a world that has songs.** The songs must land in Open World, not vanish. (Test: Task 1, `deleteWorld moves contents to Open World`.)
3. **A remembered world that no longer exists** (deleted, or a sync from another device). The app must fall back to Open World, not show an empty Songs list forever. (Test: Task 3, `resolveWorld falls back to Open World`.)
4. **Creating from inside a world.** A new song, idea or setlist made from any entry point (Home quick draft, Library, Inbox, capture, Scrapyard) lands in the current world. (Test: Task 2 repo tests, plus the e2e check in Task 6.)
5. **The sync file between a device that has worlds and one that doesn't know a world id.** Songs whose world is missing must still show (in Open World). (Test: Task 5, `unknown world ids fall back to Open World`.)

---

### Task 1: Migration 7 and the worlds repo

**Files:**
- Modify: `src/db/schema.ts` (append migration 7)
- Create: `src/db/worlds.ts`
- Test: `src/db/worlds.test.ts`

**Interfaces:**
- Produces:
  - `OPEN_WORLD = 'open-world'`
  - `interface World { id; name; color: string; notes: string; kind: 'open'|'world'; createdAt; updatedAt; openedAt: number }`
  - `interface WorldSummary extends World { songs: number; ideas: number; setlists: number; characters: number; places: number }`
  - `listWorlds(d): Promise<WorldSummary[]>`: Open World first, then by `opened_at DESC`
  - `getWorld(d, id): Promise<World|null>`
  - `createWorld(d, {name, color?, notes?}): Promise<World>`
  - `updateWorld(d, id, patch: Partial<Pick<World,'name'|'color'|'notes'>>)`
  - `touchWorld(d, id)`
  - `deleteWorld(d, id): Promise<boolean>`: false for Open World. Moves songs, ideas, setlists and collections to Open World, deletes entities.
  - `type EntityKind = 'character'|'place'`
  - `interface WorldEntity { id; worldId; kind; name; role; description; notes; color; sort; createdAt; updatedAt }`
  - `listEntities(d, worldId, kind?)`, `saveEntity(d, e: Partial<WorldEntity> & {worldId; kind; name})` (inserts when no id), `deleteEntity(d, id)`, `reorderEntities(d, ids: string[])`
  - `type ItemType = 'song'|'idea'|'setlist'`
  - `moveToWorld(d, type: ItemType, id, worldId, opts?: {entityIds?: string[]})`: entities listed are copied by name into the target world unless one with that kind and name exists
  - collections: `listCollections(d, worldId)` returns `{id, name, count}[]`; `createCollection(d, worldId, name)`; `renameCollection`; `deleteCollection`; `addToCollection(d, collectionId, type, itemId)`; `removeFromCollection`; `collectionItems(d, collectionId)` returns `{type, id}[]`
  - `staleItems(d, worldId, now = Date.now())`: songs and ideas untouched for 30 days, as `{type, id, title, at}[]`

Migration 7 SQL:
```sql
CREATE TABLE worlds (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'world', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, opened_at INTEGER NOT NULL DEFAULT 0);
INSERT INTO worlds (id, name, color, notes, kind, created_at, updated_at, opened_at) VALUES ('open-world', 'Open World', '', '', 'open', 0, 0, 0);
ALTER TABLE songs ADD COLUMN world_id TEXT NOT NULL DEFAULT 'open-world';
ALTER TABLE ideas ADD COLUMN world_id TEXT NOT NULL DEFAULT 'open-world';
ALTER TABLE setlists ADD COLUMN world_id TEXT NOT NULL DEFAULT 'open-world';
CREATE INDEX songs_world ON songs(world_id, updated_at);
CREATE TABLE world_entities (id TEXT PRIMARY KEY NOT NULL, world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE, kind TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE collections (id TEXT PRIMARY KEY NOT NULL, world_id TEXT NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE collection_items (collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE, item_type TEXT NOT NULL, item_id TEXT NOT NULL, added_at INTEGER NOT NULL, PRIMARY KEY (collection_id, item_type, item_id));
```

- [ ] **Step 1: Write the failing tests.** Tests in `worlds.test.ts` against `openTestDb()`:
  - `migration keeps existing rows in Open World`: insert a song and an idea before migrating (a db at user_version 6), migrate, and expect `world_id = 'open-world'`.
  - `listWorlds puts Open World first with counts`
  - `createWorld / updateWorld / touchWorld order by opened`
  - `deleteWorld moves contents to Open World`: a song in world W, then `deleteWorld(W)` is true and the song's world is open-world; `deleteWorld(OPEN_WORLD)` is false.
  - `entities save, list by kind, reorder, delete`
  - `moveToWorld copies used characters once`
  - `collections hold mixed items and cascade on delete`
  - `staleItems returns songs and ideas older than 30 days`
- [ ] **Step 2: Run** `npx vitest run src/db/worlds.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the migration and `src/db/worlds.ts`.
- [ ] **Step 4: Run** `npx vitest run src/db`. Expected: PASS, and the old schema tests are still green.
- [ ] **Step 5: Commit.** `feat(worlds): migration 7 and worlds repo`

### Task 2: World scoping in the song repo

**Files:**
- Modify: `src/db/repo.ts` (`SongQuery`, `listSongs`, `NewSongOptions`, `createSong`, `lastOpenedSongId`, `addIdea`, `listIdeas`, `listSetlists`, `createSetlist`, `allTags`)
- Test: `src/db/repo.world.test.ts`

**Interfaces:**
- Produces:
  - `SongQuery.world?: string`
  - `NewSongOptions.world?: string`
  - `lastOpenedSongId(d, world?)`
  - `addIdea(d, kind, text, recordingId = null, world?)`
  - `listIdeas(d, includeUsed = false, world?)`
  - `listSetlists(d, world?)`
  - `createSetlist(d, name, world?)`
  - `allTags(d, world?)`
  - `SongListItem.worldId: string`
  - An undefined world means every world. A given world filters on `world_id = ?`, and creates with that world.
- [ ] **Step 1: Write the failing test.** `scopes songs, ideas, setlists and tags to a world`: create items in open-world and in W, and assert that each list with a world returns only that world's items, and that a list without one returns all of them.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit.** `feat(worlds): scope song repo queries`

### Task 3: Current world in settings, and every call site

**Files:**
- Modify: `src/store/settings.ts`
  - adds `world: string` (default `'open-world'`), `lastSpace: 'songs'|'story'|'comics'` (default `'songs'`) and `skipChooser: boolean` (default false)
  - load keeps only valid values
- Create: `src/core/worlds/resolve.ts` with `resolveWorld(saved: string, existing: string[]): string`, plus a test
- Create: `src/store/world.ts` with `useWorldId(): string` and `currentWorldId(): string` (read from settings)
- Modify the call sites to pass the current world:
  - library.tsx, setlist/[id].tsx, inbox.tsx, useHomeData.ts, write.tsx, home/blocks.tsx, record.tsx
  - scrapyard.tsx, TakesSheet.tsx, capture.tsx, IdeaCard.tsx, WordSheet.tsx, InboxSheet.tsx, song/[id].tsx (listIdeas), setlists.tsx

**Interfaces:**
- Consumes: the Task 2 signatures.
- Produces: `currentWorldId()` and `useWorldId()`. Tasks 4 to 6 use them to read the world, and `useSettings.getState().set({world})` to change it.
- [ ] **Step 1: Write the failing test.** `resolveWorld falls back to Open World`: an unknown saved id gives `'open-world'`, and a known id stays as it is.
- [ ] **Step 2: Run it.** Expected: FAIL. **Step 3: Implement** and update the call sites. **Step 4:** `npx tsc --noEmit` is clean and `npx vitest run` passes.
- [ ] **Step 5: Commit.** `feat(worlds): current world drives songs, ideas and setlists`

### Task 4: Chooser, launcher and world settings

**Files:**
- Create: `src/app/worlds.tsx`. The chooser (testID `worlds-page`) shows:
  - a card per world (`world-card-<id>`): name, colour swatch, "N songs · N ideas · N characters", and when it was last opened
  - a `new-world` button that opens a name + colour form (`world-name`, `world-create`)
  - an "Open last world" toggle (`skip-chooser`) that writes `skipChooser`
- Create: `src/app/world/[id]/index.tsx`, the launcher (`launcher-page`):
  - the world name, then three cards: `space-songs`, `space-story`, `space-comics`. Story and Comics show "Coming in the next update" and are disabled.
  - a row with `world-cast` (Characters & places), `world-organise` (Open World only: "Organise"), `world-edit` (name, colour and notes in a sheet; delete for worlds other than Open World, with a confirm explaining that its songs move to Open World), and `switch-world` (→ `/worlds`)
  - opening it calls `touchWorld` and sets `settings.world`
- Modify: `src/app/index.tsx`. When `skipChooser` is on, go to `/world/<resolved world>`, then on to Songs if `lastSpace === 'songs'`. Otherwise go to `/worlds`.
- Songs card: sets `lastSpace: 'songs'` and goes to `/write` or `/home` depending on `startScreen`.
- Modify: `src/features/home/HomeScreen.tsx`. Its header shows the world name as a chip (`home-world`) that goes to the launcher.

**Interfaces:**
- Consumes: Task 1 `listWorlds`, `createWorld`, `updateWorld`, `deleteWorld`, `touchWorld`; Task 3 `useWorldId`.
- [ ] Step 1: e2e checks go in Task 6 (UI). Build the screens.
- [ ] Step 2: `npx tsc --noEmit` is clean.
- [ ] Step 3: Commit. `feat(worlds): world chooser and launcher`

### Task 5: Cast, Open World organiser, moving items, sync

**Files:**
- Create: `src/app/world/[id]/cast.tsx`
  - tabs for Characters and Places
  - a list with drag reorder through `DraggableList`
  - an `add-entity` button
  - an editor sheet with name, role, description, notes and colour (`entity-name`, `entity-role`, `entity-desc`, `entity-notes`, `entity-save`, `entity-delete`)
  - search box `cast-search`
- Create: `src/app/world/[id]/organise.tsx` (`organise-page`):
  - type filter chips `org-type-all|song|idea|setlist`
  - tag chips
  - `org-stale` (stale drafts)
  - collections row: `new-collection`, and `collection-<id>` opens the items
  - each item row has a menu: Open, Add to collection, Move to world… (Promote)
  - Inbox section: quick capture `org-capture` → addIdea in that world
- Create: `src/features/worlds/MoveToWorld.tsx`, a sheet that picks a world or creates a new one. When moving a song, it offers checkboxes for the current world's characters to bring along.
- Modify: `src/features/song/SongSheet.tsx` (song menu) to add "Move to world…" (`move-world`).
- Modify: `src/sync/syncFile.ts`
  - adds tables `worlds` and `world_entities` (NEWER by updated_at), `collections` (NEWER) and `collection_items` (UNION)
  - after the merge, any song, idea or setlist with a `world_id` not in `worlds` is set to `'open-world'`
- Test: `src/sync/syncFile.test.ts`, adding `carries worlds and characters` and `unknown world ids fall back to Open World`.

**Interfaces:**
- Consumes: Task 1 entity, collection, `moveToWorld` and `staleItems` functions.
- [ ] Step 1: Write the two failing sync tests. Run: FAIL.
- [ ] Step 2: Implement the sync changes. Run `npx vitest run src/sync`: PASS.
- [ ] Step 3: Build the screens. `npx tsc --noEmit` is clean.
- [ ] Step 4: Commit. `feat(worlds): cast, Open World organiser, move to world, sync`

### Task 6: End-to-end checks, docs, APK

**Files:**
- Create: `e2e/worlds.e2e.cjs`. Checks:
  1. `/` opens the chooser with Open World.
  2. Create the world "This is Soap" → its launcher shows three cards, Story/Comics disabled.
  3. Songs → Home shows the chip "This is Soap" and no Open World songs. A quick draft made here shows in that world's library and not in Open World's.
  4. Add a character "Soap" with a role in Cast. It persists after reload.
  5. Move a song to Open World via `move-world`. Its new world shows it.
  6. Organise: capture an idea, make a collection, add the idea, and see the stale filter run.
  7. The `skip-chooser` setting makes `/` go straight back into the last world.
- Modify: `scripts/e2e.sh` (add `worlds`), plus `e2e/home.e2e.cjs` and `e2e/draft.e2e.cjs` where they `goto(BASE)` and expect Home. They now go through the chooser (Open World → Songs).
- Modify: `docs/STATUS.md`, adding a "Worlds stage 1" section.
- [ ] Step 1: Write the e2e and run it against the web export. Expected: 7/7.
- [ ] Step 2: Full regression. `npx tsc --noEmit`, `npx vitest run`, and every e2e suite must pass.
- [ ] Step 3: Commit, push `v1.1`, run the APK workflow, and check the release asset.
