/** Put words that came back into the open song. How it was is kept as a draft first. */
import { withGaps, type Part } from '../../core/mix/prompt';
import { sectionDisplayNames } from '../../core/model';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushSaves, useSong } from '../../store/song';

/** Returns the names of parts that were left alone because a line in them is locked. */
export async function takeWords(parts: Part[]): Promise<string[]> {
  const st = useSong.getState();
  const id = st.doc!.song.id;
  await flushSaves();
  if (!(await repo.createSnapshot(await getDb(), id, 'Before the new words'))) throw new Error('Could not keep a copy first');
  const locked: string[] = [];
  let at = -1;
  for (const p of parts) {
    const words = p.lines.map((l) => l.text);
    const sections = useSong.getState().doc!.sections;
    const i = p.into ? sections.findIndex((s) => s.id === p.into) : -1;
    if (i < 0) {
      const made = st.addSection(p.kind, Math.min(at + 1, sections.length), words);
      if (p.label) st.updateSection(made, { label: p.label });
      at++;
      continue;
    }
    at = i;
    const old = sections[i].lines.map((l) => l.text);
    if (old.filter((l) => l.trim()).join('\n') === words.join('\n')) continue;
    if (!st.setSectionText(sections[i].id, withGaps(old, words).join('\n'))) locked.push(sectionDisplayNames(sections)[i]);
  }
  useSong.setState({ focus: null });
  await flushSaves();
  return locked;
}
