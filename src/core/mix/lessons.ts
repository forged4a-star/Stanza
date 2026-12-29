/** What Practice and Mix need for a lesson. The lessons themselves are in studio/content/songcraft.json. */
export interface Drill {
  id: string;
  /** the lesson it trains */
  lesson: string;
  title: string;
  mins: number;
  ask: string;
  /** what to write in, in order; `like` starts a box off with the words of an earlier one */
  boxes: { label: string; hint: string; like?: number }[];
  /** compare these two boxes and say how many words differ */
  oneWord?: [number, number];
}

export interface MixLesson {
  lesson: string;
  /** the idea again, in a breath */
  recap: string;
  example: { song: string; who: string; what: string };
  /** things to write from; honest first, clever later */
  prompts: string[];
}

export const DRILLS: Drill[] = [
  {
    id: 'three-meanings',
    lesson: 'song-3-4',
    title: 'One line, three meanings',
    mins: 5,
    ask: 'Write one plain line. Then write what happens just before it, three different ways, so the same line means something else each time.',
    boxes: [
      { label: 'The line', hint: 'Short and plain' },
      { label: 'What happens first, so it means what it says', hint: 'A line or two' },
      { label: 'So it means the opposite', hint: 'A line or two' },
      { label: 'So it’s about something bigger', hint: 'A line or two' },
    ],
  },
  {
    id: 'one-word',
    lesson: 'song-3-4',
    title: 'One word different',
    mins: 3,
    ask: 'Write two lines you could sing again and again. Then change one word for the very last time.',
    boxes: [
      { label: 'Every time', hint: 'Two short lines' },
      { label: 'The last time', hint: 'The same, but for one word', like: 0 },
    ],
    oneWord: [0, 1],
  },
  {
    id: 'third-time',
    lesson: 'song-3-4',
    title: 'The third time',
    mins: 2,
    ask: 'Write a line. Sing it twice. The third time, let the end of it go somewhere else.',
    boxes: [
      { label: 'Twice', hint: 'One line' },
      { label: 'The third time', hint: 'Starts the same, ends somewhere new', like: 0 },
    ],
  },
  {
    id: 'title-spots',
    lesson: 'song-1-3',
    title: 'Try the title in four places',
    mins: 4,
    ask: 'Write a title. Then write the line it would sit in, four ways. See where it lands hardest.',
    boxes: [
      { label: 'The title', hint: 'A few words' },
      { label: 'Opening the chorus', hint: 'One line' },
      { label: 'Closing the chorus', hint: 'One line' },
      { label: 'Closing a verse', hint: 'One line' },
    ],
  },
  {
    id: 'say-it',
    lesson: 'song-1-4',
    title: 'Say it, then sing it',
    mins: 3,
    ask: 'Write a line the way you’d say it to a friend. Put the syllables you lean on in CAPITALS. Then write a line that leans in the same places.',
    boxes: [
      { label: 'Your line, with the leaned-on parts in capitals', hint: 'I LEFT the LIGHT on' },
      { label: 'Another line that leans the same way', hint: 'Tap your knee on the capitals' },
    ],
  },
  {
    id: 'loose-rhyme',
    lesson: 'song-1-5',
    title: 'The looser rhyme',
    mins: 4,
    ask: 'Write two lines with the first rhyme that comes. Then change the second one so only the vowel matches, and say what you really mean.',
    boxes: [
      { label: 'Two lines, full rhyme', hint: 'Night, light' },
      { label: 'The same two, matched on the vowel only', hint: 'Night, side' },
    ],
  },
  {
    id: 'same-count',
    lesson: 'song-1-8',
    title: 'Same number of syllables',
    mins: 4,
    ask: 'Write a line of nonsense that’s fun to sing. Then write a real line with the same number of syllables.',
    boxes: [
      { label: 'Nonsense', hint: 'Sing it first' },
      { label: 'Real words, same count', hint: 'Count on your fingers' },
    ],
  },
  {
    id: 'film-it',
    lesson: 'song-2-1',
    title: 'What the camera sees',
    mins: 5,
    ask: 'Name a feeling in one plain line. Then write what somebody does with their hands when they feel it. Don’t use the word.',
    boxes: [
      { label: 'The plain line', hint: 'I feel…' },
      { label: 'What a camera would see', hint: 'A line or two' },
      { label: 'The same feeling, another person', hint: 'A line or two' },
    ],
  },
  {
    id: 'one-object',
    lesson: 'song-2-2',
    title: 'Whose is it?',
    mins: 4,
    ask: 'Pick a thing in the room. Write it so it could belong to anyone, then so it could only belong to one person.',
    boxes: [
      { label: 'Anyone’s', hint: 'A mug' },
      { label: 'Only theirs', hint: 'Same thing, one true detail' },
      { label: 'What it sounds or smells like', hint: 'Not what it looks like' },
    ],
  },
  {
    id: 'turn-it',
    lesson: 'song-2-3',
    title: 'Turn it around',
    mins: 4,
    ask: 'Write a phrase everybody has heard. Then write it again with a different ending, one that’s true for you.',
    boxes: [
      { label: 'The phrase', hint: 'One you’ve heard too often' },
      { label: 'Your ending', hint: 'It starts the same', like: 0 },
      { label: 'What it looked like when it happened', hint: 'No comparison, just what was there' },
    ],
  },
  {
    id: 'ten-minutes',
    lesson: 'song-2-4',
    title: 'Ten minutes on one thing',
    mins: 10,
    ask: 'Pick one object. Write about it for ten minutes without stopping. Use what you hear, smell, taste and touch, not only what you see. Stop when the time is up.',
    boxes: [
      { label: 'Go', hint: 'No fixing. Keep moving.' },
      { label: 'The three best lines', hint: 'Copy them down here' },
    ],
  },
  {
    id: 'other-side',
    lesson: 'song-2-5',
    title: 'From the other side',
    mins: 5,
    ask: 'Write two lines as “I”. Then write the same moment to “you”, and then about “she”, “he” or “they”.',
    boxes: [
      { label: 'I', hint: 'Two lines' },
      { label: 'You', hint: 'The same moment' },
      { label: 'Someone else, watched from outside', hint: 'The same moment' },
    ],
  },
  {
    id: 'then-what',
    lesson: 'song-2-6',
    title: 'Then what?',
    mins: 5,
    ask: 'Say what happens in verse 1 in one sentence. Then say what has changed by verse 2. If you could swap them, try again.',
    boxes: [
      { label: 'Verse 1, in one sentence', hint: 'Who, where, when' },
      { label: 'Verse 2, in one sentence', hint: 'What’s different now' },
      { label: 'The first line of verse 2', hint: 'Start after the change' },
    ],
  },
  {
    id: 'fewer-words',
    lesson: 'song-2-7',
    title: 'Fewer words, longer notes',
    mins: 4,
    ask: 'Write two busy lines, like talking fast. Then say the heart of it in as few syllables as you can hold.',
    boxes: [
      { label: 'Busy', hint: 'Two lines, lots of words' },
      { label: 'Open', hint: 'Four words or fewer' },
    ],
  },
  {
    id: 'last-word',
    lesson: 'song-2-12',
    title: 'The last word',
    mins: 3,
    ask: 'Write a line. Move the word that matters most to the very end, and cut the small words nobody would miss.',
    boxes: [
      { label: 'The line', hint: 'As it came' },
      { label: 'With the strongest word last', hint: 'Same meaning' },
    ],
  },
  {
    id: 'two-names',
    lesson: 'song-3-2',
    title: 'Make them wonder',
    mins: 4,
    ask: 'Write what happened in one plain line. Then write a first line that lets a listener know something is wrong, without saying what.',
    boxes: [
      { label: 'What happened', hint: 'Just for you' },
      { label: 'The first line they hear', hint: 'One clue, no answer' },
      { label: 'Where the answer comes, or why it never does', hint: 'One sentence' },
    ],
  },
  {
    id: 'second-time',
    lesson: 'song-3-9',
    title: 'Different the second time',
    mins: 5,
    ask: 'Think of an ending. Then write an early line that sounds like nothing much, until you know that ending.',
    boxes: [
      { label: 'How it ends', hint: 'One sentence, just for you' },
      { label: 'The early line', hint: 'It should sound ordinary' },
    ],
  },
  {
    id: 'the-slip',
    lesson: 'song-4-1',
    title: 'The slip',
    mins: 5,
    ask: 'Somebody is telling you they’re fine. Write what they say, and then the one detail too many.',
    boxes: [
      { label: 'What they’re hiding', hint: 'One sentence, just for you' },
      { label: 'What they say', hint: 'A line or two' },
      { label: 'The slip', hint: 'The detail that gives them away' },
    ],
  },
  {
    id: 'two-readings',
    lesson: 'song-4-4',
    title: 'Two readings',
    mins: 5,
    ask: 'Write a strange line you can picture. Then write two things it could mean. If you can’t find two, give it something you could touch.',
    boxes: [
      { label: 'The strange line', hint: 'One line' },
      { label: 'It could mean', hint: 'One sentence' },
      { label: 'Or', hint: 'One sentence' },
    ],
  },
  {
    id: 'small-thing',
    lesson: 'song-4-12',
    title: 'Small thing, big thing',
    mins: 5,
    ask: 'Something small went wrong this week. Write it down exactly. Then write what it was really about.',
    boxes: [
      { label: 'What happened', hint: 'A lost key, a missed call' },
      { label: 'What it was really about', hint: 'One sentence, just for you' },
      { label: 'One line with the small thing in it', hint: 'Leave the big thing out' },
    ],
  },
];

