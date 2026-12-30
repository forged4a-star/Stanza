# Choose what goes in a sync file

**Why:** move one thing between your own devices without sending a huge file every time. Approved in chat, Dec 30.

**What:** Settings > Make a sync file opens a page: Everything, Worlds, Albums, Songs, or Just recordings; pick one or
more; "Include recordings" on or off; a line saying how much is in it and its size. Works on Android, web and PC.

- Songs bring their versions, notes, history, cards, videos and studio session. Albums add the album and its order.
  Worlds bring all that is in them.
- A song from a world the other device lacks brings the world's name and colour only (`updated_at` 0), so a later copy
  of the world itself always fills it in.
- Just recordings never carries lyrics. A take whose song is not on the other device goes to the Inbox, and goes to its
  song by itself if the song arrives later.
- Partial files only add or update: nothing in the Trash is in them, and no look or learning progress.
- Without recordings, the tape and studio sessions stay behind too (they are nothing without the audio).
- Partial files are format version 2, so an older Stanza asks for an update instead of half reading them.
  Everything stays version 1.

**Approaches:** one page (picked: easy to find, several at once); Share buttons on each song, album and world (could be
added later); changing the server sync as well (not asked for: it still sends every song).

**Not in it:** hiding private notes and versions for sending to other people. These files are for your own devices.
