import type { Db } from './driver';

/**
 * Migrations run in order, once each, tracked with PRAGMA user_version.
 * Never edit a shipped migration; add a new one.
 */
export const MIGRATIONS: string[] = [
  // 1: initial schema
  `
  CREATE TABLE folders (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE songs (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'idea',
    pinned INTEGER NOT NULL DEFAULT 0,
    song_key TEXT,
    bpm REAL NOT NULL DEFAULT 90,
    time_sig TEXT NOT NULL DEFAULT '4/4',
    capo INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    opened_at INTEGER NOT NULL,
    deleted_at INTEGER,
    search_text TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX songs_updated ON songs(updated_at);
  CREATE TABLE song_tags (
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    tag TEXT NOT NULL,
    PRIMARY KEY (song_id, tag)
  );
  CREATE TABLE sections (
    id TEXT PRIMARY KEY NOT NULL,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL,
    collapsed INTEGER NOT NULL DEFAULT 0,
    feeling TEXT NOT NULL DEFAULT '',
    intensity REAL,
    bars TEXT NOT NULL DEFAULT '[]',
    melody TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX sections_song ON sections(song_id, sort);
  CREATE TABLE lines (
    id TEXT PRIMARY KEY NOT NULL,
    section_id TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
    sort INTEGER NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    locked INTEGER NOT NULL DEFAULT 0,
    alts TEXT NOT NULL DEFAULT '[]',
    chords TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX lines_section ON lines(section_id, sort);
  CREATE TABLE recordings (
    id TEXT PRIMARY KEY NOT NULL,
    song_id TEXT REFERENCES songs(id) ON DELETE SET NULL,
    section_id TEXT,
    line_id TEXT,
    title TEXT NOT NULL DEFAULT '',
    file TEXT NOT NULL,
    mime TEXT NOT NULL DEFAULT 'audio/mp4',
    duration_ms INTEGER NOT NULL DEFAULT 0,
    bpm REAL,
    rec_key TEXT,
    transcript TEXT NOT NULL DEFAULT '',
    take_no INTEGER NOT NULL DEFAULT 1,
    starred INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    analysis TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE INDEX recordings_song ON recordings(song_id, created_at);
  CREATE TABLE ideas (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    recording_id TEXT REFERENCES recordings(id) ON DELETE SET NULL,
    created_at INTEGER NOT NULL,
    used_in_song_id TEXT
  );
  CREATE TABLE scraps (
    id TEXT PRIMARY KEY NOT NULL,
    song_id TEXT,
    song_title TEXT NOT NULL DEFAULT '',
    section_label TEXT NOT NULL DEFAULT '',
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX scraps_created ON scraps(created_at);
  CREATE TABLE snapshots (
    id TEXT PRIMARY KEY NOT NULL,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    label TEXT NOT NULL DEFAULT '',
    auto INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    data TEXT NOT NULL
  );
  CREATE INDEX snapshots_song ON snapshots(song_id, created_at);
  CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  CREATE TABLE blobs (
    name TEXT PRIMARY KEY NOT NULL,
    mime TEXT NOT NULL,
    data BLOB NOT NULL
  );
  `,
  // 2: how the lyrics changed over time, for the writing replay (kept on this device only)
  `
  CREATE TABLE edit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    at INTEGER NOT NULL,
    kind TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE INDEX edit_log_song ON edit_log(song_id, at);
  `,
  // 3: song goals and setlists
  `
  CREATE TABLE song_goals (
    song_id TEXT PRIMARY KEY NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    due_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE setlists (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE setlist_items (
    id TEXT PRIMARY KEY NOT NULL,
    setlist_id TEXT NOT NULL REFERENCES setlists(id) ON DELETE CASCADE,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    sort INTEGER NOT NULL,
    transpose INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX setlist_items_list ON setlist_items(setlist_id, sort);
  `,
  // 4: lyric videos
  `
  CREATE TABLE videos (
    id TEXT PRIMARY KEY NOT NULL,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX videos_song ON videos(song_id, updated_at);
  `,
  // 5: lyric card styles and the last card made for each song
  `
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
  `,
  // 6: release kits, sing-along coach runs and backing band settings
  `
  CREATE TABLE song_kits (
    song_id TEXT PRIMARY KEY NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE coach_runs (
    id TEXT PRIMARY KEY NOT NULL,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    section_id TEXT NOT NULL,
    score REAL NOT NULL,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX coach_runs_song ON coach_runs(song_id, section_id, created_at);
  CREATE TABLE song_bands (
    song_id TEXT PRIMARY KEY NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  `,
  // 7: worlds. Everything that already exists starts in Open World.
  `
  CREATE TABLE worlds (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'world',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    opened_at INTEGER NOT NULL DEFAULT 0
  );
  INSERT INTO worlds (id, name, color, notes, kind, created_at, updated_at, opened_at) VALUES ('open-world', 'Open World', '', '', 'open', 0, 0, 0);
  ALTER TABLE songs ADD COLUMN world_id TEXT NOT NULL DEFAULT 'open-world';
  ALTER TABLE ideas ADD COLUMN world_id TEXT NOT NULL DEFAULT 'open-world';
  ALTER TABLE setlists ADD COLUMN world_id TEXT NOT NULL DEFAULT 'open-world';
  CREATE INDEX songs_world ON songs(world_id, updated_at);
  CREATE INDEX ideas_world ON ideas(world_id, created_at);
  CREATE TABLE world_entities (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX world_entities_world ON world_entities(world_id, kind, sort);
  CREATE TABLE collections (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE collection_items (
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    item_type TEXT NOT NULL,
    item_id TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (collection_id, item_type, item_id)
  );
  `,
  // 8: comics and manga. No cascading keys: sync replaces whole rows, and deletes are soft so they travel and can be undone.
  `
  CREATE TABLE comics (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL DEFAULT 'open-world',
    title TEXT NOT NULL,
    manga INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX comics_world ON comics(world_id, updated_at);
  CREATE TABLE comic_pages (
    id TEXT PRIMARY KEY NOT NULL,
    comic_id TEXT NOT NULL,
    sort REAL NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    art TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX comic_pages_comic ON comic_pages(comic_id, sort);
  CREATE TABLE comic_panels (
    id TEXT PRIMARY KEY NOT NULL,
    page_id TEXT NOT NULL,
    sort REAL NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    shot TEXT NOT NULL DEFAULT '',
    size TEXT NOT NULL DEFAULT '',
    art TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX comic_panels_page ON comic_panels(page_id, sort);
  CREATE TABLE comic_lines (
    id TEXT PRIMARY KEY NOT NULL,
    panel_id TEXT NOT NULL,
    sort REAL NOT NULL DEFAULT 0,
    kind TEXT NOT NULL DEFAULT 'dialogue',
    character_id TEXT,
    text TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX comic_lines_panel ON comic_lines(panel_id, sort);
  `,
  // 9: stories (folders and sections, prose and outline, versions), the plot map, and links between things in a world
  `
  CREATE TABLE stories (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL DEFAULT 'open-world',
    title TEXT NOT NULL,
    goal_words INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX stories_world ON stories(world_id, updated_at);
  CREATE TABLE story_nodes (
    id TEXT PRIMARY KEY NOT NULL,
    story_id TEXT NOT NULL,
    parent_id TEXT,
    kind TEXT NOT NULL DEFAULT 'section',
    role TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    mode TEXT NOT NULL DEFAULT 'prose',
    prose TEXT NOT NULL DEFAULT '',
    outline TEXT NOT NULL DEFAULT '[]',
    words INTEGER NOT NULL DEFAULT 0,
    sort REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX story_nodes_story ON story_nodes(story_id, parent_id, sort);
  CREATE TABLE story_versions (
    id TEXT PRIMARY KEY NOT NULL,
    node_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    prose TEXT NOT NULL DEFAULT '',
    outline TEXT NOT NULL DEFAULT '[]',
    at INTEGER NOT NULL
  );
  CREATE INDEX story_versions_node ON story_versions(node_id, at);
  CREATE TABLE plot_acts (
    id TEXT PRIMARY KEY NOT NULL,
    story_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    sort REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE TABLE plot_beats (
    id TEXT PRIMARY KEY NOT NULL,
    act_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'custom',
    tension INTEGER NOT NULL DEFAULT 5,
    notes TEXT NOT NULL DEFAULT '',
    sort REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX plot_beats_act ON plot_beats(act_id, sort);
  CREATE TABLE world_links (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL DEFAULT 'open-world',
    a_type TEXT NOT NULL,
    a_id TEXT NOT NULL,
    b_type TEXT NOT NULL,
    b_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX world_links_a ON world_links(a_type, a_id);
  CREATE INDEX world_links_b ON world_links(b_type, b_id);
  `,
  // 10: the Study shelf: songs by other people, pasted in to learn from; kept apart from the writer's own songs
  `
  CREATE TABLE studies (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL DEFAULT '',
    text TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX studies_updated ON studies(updated_at);
  `,
  // 11: takes are no longer analysed after recording; release any take left waiting in the old queue
  `
  UPDATE recordings SET analysis = 'done' WHERE analysis = 'pending';
  `,
  // 12: each world has its own background (JSON, see core/worlds/background.ts; '' = its default)
  `
  ALTER TABLE worlds ADD COLUMN background TEXT NOT NULL DEFAULT '';
  `,
  // 13: parts that repeat, and the rhythm a song was written with
  `
  ALTER TABLE sections ADD COLUMN repeats INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE songs ADD COLUMN feel TEXT NOT NULL DEFAULT '';
  `,
  // 14: what the writer says about a song: its feeling, notes and autopsy
  `
  CREATE TABLE song_notes (
    song_id TEXT PRIMARY KEY NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  `,
  // 15: the tape beside the words: which stretch of which take a line shows, and how loud each take is.
  // Only new tables; lines and takes are stored as before. An empty recording_id = taken off that line.
  // line_id has no reference on purpose: a cut line that comes back finds its tape again.
  `
  CREATE TABLE tape (
    line_id TEXT PRIMARY KEY NOT NULL,
    song_id TEXT NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    recording_id TEXT NOT NULL DEFAULT '',
    from_ms INTEGER NOT NULL DEFAULT 0,
    to_ms INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX tape_song ON tape(song_id);
  CREATE TABLE take_levels (recording_id TEXT PRIMARY KEY NOT NULL, levels TEXT NOT NULL);
  `,
  // 16: albums: songs of one world in a set order. Only new tables. A song is in one album at most (song_id is the key).
  // Deleting is soft, so it can be undone and travels in a sync file; the songs themselves are never touched.
  `
  CREATE TABLE albums (
    id TEXT PRIMARY KEY NOT NULL,
    world_id TEXT NOT NULL DEFAULT 'open-world',
    name TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0,
    folded INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX albums_world ON albums(world_id, sort);
  CREATE TABLE album_songs (
    song_id TEXT PRIMARY KEY NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    album_id TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX album_songs_album ON album_songs(album_id, sort);
  `,
  // 17: the desktop studio: one session of tracks and clips for a song (JSON, see core/daw/project.ts)
  `
  CREATE TABLE song_studios (
    song_id TEXT PRIMARY KEY NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  `,
];

export async function migrate(db: Db): Promise<void> {
  await db.exec('PRAGMA foreign_keys = ON');
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let v = current; v < MIGRATIONS.length; v++) {
    await db.tx(async (d) => {
      await d.exec(MIGRATIONS[v]);
      await d.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}
