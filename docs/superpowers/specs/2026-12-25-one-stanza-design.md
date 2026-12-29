# One Stanza: design

Merges the Piano chord app 2.0 ("Music theory studio") into Stanza as one app. The feature list, and what happens to each overlap, is in `2026-12-25-one-app-feature-map.md`; it is part of this design.

## Why
Learning, playing and writing happen in two apps today, and songs are copied between them by code. One app, no duplicates, and it should feel like it was always one.

## Decided by the user
- One new app called Stanza that keeps every feature of both, with no duplicates.
- Stanza's old look is scrapped (Dec 18). The app opens on the worlds: no bars, one scroll, edge to edge, with an editable background.
- **Opening screen B:** each world has its own background, and it follows you into that world's songs, story and comics.

## The design
1. **Opening.** Full-screen panels, one per world, each on its own background, with a paint button. The last panels are Learn, then New world, Ideas, Settings.
2. **A world** is one long scroll on its background: songs, story, comics, cast, organise.
3. **Background follows you.** Every screen inside a world takes its colours from that world's background. Text always passes contrast. Learn has its own background.
4. **No bars.** Screens have a floating back button and actions, not header or bottom bars.
5. **Piano.** One piano slides up on any music screen, with macros. What you play can go into the song as a chord or melody.
6. **Song page.** Words, chords, melody, takes and band. Parts have a repeat count.
7. **Learn.** Lessons, ear training, daily review, tips, Study shelf.
8. **One of each:** share code, paste box, search, streak, backup, chord picker, sound list, rhythm list.
9. **Appearance** is one page: background, light or dark, accent, lyric font and size, rhyme colours, which tools show. The 16 styles, 32 looks and Home layouts go.
10. The app never writes lyrics, prose or dialogue.

## Constraints
- Same Android package (`app.stanza.songwriter`) and same database, so it installs over Stanza and keeps everything.
- `main` and `v1.1` stay untouched. Work is on `claude/one-stanza`.
- Old codes still open: `MTS1.`, `stanza-strum/`, `stanza-card/`. `stanza-look/` is refused with a clear message.
- Everything works offline.

## Approaches
- **Build on Stanza's code (picked).** It holds the real songs and has far more in it. The chord app is rebuilt inside it.
- Put the chord app in a web view: quick, but two song lists, two sounds and two looks remain.
- Start from an empty project: 70,000 lines to redo and a risk to existing songs, for no gain the user would see.

## Not included
Reading the chord app's lesson progress off the phone (Android forbids it). It needs a chord app 2.1 that copies progress as a code; this app will accept that code.
