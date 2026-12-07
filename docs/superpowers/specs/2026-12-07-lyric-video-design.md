# Lyric video ("edit") maker — design

Date: 2026-12-07
Status: draft for approval
Scope: the first of three projects the writer asked for. The other two, an expanded lyric card menu and a full redesign of the app, are separate projects that come after this one.

## Intent

The writer wants to post short Instagram "edits" of their own songs: their singing, their clips, and the lyrics popping onto the screen in time with how they sing them, with dramatic moments that feel dramatic. Today this means building the video by hand in CapCut and timing every word themselves. Stanza already holds the lyrics and the takes, so it can do most of that work for them.

They will mostly use it on their Android phone, and sometimes on the PC version (web and desktop).

Two ways out of the same editor:

1. **Finished video.** Their clips and photos with the lyrics over them and their singing as the sound. A vertical MP4, ready to post as a Reel.
2. **Lyrics-only overlay for CapCut.** Only the animated lyrics. They add backgrounds in CapCut.

## Goals

- Pick a section of a song and a sound (a take from the app, or an imported audio file), and get timed, animated lyrics with almost no work.
- The app **analyses the singing** and places every word where it is sung. The writer corrects it by dragging words on a timeline.
- **Animation at three levels:**
  - each line has an entrance style
  - any word can carry an **accent**
  - **shift markers** change the whole look from a moment on, such as when the chorus hits.
- An **intensity slider** (0 to 100) per line, with a per-word override, that drives a fixed set of effects: from slow cuts and soft entrances up to rapid-fire cuts (many clips flashing in under a second), screen shake, a white flash on the hit word, and the heaviest text.
- **Automatic first draft:**
  - one look applied to the whole video
  - accents placed on held notes and loud moments
  - intensity suggested from how loud and high the singing is
  - clips cut automatically.

  The writer only changes what they dislike.
- **Clips:** drop in a batch of videos and photos. The app cuts between them, either at each lyric line or every bar or two, and the writer chooses which. Videos start from a random point, and photos get a slow zoom. The writer can reorder or swap clips, or pin one to a line.
- **Export:**
  - 1080×1920, 30 frames a second, H.264 video with AAC audio in an MP4, saved to the phone's gallery or shared.
  - Up to about 90 seconds long.
- **Overlay export:**
  - On the phone: a **green-screen** MP4 for CapCut's chroma key, and a **black-background** MP4 for CapCut's "Screen" blend, which keeps soft glows right.
  - On the PC: those two, plus a **truly transparent** WebM (VP9 with alpha).
- What the export shows matches what the preview showed.

## Non-goals (for this version)

- iOS export. The writer is on Android. The design keeps iOS possible later, but no iOS native code is written now.
- Cloud rendering, accounts, or posting to Instagram directly. The app saves the file, and the writer uploads it.
- Music generation, beat-making, or mixing several audio tracks.
- A general video editor (filters, stickers, multiple text layers, keyframes by hand). It is a lyric-video maker; later versions can add effects once this works.
- Chords on screen. Lyrics only.

## Anti-goals (failure even if it "works")

- Lyrics drifting out of sync with the voice, or the export not matching the preview.
- A wall of settings. A good video must come out of: pick section → pick sound → wait for timing → export.
- Any change to the song's own lyrics. The video reads the song and never writes to it. The rule that the AI never writes lyrics holds: nothing here writes or suggests words.
- Anything leaving the phone except the file the writer exports.
- Exports so slow they are not practical. The target is about a minute or less for a 30-second clip on a mid-range phone.

## Constraints

- Expo SDK 58 with Continuous Native Generation. The `android/` folder is generated, never hand-edited. Native code goes in a **local Expo module** (`modules/`) plus config plugins.
- The app is offline-first. All analysis and rendering happen on the device.
- APKs are built by GitHub Actions. Android native code can only be **compiled** in that build, not run in this environment. The writer is the first to run it, so expect a round or two of fixes.
- The PC path runs in Chromium (the browser version and the Electron desktop app) and can be tested here end to end with Playwright.
- Phone memory and storage. Imported clips can be large, so they are referenced or copied once, never held in memory whole.
- New native dependencies are standard Expo modules where one exists: **expo-image-picker** to pick clips from the gallery, **expo-media-library** to save to the gallery, and **expo-video** with **expo-video-thumbnails** for the preview. Google's **AndroidX Media3** (Transformer, Effect, Common) does the encoding.

## Approaches considered

