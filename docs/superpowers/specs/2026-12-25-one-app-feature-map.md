# One Stanza: every feature of both apps, and where it goes

**S** = Stanza (branch `v1.1`, the newest code). **P** = Piano chord app 2.0 ("Music theory studio").
Sources: Stanza's status notes, screen list and data model; all of the chord app's code.
Status: proposal. Nothing has been built or changed yet.

## 1. Overlaps: two versions become one

| Feature | Stanza has | Chord app has | In the new app |
|---|---|---|---|
| Songs | Sections, lines, chords, melody, takes, versions | Parts with chords and words, "×2" repeats, feel, bass/drums | Stanza's song. It gains the repeat count and a saved feel per song. |
| Song list | Views, folders, tags, search, trash | Simple list | Stanza's list |
| Paste a song in | Lyrics, chord sheets, whole album, screenshot | Share code, chord sheet, lyrics with chords | One paste box that recognises all of them |
| Share codes | Separate codes for strums, looks and card styles | One code for songs and macros | One kind of Stanza code for songs, macros, strums, looks and card styles. Old codes from both apps still open. |
| "Copy for Stanza" | Import on the other side | Export button | Not needed: it is one app |
| Change key | Transpose, capo, Roman numerals | − / + key, capo shown | One key control |
| Tempo | Type, ±5, tap, 30–300 | Slider, 40–220 | One tempo control with all of these |
| Chord picker / finder | 20 qualities, slash bass, change by feel | 21 types, inversions, mood text, staff | One picker with everything from both |
| Chords in the key | In-key list, borrowed, secondary dominants, pivots | Tap pads, triads/sevenths, colour chords | One set of tap pads; Stanza's "what comes next" marks the likely ones |
| Circle of fifths | Yes | Yes | One |
| Ready-made progressions | 19 | 15 | One list, duplicates removed |
| Building a progression | A section's chord bars | Separate builder with saved progressions | A section's chord bars, or a loose chord loop in Ideas. Rotate, undo and copy as text are kept. |
| Smooth voicing | Least hand movement on guitar | Smooth voice leading on piano | One "Smooth" switch that does the right thing per instrument |
| Guitar and piano shapes | Shape library, capo help, avoid barres | Guitar shape, keyboard, staff | Stanza's shapes, plus the chord app's staff |
| Name this chord | Listens through the microphone | Names what you play on the keys | One "What chord is this?" with both ways in |
| Sounds | Piano, acoustic, electric, pad | Piano, electric piano, guitar, organ, strings | One list of 7: piano, electric piano, acoustic, electric, organ, strings, pad |
| Rhythms | 6 patterns, custom strums, hum a strum | 7 rhythms incl. Charleston and offbeat | One rhythm list, duplicates removed, custom strums kept |
| Drums and bass | Backing band: 6 feels, energy, levels | Bass and Drums switches | Backing band. The quick Bass/Drums switches turn its players on and off. |
| Sound engine / volume | Pre-mixed, made to stop the crackle on phones | Live browser audio | Stanza's for songs, plus a fast path for live key presses. One volume. |
| Recording what you play | Audio takes | Records piano notes | Both save to the same places; piano notes can become a section's melody |
| Lyric song form tips / questions | Questions, constraint cards, idea of the day | Tip of the day (56 tips) | One daily card that alternates; all tips stay browsable |
| Learning | Study shelf (analyse someone's lyrics) | Lessons, ear training, review | One Learn area holding all four |
| Streaks and stats | Writing minutes, streak | Practice days, accuracy | One progress page and one streak, writing and practice shown separately |
| Search | Songs, story, comics, cast | Lessons and glossary | One search |
| Backup | Sync file, sync server | Progress synced only in the online version | Sync file and server now also carry macros, lesson progress and ear stats |
| Undo delete | Trash, scrapyard, versions | 8-second undo | Undo everywhere, plus Stanza's trash |

## 2. Only in the chord app: all kept

**Piano and macros**
- Playable piano with several fingers, sliding, octave shift, hold notes, "scale notes only"
- Highlight any of 14 scales in any key; labels as names, degrees, typing keys or none
- Live naming of notes, intervals and chords, with staff notation and "Hear it again"
- Macros: any notes on one button, name, reorder, edit, hear, share, delete with undo
- Playing from a computer keyboard on the PC and web versions
- Scale card: mood, hear it up and down, chords made from it

**Loop grid**
- 8 notes × 16 steps plus kick, snare and hat, all following the scale
- 6 patterns, Surprise me, tempo, swing, backing chords, undo, clear
- New link: send a loop to a section's melody, or keep it in Ideas

**Lessons**
- 44 lessons in 7 units, 132 end-of-lesson questions plus questions inside lessons
- Playable notation, keyboards and circles, play-it exercises, worked examples, common mistakes
- Reasons for every right and wrong answer, retry only what you missed, 85-entry glossary

**Ear training**
- 9 exercises: intervals, chord types, scales and modes, scale degrees, progressions, echo a melody, rhythm, note reading, key signatures
- Levels, direction, home note, broken-up chords, walk it home, hear your pick against the answer, accuracy per item
- Questions lean towards what you get wrong

**Daily review**
- 10 questions a day from lessons and ear training, spaced 1, 3, 7, 16 and 35 days, misses repeated at the end, waiting-today dot

**Tips**: 56 tips in 10 topics, many with "Hear it"

## 3. Only in Stanza: all kept

- **Worlds:** songs, story, comics and cast per project; Open World; characters and places; collections; stale list; move or promote between worlds; "appears in"
- **Writing:** autosave, section editing, line versions, lock line, draft mode, compare, arrange, syllable counts, stress marks, iambic feet, chord-sheet view
- **Sound of the words:** rhyme, slant rhyme, assonance, consonance and alliteration colours; rhyme letters; counts; vowel heatmap; rhyme web; word lookup, rhymes, definitions; swap preview
- **Checks:** clichés, repetition, prosody, singability, 9 constraint cards
- **Chord tools:** chords over syllables, bar grid, custom strum editor, hum or tap a strum, change the feel, next-chord suggestions
- **Melody:** piano roll, scale lock, vocal range, hum to notes, link notes to syllables, harmonise my melody, write to the tune
- **Takes:** quick capture, full-song take, A/B, melody of a take, chords from a take, transcripts by hand, stars
- **Practice for a song:** practice loop, sing-along coach, tuner and drone, metronome
- **Song shape:** overview, feeling map, energy map, contrast meter, questions, goals, finish ring
- **History:** versions, visual differences, time travel, writing replay, scrapyard, trash
- **Playing live:** stage view, music-stand pages, high contrast, open-mic mode, setlists with key shifts and run sheets
- **Sharing:** co-writing by link with comments, hand-off note, TXT, PDF, ChordPro, MIDI, ZIP, backup
- **Making things:** lyric card studio (322 presets), lyric videos, release kit
- **Story:** manuscript, outline, plot map, templates, versions, focus mode, links, import, exports
- **Comics:** pages, panels, lines, art, manga order, script and lettering exports
- **Study shelf:** themes, pressure, form, rhyme scheme, comparisons
- **Ideas:** inbox, capture widget and app shortcut, screenshot import, album import
- **Versions of the app:** Android, web, Windows
- **Rule kept:** the app never writes lyrics, prose or dialogue

## 4. The one conflict

On Dec 18 you asked to scrap Stanza's whole look and its preferences. "Keep every feature" would keep them.
Proposal: the ability to change the look stays, the old skins go.

- **Replaced:** 16 interface styles, 32 looks, the Home layouts and the per-screen customise lists
- **By one Appearance page:** background (colour, ready-made or photo), light or dark, accent, lyric font and size, rhyme colours, and which tools show
- Old look codes would be refused with a clear message. Card style and strum codes still work.

## 5. Your existing data

- **Stanza:** the new app installs over the current one and keeps the same database, so songs, takes, stories and comics stay.
- **Chord app songs and macros:** come across with the share codes it already has.
- **Chord app lesson progress, ear stats and review:** Android does not let one app read another's data, and 2.0 has no code for progress. It needs a small 2.1 with "Copy everything". That build must be signed with the key in your private 2.0 backup zip.
