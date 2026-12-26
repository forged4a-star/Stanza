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
];

export const mixOf = (lesson: string) => MIXES.find((m) => m.lesson === lesson) ?? null;
export const drillsOf = (lesson: string) => DRILLS.filter((d) => d.lesson === lesson);
export const drillById = (id: string) => DRILLS.find((d) => d.id === id) ?? null;

type Practiced = Record<string, { n: number; t: number; hard: 0 | 1 }>;
/** What to practice first: what was hard or the coach pointed at, then what is new, then what you did longest ago. */
export const drillOrder = (prac: Practiced): Drill[] => {
  const rank = (d: Drill) => (prac[d.id]?.hard ? 0 : !prac[d.id]?.n ? 1 : 2);
  return [...DRILLS].sort((a, b) => rank(a) - rank(b) || (prac[a.id]?.t ?? 0) - (prac[b.id]?.t ?? 0));
};
