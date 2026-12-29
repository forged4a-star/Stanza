/**
 * Split one pasted block that holds several songs (an album draft) into songs.
 * Tracks are separated by a line of "---" or start with a "Track N" line; the
 * title is on the Track line or the line after it. Each song's lyrics then go
 * through the same section finder as a single pasted song. Stage notes written
 * as *italic* lines and placeholders like "[Not yet written]" never become
 * lyrics: they are kept as the section's feeling note, and a placeholder keeps
 * an empty section where the part will go. Nothing here writes lyrics.
 */
import { parseChord } from '../music/theory';
import { importLyrics, type ImportedSection } from './importText';

export interface AlbumSection extends ImportedSection {
  /** stage notes and placeholder text, in the writer's own words */
  feeling: string;
}

export interface AlbumTrack {
  number: number | null;
  title: string;
  sections: AlbumSection[];
  /** parts marked as not written yet */
  placeholders: number;
}

const SEPARATOR = /^\s*(-{3,}|\*{3,}|_{3,}|={3,}|—{2,})\s*$/;
const SECTION_WORD = /^(intro|verse|pre[-\s]?chorus|prechorus|chorus|hook|refrain|post[-\s]?chorus|bridge|middle\s?8|outro|ending|interlude|instrumental|solo|break)(\s*\d+)?\b\s*[:.\-–—]?\s*(.*)$/i;
const MARK = '\u0001';

/** Drop markdown heading hashes, bold/italic wrappers and surrounding quotes from a line. */
function plain(line: string): string {
  let s = line.trim().replace(/^#{1,6}\s+/, '');
  for (let i = 0; i < 2; i++) s = s.replace(/^(\*\*|__)(.+)\1$/, '$2').trim();
  s = s.replace(/^["“”'‘’](.+)["“”'‘’]$/, '$1').trim();
  return s;
}

function trackLine(line: string): { number: number; title: string } | null {
  const m = /^(?:track|song)\s*#?\s*(\d+)\s*(?:[:.\-–—)]\s*)?(.*)$/i.exec(plain(line));
  if (!m) return null;
  return { number: Number(m[1]), title: plain(m[2] ?? '').replace(/^title\s*[:\-]\s*/i, '') };
}

const stageNote = (line: string): string | null => {
  const m = /^\s*(?:\*(?!\*)(.+?)\*|_(?!_)(.+?)_)\s*$/.exec(line);
  return m ? (m[1] ?? m[2]).trim() : null;
};

/** "[Not yet written]", "[Bridge - not yet written]"; null for section headings, chords and repeat marks. */
function bracketLine(line: string): { header: string | null; note: string } | null {
  const m = /^\s*[[(](.+?)[\])]\s*$/.exec(line);
  if (!m) return null;
  const inner = m[1].trim();
  if (parseChord(inner) || /^x\s?\d+$/i.test(inner)) return null;
  const w = SECTION_WORD.exec(inner);
  if (w) return w[3] ? { header: `[${w[1]}${w[2] ?? ''}]`, note: w[3].replace(/^[(\[]|[)\]]$/g, '').trim() } : null;
  return { header: null, note: inner };
}

const isHeadingLike = (line: string) => /^\s*[[(]/.test(line) || !!stageNote(line) || SECTION_WORD.test(plain(line).replace(/[:.]$/, '')) && plain(line).split(/\s+/).length <= 3;

export function looksLikeAlbum(raw: string): boolean {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  if (lines.some((l) => trackLine(l))) return true;
  const chunks = chunksOf(lines).filter((c) => c.some((l) => l.trim()));
  return chunks.length >= 2;
}

function chunksOf(lines: string[]): string[][] {
  const out: string[][] = [[]];
  for (const l of lines) {
    if (SEPARATOR.test(l)) {
      out.push([]);
      continue;
    }
    const cur = out[out.length - 1];
    if (trackLine(l) && cur.some((x) => x.trim() && !trackLine(x))) out.push([l]);
    else cur.push(l);
  }
  return out;
}

function parseTrack(chunk: string[]): AlbumTrack | null {
  const rows = [...chunk];
  while (rows.length && !rows[0].trim()) rows.shift();
  if (!rows.length) return null;
  let number: number | null = null;
  let title = '';
  const tl = trackLine(rows[0]);
  if (tl) {
    rows.shift();
    number = tl.number;
    title = tl.title;
    if (!title) {
      while (rows.length && !rows[0].trim()) rows.shift();
      if (rows.length && !isHeadingLike(rows[0])) title = plain(rows.shift()!).replace(/^title\s*[:\-]\s*/i, '');
    }
  } else if (!isHeadingLike(rows[0]) && (rows.length === 1 || !rows[1].trim())) {
    title = plain(rows.shift()!).replace(/^title\s*[:\-]\s*/i, '');
  }

  // stage notes and placeholders become markers the section finder carries along as lines
  const notes: string[] = [];
  const kinds: ('note' | 'placeholder')[] = [];
  const body: string[] = [];
  const mark = (text: string, kind: 'note' | 'placeholder') => {
    notes.push(text);
    kinds.push(kind);
    return `${MARK}${notes.length - 1}`;
  };
  for (const r of rows) {
    const note = stageNote(r);
    if (note) {
      body.push(mark(note, 'note'));
      continue;
    }
    const b = bracketLine(r);
    if (b) {
      if (b.header) body.push(b.header);
      body.push(mark(b.note || 'Not yet written', 'placeholder'));
      continue;
    }
    body.push(r);
  }
  const found = importLyrics(body.join('\n'));
  let placeholders = 0;
  const sections: AlbumSection[] = [];
  let carry: string[] = [];
  for (const s of found.sections) {
    const feel: string[] = [];
    let hasPlaceholder = false;
    const lines = s.lines.filter((l) => {
      if (!l.text.startsWith(MARK)) return true;
      const i = Number(l.text.slice(1));
      feel.push(notes[i]);
      if (kinds[i] === 'placeholder') hasPlaceholder = true;
      return false;
    });
    if (hasPlaceholder) placeholders++;
    if (!lines.length && !s.bars.length && !hasPlaceholder) {
      // a block that was only a stage note: it belongs to the part before it (or the next one)
      if (sections.length) {
        const prev = sections[sections.length - 1];
        prev.feeling = [prev.feeling, ...feel].filter(Boolean).join(' · ');
      } else carry.push(...feel);
      continue;
    }
    sections.push({ ...s, lines, feeling: [...carry, ...feel].join(' · ') });
    carry = [];
  }
  // no Track line and no lyrics: an album heading or an empty chunk
  if (!tl && !sections.length) return null;
  return { number, title, sections, placeholders };
}

export function splitAlbum(raw: string): AlbumTrack[] {
  const lines = raw.replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');
  return chunksOf(lines)
    .map(parseTrack)
    .filter((t): t is AlbumTrack => !!t);
}