1. **Native encoder on the phone using Media3, driven by a precomputed plan.** Chosen.
   - **How:** JavaScript works out the whole video ahead of time as a render plan: cut points, clip timing, every word's position, scale, opacity and effect on every frame. The in-app preview plays from that plan. A local Expo module in Kotlin composes the clips with Media3 Transformer, draws the lyric layer from the plan with Android Canvas, and encodes with the phone's hardware. The PC version draws the same plan with browser video tools (WebCodecs).
   - **Good:** fast hardware exports; frame-accurate rapid cuts; works offline; the phone is first-class.
   - **Cost:** new native code that can only be compiled in CI and tested by the writer; two drawing engines (Kotlin and web) that must draw the same plan.
2. **A browser engine inside the app for everything (WebView with WebCodecs).**
   - **Good:** one engine, fully testable here.
   - **Cost:** Android's WebView supports video encoding unevenly between phones; exports run in real time or slower; frame-accurate seeking is poor, so rapid cuts stutter, which is exactly the effect the writer wants.
3. **Bundled ffmpeg.**
   - **Cost:** the maintained phone build was retired in 2025; forks add about 50 MB; per-word animation is clumsy.

The writer picked **1**. Cloud rendering was ruled out because it breaks the offline promise.

## How it works

### 1. The video project

A video belongs to a song and is saved so it can be reopened and re-exported. It holds:

- **Section range:** one section, or a run of consecutive sections such as verse into chorus.
- **Sound:** a take from the song, or an imported audio file, with the in and out points of the part used.
- **Word timings:** a start and end for each word, in seconds from the start of the sound.
- **Style:** the starting look, plus shift markers, each with a time and a look.
- **Per line:** entrance style and intensity. **Per word:** accent, and an intensity override.
- **Clips:** the list of clips and photos, the cut mode (at lines, or every N bars), any pins, and a random seed so "random start points" stay the same between previews and exports.
- **Export settings:** finished or overlay, and the overlay background (green, black or transparent).

It is stored in a new table, so the song itself is untouched.

**When the lyrics change after timing:**
- A word keeps its time if its line still has the same words in the same order.
- Lines whose words changed are flagged "needs timing again". The writer can re-run timing for just those lines, or place them by hand.

### 2. Automatic timing ("analyse my singing")

**Input:** the lyric lines of the chosen sections, and the sound trimmed to the chosen part.