export const MIXES: MixLesson[] = [
  {
    lesson: 'song-3-4',
    recap: 'Give the listener one line to hold on to. Then change one thing: a word in it, or the story around it.',
    example: { song: 'Cat’s in the Cradle', who: 'Harry Chapin', what: 'The chorus hardly changes. The verses do, until the son is the one who’s too busy, and the same lines hurt.' },
    prompts: [
      'Something someone told you once that you still hear.',
      'Something you say often that isn’t true any more.',
      'A place you keep going back to, and what was different the last time.',
      'A promise, and who it was really for.',
      'What you do when nobody answers.',
    ],
  },
  {
    lesson: 'song-1-9',
    recap: 'A song needs something to come home to. Pick one line or one riff, and let it come back.',
    example: { song: 'Hey Jude', who: 'The Beatles', what: 'The last few minutes are one simple phrase, again and again, and it keeps growing.' },
    prompts: [
      'Something you’d want a whole room to sing.',
      'What you tell yourself on the way home.',
      'A name you still say out loud.',
      'Three words somebody always said to you.',
      'The thing you’d shout from a car window.',
    ],
  },
  {
    lesson: 'song-2-1',
    recap: 'Don’t say the feeling. Show what somebody does because of it. Then allow yourself one plain line.',
    example: { song: 'Eleanor Rigby', who: 'The Beatles', what: 'You see people doing small things alone. The song asks about lonely people, and by then you’ve met them.' },
    prompts: [
      'Somebody getting ready to go out, who then doesn’t.',
      'A table set for the wrong number of people.',
      'What your hands do when you’re waiting for news.',
      'The last thing you did in a place you were leaving.',
      'A person you only know from the bus.',
    ],
  },
  {
    lesson: 'song-2-6',
    recap: 'Verse 2 can’t be verse 1 in other words. Move the time, the place, or what somebody knows.',
    example: { song: 'Fast Car', who: 'Tracy Chapman', what: 'A plan, then the escape, then the life that didn’t change. The chorus means something else each time.' },
    prompts: [
      'The day before, and a year after.',
      'A drive to somewhere, and the drive back.',
      'What you believed at twelve, and when you stopped.',
      'A house with people in it, then the same house empty.',
      'A promise on the first night, and on the last.',
    ],
  },
  {
    lesson: 'song-2-7',
    recap: 'The chorus hits because it isn’t the verse. Change two things: how many words, how high, how loud, or how long the notes are.',
    example: { song: 'Heavydirtysoul', who: 'Twenty One Pilots', what: 'The verses are fast and packed with words. Then the chorus opens up and holds its notes.' },
    prompts: [
      'Everything you think at 3 a.m., and the one thing under it.',
      'A long excuse, and then the truth.',
      'A crowded room, and the moment outside it.',
      'All the reasons, and the word you didn’t say.',
      'A list of what you did today, and what you didn’t.',
    ],
  },
  {
    lesson: 'song-3-2',
    recap: 'Let them know something is wrong before they know what. Answer late, or never.',
    example: { song: 'Stan', who: 'Eminem', what: 'The letters get darker, and you work out what happened before the narrator does.' },
    prompts: [
      'A message you never answered.',
      'Something in a drawer that nobody asks about.',
      'Two people who won’t sit in the same room.',
      'A phone ringing in an empty house.',
      'Why you take the long way home.',
    ],
  },
  {
    lesson: 'song-3-9',
    recap: 'Write it for the first listen, and hide something for the tenth. An ordinary line can turn heavy once they know the ending.',
    example: { song: 'Every Breath You Take', who: 'The Police', what: 'It sounds like devotion. Then listen to what the narrator does in every line: he watches.' },
    prompts: [
      'Somebody packing, who says it’s only a trip.',
      'A birthday card written too early.',
      'A joke that wasn’t one.',
      'Someone being very kind, for a reason.',
      'The last normal day.',
    ],
  },
  {
    lesson: 'song-4-4',
    recap: 'Strange is good. Give it one thing the listener can touch, and make sure you could name two things it means.',
    example: { song: 'Change (In the House of Flies)', who: 'Deftones', what: 'You can’t explain somebody turning into a fly. You can see it.' },
    prompts: [
      'A dream you still remember, told as if it happened.',
      'A house that wants something.',
      'Someone turning into something else, slowly.',
      'Weather inside a room.',
      'What the furniture knows.',
    ],
  },
  {
    lesson: 'song-4-12',
    recap: 'Start from something small that really happened, and let it open the door to the big thing.',
    example: { song: 'Car Radio', who: 'Twenty One Pilots', what: 'A radio was stolen. That’s all that happened. What’s left is the silence, and what it makes him think about.' },
    prompts: [
      'The last thing you lost.',
      'Something that broke this week.',
      'A noise that stopped.',
      'A small thing somebody took from you.',
      'A seat that used to be yours.',
    ],
  },
];

/** The Mix to offer: for the furthest lesson you've finished that has one, or the first. */
export const nextMix = (done: Record<string, unknown>): MixLesson => [...MIXES].sort((a, b) => b.lesson.localeCompare(a.lesson, 'en', { numeric: true })).find((m) => done[m.lesson]) ?? MIXES[0];
export const mixOf = (lesson: string) => MIXES.find((m) => m.lesson === lesson) ?? null;
export const drillsOf = (lesson: string) => DRILLS.filter((d) => d.lesson === lesson);
export const drillById = (id: string) => DRILLS.find((d) => d.id === id) ?? null;

type Practiced = Record<string, { n: number; t: number; hard: 0 | 1 }>;
/** What to practice first: what was hard or the coach pointed at, then what is new, then what you did longest ago. */
export const drillOrder = (prac: Practiced): Drill[] => {
  const rank = (d: Drill) => (prac[d.id]?.hard ? 0 : !prac[d.id]?.n ? 1 : 2);
  return [...DRILLS].sort((a, b) => rank(a) - rank(b) || (prac[a.id]?.t ?? 0) - (prac[b.id]?.t ?? 0));
};
