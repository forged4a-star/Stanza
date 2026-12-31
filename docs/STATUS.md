# Stanza — build status

Target platforms for now: **Android and web**. iOS code that already exists
(the WidgetKit extension in `targets/record-widget`) is kept but not pursued.

How this was verified: unit tests run with `npm test` (Vitest, Node). The app is
exercised end to end in Chromium against the web build (`e2e/*.e2e.cjs`,
Playwright). iOS and Android native projects are generated with
`expo prebuild`, but **no native binary was compiled or run**: this
environment has no macOS/Xcode and cannot download the Android SDK. Anything
that only exists natively is marked *not run on a device*.

## Version 2.3 — examples you can press (Dec 26)

- In the music lessons, every chord or note on a staff plays when pressed, and so does
  each chord of a "Hear it" (`features/learn/Clip.tsx`).
- An arpeggio switch sits under every example with chords. It is one remembered setting.
- Fixed: noteheads were black on Android. A `<g>` without a colour resets to black there
  (browsers inherit), so `staffSvg` now puts a colour on every mark. A unit test holds this.

## Version 2.2 — songwriting lessons (Dec 26)

A second track in Learn: 59 songwriting lessons in 5 levels, from a first finished
song to a two-song project. Content is `src/core/studio/content/songcraft.json`,
the rules are `src/core/studio/songcraft.ts`.

- Each lesson: the idea, every topic it covers in a line or two, real songs to go and
  listen to (named, never quoted beyond a few words), a drill, and a quick check.
- You can skip ahead by two. A level opens when every quiz before it is passed and its
  last drill is ticked. Missed questions join the daily review.
- Drill buttons open the tool they need in one of your songs (energy map, versions,
  sound colors, section map, takes and so on).
- New for the drills: a feeling and notes on every song (Song, Details), and the
  **autopsy** page (15 layers, best and worst moment, three changes). Both are in the
  new `song_notes` table and travel in sync files, not through the sync server.
- Checked in Chromium by `e2e/songcraft.e2e.cjs`, which passes all 59 in order.

## Version 2.1 — calm motion (Dec 26)

Every screen redrawn to match the opening. The rules are in
`docs/superpowers/specs/2026-12-26-calm-motion-design.md`. No feature was removed
and the way songs are stored did not change.

- **One shared page** (`src/ui/Page.tsx`): a large title that tucks into the bar as you scroll.
- **Movement** (`src/ui/motion.tsx`): presses sink a few pixels, parts arrive one after
  another, markers slide, bars fill, backgrounds cross-fade. `e2e/motion.e2e.cjs` checks
  that nothing is left half-drawn, and that with reduced motion on nothing moves.
- **Backgrounds step back**: full on the opening and a world's page, quieter elsewhere.
- **Music, Play** is one panel (tempo, play, volume, loop, metronome, smooth), and
  **Learn** is a path that fills in as lessons are finished.
- Not run on a phone here: how smooth the movement is on a real device.

## Version 2 — one app (Dec 25)

Stanza and the piano chord macro app merged into one. The list of every feature
of both, and what each overlap became, is in
`docs/superpowers/specs/2026-12-25-one-app-feature-map.md`.

### Works (tested)
- **Worlds**: edge-to-edge pages, each world with its own background (ready-made,
  your colours, or a photo). A world's page holds its songs, stories, comics and
  cast. Libraries from 1.1 upgrade in place (`src/db/upgrade.test.ts`).
- **Piano** on every music screen: hold, slide, octave, chord names, staff,
  macros, record what you play into a section's melody.
- **Play**: pads for every chord of a key, a chord loop, scales, a loop grid.
  Any of them can be kept as a song.
- **Learn**: 44 lessons, 9 ear training exercises, a daily review spaced 1, 3, 7,
  16 and 35 days, tips, glossary, and the Study shelf.
- **One of each**: song (with repeats and feel), chord picker, progression list,
  rhythm list, sound list, share code (`STZ1.`), search, progress page and
  streak, daily card, Appearance page. Codes from both older apps still open.
- Sync files and the sync server carry macros and lesson progress; sync files also
  carry world backgrounds.

### Removed on purpose
Interface styles, the looks gallery and the layout screen (now: backgrounds,
light/dark, accent, type, and which tools show, all in Appearance).

### Limits
- Not run on a phone here: the piano's touch delay and sound on a device.
- Progress in the old chord app has no export that this app can read. A code
  with a `p` field is accepted, but the old app would need an update to make one.

## Phase 1 — data model, lyric editor, capture, library, export

