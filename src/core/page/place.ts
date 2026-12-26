/** Where things are on the writing page: carets, dragged sections, names. No React in here. */

/** A row of wrapped text as the screen laid it out. */
export interface TextRow {
  text: string;
  x: number;
  width: number;
  y: number;
  height: number;
}

/** The caret position nearest a tap at x, y inside a laid-out line of text. */
export function caretFromTap(rows: TextRow[], x: number, y: number, length: number): number {
  if (!rows.length) return length;
  let start = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const last = i === rows.length - 1;
    if (y < r.y + r.height || last) {
      const shown = r.text.replace(/\s+$/, '').length;
      const part = r.width > 0 ? (x - r.x) / r.width : 1;
      return Math.min(length, start + Math.round(Math.max(0, Math.min(1, part)) * shown));
    }
    start += r.text.length;
  }
  return length;
}

/** Position of a caret in the joined text of a section. -1 means the end of the line. */
export function offsetOf(lines: { id: string; text: string }[], lineId: string, pos: number): number {
  let off = 0;
  for (const l of lines) {
    if (l.id === lineId) return off + (pos < 0 ? l.text.length : Math.min(pos, l.text.length));
    off += l.text.length + 1;
  }
  return Math.max(0, off - 1);
}

/** The line and position a caret in the joined text falls on. */
export function lineAt(lines: { text: string }[], offset: number): { i: number; pos: number } {
  let off = 0;
  for (let i = 0; i < lines.length; i++) {
    const end = off + lines[i].text.length;
    if (offset <= end) return { i, pos: offset - off };
    off = end + 1;
  }
  const i = Math.max(0, lines.length - 1);
  return { i, pos: lines[i]?.text.length ?? 0 };
}

/** The list shown while a section is dragged: every row fits in the space, near where the finger is. */
export function dragList(count: number, held: number, fingerY: number, room: number): { row: number; top: number } {
  const row = Math.max(28, Math.min(60, Math.floor((room - 16) / Math.max(1, count))));
  const top = Math.max(8, Math.min(fingerY - held * row - row / 2, room - count * row - 8));
  return { row, top };
}

/** The slot under the finger. */
export const slotAt = (y: number, top: number, row: number, count: number) => Math.max(0, Math.min(count - 1, Math.floor((y - top) / row)));

/** Section names are quiet: lower case, unless the writer named it. */
export const quietName = (name: string, label: string) => (label.trim() && !['Refrain', 'Just sung'].includes(label.trim()) ? name : name.toLowerCase());
