# Songwriting coach

**Why:** take a writer from beginner to master, with songs that are deep and that hit. It works if songs get finished and get sharper, a listener remembers one part after one listen, they still sound like the writer, and the coach is needed less over time.

## Decided with the writer
- The first coach uses no AI: free, offline.
- **AI is a handoff, not a connection.** Stanza writes a prompt; the writer takes it to Claude, ChatGPT, Gemini or any other AI app and carries on there. No key, no server, no cost from Stanza, and nothing leaves the phone until the writer copies or shares it.
- Words are suggested only when asked for, as the smallest change that works. That happens in the AI app; Stanza itself still never writes lyrics.

## Learn
Three ways into the same lessons and the same progress. Nothing is locked; one next step is suggested.
- **Textbook:** the 59 songwriting lessons, with sources and labels (Research, Taught by pros, One person's view). Every question names the passage that answers it; a wrong answer goes back there. (Today none of the 151 do.)
- **Practice:** making things, 2 to 5 minutes. The lessons' present drills move here. Weak skills come back.
- **Mix:** learn, raw draft, find the heart, make it hit, compare, keep. Always something new, never "pick an old song".

## Mix
1. A short recap and one real example.
2. Raw draft on the writing page, typed or sung. No feedback.
3. The writer picks the line that matters most.
4. One note on one spot, from what can be measured (what repeats, what changes around it, where the heart line sits), then something to try. "Take it to your AI" is here too.
5. Raw and developed side by side; any line can come back.
6. A new song with both versions kept, in a world if wanted.

## The prompt
Holds: the draft with section names, the heart line, the lesson's idea, what Stanza measured (stated as facts), and how to coach: one note at a time, say what a listener would feel, ask if odd things are on purpose, keep strange lines that stick, no score, no empty praise, the writer writes the lines, words only when asked and then the smallest change. It ends by asking for the finished words alone, under section names, so they paste back cleanly.
- Shown before it goes, so the writer sees what is shared. Copy, or the phone's share sheet.
- **Coming back:** paste the words; they are split into sections and saved as a new version. The version before is always kept.

## Writing screen
"Coach this" on a held line or section, as a half sheet over the page; "Take to coach" for the whole draft. Only when asked. Closing returns to the same line, caret and take.

## Analyzer
Measured by code, in the Study shelf and in songs. The judged half is a prompt too, so there is no separate paid step. No score. Mix, the writing screen and the analyzer use the same measurements.

## Sources
Open the source before citing it. No invented quotes or studies, no "dopamine" without a study for that claim, no copyrighted lyrics. The syllabus changes and sources are shown before lessons are rewritten. To check: 3.7 "one unusual jump" is not in the abstract of the earworm study it leans on.

## Keep safe
Lesson ids stay, so progress stays. New progress fields are added beside the old ones. Songs and versions use the tables they have now.

## Order (stop after each)
1. "Repetition with one change" (3.4) in all three sections, with the prompt handoff.
2. "Coach this" and "Take to coach".
3. The analyzer, with its prompt.
4. The rest of the course, syllabus first.

## Step 1 as built (2.8.0)
- **Nothing is locked** any more: every lesson opens; the page still suggests the next one.
- **Learn, Songwriting:** the suggested lesson, then Textbook, Practice, Mix. The full list of lessons moved to its own Textbook page.
- **3.4** has three passages, each with a labelled source, four questions that lead back to their passage, three drills, and a Mix. "A new note" and "one word in the last chorus" became "Change one small thing"; the claim about threes now says what the study found, and that its experiments used jokes.
- **Notes without AI** (`core/mix/coach.ts`): said once; nothing new in between; came back after new lines; the same every time; too many words changed; stuck in the middle. Each gives what was counted, what a listener may feel, one thing to try, a passage and a drill. "Keep it as it is" is always an answer. A drill the coach points at comes first in Practice.
- **Paste back** matches parts by name and number, marks new lines, leaves parts that weren't pasted, keeps sung lines without words, and saves a version first.
- **Compare** matches lines by their words, so a retyped line counts as the same.
- Kept in the settings table under `mix`. Unfinished Mixes and drill words stay on the device; songs, versions and practice history move as they already do.

## Step 2 as built (2.9.0)
- **Coach this:** hold a line, or tap a part's name. One note in a sheet over the page; the fix is written on the page. For a part it looks at the line in it that comes back most. It doesn't say you chose the line, only what the song does with it. "More help" holds the AI prompt (which starts with that spot), the passage and the drill.
- **Closing** returns to the word you were writing, if you were writing (`features/page/held.ts` notes it before the first menu closes the keyboard).
- **Take to coach:** behind the title. The same session page as Mix, without something to write about. "Before the coach" and "With the coach" are kept as versions of the same song. Nothing shows on the page until you choose a line, and "Stop here" ends it.
- The part menu stays at five choices: Rename moved under More.

## Steps 3 and 4 as built (3.0.0)
- **One analyzer** (`core/mix/look.ts`): counts what is sung and what is new, syllables per line, end sounds, and points at things that may be on purpose. Each finding is a fact, what a listener may feel, a question, a lesson passage and a drill. No score. "Coach this" adds its findings for that line or part; a Mix starts with the ones its lesson is about; `/mix/look/[id]` shows the whole song.
- **Keep this:** a line much longer or shorter than its neighbors that comes back, a line that stops short, and the one line without a rhyme partner are marked as worth leaving alone. At least one is in the first three when there is one.
- **The judged half** is a prompt (`opinionFor`) to take to an AI app. Every answer has to start with "My opinion:", and it is told what was counted and that it can't hear the tune.
- **The course:** still 59 lessons with the same ids, so progress holds. Sources sit under the topic they back, labelled Research, Taught by pros or One person's view, and only pages that were opened are listed. What couldn't be backed up was cut or turned into something to hear for yourself. Topics without a source say so.
- 20 drills (4 shown, the rest one tap further) and 9 Mixes. The Learn page offers the Mix for the furthest lesson finished.
- **Not backed up, so not claimed:** anything from Huron's *Sweet Anticipation* or Webb's *Tunesmith* (neither book was read), who said what about "Satisfaction", "Lift", "Umbrella", "Ain't No Sunshine", "Every Breath You Take" and "Mr. Brightside".