### Works (tested)
- **Data model / storage**: SQLite (expo-sqlite; WAL) with migrations; songs,
  sections, lines, recordings, inbox ideas, scrapyard, snapshots, folders, tags,
  settings. Repository tested against a real SQLite (Node's `node:sqlite`).
- **Autosave on every keystroke**: edits update memory instantly and go to an
  ordered write queue (one transaction per batch, rapid edits to the same line
  merged, failed batches retried with backoff, flushed when the app
  backgrounds). Tested, including failure/retry; e2e confirms text survives a
  reload.
- **Never lose work**: deleted lines/sections/alternates go to the Scrapyard;
  songs go to Trash (restore / delete forever); automatic snapshots on open and
  when the app backgrounds; restoring a version snapshots the current state
  first.
- **Lyric editor**: section blocks (verse, pre, chorus, post, bridge, intro,
  outro, custom; rename, change type), auto-numbered names, add/duplicate/
  delete/collapse, drag to reorder (Arrange sheet), Enter splits lines,
  Backspace at line start merges/removes, multi-line paste splits.
- **Syllable counts** per line in the margin; amber flag when a line differs
  from the matching line of the previous section of the same type.
- **Compare view**: any two sections side by side with counts and stress.
- **Stress pattern** display (dots under each syllable).
- **Alternates**: swipe left keeps the current wording as a version, swipe
  right flips through versions; line sheet lists/switches/deletes them.
- **Lock line**.
- **Scrapyard**: every cut line, searchable across all songs; send back to a
  song or to the Inbox.
- **Version snapshots** with line + word-level visual diff and restore.
- **Capture**: one-tap record from the lyric page (attaches to the section
  you're in), per-section mic, per-line takes from the line sheet, long-press
  for a loose idea → Inbox. Multiple numbered takes per target, titled
  "Verse take 1" and so on; play/rename/star/transcript (typed by hand)/share/delete.
  Takes are no longer analysed after recording (removed Dec 12, see below). Verified in
  Chromium with a fake microphone.
- **Inbox**: lines, chord loops and hums; drag an idea from the Inbox sheet onto
  a section (or tap Add), or send it to a new/existing song.
- **Library**: folders, tags, pins, status (idea/draft/finished), sort by
  recent, full-text search across titles, lyrics, alternates, feelings and
  transcripts (shows the matching line), trash.
- **Export**: TXT, PDF lyric sheet, PDF chord chart (transpose, Roman numerals),
  ChordPro, MIDI (chords + melody), single takes, full project ZIP (+ import).
  Formats are unit-tested (MIDI is re-read and checked note by note); TXT and
  ZIP downloads verified in the browser. JSON backup of the whole library.
- **Performance mode**: teleprompter that scrolls one line per bar at the
  song's tempo (faster/slower), text size, screen kept awake, chord chart view.
- **Design**: light/dark/system themes, calm palette, 48pt tap targets, tools
  at the bottom within thumb reach, everything else in sheets.

### Written but not run on a device
- **Home-screen widget** (Android: react-native-android-widget, JS-rendered;
  iOS: WidgetKit extension in `targets/record-widget`), **lock-screen widget**
  (iOS accessory families, Android keyguard category) and an **iOS 18 Control**
  (Lock Screen / Control Center button), plus an **app-icon quick action**. All
  open `stanza://record`, which is implemented and tested on web. The native
  projects generate correctly with `expo prebuild`; the Swift and the widget
  have not been compiled. Set `ios.appleTeamId` in app.json before building.
- **Audio decoding on device** uses react-native-audio-api (needs a development
  build, not Expo Go).

### Stubbed / limitations
- Nothing in the app writes lyrics: no generative model ships, and the old
  "Let AI write lyrics" switch (which did nothing) has been removed.
- Search uses substring matching over a maintained search column instead of
  SQLite FTS (FTS isn't in expo-sqlite's web build); fine for personal
  libraries of thousands of songs.
- BPM/key detection is heuristic (spectral-flux tempo, Krumhansl key
  profiles); tested on synthetic audio, not yet on real voice memos.

### Unable to build here
- Native Android binary (the Android SDK download host is blocked in this
  environment), so nothing has run on an Android device yet.

## Phase 2 — sound analysis and reference tools

### Works (tested)
- **Pronunciation**: CMU Pronouncing Dictionary bundled (126k words), plus a
  rule-based phonemiser for unknown words (slang, coinages): derives
  inflections/compounds from known words first ("runnin'", "heartbreakingly",
  "unfriended"), then letter-to-sound rules. On the 23k most common words the
  rule-based fallback alone gets the syllable count exactly right 92.5% of the
  time and within one 99.8%.
- **Highlight modes**, each toggleable and per syllable (not per word): perfect
  rhyme, slant rhyme (feature-based vowel and consonant similarity), multi-
  syllabic rhyme, assonance, consonance, alliteration. Rhymes share a colour
  per family across the song.
- **Settings**: sensitivity slider (strict ↔ loose), line endings only vs
  internal rhymes, three palettes including a colour-blind-safe set
  (Okabe–Ito).
- **Rhyme scheme letters** (ABAB…) in the margin, restarting per section.
- **Counts panel**: rhyme families with member counts, count of every phoneme
  (whole song or one section), vowel-sound heatmap (sections × vowels),
  most-repeated words.
- **Word tools** (long-press any word, the Words button for the word at the
  cursor, or "Look up a word" in the line menu): perfect / near / multi-
  syllabic rhymes, similar words (WordNet thesaurus), definitions with
  opposites, related words (broader/narrower/see-also); filter by syllable
  count and stress pattern; pronunciation shown in IPA. Choosing a word offers
  to swap it into the line it came from, look it up, or save it to the Inbox.
  Names and contractions are filtered out of rhyme lists.
- Lookups take ~2–90 ms on a laptop; analysis of a 120-line song with every
  mode on takes ~50 ms (runs deferred so typing never waits).

### Stubbed / limitations
- Stress for one-syllable words is guessed from word class (function words
  weak, content words strong); the dictionary has no sentence stress.
- Slant/near rhyme quality is heuristic; tuned on test cases, not on a corpus.

## Phase 3 — chords, player, circle of fifths, suggestions

### Works (tested)
- **Chord blocks per section** on a bar grid (4 bars per row, 1–4 chords per
  bar; tap to change, long-press a bar to split/duplicate/delete, + to add).
- **Chords above specific syllables** ("Place chords over lyrics" shows a tap
  target over each syllable; lines that have chords always show them).
- **Chord picker**: in-key chords, "what comes next" ideas, any root × 20
  qualities (7ths, 9ths, 11ths, 13ths, sus, add, dim, aug, power, 6/9 …),
  slash bass; plays every choice; live guitar + piano diagram.
- **Player**: plays a section or the whole song (chords + melody once Phase 4
  adds it), loop, tempo ±, **tap tempo**, **metronome**, time signature,
  sounds **piano / acoustic strum / electric / pad** (synthesised, no samples),
  patterns: whole bar, on the beat, two strums, two arpeggios, bass + chord.
  Look-ahead scheduling on the audio clock; the playhead lights the sounding
  bar. Each section has its own loop button.
- **Guitar and piano voicing diagrams**: guitar shapes are searched and scored
  for playability (open shapes first: C x32010, G 320003, D/F# 200232, F
  133211, Bm x24432 …), any **capo**; piano keyboard highlighting.
- **Transpose** the whole song (bars, lyric chords, melody, key), **Roman
  numeral view** (with inversion figures ⁶, ⁶₄, ⁶₅, ⁴₃, ⁴₂), slash chords.
- **Circle of fifths**: outer ring majors, inner ring relative minors; the
  key's diatonic chords light up with numerals (vii° in the centre); tap to
  hear, long-press (or Add) to append to the section; set the song key.
- **Next-chord suggestions** ranked by how common the move is (corpus-style
  transition weights), labelled tension / release / lift / darken, with
  toggles for **borrowed chords**, **secondary dominants** and **pivot chords**
  for key changes (to the dominant, subdominant, relative and up-a-step keys).
- **Library** of 19 classic progressions and cadences, transposed to the
  song's key; tap to hear, + to add.
- **Chord detector**: listens to the mic, names the chord (incl. slash chords)
  with alternatives; suppresses overtones. Unit-tested on synthetic chords;
  the mic path runs in the browser.
- ChordPro / PDF chord chart / MIDI export include all of this.

### Not run on a device
- Audio output and mic input on Android go through react-native-audio-api
  (needs a development build). Verified on web only.

### Limitations
- Synth sounds are simple physical/additive models, not sampled instruments.
- The chord detector is tuned on synthetic audio; real guitars in noisy rooms
  will be less reliable (alternatives are shown to pick from).

## Phase 4 — piano roll, hum-to-MIDI, prosody and singability

### Works (tested)
- **Mini piano roll per section** (section menu → Melody): two octaves around
  your range, sixteenth-note grid, bar lines, octave shift. Tap to add, tap to
  select, drag the selected note to move it, up/down/shorter/longer/delete.
- **Scale lock on by default** (snaps taps, drags and up/down steps to the
  song's key; out-of-key rows are shaded).
- **Chord tones tinted** under each chord of the section's bar grid.
- **Plays over the section's chords** (and the whole-song player includes all
  melodies).
- **Hum-to-MIDI**: hum into the mic, stop, and the take is pitch-tracked
  (YIN), segmented into notes, quantised to the tempo grid and scale-locked.
  Verified end to end in Chromium with a generated hummed phrase played as the
  microphone (C4 E4 G4 E4 → C4 E4 G4 E4).
- **Notes linked to lyric syllables**: new notes take the next syllable in
  order; "link in order" re-links a whole section; any note can be pointed at a
  specific syllable or left free (melisma). Notes show their syllable; links
  follow the line, so edits to the words show up on the notes.
- **Vocal range guard**: set your range by hand or "find it by singing"; notes
  outside it turn red and are listed.
- **Prosody check**: stressed syllables on weak metric positions (off-beats,
  sixteenths, with 4/4, 3/4, 6/8, 12/8 weights), and weak syllables hogging a
  strong beat before a stressed one.
- **Singability check**: long notes on closed vowels (ee, ih, oo, uh, er),
  worse when high in your range; consonant pile-ups between syllables that
  don't fit the time available at the song's tempo.
- Checks are listed in Sound → Checks; tapping one opens the roll on that note.
- The chord detector now also passes an end-to-end test with a generated
  G-major chord played as the microphone.

### Limitations
- Links are by position (line + syllable number). Inserting a word early in a
  line shifts later links by one; "link in order" fixes a section in one tap.
- One melody line per section (monophonic), as is natural for a vocal line.

## Phase 5 — feeling map, contrast meter, sync, collaboration

### Works (tested)
- **Feeling map**: name each section's feeling in your own words and set its
  intensity; drawn as an arc across the song (Song sheet → Song shape, or the
  section menu). The feeling also shows under the section name.
- **Contrast meter**: compares any two sections (default verse vs chorus) on
  melodic range, register, line length, chord rate and rhythm density, with a
  plain-language verdict.
- **Cliché and repetition flags** (off by default): ~60 well-worn phrases,
  tired rhyme pairs (fire/desire …), and content words leaned on 3+ times
  outside the chorus; dotted underline in the lyric and a list in Checks.
- **AI rules**: nothing in the app writes or completes lyrics. "Questions"
  (Song shape) asks about your own words (abstract words, unclear pronouns,
  missing senses, the section's job, the feeling you named). The "Let AI write
  lyrics" setting exists, is off, and has no effect because no lyric model
  ships.
- **Backup and sync** (optional): a small server (`server/`, Node + SQLite).
  Songs, trash state and audio takes sync between devices; when both sides
  changed a song the newer wins and the other version is saved as a snapshot.
  Manual "Sync now" and automatic sync (start, every 5 min, on background).
  Verified with two browser "devices" and in unit tests against the server.
- **Co-writing by link** (built last): share a song → link; anyone with it
  joins, sees who's here, edits live (lines, sections, chords, melody, title),
  and leaves comments on lines (resolve/reopen). Edits are id-based ops
  relayed by the server in one order, with a document hash so a client that
  drifts re-fetches. Offline, edits stay local and the song re-joins later.
  Verified with two browser contexts typing into the same song.

### Limitations
- Co-writing needs the server to be reachable (it's the one networked
  feature); the rest of the app is unaffected when offline.
- Concurrent edits to the *same line* are last-writer-wins per line; there is
  no character-level merge. Restoring an old version while a song is shared is
  not sent to co-writers.
- Server auth is a single owner token; share links are capability links.

## Overall: unable to build or verify here
- **No native build was run.** The Android SDK cannot be downloaded in this
  environment, so nothing has run on an Android device. Native-only paths —
  recording on device, react-native-audio-api audio/mic, on-device
  transcription, the home/lock-screen widget, app-icon quick action — are
  written and their native projects generate (`expo prebuild`) but are
  untested. Everything else was exercised on web.
- iOS: deliberately set aside for now (WidgetKit extension code is in
  `targets/` but not built).

## Round 2 — fixes from the first run on a phone

- **Editing**: a section is now one text box while you edit it (Enter adds
  exactly one line, holding Backspace runs across line breaks, selection and
  paste span lines). Lines keep their alternates, chords and locks; a locked
  line refuses edits. Verified in the browser and against SQLite.
- **Keyboard**: the page tracks the keyboard and scrolls the caret's line
  above it; the toolbar rides on top of the keyboard. *Android behaviour not
  yet confirmed on a device.*
- **Chord audio**: output had no headroom (a six-string chord summed to several
  times full scale) and re-struck notes stacked. Now: lower master level, soft
  limiter, a re-struck pitch replaces the old one, sounds rendered before
  playback starts. Levels checked offline; *not yet confirmed on a device.*
- **Piano roll touch**: bigger cells; drag a note to move it (snaps, with
  haptics), drag its right end to resize, tap to select.
- **Iambic feet** highlight mode (weak–strong pairs shaded foot by foot).
- **Import lyrics** (Library → Import → Paste lyrics, or Song menu): sections
  from headings, blank lines and repeats (a repeated block is a chorus),
  chord lines kept over their syllables, double-spaced notes-app pastes
  handled; confirmation screen to fix labels before saving. Rule-based, not a
  model. Screenshot import is not built.
- **AI lyric co-writer**: not built yet (needs a decision on the model).

## Round 3 — chord audio on phones

- **Timing**: notes are placed on the audio clock (`currentTime`) when a loop
  is queued. Two loops are always queued ahead; a 500 ms timer only tops that
  up. Bar highlights are timers too, but they only move the display, never the
  sound.
- **One AudioContext** for the app. Each (instrument, pitch) is rendered once,
  at 22.05 kHz, and reused. Sounds for a song are warmed in small steps when it
  opens, so the first play doesn't stall.
- **Polyphony cap** of 20 sounding notes; past that the oldest is faded out.
  Re-striking a pitch replaces its previous note. Finished nodes are released.
- **Removed a distortion stage**: the earlier "soft limiter" was a waveshaper
  that distorted every note. It's gone; the master is plain headroom.
- **BPM**: type it in the tempo field (30–300) next to ±5 and Tap tempo.
- Verified with a fake audio clock in unit tests and in the browser. Not yet
  heard on a phone.

## Round 4 — audio degrading with every play; faster builds

- **Audio leak fixed**: the engine never disconnected anything. Every note left
  a gain node wired to the output and every metronome tick left a source, so the
  native audio graph grew with every play. Now: a fixed pool of reusable gain
  nodes, sources disconnected when they finish (by audio time, not relying on
  events), one shared output for ticks, chords and melody queued together in
  time order, and a note is skipped rather than double-booking a slot. A test
  plays 40 rounds and checks no nodes are added. *Not yet heard on a phone.*
- **Builds**: arm64-only by default (manual run can build all chips), Gradle and
  ccache caching, newer pushes cancel running builds, docs/tests/server changes
  don't trigger a build.

## 1.1 (in progress, on branch `v1.1`; not built)

- **Screenshot import**: Import lyrics → "From a screenshot or photo". Picks an
  image, reads it on the device (Google ML Kit, model bundled so it works
  offline), rebuilds blank lines between sections from the vertical spacing,
  drops status-bar clutter, and fills the paste box so you can fix mistakes
  before it sorts into sections. Layout step is unit-tested; the native
  recognition has **not been compiled or run**. If the native module fails to
  load, the app shows a message instead of crashing. Android only.
- **Chord sheet mode**: the ♪ button in the top bar switches the lyric page to
  a printed-style chord sheet: chords above the words they belong to, section
  bar grids, tap a word to put a chord on it (long-press a longer word to pick
  the syllable), tap a chord to change/remove it. Transpose, capo, Roman
  numerals, text size, and "Share as text" (monospace chord-over-lyric text
  that the lyrics importer reads back). Lyrics aren't editable in this mode.
  Tested in the browser. Also fixed: switching back from the sheet no longer
  reopens the keyboard.
- **Faster updates (OTA)**: waiting on an Expo account and token.
- **Fixes and requests from use**: waiting on your list.

## 1.1 audio audit (crackly after changing chords; too quiet)

Found by reading the native engine's source, not just testing in a browser:
- **Sample-rate bug (introduced in round 3)**: sounds were rendered at 22.05 kHz,
  but the native engine plays buffers frame-for-frame without converting. On a
  44.1/48 kHz phone that is ~2x too fast: too high, too short, "weird".
  Browsers convert automatically, which hid it. Now rendered at the device rate.
- **Fading a re-struck or stolen note cancelled other notes' volume automation**
  on the same pooled gain node (strums re-strike constantly). Replaced pooling
  with one volume node per note, silent until its start, disconnected as soon
  as it finishes (source and volume node), by audio time.
- **Per-note `onended` callbacks** (a native subscription per note) removed.
- **Level**: notes were ~5 % of full scale. Notes are now normalised to one
  level, chord notes scaled by how many sound together (arpeggios and
  bass+chord patterns scaled by how many sound at once), and a transparent
  soft limiter (identical below 0.8, smooth roll-off above) protects the top.
- **Volume slider** (Chords → Play, the chord picker, Settings): follows the
  finger, saved when you let go, plays a short note so you can hear the level.
  Default 70 %.
- Chords you are likely to try are rendered in the background when the picker
  opens; pad rendering is ~3x faster.
- Settings → Chord player → "Play a test chord" shows output rate, sounds
  ready, notes active and volume.
- Tested with a fake of the native engine that is strict about the same things
  (rate, stop-before-start, cancelled automation). Not yet heard on a phone.

## 1.1 custom strumming

- Chords → Play → Pattern: **New strum** opens an editor. One bar of steps
  (8 eighths or 16 sixteenths); tap a step to cycle rest, down, soft down, up,
  soft up, muted chuck. Name it, pick Tight / Normal / Slow sweep, start from a
  template, and press **Play this strum** to hear it loop; edits restart the
  loop. Save selects it. Saved strums show as ★ chips (long-press or Edit to
  change, Delete in the editor). Stored in settings, works offline.
- Same voice cap, level and audio-clock scheduling as built-in patterns.
- Tested: unit tests for the timing model (11), browser test for build, save,
  play, edit, delete. Not yet heard on a phone. Lint could not run in this
  environment (no network to set up ESLint); typecheck and all tests pass.

## 1.1 standard chord shapes + least-movement fingering

- **Standard shapes first.** `src/core/music/shapeLibrary.ts` holds the shapes
  guitarists actually learn: open C A G E D, Am Em Dm, F, Bm, sevenths, maj7,
  m7, sus2/4, add9, 6, dim, aug, common slash chords (G/B, D/F#, C/G...), plus
  movable E-form and A-form barre shapes for every root (major, minor, 7, m7,
  maj7, sus, 6, m6, m7b5, dim7, power chords). The old search is only a
  fallback for chords not covered. Diagrams and the chord player use these.
- Verified by tests: every shape for every root contains only notes of its
  chord, with the root (or slash bass) as the lowest note.
- Sources: the search tool confirmed Em, Am and Dm fingerings; the reference
  pages (Wikibooks, MusicRadar) could not be fetched from this environment, so
  the rest is written from standard CAGED teaching and checked by the tests
  above, not against a printed chart. Worth a glance at a few diagrams.
- **Least movement.** `fingering.ts` scores a change between two shapes
  (fingers that stay, slides, lifts, hand travel up the neck, forming or
  releasing a barre) and finds the cheapest set of shapes for a whole
  progression, including the jump back to the start. Chords → Shapes shows
  "Easiest way to play the changes" ("C → F: 2 fingers stay · 3 move") and the
  diagrams use the chosen shapes. "Avoid barre chords" is a beginner toggle.
- Test fix: the chord-sheet browser test reloaded before the preference was
  written; it now waits.

## 1.1 batch 1: hum a strum, rhyme web, energy map, stage view

- **Hum a strum** (Chords → Play → New strum → "Play it in"). Tap the rhythm on a
  pad after a one-bar count-in, or hum/clap it into the mic. Hits are snapped to
  the bar's grid (eighths, or sixteenths if hits fall between eighths); several
  bars are folded into one and a stray hit is ignored; on the beat = down,
  between = up, quiet hits become soft strokes. It fills the grid to tidy up.
  Tested on synthetic audio and real taps in the browser. **Not tested with a
  real microphone**; very noisy rooms or quiet humming may give "could not hear
  a rhythm".
- **Rhyme web** (song menu). Rhyme families as clusters, line endings that rhyme
  with nothing, one sound carrying the song, and worn-out rhyme pairs.
- **Energy map** (Song shape → Energy). Drag each section's dot to draw the
  energy you want; the thin line is what the song does (melody height, range,
  rhythm, chord pace, line length). Both are relative across the song. Where they
  disagree it names a lever ("sing it higher", "leave more space"), never words.
- **Stage view.** The app already had a performance mode, so this upgrades it
  instead of adding a second screen: tempo-and-structure pacing for the whole
  song (not "one line per bar"), chords placed over the right syllable, touch the
  page to pause, speed %, transpose, chords on/off, and the screen stays awake.
  Open it from the song menu or the chord sheet ("Stage view").
- Fixed along the way: the tap pad listens for the touch *starting* (a tap's time
  is when the finger lands), not the release.
- Checks: 151 unit tests and all 11 browser suites pass. Lint cannot run here.

## 1.1 batch 2: constraint cards, word swap preview, ghost of the take, idea of the day

- **Constraint cards** (song menu → Constraint cards). Nine rules to write inside:
  small words only, tight lines (8 syllables), land hard (strong ending), no end
  rhymes, everything rhymes, nothing twice, only questions, no articles, start
  alike. Pick or draw a card, choose whole song or one section, and it lists the
  lines that break it and why. It only checks; it never suggests words. The song
  menu shows the card in play and how many lines break it.
- **Word swap preview** (Words sheet, opened from a line). Each candidate word is
  tagged "fits" (same syllables and stress), "+1 syl", or "stress differs". Tap
  one to see your line with it swapped in: syllables before and after, stress,
  and which lines it rhymes with before and after. "Use in my line" applies it.
  This replaces the old "Use instead of…" menu (phase 2 test updated).
- **Ghost of the take** (Takes sheet → pulse icon on a take). Decodes the take,
  tracks its pitch, trims to the sung part, and draws the curve. For a take
  attached to a line, the line's words are laid along it by syllable, each marked
  rises / falls / holds and high / mid / low. Words are spread evenly, so it is a
  guide, not exact timing. Spoken takes show "no clear singing". Tested on
  synthetic tones and the browser's fake microphone, **not on real singing**.
- **Idea of the day** (song list, off in Settings). 48 prompts (questions and
  situations, never lyrics), the same one all day, every one used before any
  repeats; some come with a constraint card. Start a song (puts the card in play),
  Save to Inbox, or Not today.
- **Not built: a daily notification.** It needs a native notifications library and
  a new APK, and it cannot be tested here, so the idea only appears in the app.
- Checks: 178 unit tests and all 12 browser suites pass. Lint cannot run here.

## 1.1 batch 3: strum codes, chord feel, capo help, time travel, finish ring, lyric card, writing stats

- **Strum codes.** A custom strum becomes one line of text
  (`stanza-strum/1/e/n/D-D-----/Name~x`). Strum editor → "Share as a code" (the
  phone's share sheet; copies in a browser). Chords → Play → "Import code" pastes
  one back, even inside a longer message. A checksum rejects a damaged code with
  a reason. (Found and fixed along the way: names with spaces broke the format.)
- **Chord swap by feel** (chord picker → Change the feel). Warmer, tenser, more
  open, brighter, darker: up to four swaps each, same root and slash bass, with a
  plain reason ("a soft major 7th"). Tap one to hear it, then use it.
- **Capo help** (Chords → Shapes). Ranks capo 0-7 by how easy the resulting shapes
  are (open and common chords, barres, how far the hand travels) and shows the top
  three with "Use capo N". The sound is unchanged. Bm G D A → capo 7 (Em C G D).
  (Found and fixed: the open-position Bm was not marked as a barre in the shape
  library.)
- **Version time travel** (song menu → Versions → Time travel). A slider and
  earlier/later buttons through up to the last 40 versions, what changed at each
  step, and lines that were there but are gone now with "Pull back" (adds the line
  back to its section) and "Restore this version".
- **Finish ring.** Five parts: words (8+ lines), chords, melody, a take, a title.
  Shown as a ring on every song in the list, and in the song menu with what to do
  next. A guide to what is missing, not a grade.
- **Lyric card.** Song menu → Export → Lyric card: pick a section, one of four
  looks, square or tall, and share a PNG. Browser: tested as a real PNG download.
  **Phone: the PNG comes from react-native-svg's toDataURL and has not been run on
  a device.** If sharing the picture fails on the phone, that is the place to look.
- **Writing stats** (Settings → Your writing this week). Minutes writing (time
  between edits, capped at 2 min, so an idle app adds nothing), lines written,
  lines sent to the scrapyard, a 7-day chart and a streak. Stored on the device;
  saved a few seconds after the last edit and when the app leaves the screen.
- **Not built: walk-and-write** (hands-free recording that marks keepers while you
  walk). It needs background audio recording, which has to be set up in the native
  build and cannot be tested here. Not started rather than half done.
- Checks: 228 unit tests and all 13 browser suites pass. Lint cannot run here.

## PC versions: hosted web app and a Windows installer

- **Web app** (`.github/workflows/web.yml`). The web build is hosted with GitHub
  Pages at `https://<owner>.github.io/Stanza/`. It is an installable app (manifest
  + icons: Chrome/Edge "Install") and works offline: a service worker (`public/sw.js`)
  stores every file of the version when it installs, and always uses the network
  first when online, so a new version arrives on the next visit. Songs live in the
  browser's own database on that computer. The special headers the dev server adds
  turned out not to be needed (songs persist without them).
  **Needs one switch from the repo owner:** Settings > Pages > Source: GitHub Actions
  (the GitHub API for this is blocked from my session). It publishes from `main`
  only; other branches build the site as a downloadable artifact.
- **Windows installer** (`.github/workflows/desktop.yml`, run by hand). The same web
  app inside Electron (`desktop/`), served from inside the program (no internet), as
  `Stanza-Setup-<v>.exe` and a single-file `Stanza-Portable-<v>.exe`, published as a
  release `desktop-<n>`. Unsigned, so Windows SmartScreen asks "More info > Run anyway".
- Tests: `e2e/pages.e2e.cjs` (served like Pages: sub-folder, manifest, offline after
  one visit, deep links) and `desktop/smoke.cjs` (starts the real app, writes a song,
  quits, restarts, checks the song; run against the loose files and the packaged
  archive; CI runs it on Linux and on the built Windows app).
- Not tested: the Windows build itself (built only on GitHub), real installs on
  Windows, audio through speakers/microphone on a PC, Safari/Firefox.
- Differences from the phone app: no screenshot import, home-screen widget or
  app-icon shortcut. Phone and PC do not share songs unless the optional sync
  server is set up.

## New look: looks, themes you can tweak, redesigned screens

- **Looks.** Six hand-tuned styles, each with a light and a dark version, its own
  typefaces, corner roundness and background: Midnight (default), Paper, Neon,
  Sunrise, Forest, Mono. Every look passes contrast checks in light and dark
  (text, dim text, button labels, chords) in the unit tests.
- **Look & feel screen** (library palette button, or Settings). A live preview is
  pinned at the top. Below: the look gallery, light/dark/follow phone, accent
  colour (12 swatches, a hue slider, or a typed colour; text on it stays
  readable whatever you pick), roundness, density, lyric typeface/size/line
  spacing, heading typeface, background (soft glow or plain), card style (soft,
  flat, outlined), and the rhyme highlight palette.
- **Share a look.** A look plus your tweaks becomes one line of text
  (`stanza-look/1/neon/dark/a:4d8dff,…~x`) that can be pasted into another phone.
  A damaged code is refused; any tweak is clamped to sensible limits.
- **Typefaces.** Inter, Lora, Fraunces, Caveat, JetBrains Mono and Space Grotesk
  are bundled (only the weights used; about 1.5 MB). The lyric editor, its
  hidden measuring text and the syllable counts all use the same typeface, size
  and line height from one place, so they stay aligned in every font.
- **Redesigned.** New shared components (buttons with gradient and glow, chips,
  switches that fill with the accent, sliders, cards), soft backgrounds, bottom
  sheets, dialogs, the library (heading, song count, colour-coded cards, idea
  card), the song page (heading in the display face, tinted section pills,
  floating tool bar, glowing record button) and the chord player.
- Existing behaviour and test hooks are unchanged: all earlier browser suites
  pass.
- Not tried on a phone: the look on a real screen (colours, gradients, text
  sizes), the bundled fonts on Android, the gradient background property on
  Android (supported by this React Native version, tested in the browser only).
  Plain system font remains available as a typeface choice.

## Round: harmonize, write to the tune, chords from a take, writing replay, full-song take

- **Record the full song** (Takes sheet, or song menu). A full-screen take: count-in
  (optional), your words and chords scroll along at the song's tempo with the
  current section highlighted, a timer, then Stop. The take is saved to the whole
  song ("Full song take N") and plays back right there, with "Record again" and
  "Chords from this take". Leaving mid-take asks whether to keep or discard it.
  Tested with the browser's fake microphone; not on a phone. The click is not
  played while recording (headphones advised), only the count-in beeps.
- **Harmonize my melody** (piano roll, wand button). For a section's tune it finds
  chords bar by bar (or half bar), choosing chords that support the notes (chord
  tones on strong beats count most, passing notes off the beat are fine) along a
  path of common chord moves with a tonic at the start and a resting end. Three
  styles (Simple, Colourful, Moody) with "fits N% of your melody"; hear the melody
  over each and keep one. Plain tunes can give just two distinct styles.
- **Write to the tune** (piano roll, pencil button). Each phrase of the melody
  shows a beat skeleton (big dot = strong note, small = weak). Type words under it
  and each syllable lands on its note, green/amber/red by whether its stress fits,
  with a summary ("5 syllables for 4 notes · 1 too many"). "Use these words" writes
  the lines and links notes to syllables. It only judges; it never suggests words.
- **Chords from a take** (a take's menu, or right after a full take). Listens to the
  recording in small slices (progress bar), finds the most likely chord path over
  time (a chord changes only when the evidence is strong; qualities: major, minor,
  7, m7, maj7), snaps the changes to bars at a tempo you can nudge, and puts them
  in the section you pick (and sets the song key if it has none). Tested on
  synthesized chords and a recorded G chord; real guitars, rooms and singers will
  be messier. Works best with one instrument, close to the phone.
- **Writing replay** (song menu). From now on every change to the words is
  remembered on the phone (a new local table, `edit_log`, saved a moment after you
  stop typing; not synced or exported). Replay rebuilds the song step by step,
  typing new text in, with long pauses squeezed so hours play in under a minute;
  scrub, speed 1× to 32×, caption like "14 lines, written over 2 h". "Clear this
  history" removes it. Songs written before this update have no replay.
  **Not built: sharing the replay as a video** (the phone has no video encoder we
  can use from here).
- Checks: 324 unit tests; all 18 browser suites; the hosted-web and desktop tests
  still pass. Lint cannot run here.

## Crackle fix and a reorganised song screen

### Chord player crackle (root cause)
- The old engine wired one audio source plus one automated gain node per note, and queued two loops ahead. A busy song had hundreds to thousands of live nodes, and the phone's audio thread could not keep up, so it underran (crackle). Earlier fixes (sample rate, gains, a voice cap) treated symptoms.
- Now the song is mixed in JavaScript (`src/core/audio/mixdown.ts`) into chunks of at least 4 s that start on bar lines. Only 2 to 5 sources are ever connected; loop passes reuse the same buffers. Unit tests check that joined chunks equal one whole mix, that notes fade in and out without clicks, and that a 32-bar busy loop never has more than 5 sources connected.
- The output now opens in "playback" mode (Android deep buffers) instead of the library's low-latency default, which asks for a callback every 128 samples. Settings → Sound output can switch to "Fastest response" if wanted.
- Not yet heard on a phone. If it still crackles, Settings → Audio info shows the output rate, mode and how many sources are playing; please send that line.

### Song screen layout
- The floating icon dock and the crowded "⋯" menu are gone. A tab bar along the bottom has five places:
  - **Write**: the lyrics, with labelled tools along the top (Words, Highlight, Chord sheet, Cards, Import) and the record button.
  - **Music**: play the chords, circle of fifths, ideas, shapes, listen.
  - **Takes**: record the full song, the Inbox, and the takes list.
  - **Shape**: the finish ring, arrange, compare, rhyme web, and the feeling, energy, contrast and questions views.
  - **Song**: details (status, key, tempo, capo, folder, tags), share and Stage view, history (versions and replay), duplicate and trash, plus the View and Export tabs.
- Sheets can now render as full pages (`SheetInline` in `src/ui/BottomSheet.tsx`); quick tools still slide up as sheets.
- Browser tests use `e2e/nav.cjs`, which switches to the right tab before using a control.

## Round: ten more ideas (overview, goals, practice, tuner, A/B, hand-off, setlists, stage upgrades, open-mic)

All of these are on the tabs from the reorganised song screen; nothing here writes or suggests lyrics.

- **Shape > Overview**: your sections drawn as blocks as wide as they are long, a heat strip for words, chords and melody, and plain notes ("the chorus only comes round once", "Bridge is the longest part"). Chord rate is per bar of the chord grid. `core/song/overview.ts`.
- **Goals** (Shape page): "two verses and a chorus by Friday". A goal is a short list of things to have plus an optional day; progress is counted from the song itself. A section counts once it has two written lines. New table `song_goals` (migration 3). `core/song/goals.ts`.
- **Practice loop** (Music > Practice): pick a section and a bar range; it plays them slowly and steps the tempo up to the song's tempo. Each pass is its own short run, so there can be a very short gap between passes. The song's own tempo is never changed. `core/audio/practice.ts`, `features/chords/practice.ts`.
- **Tuner and drone** (Music > Listen > Tuner and drone): a steady root, root+fifth or open tone for the song's key (each note is one seamless looping buffer, so it is two or three audio sources however long it plays), and a microphone tuner built on the existing pitch detector. `core/audio/drone.ts`, `core/dsp/tuner.ts`.
- **A/B takes** (Takes > a take's menu > Compare): two takes, one play button, switch between them at the same moment, with the louder take turned down to match. `features/takes/ABPanel.tsx`, `core/dsp/level.ts`.
- **Hand-off note** (Song > Export): a plain-text "what's done, what's open" for a co-writer, with open comments, and the count of locked lines to leave alone. It never contains the lyrics (locked lines are quoted only if you tick the option). `core/export/handoff.ts`.
- **Setlists** (Library > Setlists): ordered songs with a chord shift and a note on each, total time, a warning for big key jumps, and a shareable run sheet. New tables `setlists` and `setlist_items` (migration 3). Songs in the Trash drop out of the set and return if restored.
- **Stage view**: high contrast (pure black and white, yellow chords) and a music-stand layout (pages, tap the right side for next, left for back; two pages side by side on a wide screen). Both are remembered. Page heights are estimated from the text size, so a very unusual font could push a line slightly off a page.
- **Open-mic mode** (Song > Open-mic mode, or Play the set): a count-in, then the words scroll for the length of the song and it offers to go again or start the next song in the set. Chords are moved by the set's shift and spelled for the new key.

Also: tab rows with five or more options now scroll sideways instead of cutting the words off.

### Not tried on a phone
- The tuner reads the real microphone only in the browser test (a recorded hum). Phone microphones and rooms may need the thresholds adjusted.
- The drone, practice loop and A/B playback are tested in the browser; the Android output (and whether the practice loop's gap between passes is audible) needs a listen.
- Stage pages are only tested on a phone-sized browser; tablet layout (two pages) is covered by unit tests only.

## Copy and paste export
- Every plain-text export now has a **Copy** button next to it (Song tab > Export): lyrics, chord sheet, ChordPro and the hand-off note. A switch chooses whether a lyrics copy includes the title and `[Verse]` labels or only the words, with a blank line between sections.
- A section's menu has **Copy the words**, and the setlist page has **Copy the run sheet**.
- On the phone this uses `expo-clipboard` (a new native module, so it needs the new build; it is not in Expo Go's older builds of this app). In the browser it uses the browser clipboard, with a fallback. If the clipboard is blocked, the text is shown in a box to select by hand.
- The lockfile gained only the one `expo-clipboard` entry (Expo's own installer is blocked in this environment, so it was added by hand and checked with `npm ci`).

## Lyric videos ("edit" export)

Song tab → Export → Lyric videos (or a take's menu → "Make a video from this take").
- **Set-up**: pick the sections, the sound (a take or an imported file) and the stretch to use (90 s at most), then "Time my lyrics". The app listens to the singing and places every word; each line shows how sure it is.
- **Editor**:
  - preview over your clips
  - a timeline where you drag word chips to fix the timing
  - per-line and per-word intensity sliders (low / mid / max; max gives rapid clip bursts, flashes and shakes)
  - accent words
  - five looks
  - clips and photos you drop in
- **Export**:
  - a full video over clips
  - green screen, black or **transparent** overlays for CapCut
  - On a PC: WebM (transparent) or MP4.
  - On Android: H.264 + AAC through a native Media3 module (`modules/stanza-video`).
- **Verified**:
  - unit tests on alignment, intensity, cuts, layout and plan
  - 11 browser checks, including real encoded files
  - The Android module **compiles in CI** (run 47750776784, APK built).

### Not tried on a phone (please check)
1. Export a video over 3+ clips on Android, then play it in the gallery (sound in sync, no black frames).
2. A green-screen export, keyed in CapCut.
3. Time lyrics on a real sung take (a noisy room, a quiet voice).
4. Dragging word chips with a finger on the timeline.
5. A max-intensity burst over 20+ short clips (phone speed).

## Lyric Card Studio

Song tab → Export → "Lyric card studio", or a section's menu → "Make a lyric card".
- **322 presets**: 16 families × 2 variants × mood-matched palettes, in 16 categories. Search, favourites (♥), "Surprise me" and "New colours" (same layout, another palette).
- **Text**:
  - which lines go on the card
  - tap words to make them stand out (colour, marker, underline, box, bold)
  - font, weight, case, alignment, size (fit or fixed), line and letter spacing, colours, chords over the words
- **Colours**: 42 palettes, plus solid, gradient (2–3 stops, any angle), glow, 5 patterns, your own photo (darken and tint), film grain and dark edges.
- **Extras**: 5 shapes (4:5, square, story, 16:9, 3:4), margin, 5 frames, shadow/outline/glow, quote marks, accent bar, divider, part name.
- **Credits**: title, artist name, handle (also in Settings → Lyric cards), footer, position, alignment, colour.
- **Undo and redo** cover every change.
- **Saved styles** can be copied as a code (`stanza-card/1/…`) and pasted on any song or device.
- **Save**: one PNG (1080 wide), or a **carousel**, where long passages split into several cards that each stay readable, numbered 1/3, 2/3… On the phone the cards go to your photos; in the browser they download.
- **Verified**:
  - 551 unit tests
  - 9 browser checks: presets, every panel, undo, style codes across songs, PNG size and colour, carousel, reopening
  - the full 21-suite regression

### Not tried on a phone
1. Fonts on the phone PNG match the preview (react-native-svg's toDataURL).
2. A photo background picked from the gallery.
3. The carousel save to the gallery (several files at once).

## Redesign: Home, Library 2.0 and a bottom bar

- **Home** (the new start screen) is built from blocks:
  - The blocks: continue writing, quick actions, recent, pinned, songs by status, an idea, inbox, setlists, writing stats, goals, things you made.
  - **Arrange** lets you move, resize and hide blocks, or start from a layout: Writer, Performer, Producer or Minimal.
- **Bottom bar**: Home, Songs, Capture (a loose idea), Inbox, Sets. Labels can be turned off.
- **Library 2.0**:
  - four views: list, grid, board (idea → draft → finished; tap a card to move it) and shelves (by folder)
  - sort by recent, title, newest or progress
  - group by status or folder
  - **saved views** (up to 20)
- **Appearance → Layout**: open on Home or straight into the last song, the Home layout, the Library's default view, and nav labels. There are also six new looks (ocean, rose, studio, ember, lavender, slate).
- **Verified**: unit tests on the block and library logic, 9 browser checks (`e2e/home.e2e.cjs`), and every older suite now starts from `/write`.
- **Fixed after your screenshots**: the text in the new Home and Library cards sat against the card edges. They are now padded.

## Release kit (Task 4, feature A)

Song tab → Export → **Release kit**.
- **One look for everything**: your song's card, a saved style, or one of 16 starting looks. "Design it in Card Studio" opens the studio.
- **What to make** (each can be ticked or unticked):
  - the hook card (the chorus, otherwise the part you repeat most)
  - a card for each part
  - a carousel of all the lyrics
  - a 9:16 story card
  - a **lyric video draft of the hook**: it uses the newest take of that part, otherwise the newest full-song take, times the words, and is opened in the editor for you to export
  - a **caption**: title — artist, your handle, and your hashtags (each once). Nothing is written for you.
- **Make** saves every card (to your photos on a phone, as downloads on a PC) and copies the caption, with a tick or a reason next to each item.
- **Checklist and post date** are saved with the song.
- **Verified**: 10 unit tests and 5 browser checks (`e2e/kit.e2e.cjs`): 5 PNGs downloaded, caption text, checks that persist.

## Sing-along coach (Task 4, feature B)

Takes tab → **Sing-along coach**.
- **Pick a part.**
  - Parts with a drawn melody are scored note by note.
  - Parts without one are scored on staying in the song's key.
- **Sing.**
  - "Hear it" plays the tune first. Then a 4-click count-in, and your pitch is drawn over the target notes as you sing.
  - The live readout shows the note and cents: green within half a step, amber within a whole step.
- **Results**:
  - a score out of 100 and a score per line, with **Again** to sing one line
  - the 3 notes to work on, in words (“ful” in “beautiful morning”: about a third of a step flat)
  - a history chart for each part
  - Takes already recorded of the part can be scored too.
- **Fair scoring**:
  - Singing an octave up or down counts.
  - The ends of each note are ignored, so sliding in and out isn't penalised.
  - A late or early start (up to 0.4 s live, 2 s for takes) is lined up first.
  - Short gaps don't count as misses.
- **Verified**:
  - 12 unit tests with a synthetic singer, including detuned, octave-off, late and silent singers.
  - 4 browser checks (`e2e/coach.e2e.cjs`) with a fake microphone: a steady C4 against drawn C4s scores 100. A setup slip drew the notes a semitone off, and that run scored 27 with the right words listed.

## Backing band (Task 4, feature C)

Music → Play → **Backing band (drums and bass)**.
- **Feels**: Pop, Rock, Ballad, Folk, Hip-hop, Four on the floor.
- **Energy per part**: Low, Mid or High, prefilled from the part's intensity, otherwise from its kind (chorus High, verse Mid, intro/outro Low). High adds a crash at the start and a fill into the next part.
- **Players**: drums, bass and chords, each with a level and on/off, plus the chord sound (piano, acoustic, electric, pad).
- **Play** the whole song or one part. Parts are mixed one at a time while the music plays.
- **Save as a take**: the whole song as a WAV named “Band – <feel>”, ready for the full-song take or as a lyric video's sound.
- **Drums are made by the app**, so there are no audio files. They sound like a demo, not a studio kit.
- **Verified**:
  - 13 unit tests: drums finite and under full scale, the kick low and the hat high, High busier than Low, bass on the chord roots, timing, the limiter at 0.98, muting and levels
  - 4 browser checks (`e2e/band.e2e.cjs`): settings kept, play/stop, a saved take of the right length
  - A 4-minute song renders in about 0.5 s on a PC; expect a few seconds on a phone.

## Stress tests (`src/stress.test.ts`)
- **Big library**: 1,500 songs list in under 1.5 s, and sorting, grouping and the board handle all of them.
- **Odd settings**: Home and Library settings full of junk still give a working screen.
- **Long lyrics**: a 300-line song splits into readable cards on every look family.
- **Strange words**: a 120-letter word, emoji, right-to-left text and blank lines stay inside the card.
- **Release kit edge cases**: an empty song, a song of blank lines and a song with 30 parts. A caption from blank titles and junk hashtags stays tidy.
- **Noisy microphone**: the Coach with random pitches, dropouts and junk numbers always gives a score from 0 to 100.
- **Band at the edges**: the band in 3/4, 6/8, 7/8, 5/4, 2/2 and 12/8 at 0, 20, 300 and 1000 bpm, with slash, half-diminished and unknown chords. The audio stays finite and never goes above 0.98.

### Not tried on a phone (please check)
1. Release kit: saving 6–10 cards to the gallery in one go (permission asked once?), and opening the video draft.
2. Coach: a real voice in a real room (noise, a quiet voice). The coach uses the same pitch tracker as the tuner.
3. Band: playback smoothness on a slower phone, and how long "Save as a take" takes for a long song.
4. Home and the bottom bar under a gesture-navigation phone's home indicator.

## Fixes from phone testing (Dec 11)

1. **Microphone never asked for, with nothing to turn on in Settings.**
   - **Cause**: the lyric-video clip picker (`expo-image-picker`) was set up with `microphonePermission: false`. Its config plugin then *removes* `RECORD_AUDIO` from the whole app's Android manifest. This came in with commit 453a24c.
   - **Fix**: give it the same microphone text as the rest of the app. The generated manifest was checked: before the fix it had `RECORD_AUDIO … tools:node="remove"`, after it has `RECORD_AUDIO`.
   - **Also**: if the microphone is refused, every recording path (takes, ideas, tuner, hum, coach) now says why it's needed and offers **Open Settings** (`src/audio/micPermission.ts`).
2. **Tapping a section sometimes didn't open it for editing.**
   - **Cause**: each word is a `<Text onLongPress>` (long-press a word for rhymes). On Android, a Text with a long-press handler takes over the touch, and with no tap handler a short tap did nothing.
   - With sound highlighting on, nearly every syllable is such a span, so sections with lots of rhymes were almost all "dead". Only the gaps between words worked.
   - Chord cells with nothing to do swallowed taps the same way.
   - **Fix**: those spans and cells now pass the tap on to "edit this line".
   - **Not checked yet**: the browser doesn't reproduce Android's touch handling, so this still needs a check on the phone.
3. **Draft mode** (new): Home → **Draft** starts a blank song as a clean black page, or use **Draft mode** in any song's tool strip.
   - It shows just the title and your words: no section labels, chords or tab bar.
   - Every feature (Words, highlighting, prompts, paste, record, Takes, Music, Shape, Song) is in one **Tools** menu.
   - Music, Takes, Shape and Song open with a "Back to the draft" bar.
   - **Show sections** goes back to the full view. The words are the song's own lines, so nothing is lost either way.
   - **Verified**: browser test `e2e/draft.e2e.cjs` (4 checks).
4. **Back from the Backing band sometimes left the Music sheet open.** Whether it did depended on timing. The same happened when coming back from a full take. Now, whenever the song page is left for another screen (band, take, coach, kit, stage), it goes back to the words, so Back always lands there.

## Redesign 2.0: calm, modular, flat colour (Dec 11)

What you asked for: fewer buttons on every screen, every part of the interface customisable, more colour presets, and no loud gradients.

1. **Calm by default.**
   - Every screen shows only its essentials. Everything else waits under one **More** button on that screen, so nothing is gone.
   - **Song**: Words and Highlight above your words. The bar has Write, Music, Takes and Song. Draft mode, Chord sheet, Cards, Import and Shape are under More.
   - **Music**: Play, Ideas and Shapes. Practice, Circle and Listen are under More.
   - **Songs list**: search, status filter and New song. Folders, view and sort, idea of the day, Inbox/Scrapyard/Setlists, Trash and Import are under More (the "…" in the search box).
   - **Main bar**: Home, Songs, Capture, Inbox. Sets is under the Songs list's More.
   - **Home** (new installs): Continue, Quick and Recent. Home layouts you already set up are kept.
2. **Completely modular.**
   - Each More panel has **Customise this screen**: turn any tool, tab or panel on or off, and move it up or down.
   - **Settings → Interface** shows every screen in one place, with **Calm everywhere** and **Show everything**.
   - What's on (and its order) is saved. A tool opened from More shows in the bar only while it's open.
   - Model: `src/core/ui/modules.ts` (+7 unit tests). UI: `src/ui/modules.tsx`. Page: `src/app/interface.tsx`.
3. **Flat colour.**
   - Buttons, toggles and rings are one flat colour with no glow. **Look & feel → Gradient buttons** brings the two-colour gradient back.
   - Every look now has a plain background. **Soft glow** is still there if you want it.
4. **16 new quiet looks**: Fog, Sand, Sage, Clay, Ink, Dusk, Olive, Stone, Plum, Harbor, Chalk, Moss, Charcoal, Linen, Denim, Oat.
   - Look & feel now has two rows, **Quiet** and **Bold**.
   - Each quiet look is mixed from a page colour and one muted accent.
   - The colours are checked to pass the same contrast tests as the original looks: text 7:1, dim text and buttons 4.5:1, in light and dark.
5. **Verified**:
   - Browser test `e2e/calm.e2e.cjs`, 7 checks: the calm defaults, More, customise and reload, the Music More tab, the calm Songs list, the Interface page, and flat vs gradient buttons.
   - The older suites reach tucked-away tools through More automatically (`e2e/nav.cjs`).

## Sync file (Dec 11)

**Settings → Make a sync file** puts everything on this device into one `.stanza-sync` file. Send it to the other device by Quick Share, Drive, USB or email, then use **Settings → Open a sync file** there.

1. **What's in the file**: every song (trashed ones too, so deletions carry over), takes with their audio, ideas, the scrapyard, versions, setlists, videos, cards, release kits, band settings, coach runs, goals and writing history.
   - Your look and screen layout ride along. They're only used if you say yes when opening the file.
   - Device settings, such as a sync-server key, are never in the file.
2. **How merging works**:
   - For a song, the newer copy wins. If your copy is replaced, it's first saved in that song's **Versions** as "Before sync file from <phone/tablet/computer>".
   - For setlists, videos, cards, kits and band settings, the newer copy also wins. A setlist that wins brings its own songs and order.
   - Ideas, scraps, versions, history and coach runs are combined, never doubled.
   - Opening the same file twice changes nothing.
3. **Verified**:
   - 10 unit tests in `src/sync/syncFile.test.ts`.
   - Browser test `e2e/syncfile.e2e.cjs`: two separate browser profiles act as phone and tablet, covering first copy, "already up to date", a newer edit replacing the old copy with the old one kept in Versions, and a wrong file refused.
   - **Not checked on real devices yet**: the Android share sheet and file picker with a large file of takes.
4. **Dropped (Dec 11)**: same-Wi-Fi sync with the phone as the hub. Syncing stays file-based.

## Worlds, stage 1 (Dec 11)

The app now opens on **Choose a world**. A world keeps one project's songs, story, comics and characters together. Design: `docs/superpowers/specs/2026-12-11-worlds-stories-comics-design.md`. Plan: `docs/superpowers/plans/2026-12-11-worlds-stage1.md`.

1. **The world chooser**:
   - Each world is a card showing its cover colour, notes, what's in it and when it was last opened.
   - **Open World** is always first and can't be deleted. Every song, idea and setlist from before this update is in it, untouched.
   - **New world** asks for a name, a cover colour and notes.
   - **Open straight into the last world** skips the chooser at start. Home's world name (top left) brings you back to the launcher.
2. **The launcher** has three big cards: **Songs**, **Story** and **Comics / Manga**.
   - Songs is the whole song app, showing only that world's songs, ideas and setlists. New ones are made in that world from anywhere: Home, the Songs list, Inbox, capture, Scrapyard, Word sheet, Takes, Import.
   - Story and Comics/Manga say "Coming in the next update". Comics is stage 2.
   - Edit world covers the name, colour and notes, and Delete. Deleting moves the world's songs, ideas and setlists to Open World; only its characters and places are removed.
3. **Characters & places** for each world:
   - Each has a name, a role (or kind of place), a description, notes and a colour.
   - You can search them, drag them into order, and undo a delete.
4. **Organise** (Open World's extras, available in every world):
   - inbox quick capture
   - collections, mixing songs, ideas and setlists (long-press one to rename or delete it)
   - type filters
   - tags
   - search
   - **Stale**: songs and ideas untouched for 30 days
   - **Promote to a world…** from any item's ⋯ menu
5. **Move to world…** is in the song menu (Song tab → Details). When moving, you can tick characters to bring along as copies.
6. **The sync file** now carries worlds, characters and places, collections, and which world each song is in. A song moved on one device moves on the other.
   - Anything that points at a world the device doesn't know goes to Open World, so nothing disappears.
7. **Verified**:
   - Unit tests: `src/db/worlds.test.ts` (8, including an upgrade from the old schema), `src/db/repo.world.test.ts`, `src/core/worlds/*.test.ts` and 3 new sync tests.
   - Browser test `e2e/worlds.e2e.cjs`, 7 checks: the chooser, a new world and its launcher, songs kept apart per world, characters and places after a reload, moving a song, the Open World tools, and skipping the chooser.
8. **Known limits**:
   - A world deleted on one device comes back from the other device's sync file. Deletions aren't carried yet; that's stage 4.
   - An idea moved to another world doesn't carry the move through a sync file, because ideas have no edit time. Songs and setlists do.
   - Songs that arrive through live co-writing land in Open World.

## Interface styles, stage 1 (Dec 11)

The app now has **interface styles** (presets). A style sets the colours, type, corners, rule weight and the shape of the main screens. Design: `docs/superpowers/specs/2026-12-11-ui-presets-design.md`. Plan: `docs/superpowers/plans/2026-12-11-ui-presets-stage1.md`.

1. **Poster + Tabs** is the new default.
   - Muted dark with a sand accent, square corners, hairline rules and mono labels.
   - **Choose a world** shows posters: the world you were in last is a big poster, the others two to a row. Each takes the world's colour, with a faint halftone texture.
   - **A world's home** is its poster, then edge-to-edge tabs:
     - Songs: Open Songs, the world's songs and ideas, Organise
     - Story and Comics: start one and list the world's work (they were "Coming" in stage 1; both are in now, see below)
     - Cast: characters and places, plus a link to the full page
   - Shared pieces follow the style:
     - square buttons, chips, toggles and toasts
     - outlined plain buttons
     - edge-to-edge tabs with a 2px accent underline in place of the segmented pills
     - mono section labels
     - a bottom bar with an accent underline and a square capture button
   - Always dark, whatever the phone's setting.
2. **Legacy** is the app as it was: the 32 looks, light or dark, and every tweak. It is drawn by exactly the same code path as before.
3. **Settings → Interface style** shows every style as a small preview. Tapping one applies it at once.
   - On a style other than Legacy, Look & feel keeps the accent colour, the fonts, lyric size and line spacing. The looks gallery, light/dark, shape and background controls are Legacy's.
4. **A one-time "New look" note** appears on the world chooser and on Home. It offers Got it, Use Legacy, and See styles.
5. The style travels in the sync file with the look ("use the look from your other device").
6. **Verified**:
   - Unit tests `src/ui/presets.test.ts`:
     - contrast for every style
     - Legacy equals the old theme exactly
     - always dark
     - which tweaks apply
     - fallback for an unknown style
   - Browser test `e2e/presets.e2e.cjs`, 8 checks: the gallery, applying a style, posters, world tabs (including Cast and Songs), surviving a reload, Settings and Look & feel on a style, and back to Legacy.
   - The older browser suites run on Legacy. The e2e build sets `EXPO_PUBLIC_DEFAULT_PRESET=legacy`.
7. **All 16 styles are in** (stage 2 was done straight after stage 1):
   - Poster + Tabs, Poster Grid, Workspace Tabs, Editorial, Studio Console
   - Launcher, Launcher Edge, Ink & Paper, Ink & Paper Edge, Soft, Soft Edge
   - Ink & Paper Dark, Graphite & Amber, Ink & Slate, Newsprint, Legacy
   - **Layouts**:
     - Editorial: the worlds and a world's home as a numbered contents page with serif headings.
     - Console: boxed rows in typewriter type, with level-meter bars.
     - Launcher and Soft use a floating bottom bar.
   - Ink & Paper and Soft are light styles. Wherever the accent is used as text, a readable "ink" version is used instead (a test checks it), so pale yellow never lands on paper.
   - The browser test switches to every style in turn. Each time it checks the chooser, a world's home (Songs, Story, Comics, characters, edit, switch) and the bottom bar.
   - Comics and Story followed (below).
8. **Known limits**:
   - Screens without their own layout (song editor, sheets) follow the style through colours, corners and type only.
   - A few places still draw their own rounded shapes.
   - Body text stays in the phone's font in every style. Headings, lyrics and labels use the style's fonts.

## Comics / Manga (Dec 11)

A world's **Comics** workspace holds comics and manga as scripts: pages of numbered panels. The app stores and counts what you write. It never writes panels, dialogue or captions.

1. **A comic** starts with page 1 holding panel 1. Its menu has rename, reading order (comic left to right, or manga right to left; the page strip flips), export, and delete with undo.
2. **A page** has notes, optional art, and its panels. Its menu: add after, attach art, duplicate, move earlier or later, split at a panel, delete with undo.
3. **A panel** has what is drawn, a shot (wide, close-up …), a size (splash, half page …), optional art, and lines.
   - Each line is dialogue, caption, SFX or thought. Dialogue and thought name a character from the world's cast.
   - Panels and lines move, duplicate and delete from their menus.
4. **Attach art**: pick an image from the phone for any panel or page. It is copied into the app, shown as a thumbnail, and opens full size on a tap. The art travels in the sync file.
5. **Checks** (counts only): a page with more than 6 panels, and a panel with more than 35 words of lettering, get a quiet note.
6. **Export**: the script as text or as a printable PDF, and a lettering list grouped by character.
7. **Adapts**: a page can be linked to the story sections or plot beats it shows (see Story).
8. **Verified**:
   - Unit tests: `src/db/comics.test.ts` (7), `src/core/comics/script.test.ts` (5), and a sync test that carries comics with their art.
   - Browser test `e2e/comics.e2e.cjs`, 9 checks: panels and lines with a character, art on a panel and a page, pages, split, undo, manga order, exports, reload.
9. **Not tried on a phone**: picking images from the Android photo picker, and printing the PDF.

## Story (Dec 11)

A world's **Story** workspace is for narrative writing. Each story has two tabs, **Manuscript** and **Plot map**. Again, the app keeps and arranges your words and never writes any.

Design calls I made without you (all easy to change):
- **Manuscript** is a tree of folders and sections. Sections and folders move from their menu (up, down, into a folder, out of a folder), the same way as comic panels. I chose menus over drag because drag in a nested tree is fiddly on a phone.
- **Every section keeps both prose and an outline.** Switching between them never loses either. Prose is counted live; outline points indent up to 5 levels.
- **Plot map**: acts are columns of beats. Each beat has a kind (setup, inciting incident, turn, midpoint, twist, climax, resolution, or plain beat) and a tension value from 0 to 10. A tension line runs across the whole story above the columns.
- **Templates** only add empty, labelled structure: Three acts, Five acts, Hero's journey, Kishōtenketsu, or Blank. Nothing is filled in for you.
- **Links** are typed and work both ways. A beat or section links to sections, beats, songs, comic pages, characters and places. A comic page's links are its "Adapts" list. A song's menu has "In the story", which lists the beats and sections it is linked to.
- **Appears in**: a character's or place's page lists the sections and songs that use their name (whole word, any case), and the comic pages where a character speaks or is named.
- **Search**: the search button on a world's home searches that world's songs (titles and lyrics), sections, beats, comic panels, characters and places.

What is there:
1. Stories: create, rename, word goal (a thin bar under the title fills toward it), delete with undo.
2. Sections: labels (chapter, scene, prologue …), focus mode (only the text and the count), saved versions with labels. Restoring a version saves what was there first, so nothing is lost.
3. Export the manuscript as plain text, Markdown, or a printable PDF, in reading order with folder headings.
4. Everything is in the sync file. Versions are combined from both devices; everything else keeps the newer copy. Deleting a world moves its stories to Open World. Worlds show a story count.
5. **Verified**:
   - Unit tests: `src/db/stories.test.ts` (8), `src/core/stories/manuscript.test.ts` (6), `src/db/appears.test.ts`, `src/db/search.test.ts`, and a sync test for stories.
   - Browser test `e2e/story.e2e.cjs`, 15 checks:
     - folders and sections
     - prose and outline
     - versions and focus mode
     - moving in and out of folders
     - a template and the tension line
     - beat tension, kind and links
     - Markdown export
     - comic page "Adapts"
     - appears-in
     - search
     - reload
   - The browser test found one real bug, now fixed: after looking at the outline, the prose field came back empty (the text was safe in the database).
6. **Known limits**:
   - No drag to reorder; moves are from menus.
   - The tension line is drawn, not dragged: tension is set with − and + on the beat.
   - Appears-in matches the name as a whole word, so "Soap's" counts but a nickname like "Soapy" does not.
   - Not tried on a phone: the PDF export and long prose on a small keyboard.

## Learning mode: the Study shelf (Dec 11)

Paste the lyrics of someone else's song and Stanza shows how it works. As you chose, these songs live on their own **Study shelf**, kept out of your songs, goals, stats and Home. Open it from the school-cap button on the world chooser, or Settings → Study shelf.

Everything is worked out on the phone by plain rules (no AI, no internet). It explains the song; it never writes or rewrites lines.

1. **Paste a song**: a title (taken from the first line if left empty), the artist, and the lyrics. There is a Paste button for the clipboard. Labels like [Chorus] help; without them, sections are found from blank lines and repeats, the same way as Paste lyrics in Songs.
2. **Overview**:
   - plain-language notes: the hook and how often it comes back, sections that repeat word for word, where pressure builds, peaks and lets go, the strongest theme, how wide the vocabulary is
   - **themes**, named from the words actually used, with the words that point to each (Home and belonging: home ×8, porch ×3, door …). There are 15 themes; one is named only when at least two of its words appear.
   - the most used words
   - your own notes, kept with the song
3. **Pressure**: a line-by-line curve and a bar for each section.
   - A line's pressure rises with shorter lines, repeated lines, words that echo the line before, strong or urgent words (never, burn, now …), direct commands or pleas, and the section's role (choruses push, intros and outros ease).
   - **Rises and releases** name each build, the peak and each let-go, with the reasons ("shorter lines · stronger, more urgent words · it moves into the pre-chorus").
4. **Form**: the form (V P C V C O), the hook, and each section with its end-rhyme scheme (ABAB …), lines, syllables per line, and which earlier section it repeats.
5. **Lyrics**: the song shaded by pressure, or plain.
6. **Across the shelf** (two or more songs): themes the songs share, which section they usually peak in, typical section length and line length, and how many lean on a hook.
7. Studies travel in the sync file. They are only ever the text you pasted; nothing is fetched from anywhere.
8. **Verified**:
   - Unit tests: `src/core/study/analyze.test.ts` (6: structure, rhyme scheme, themes, pressure, empty paste, shelf comparison) and `src/db/studies.test.ts` (2). The test lyrics are invented.
   - Browser test `e2e/study.e2e.cjs`, 9 checks: open the shelf, paste, overview, pressure, form and rhyme, lyrics shading, notes kept, two-song comparison, kept out of your library, remove with undo, the Settings link.
9. **Known limits**:
   - The theme lists are short and English-only; a song about home that never says "home", "door", "room" … won't be named as about home.
   - The pressure reading comes from the words alone. It can't hear the melody, the production or the singing, so a quiet line sung at full voice reads as quiet.
   - Rhyme schemes count perfect rhymes only; slant rhymes show as different letters.

## Takes: automatic analysis removed (Dec 12)

**Problem reported:** the app froze completely after finishing a take, and after
every relaunch it froze again a few seconds after opening the song.

**Cause:** after each take was saved, the app decoded the whole recording and ran
tempo/key detection (and on-device transcription) on the JavaScript thread, so
the screen stopped responding until it finished. A take that never finished
stayed marked "pending", and the app picked it up again on every launch, so the
freeze came back each time.

**What changed:**
- The background analysis job is gone: no tempo/key detection, no auto-titles
  with bpm and key, no automatic transcription. New takes are saved as finished
  straight away.
- Database migration 11 releases any take left "pending" from before, so the
  next launch does not pick it up again.
- The "Transcribe takes on this device" setting is removed. You can still type a
  transcript by hand from a take's menu.
- Takes that already have "· 94 bpm · A minor" in their title keep it; rename
  them if you like.
- Still there and only run when you tap them: "Show the melody" and "Chords
  from this take". They also read the whole take on the JavaScript thread, so a
  long take can make them slow.


## Story: import text (Dec 12)

**Asked for:** bring a rewritten manuscript in from a notes app without retyping it.

- Story menu (⋯) → **Import text…** opens a paste screen with a **Paste** button.
- The pasted text is split at lines that are a section's title on their own.
  `Kitchen`, `# Kitchen`, `Kitchen:` and `**Kitchen**` all match, and case does not
  matter. The text under each title replaces that section's prose.
- Before anything is saved, a preview lists each section as "Will update"
  (with word counts before → after), "No change", or "New section". A line
  starting with `#` that matches no section becomes a new section at the end.
  Sections missing from the paste are listed and left alone. Text before the first
  title, the story's own title and folder names are not imported.
- A title with nothing under it never empties the section.
- Every section that changes first saves a **"Before import"** version, so the
  old text can be put back from the section's version history.
- Updated sections switch to the Prose view, since that is where the text goes.
- The plain-text and Markdown exports use the same layout, so an exported
  manuscript can be edited elsewhere and imported back.
- Tests: `src/core/stories/importText.test.ts` (7), `src/db/storyImport.test.ts`
  (1), browser suite `e2e/storyimport.e2e.cjs` (6 checks, including the
  clipboard Paste button and restoring the "Before import" version).
- Known limits: plain text only. Bold or italic from the notes app comes in as
  plain text. Repeated titles are matched in order.

## Songs: paste a whole album (Dec 14)

**Asked for:** paste one block of lyrics (an album draft from a Claude chat) and
have Stanza split it into songs and sections, offline, without retyping.

- **Where:** Songs → Import → Paste lyrics (or Home → Import). When the paste holds
  several songs, the button reads **Split into songs** instead of "Sort into
  sections". A single song works as before.
- **Splitting songs:** a song starts at a line like `Track 1`, `Track 2: Title`,
  `**Track 3**` or `### Track 4 – Title`, or after a line of `---`. The title is on
  the Track line or the line after it. Without a Track line, a first line followed
  by a blank line is the title. An album heading before the first track is ignored.
- **Sections:** each song's lyrics go through the same section finder as a single
  paste (headings like `[Chorus]`, blank lines, repeats become choruses, chord lines).
- **Stage notes:** a line written as `*whispered*` is never a lyric. It becomes
  the section's note (the feeling line next to the section label). A note
  on its own between two parts goes with the part above it.
- **Placeholders:** `[Not yet written]` (or any bracketed note that is not a
  section name or chord) keeps an empty section with that text as its note.
  `[Bridge – not yet written]` makes an empty Bridge.
- **Preview:** each track shows "New song", "Will update…" or "no change", its
  sections and how many parts are not written yet. Nothing is saved before
  **Import N songs**.
- **Updating:** a track whose title matches a song you already have replaces that
  song's lyrics. Titles match loosely: capitals, punctuation, quotes, a leading
  "The", a track number ("03.") and tags like "(draft)" are ignored. Songs in
  this world are checked first, then other worlds (the preview names the world).
  **Change** on any track picks the song it updates by hand, makes it a new song
  instead, or skips it (Dec 17, after imports made new songs instead of updating).
  The replaced lyrics are first saved as a **"Before import"** snapshot in
  Versions. Chords and melody on the old lines are in that snapshot. Recordings
  are untouched. A song updated in another world stays in that world.
- Tests: `src/core/lyrics/album.test.ts` (8), `src/db/albumImport.test.ts` (6),
  browser suite `e2e/albumimport.e2e.cjs` (8 checks, including re-pasting a
  newer draft, a loosely matching title, and Change/skip).
- Known limits: tested on an invented draft in the layout the other chat described,
  not yet on the real album text. Track numbers are shown in the preview but not
  stored on the song.

## Sync files: choose what goes in (3.4.0, Dec 30)

- **Where:** Settings > Make a sync file. Everything, Worlds, Albums, Songs or Just recordings, one or more at a time,
  with or without recordings. The page says how much is in the file and its size.
- **Only adds or updates.** A partial file holds nothing from the Trash, no look and no learning progress.
- **Just recordings** has no lyrics in it. A take whose song is not on the other device waits in the Inbox as
  "Song: Take 1", and goes to its song by itself when a later file brings the song.
- **Fixed on the way:** opening a file with a newer copy of a world removed that world's characters and places that
  were only on this device. Rows are now changed in place.
- Partial files need 3.4.0 or later on the other device; an older one says to update. Files with everything still open there.
- Code: `src/sync/scope.ts` (what is in a choice), `src/app/sync-file.tsx`. Tests: `src/sync/syncScope.test.ts` and `e2e/syncfile.e2e.cjs`.
- Known limits: the optional server sync still sends every song. Clips and sound files picked for a lyric video are not
  in sync files (they never were), only takes.

## Learn: BAND from zero to master class, and a filter for what you play (3.6.0, Dec 31)

- **BAND** has 127 lessons (it had 47). Every part has four levels: From zero, Solid player, Advanced, Master class.
  A lesson's level is `u` in `content/band.json`; the names are in `BAND_LEVELS`. The higher levels take particular
  musicians apart (what they do, an example of our own in that manner, what to listen to).
- **Examples can also use** open and dropped tunings, natural harmonics, tapping, pre-bends, and ride, crash, open hat and toms.
- **Filter:** the chips above the tabs on Learn (All, SFX, Lead, Rhythm, Keys, Drums, Bass, Vocals). Music, ear training,
  Songwriting and BAND then show only what that player needs, "Next" at the end of a lesson follows the same list,
  and the choice is remembered (`plays` in settings). The list comes from the links in that part's lessons, plus the
  theory those build on (`neededFor` in `src/core/studio/band.ts`), so adding a link adds the lesson.
  The Textbook, search and Daily review still have everything.
- Tests: `src/core/studio/band.test.ts`, `e2e/learnband.e2e.cjs`.

## Learn: BAND, and recorded guitars and bass (3.5.0, Dec 31)

- **Where:** Learn > BAND. SFX guitar (6 lessons), Lead guitar (11), Rhythm guitar (5), Keys (5), Drums (5), Bass (4),
  Vocals (7) and Playing together (4).
- **Links:** every lesson ends with the parts of Learn it uses (music theory, ear training, songwriting, other band lessons).
  A link goes to the exact heading. Music and songwriting lessons link back under "Put it to use in the band".
  A test fails if a link leads nowhere.
- **Tab and drum grids** that play and light up. Written as text in `content/band.json`; the format is described in `src/core/studio/tab.ts`.
  Bends, slides and vibrato move the pitch. All examples are our own; solos by others are described, not copied.
- **Sounds:** acoustic, electric and bass are recordings now, everywhere in the app (chords, piano dock, band, studio, exports).
  Credits and how they were made: `docs/SOUNDS.md`. They load just after the app opens; the old generated sound is the
  fallback, and its tuning is fixed (high notes were up to 13 cents out).
- Tests: `src/core/studio/band.test.ts`, `src/core/audio/samples.test.ts`, `e2e/learnband.e2e.cjs` (measures the pitch of what plays).
- Known limits: drums are still generated. The recordings have one loudness of pick stroke, scaled for soft and loud.

## Band parts, hum to find, vanishing click (3.7.0, Dec 31)

- **Band parts** (`/parts/[songId]`, from Share and "everything else"): `src/core/parts/parts.ts` turns chords, melody, tempo and section energy into a part for each chair, as ordinary lesson blocks, plus the band without that player to play along to. `src/core/parts/link.ts` packs the song into the part of the link after `#` (browsers never send that to a server). `/parts#chair.data` opens it for anyone; nothing is saved for them, and it opens even when the song database is locked by another tab. `finish-web.mjs` writes `parts.html` so the address exists on GitHub Pages.
- **Hum to find** (`/hum`, from Search): `src/core/hum/match.ts`, a pitch ten times a second, compared by dynamic time warping in twelve keys. Recordings are only worked through when asked, six seconds at a time with a stop button, first four minutes of each, and kept in the `humIndex` setting. In the test, 39 of 40 made-up hums rank first. Real voices have not been measured.
- **Vanishing click** (`/learn/click`): `src/core/click/vanish.ts`. The bars with a click give the player's normal offset, so phone delay cancels out. The pad uses raw touches because a press drops taps under 50 ms on the web.
- Suite: `surprise`. None of it has been tried on a real phone.