**Method (heuristic, built on the app's existing analysis code):**
1. Find voiced stretches with the existing pitch tracker and loudness, and candidate syllable starts from the existing onset envelope plus pitch changes.
2. Count the syllables of every word with the existing syllable splitter. This gives the expected number of syllables per line.
3. Assign the syllables to candidate starts in order, using dynamic programming. The cost favours:
   - strong onsets for syllable starts
   - longer silences for the gaps between lines
   - plausible syllable lengths

   A line never starts before the previous one ends.
4. Each word gets its start (first syllable) and its end (the start of the next word, or the end of the voiced stretch). Each line gets a **confidence** score.
5. Low-confidence lines are highlighted in the editor as "check this line". Lines the take does not contain (a partial take) are left untimed and flagged, rather than squeezed in.

It is an approximation. The timeline editor is the real correction tool.

**Speech recognition is not used.** The phone's offline recogniser returns text without word times.

### 3. Automatic first draft

- **Look:** one default look, readable over busy video (bold font with a soft shadow, lower-middle of the frame).
- **Accents:** placed on words whose syllable is held long (from the pitch track) or that are much louder than the line around them. At most about one accent per line, so it stays tasteful.
- **Intensity per line:** suggested from the line's loudness and pitch height compared with the rest of the section.
- **Clips:** cut at each line by default. For "every N bars", the beat comes from the sound itself (the existing tempo detector), falling back to the song's tempo, with a nudge to line up the first beat.

The writer can redo any part of the draft without losing their own changes elsewhere.

### 4. Intensity → effects (fixed mapping, first version)

| Intensity | Clips | Text | Screen |
|---|---|---|---|
| 0–30 | slow cuts; crossfades | soft fades and slides | none |
| 31–70 | cut on the beat | bolder; scale-pop entrances | zoom punch on accented words |
| 71–100 | rapid-fire cuts on accented words and line starts (a new clip every 2–4 frames, for up to about a second) | heaviest weight; bigger | shake; white flash on the hit word |

- **Which number applies:** the word's own intensity if it has one, otherwise its line's.
- **Effects are kept short** so they read as hits, not noise.

The mapping lives in one place so later versions can extend it.

### 5. The render plan (single source of truth)

A pure function in `src/core/video/` turns the project into a plan for every frame (30 per second):

- **Clip layer:** which clip is on screen and its source time, its transform (zoom for photos, zoom punch, shake) and crossfades.
- **Text layer:** which words are visible and, for each, its line, its place in the line, and per-frame offset, scale, opacity, rotation, colour and glow.
- **Screen layer:** the flash amount.
- **Background:** clips, solid green, solid black, or transparent.

**Text layout split:**
- **The plan holds** each word's position relative to its slot in the line (offsets, not absolute pixels).
- **Each renderer** lays out the line itself with the same simple rule: centred, words left to right, wrapping at a fixed width, using the same bundled font files.

This keeps the plan the same for the Kotlin and web renderers while each measures text with its own engine. Small differences in font metrics are acceptable. Differences in timing are not.

**Renderers only draw what the plan says.** No animation logic is written twice.

### 6. The editor (new full-screen page)

- **Opens from:** Song tab → Export → "Make a lyric video", and from a take's menu → "Make a video from this take".
- **Step 1, set-up:** pick sections and sound, trim the sound with a waveform, and tap "Time my lyrics".
- **Step 2, editor:**
  - a 9:16 preview on top
  - lanes underneath: **Clips**, **Words** (drag to move, drag edges to stretch), **Intensity** (a curve with a slider for the selected line or word) and **Look** (shift markers)
  - tap a word for its accent and intensity
  - tap a line for its entrance and intensity
  - a "Clips" panel to add, reorder, pin, and set the cut mode
  - a "Look" panel with a handful of presets.
- **Step 3, export:** choose "Video" or "Overlay for CapCut", then "Green" or "Black", plus "Transparent" on the PC only. A progress bar follows; then save to the gallery or share.

The look of the editor follows the app's current theme for now. The coming redesign project will restyle it.

**Preview:** clips play with expo-video. A phone cannot switch a dozen videos a second smoothly, so during rapid-fire bursts the preview shows still frames grabbed from those clips (expo-video-thumbnails); the export uses the real moving frames. Everything else (timing, text, cuts, zooms, shake, flash) previews as it exports.

**Saved videos** are listed on the song (Song tab → Export → "Lyric videos") to reopen and re-export.

### 7. Exporting

- **Phone:** a local Expo module (Kotlin).
  - **Composition:** the clip timeline with Media3 Transformer: trimmed clips and photos as a sequence, scaled and cropped to 1080×1920, with time-varying transforms for zoom and shake. The sound is the audio track.
  - **Lyrics and flash:** a per-frame overlay drawn with Android Canvas from the plan.
  - **Overlay exports:** the same pipeline over a solid green or black background with no clips.
  - **Saving:** to the gallery with expo-media-library, or sharing with the existing share code.
- **PC:** WebCodecs encoding in Chromium.
  - Clips are decoded through video elements, frame by frame.
  - The lyric layer is drawn on a canvas from the same plan.
  - Output is an MP4 (H.264 and AAC), or a WebM (VP9 with alpha) for the transparent overlay.
  - A muxing library is needed. The builder picks a maintained one.
- **Progress and cancelling** work on both.

### 8. Storage of clips

- **Phone:** picked clips are copied once into the app's own storage, so videos survive gallery edits.
- **PC:** clips are kept in the app's storage the way takes are. Very large files are refused with a clear message.
- **Deleting a video project** offers to delete its copied clips.

## Build order (stages)

1. **Core:** timing analysis, project model and storage, intensity mapping, render plan, all with unit tests.
2. **Editor and in-app preview** (browser-tested).
3. **PC export:** MP4, plus a transparent WebM (browser-tested).
4. **Android export module:** compiled in CI; the writer tests on the phone.
5. **Polish** from the writer's first real edits.

The writer can use the editor and the PC export before the phone export is ready.

## Calls made by the designer (the writer can change these)

- One section or a run of consecutive sections per video.
- 1080×1920 at 30 frames a second, H.264 and AAC, up to about 90 seconds.
- Intensity bands and effects as in the table above.
- At most about one automatic accent per line.
- Clips copied into app storage on the phone.
- Lyrics only on screen, no chords, no watermark.
- iOS export left for later.
- Lyric edits after timing keep the times of unchanged lines and flag the rest.
- "Every N bars" cuts use the tempo detected in the sound, falling back to the song's tempo.
- Rapid-fire bursts preview as still frames; the export uses moving video.
- Saved videos are listed on the song (Song tab → Export).

## Left to the builder

- Exact animation curves, entrance styles and look presets (a handful, readable over video).
- Fonts, from the ones the app already bundles.
- The database schema details, migration number and file layout.
- The PC muxing library, and how clips are decoded on the PC.
- The Media3 version, and the details of the Kotlin module within the constraints above.
- Exact algorithm details and thresholds for the timing alignment, tuned against test recordings.
