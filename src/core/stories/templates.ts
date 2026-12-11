/**
 * Plot-map templates: named acts with structural beats (labels for the shape
 * of a story, never story content). Tension is 0–10.
 */
export type BeatKind = 'setup' | 'inciting' | 'turn' | 'midpoint' | 'twist' | 'climax' | 'resolution' | 'custom';
export const BEAT_KINDS: BeatKind[] = ['setup', 'inciting', 'turn', 'midpoint', 'twist', 'climax', 'resolution', 'custom'];
export const BEAT_LABEL: Record<BeatKind, string> = {
  setup: 'Setup',
  inciting: 'Inciting incident',
  turn: 'Turn',
  midpoint: 'Midpoint',
  twist: 'Twist',
  climax: 'Climax',
  resolution: 'Resolution',
  custom: 'Beat',
};
/** a starting tension for each kind of beat */
export const KIND_TENSION: Record<BeatKind, number> = { setup: 2, inciting: 4, turn: 5, midpoint: 6, twist: 7, climax: 9, resolution: 3, custom: 5 };

export type TemplateId = 'three-act' | 'five-act' | 'heros-journey' | 'kishotenketsu' | 'blank';
export interface Template {
  id: TemplateId;
  name: string;
  blurb: string;
  acts: { title: string; beats: { title: string; kind: BeatKind }[] }[];
}

export const TEMPLATES: Template[] = [
  {
    id: 'three-act',
    name: 'Three acts',
    blurb: 'Setup, confrontation, resolution.',
    acts: [
      { title: 'Act I: Setup', beats: [{ title: 'Setup', kind: 'setup' }, { title: 'Inciting incident', kind: 'inciting' }] },
      { title: 'Act II: Confrontation', beats: [{ title: 'First turn', kind: 'turn' }, { title: 'Midpoint', kind: 'midpoint' }, { title: 'All is lost', kind: 'turn' }] },
      { title: 'Act III: Resolution', beats: [{ title: 'Climax', kind: 'climax' }, { title: 'Resolution', kind: 'resolution' }] },
    ],
  },
  {
    id: 'five-act',
    name: 'Five acts',
    blurb: 'Exposition, rising action, climax, falling action, resolution.',
    acts: [
      { title: 'Exposition', beats: [{ title: 'Setup', kind: 'setup' }] },
      { title: 'Rising action', beats: [{ title: 'Inciting incident', kind: 'inciting' }, { title: 'Complication', kind: 'turn' }] },
      { title: 'Climax', beats: [{ title: 'Climax', kind: 'climax' }] },
      { title: 'Falling action', beats: [{ title: 'Reversal', kind: 'turn' }] },
      { title: 'Resolution', beats: [{ title: 'Resolution', kind: 'resolution' }] },
    ],
  },
  {
    id: 'heros-journey',
    name: "Hero's journey",
    blurb: 'Departure, initiation, return.',
    acts: [
      { title: 'Departure', beats: [{ title: 'Ordinary world', kind: 'setup' }, { title: 'Call to adventure', kind: 'inciting' }, { title: 'Crossing the threshold', kind: 'turn' }] },
      { title: 'Initiation', beats: [{ title: 'Tests, allies, enemies', kind: 'turn' }, { title: 'The ordeal', kind: 'midpoint' }, { title: 'Reward', kind: 'turn' }] },
      { title: 'Return', beats: [{ title: 'The road back', kind: 'turn' }, { title: 'Resurrection', kind: 'climax' }, { title: 'Return with the elixir', kind: 'resolution' }] },
    ],
  },
  {
    id: 'kishotenketsu',
    name: 'Kishōtenketsu',
    blurb: 'Four parts: introduction, development, twist, conclusion. Change without conflict.',
    acts: [
      { title: 'Ki: introduction', beats: [{ title: 'Introduction', kind: 'setup' }] },
      { title: 'Shō: development', beats: [{ title: 'Development', kind: 'turn' }] },
      { title: 'Ten: twist', beats: [{ title: 'Twist', kind: 'twist' }] },
      { title: 'Ketsu: conclusion', beats: [{ title: 'Conclusion', kind: 'resolution' }] },
    ],
  },
  { id: 'blank', name: 'Blank', blurb: 'One empty act. Build your own shape.', acts: [{ title: 'Act 1', beats: [] }] },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[TEMPLATES.length - 1];
