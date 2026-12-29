/** Holding a line on the quiet page: a few things, low on the screen. */
import { sectionDisplayNames } from '../../core/model';
import { tapeOf } from '../../core/page/tape';
import { findLine, useSong } from '../../store/song';
import { choose } from '../../ui/Dialogs';

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}`;

export async function lineMenu(lineId: string, go: { wordings: (lineId: string) => void; ask: (lineId: string) => void; coach: (lineId: string) => void; cut: (lineId: string) => void }): Promise<void> {
  const { doc, recordings, clips } = useSong.getState();
  const at = doc && findLine(doc, lineId);
  if (!doc || !at) return;
  const { line } = at;
  const clip = tapeOf(doc, recordings, clips)[lineId];
  const takes = recordings.filter((r) => r.lineId === lineId || r.id === clip?.recordingId || (r.sectionId === at.section.id && !r.lineId));
  const last = line.text.match(/[\p{L}\p{N}'’]+(?=[^\p{L}\p{N}]*$)/u)?.[0];
  const title = line.text.trim() || `${sectionDisplayNames(doc.sections)[at.s]}, line ${at.l + 1}`;
  const v = await choose(
    title,
    [
      ...(line.text.trim() || line.alts.length ? [{ label: line.alts.length ? `Other wordings (${line.alts.length})` : 'Try another wording', value: 'alts' }] : []),
      ...(takes.length ? [{ label: 'Takes', value: 'takes' }] : []),
      ...(last ? [{ label: `Rhymes for “${last}”`, value: 'words' }] : []),
      ...(line.text.trim() ? [{ label: 'Coach this', value: 'coach' }] : []),
      { label: line.locked ? 'Unlock' : 'Lock', value: 'lock' },
      ...(line.locked ? [] : [{ label: 'Cut to scraps', value: 'cut' }]),
    ],
    undefined,
    true
  );
  const st = useSong.getState();
  if (v === 'alts') go.wordings(lineId);
  if (v === 'words') go.ask(lineId);
  if (v === 'coach') go.coach(lineId);
  if (v === 'lock') st.toggleLock(lineId);
  if (v === 'cut') go.cut(lineId);
  if (v === 'takes') {
    const pick = await choose(
      'Beside this line',
      [...takes.map((r) => ({ label: `${r.title}  ${clock(r.durationMs)}${r.id === clip?.recordingId ? '  ✓' : ''}`, value: r.id })), ...(clip ? [{ label: 'None', value: 'none' }] : [])],
      undefined,
      true
    );
    const r = takes.find((x) => x.id === pick);
    if (pick === 'none') st.setClip(lineId, null);
    else if (r && r.id !== clip?.recordingId) st.setClip(lineId, { recordingId: r.id, from: 0, to: r.durationMs });
  }
}
