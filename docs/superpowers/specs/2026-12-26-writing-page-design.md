# The writing page

**Why:** opening a song should make you want to write. A private notebook at 9 p.m.: dark, quiet, mostly empty. Tools stay out of sight until reached for. It has to work with a guitar in the lap and one hand free.

**Approaches:** three were drawn as playable mockups. A: one open page. B: one lit line at a time. C: "Tape", singing first, the take running beside the words. **C was picked**, with the record button redrawn from the writer's own sketch.

**Order:** 2. the page itself (this document's scope) → 3. takes on lines, looping, scraps → 4. helpers when asked, older drafts → 5. world moods and motion. Stop after each step for testing. The old screen stays until the writer says the new one is better.

## Step 2
- **Page:** title and world at the top, quiet section names, large words. Tap a word to write there. One text box per section, so Enter, held Backspace, selection and paste behave like any notes app. The rest of the song dims while you type.
- **Sections:** tap a name for its options; hold it and drag to move it. `+ verse  + refrain  + bridge  + other` after the last line. A refrain is a chorus labelled Refrain, so every tool treats it as one.
- **Record button:** a red disc (#ef4136), 80 px, bottom middle. Recording: it shrinks to 61 % and 24 straight round-ended lines stand around it, following loudness, turning once in 36 s. With the keyboard open it is 33 px at the bottom right, in a 46 px target; recording there keeps the keyboard open. Holding it records a loose idea.
- **Bottom words:** `takes` (if any) and `more`; `done` while typing; `discard` while recording.
- **Behind the title** (also `more`): five things you reach for, low on the screen; "everything else" holds the rest, in groups. A part's options are five words, then More.
- **Dark** unless the app is set to light, on the world's own background.
- **Saving:** the store's queue, on every keystroke. Nothing is shown unless saving fails.
- **Safety copy:** before the page is first shown, every song gets a named version and the whole library (without audio, which is not touched) is written to a file. If that fails, the old screen opens. No stored format changes.
- **Existing songs:** chords over words, chord bars, melody, repeats, feelings, collapsed parts, locked lines and other wordings all show.
- **Reusable:** `LyricPage` takes sections and callbacks and knows nothing about the store, so a second one can stand beside it.

## Step 3
- **Where a take goes:** onto the line you were last on (the hint says which). A line with words gets all of it. An empty line gets the first phrase, and each phrase after a breath becomes a line of its own, "no words yet". With no line, a new part called "just sung". If the sound never drops, it stays one stretch.
- **The column:** bars run down beside a line, wider = louder. It is only there when there is tape. Takes from the older screen show beside their line, or the first line of their part.
- **Tap a strip** and it repeats until tapped again. Tapping a line with no words starts its loop; Enter goes to the next sung line and the loop follows. `done` stops it.
- **listen** plays the page in order; **new line** gives the rest of the tape to the next line, or makes one. Backspace on an empty line joins it again.
- **Swipe** a line either way: its words go to scraps, with `undo` for six seconds. **Scraps:** tap one to bring it into the open song.
- **Hold a line:** other wordings, its takes, rhymes, lock, cut.
- **Stored:** two new tables (`tape`, `take_levels`); nothing existing changes. The tape goes into sync files.

**Not in step 2:** the tape column, takes on lines, swipe to scraps, faint helpers on the page.
**Never:** icon toolbars, cards in cards, popups while typing, goals or streaks, unasked suggestions.
