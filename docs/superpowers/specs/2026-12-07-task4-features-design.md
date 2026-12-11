# Task 4: three big features (Release Kit, Sing-along Coach, Backing Band)

Date: 2026-12-07 · Branch: v1.1 · Asked for: "think of 2-5 new thought through features that are huge", "PLAN TASK 4 THOROUGHLY DONT LEAVE MY PREVIOUS MESSAGES OUT", "BUILD TASK 4".

## What the owner has asked for across the session (kept in view)
1. **Edits for Instagram**: lyric videos over clips, transparent overlays for CapCut, lyrics that pop, intensity that drives effects ("20 clips in under a second").
2. **Lyric cards**: hundreds of presets, extremely customisable and modular.
3. **A redesign**: change how the app works, modular and customisable.
4. **Mostly on the phone**, sometimes on a PC.
5. **Practical first**: "make sure that it's very practical, in later versions we can expand on it if everything works right".
6. **Things already built that these extend**:
   - takes and full-song takes
   - chords, strums and fingering
   - melody piano roll, tuner and drone
   - practice loop, A/B takes
   - stage view, open-mic, setlists, goals
   - copy/paste export
7. **House rule**: the app never writes lyrics.

The three features below each take one of those threads further. Each is useful on its own and shares the existing engines (card renderer, video plan, mixdown, pitch tracking), so the new code is mostly composition.

---

## Feature A: Release Kit ("make everything for the post")
**Why:** threads 1 and 2. Today a writer who wants to post a song makes each card and each video by hand. A kit makes the whole set in one pass, in one consistent style.

**What it does** (Song tab → Export → Release kit):
1. **Pick a look.**
   - Choose any card preset or saved style.
   - The video look is matched automatically from the card's font family:
     - serif → `big`
     - hand → `hand`
     - mono → `mono`
     - grotesk → `clean`
     - everything else → `bold`
2. **Pick what to make.** Each item is a checkbox; the defaults are marked "on".
   - **Hook card**: the chorus (or the most repeated section) on one card. On.
   - **A card per section**: every section with words. On.
   - **Full-lyrics carousel**: every line, split into readable cards. On.
   - **Story card**: the hook in 9:16. Off.
   - **Lyric video of the hook**: uses the newest take, or the newest full-song take, that covers the hook. The kit times the lyrics automatically and makes a draft you can open and fine-tune. On when a take exists.
   - **Caption text**: title, credits line, and the writer's own hashtags, which are saved once in the kit. No words are generated; it only assembles what the writer typed. On.
3. **Make it.** A progress list shows each item as it is made. Cards save to Photos (phone) or download (PC). The video draft opens in the editor, so the slow encode step stays under the writer's control.
4. **Checklist.** A simple per-song release checklist (cards posted, video posted, caption copied, date), stored with the song.

**Core (pure, tested):** `core/kit/plan.ts`:
- `hookSection(doc)`: chorus first, otherwise the most-repeated text, otherwise the first section.
- `kitItems(doc, opts)`: the list of things to make, each with an id, a kind, a name and its card contents.
- `videoLookFor(spec)`
- `captionText(...)`
- `parseKit` / `defaultKit`

**Storage:** a `song_kits` table (migration 6). It holds:
- the chosen preset or style
- the choices
- hashtags
- the checklist

---

## Feature B: Sing-along Coach
**Why:** threads 5 and 6. The app has a melody roll, takes, a tuner and a practice loop, but nothing tells a singer how close they are to the tune.

**What it does** (Takes tab → Coach, or Music → Melody → "Sing it"):
1. **Pick a part.** Its target is the melody notes drawn on the piano roll. Parts without a melody are scored in **key mode**: is each held note in the song's key?
2. **Sing.** There is a count-in, then the line, the target notes and the singer's live pitch scroll together like a karaoke lane.
   - The live dot is green when the note is within 50 cents, amber within 100 cents, and red otherwise.
   - Octave errors are forgiven (a singer an octave below still matches).
3. **Results.**
   - an overall score
   - a score per line
   - the three weakest notes ("you sang the 'oh' of *river* about a third of a step flat")
   - one tap to loop the weakest line with the practice loop
   - Runs are saved with the date, and a small chart shows improvement over time.
4. **Score any take.** An existing take of a part can be scored against the melody after the fact. Both paths use the same scoring code.

**Core (pure, tested):** `core/coach/score.ts`:
- `centsOff(hz, midi)`, octave-folded
- `scoreRun(track, targets, opts)` → per-note `{ hit, centsAvg, coverage }`, per-line and overall
- `keyTargets(key, track)` for parts without a melody
- `weakest(result, n)`
- The tests use the synthetic singer from `core/video/testSinger.ts`, with known detunings.

**Storage:** a `coach_runs` table (migration 6). Each row holds the song, the section, the score, per-line scores and the time.

---

## Feature C: Backing Band
**Why:** threads 1, 5 and 6. Writers want something to sing over and something to put under a lyric video before a real recording exists. The chord player already plays chords; the band adds drums and bass and follows each part's energy, which ties into the intensity idea.

**What it does** (Music tab → Band):
1. **Pick a feel**: Pop, Rock, Ballad, Folk, Hip-hop, Four-on-the-floor.
2. **Set the energy per part**: Low, Mid or High. These are prefilled from each part's "intensity" or "feeling" when set; otherwise verses are Mid and choruses are High.
   - **Low**: kick and hat only, a held bass.
   - **Mid**: a full groove, bass on root and fifth.
   - **High**: busier hats, a crash on each part's first bar, a fill into the next part, an octave-pumping bass.
3. **Mute or solo** Drums, Bass and Chords, each with its own level.
4. **Play.** Playback goes through the crackle-free mixdown (offline chunks). It loops a part or plays the whole song and follows the song's tempo.
5. **Bounce.** The whole song, or a stretch of it, is rendered to a WAV and saved as a **take** called "Band – <feel>". The take can then be:
   - sung over in Full take
   - used as the sound of a lyric video
   - shared

**Core (pure, tested):**
- `core/band/drums.ts` synthesises kick, snare, hat, open hat, crash and tom by sample arithmetic (deterministic).
- `core/band/grooves.ts` holds the step patterns per feel and energy, plus fills.
- `core/band/bass.ts` writes a bass line from each bar's chords for each energy.
- `core/band/arrange.ts` turns a song into band events (drum hits plus `MixNote`s for bass and chords), with bar times taken from tempo and time signature.
- `core/band/bounce.ts` renders those events to PCM. It reuses the mixdown's `renderChunk` for pitched notes and mixes the drums in, with a soft clip at the end.

**Storage:** each song's band settings live in `song_bands` (migration 6). Bounces are ordinary recordings.

---

## Shared decisions (made while the owner slept)
1. **The order to build is A, then B, then C.**
   - A reuses the most and serves the owner's main ask (posting).
   - B is mostly pure scoring logic.
   - C is the biggest piece of new sound code.
   - If time runs out, C is the one to finish next session. Cost: C may arrive incomplete.
2. **The kit does not auto-encode the video; it makes a timed draft.** Encoding a phone video in the background while also saving cards is slow and fragile, and the editor already has a reliable export button. Cost: one more tap.
3. **The Coach forgives octaves and uses 50- and 100-cent bands.** Strict cents feel punishing to casual singers, and these are standard karaoke tolerances. Cost: it cannot catch octave mistakes (rarely wanted).
4. **The Band uses synthesised drums, not samples.** There are no audio assets, so APK size is unchanged and output is exactly testable. Cost: drums sound "electronic demo", not studio; samples can come later.
5. **One migration (6) adds all three tables**, so the database version moves once.
