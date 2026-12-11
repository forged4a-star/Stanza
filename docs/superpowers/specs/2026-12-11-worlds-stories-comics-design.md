# Worlds, stories and comics: design

Status: approved in conversation on 2026-12-11 ("Looks right, go ahead and build it").

## Intent

Stanza grows from a songwriting app into a home for whole creative projects. The writer's album *This is Soap* is also a story and soon a comic, their first. They want all three in one place, connected. Loose material that belongs to no project needs a home too.

They asked for a full working tool, "as if someone had been working on it for months", not a thin demo.

## How it works for the writer

1. **Choose a world.** The app opens on a world chooser.
   - Each world is a card showing its name, cover colour, contents count and when it was last opened.
   - **Open World** is always there and can't be deleted.
   - **+ New world** creates one.
2. **Choose a workspace.** Three big launcher cards: **Songs**, **Story**, **Comics/Manga**, plus a switch-world control.
   - Songs is today's app, scoped to that world.
3. **Remembered.** The app remembers the last world and workspace. A setting skips the chooser and goes straight back.

## Goals

- **Worlds.**
  - Each world has a name, colour and notes.
  - Each world holds its own **characters**, **places** and **plot beats**, shared by its songs, stories and comics.
  - Songs, stories, comics and ideas belong to exactly one world and can be **moved** to another.
- **Open World.** Built in, holding everything loose. Extras for organising loose material:
  - **Inbox:** quick captures, ideas.
  - **Collections:** the writer's own groupings.
  - **Tags.**
  - **Type filters:** songs, stories, comics, ideas.
  - **Stale drafts:** untouched for 30 days.
  - **Promote to world:** move an item into a new or existing world. Characters it uses come along.
- **Story workspace (narrative).**
  - A world can hold several **story projects**.
  - Each story has a tree of **folders**, which can nest, with **sections** inside: chapters, scenes or notes.
  - Drag to reorder or move between folders.
  - Each section is **prose** (a writing page with word count) or an **outline** (bullets that indent and collapse), and can switch between the two.
  - **Plot map:** acts as columns.
    - Acts hold **beats**, each with a type: setup, inciting incident, turn, midpoint, twist, climax, resolution or custom.
    - **Twists** are clearly marked.
    - Each beat has a tension value, drawn as a line across the story.
    - Beats link to **sections**, **songs** and **comic pages**.
    - Templates: three-act, five-act, hero's journey, kishōtenketsu, blank.
  - **Characters and places:** cards with name, role, description and notes, with "appears in" across sections, panels and songs.
  - **Writing tools:**
    - search across the world
    - word-count goal per story
    - versions with restore, like songs
    - focus mode
    - export to plain text, Markdown and printable PDF
- **Comics/Manga workspace.**
  - A world can hold several comics.
  - A comic is **pages**, each page holds numbered **panels**.
  - A panel has a **description** (what's drawn), ordered **lines** (dialogue tied to a character, caption, SFX or thought), and optional shot and size notes.
  - **Attach art** (requested 2026-12-11): each panel, and each whole page, can hold an image picked from the phone (e.g. PNGs exported from ibisPaint). The art shows next to that panel's or page's script, can be replaced or removed, opens full-screen, and travels in the sync file and exports. Stanza stores a copy; it never edits the image.
  - Reorder, duplicate and split pages and panels.
  - Page counts and panel-density warnings.
  - **Manga** option: right-to-left reading order in exports.
  - Pages can be tagged to the **sections** and **beats** they adapt.
  - Exports: a standard comic script as text or PDF, and a per-character lettering list.
- **Connections everywhere.**
  - A beat shows its sections, comic pages and songs.
  - A song shows the beats it belongs to.
  - A character shows everywhere they appear.
- **Sync.** Everything is included in the sync file and merges with the same rules as the rest.

## Non-goals (for now)

- Drawing or laying out art inside Stanza. Comics are scripts; finished art made elsewhere can be attached to panels and pages.
- Live co-writing for stories and comics. Collab stays songs-only.
- AI writing of prose, dialogue or plot. The app never writes the creative content. It can count, check and organise.

## Anti-goals

- Losing or hiding existing songs. All existing songs, ideas and setlists start in Open World, untouched.
- A thin demo: every screen must cover the full editing loop (create, edit, reorder, move, delete with undo or trash, search, export).
- Busy screens. The calm, modular rules from Redesign 2.0 apply: essentials first, extras under More.

## Constraints

- Expo SDK 58, expo-router (routes in `src/app/`), SQLite via the existing driver and migrations, offline-first.
- No new native modules unless needed. Drag and drop reuses `src/ui/DraggableList.tsx`.
- Data changes go in a new migration (7). Existing tables get a `world_id` with a default of Open World.

## Approaches considered

- **A. A shared world layer (chosen).** Worlds own characters, places and beats. Songs, stories and comics attach to a world. Links are typed rows. Nothing is duplicated, and the song app is unchanged apart from being scoped.
- **B. Direct links only.** Faster, but characters would be duplicated between the story and the comic and links would drift.
- **C. One tree for everything.** The most flexible, but it means rebuilding the songwriting side and risks breaking it.

## Build order (an APK after each)

1. World chooser, launcher, worlds with characters and places, Open World with its extras, scoping songs to worlds.
2. Comics/Manga workspace.
3. Story workspace: folders, sections, prose/outline, plot map.
4. Cross-links and "appears in" views, search across the world, exports, sync of all new data.

## My calls (left to the builder, can be revisited)

- One item belongs to one world. Moving is allowed; sharing an item across worlds is not.
- The Songs workspace inside a world reuses the existing Home, Library and song screens, filtered to that world.
- Story sections store prose as plain text with light Markdown (headings, emphasis), and outlines as a nested list. Both are kept so switching never loses content.
- Plot-map tension is 0–10 per beat.
