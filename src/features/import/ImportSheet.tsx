/**
 * Import lyrics: paste text, the app labels the sections, you confirm or fix
 * the labels, then it becomes a new song, or the words of the open one.
 */
import { decodeShare } from '../../core/share/code';
import { openCode } from '../share/openCode';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { importLyrics, type ImportedSection } from '../../core/lyrics/importText';
import { looksLikeAlbum, splitAlbum } from '../../core/lyrics/album';
import { applyAlbum, chooseFor, planAlbum, updateChoices, type AlbumPlanRow } from '../../db/albumImport';
import { SECTION_KIND_NAMES, SECTION_KINDS, sectionDisplayNames, type SectionKind, type SongDoc } from '../../core/model';
import { newId } from '../../core/util/id';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushEditLog, humanizeLast } from '../../store/editLog';
import { flushSaves, useSong } from '../../store/song';
import { lyricStateOf } from '../../core/lyrics/replay';
import { replaceSections } from '../../core/lyrics/replaceSections';
import { BottomSheet } from '../../ui/BottomSheet';
import { choose, toast } from '../../ui/Dialogs';
import { Button, Chip, Field, IconButton, Row } from '../../ui/kit';
import { font, radius, space, useTheme } from '../../ui/theme';
import { openSong } from '../nav/openSong';
import { lyricsFromImage, ocrAvailable } from './ocr';
import { currentWorldId } from '../../store/world';

const WHY: Record<ImportedSection['why'], string> = {
  header: 'from its heading',
  repeats: 'it repeats',
  position: 'new part late in the song',
  default: 'a guess',
};

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
function actionText(r: AlbumPlanRow): string {
  const where = r.otherWorld && r.worldName ? ` in ${r.worldName}` : '';
  switch (r.action) {
    case 'update':
      return `Updates “${r.songTitle}”${where} · old lyrics kept in Versions`;
    case 'same':
      return `Same as “${r.songTitle}”${where}, no change`;
    case 'skip':
      return 'Skipped';
    default:
      return 'New song';
  }
}
const changes = (rows: AlbumPlanRow[]) => rows.filter((r) => r.action === 'new' || r.action === 'update').length;

export function ImportSheet({ visible, onClose, mode, onImported }: { visible: boolean; onClose: () => void; mode: 'new' | 'append'; /** called after songs were saved */ onImported?: () => void }) {
  const t = useTheme();
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [sections, setSections] = useState<ImportedSection[] | null>(null);
  /** add to the song's end instead of replacing its words */
  const [atEnd, setAtEnd] = useState(false);
  const [human, setHuman] = useState(false);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [album, setAlbum] = useState<AlbumPlanRow[] | null>(null);
  const isAlbum = mode === 'new' && looksLikeAlbum(text);

  const hasCode = useMemo(() => decodeShare(text) !== null, [text]);
  const openIt = async () => {
    setBusy(true);
    const got = await openCode(text);
    setBusy(false);
    if (!got) return;
    onImported?.();
    onClose();
  };

  useEffect(() => {
    if (visible) {
      setText('');
      setTitle('');
      setSections(null);
      setAlbum(null);
      setAtEnd(false);
      setHuman(false);
      setMore(false);
    }
  }, [visible]);

  const splitIntoSongs = async () => {
    const tracks = splitAlbum(text);
    if (!tracks.length) return toast('No songs found. Start each one with a line like “Track 1: Title”, or put a line of --- between songs.');
    setAlbum(await planAlbum(await getDb(), tracks, currentWorldId()));
  };

  const changeTrack = async (i: number) => {
    if (!album) return;
    const row = album[i];
    const db = await getDb();
    const world = currentWorldId();
    const songs = (await updateChoices(db, row.track.title, world)).filter((x) => x.id !== row.songId).slice(0, 40);
    const pick = await choose(`“${row.track.title}” should…`, [
      ...(row.action !== 'new' ? [{ label: 'Become a new song', value: 'new' }] : []),
      ...(row.action !== 'skip' ? [{ label: 'Be skipped', value: 'skip' }] : []),
      ...songs.map((x) => ({ label: `Update “${x.title || 'Untitled'}”${x.here ? '' : ` (${x.worldName})`}`, value: x.id })),
    ]);
    if (!pick) return;
    const next = await chooseFor(db, row, pick === 'new' || pick === 'skip' ? pick : { songId: pick }, world);
    setAlbum((cur) =>
      cur!.map((r, k) => {
        if (k === i) return next;
        // one song is updated by one track: a track that had it goes back to a new song
        if (next.songId && r.songId === next.songId) return { ...r, action: 'new', songId: null, songTitle: undefined, otherWorld: undefined, worldName: undefined };
        return r;
      })
    );
  };

  const importAlbum = async () => {
    if (!album) return;
    setBusy(true);
    try {
      const r = await applyAlbum(await getDb(), album, currentWorldId());
      const bits = [r.added ? `added ${plural(r.added, 'song')}` : '', r.updated ? `updated ${plural(r.updated, 'song')}` : ''].filter(Boolean).join(', ');
      toast(bits ? bits[0].toUpperCase() + bits.slice(1) : 'Nothing changed');
      onImported?.();
      onClose();
    } catch (e) {
      toast(`Could not import: ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const analyse = () => {
    const r = importLyrics(text);
    if (!r.sections.length) return toast('Paste some lyrics first.');
    setSections(r.sections);
    setTitle(r.title ?? '');
  };

  const names = sections ? sectionDisplayNames(sections) : [];
  const patch = (i: number, p: Partial<ImportedSection>) => setSections((cur) => cur!.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const mergeUp = (i: number) =>
    setSections((cur) => {
      const next = [...cur!];
      const [s] = next.splice(i, 1);
      next[i - 1] = { ...next[i - 1], lines: [...next[i - 1].lines, ...s.lines], bars: [...next[i - 1].bars, ...s.bars] };
      return next;
    });

  const finish = async () => {
    if (!sections) return;
    setBusy(true);
    try {
      const open = useSong.getState().doc;
      if (mode === 'append' && open && atEnd) {
        const st = useSong.getState();
        for (const s of sections) {
          const id = st.addSection(s.kind, undefined, s.lines.length ? s.lines.map((l) => l.text) : ['']);
          if (s.label || s.repeats) st.updateSection(id, { label: s.label, repeats: s.repeats ?? 1 });
          if (s.bars.length) st.setBars(id, s.bars.map((c) => ({ chords: [c] })));
          const made = useSong.getState().doc!.sections.find((x) => x.id === id)!;
          s.lines.forEach((l, i) => l.chords.length && st.setLineChords(made.lines[i].id, l.chords));
        }
        if (human) await humanizeLast(open.song.id);
        toast(`Added ${plural(sections.length, 'section')}`);
        onClose();
      } else if (mode === 'append' && open) {
        const songId = open.song.id;
        await flushSaves();
        await flushEditLog();
        const db = await getDb();
        const old = await repo.replaceLyrics(db, songId, replaceSections(useSong.getState().doc!, sections, newId), open.song.title.trim() ? undefined : title.trim());
        await useSong.getState().reload();
        await flushEditLog();
        if (human) await humanizeLast(songId);
        toast('New words in. The old ones are in Versions.', {
          label: 'Undo',
          run: () =>
            void (async () => {
              if (!old || useSong.getState().doc?.song.id !== songId) return;
              await flushSaves();
              await repo.restoreSnapshot(db, old);
              await useSong.getState().reload();
            })(),
        });
        onClose();
      } else {
        const songId = newId();
        const doc: SongDoc = {
          song: { id: songId, title: title.trim(), folderId: null, status: 'draft', pinned: false, tags: [], key: null, bpm: 90, timeSig: [4, 4], capo: 0, createdAt: Date.now(), updatedAt: Date.now(), openedAt: Date.now(), deletedAt: null },
          sections: sections.map((s, i) => {
            const sid = newId();
            const lines = s.lines.length ? s.lines : [{ text: '', chords: [] }];
            return {
              id: sid,
              songId,
              kind: s.kind,
              label: s.label,
              sort: i,
              collapsed: false,
              feeling: '',
              intensity: null,
              repeats: s.repeats,
              bars: s.bars.map((c) => ({ chords: [c] })),
              melody: [],
              lines: lines.map((l, k) => ({ id: newId(), sectionId: sid, sort: k, text: l.text, locked: false, alts: [], chords: l.chords })),
            };
          }),
        };
        const db = await getDb();
        const made = await repo.importSongDoc(db, doc, { world: currentWorldId() });
        await repo.recordArrival(db, made.song.id, null, lyricStateOf(made));
        if (human) await humanizeLast(made.song.id);
        onClose();
        openSong(made.song.id);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={album ? 'Check the songs' : sections ? 'Check the sections' : 'Import lyrics'} height={0.92} testID="import-sheet">
      {album ? (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.lg }}>
            <Text style={{ color: t.textDim, fontSize: font.small }}>
              {plural(album.length, 'song')} found. Tracks with the same title as a song you have update it; tap Change to pick the song yourself. Stage notes in *asterisks* and parts marked “not yet written” are kept as the section’s note, never as lyrics.
            </Text>
            {album.map((r, i) => {
              const tr = r.track;
              const kept = tr.sections.filter((x) => x.lines.length).length;
              return (
                <View key={i} style={[styles.card, { borderColor: t.border, opacity: r.action === 'same' || r.action === 'skip' ? 0.6 : 1 }]} testID={`album-track-${i}`}>
                  <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700' }}>{[tr.number !== null && tr.title !== `Track ${tr.number}` ? `Track ${tr.number}` : null, tr.title].filter(Boolean).join(' · ')}</Text>
                  <Row style={{ alignItems: 'center' }}>
                    <Text style={{ flex: 1, color: r.action === 'same' || r.action === 'skip' ? t.textFaint : t.accent, fontSize: font.small }} testID={`album-action-${i}`}>
                      {actionText(r)}
                    </Text>
                    <Button compact title="Change" onPress={() => void changeTrack(i)} testID={`album-change-${i}`} />
                  </Row>
                  <Text style={{ color: t.textDim, fontSize: font.small }}>
                    {[sectionDisplayNames(tr.sections).join(' · ') || 'No sections', tr.placeholders ? `${tr.placeholders} not written yet` : null, kept ? null : 'no lyrics yet'].filter(Boolean).join('  —  ')}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
          <Row style={{ padding: space.lg, paddingTop: space.sm }}>
            <Button title="Back" onPress={() => setAlbum(null)} />
            <Button
              title={(() => {
                const n = changes(album);
                return n ? `Import ${plural(n, 'song')}` : 'Nothing to change';
              })()}
              kind="primary"
              busy={busy}
              onPress={() => void importAlbum()}
              style={{ flex: 1 }}
              disabled={!changes(album)}
              testID="album-confirm"
            />
          </Row>
        </View>
      ) : !sections ? (
        <View style={{ flex: 1, paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.md }}>
          <Text style={{ color: t.textDim, fontSize: font.small }}>Paste lyrics from anywhere, or a code from Stanza or the piano chord app. Sections are worked out from headings, blank lines and repeats; chord lines are kept above their words. You confirm before anything is saved.{mode === 'new' ? ' Several songs at once: start each with “Track 1: Title” or put a line of --- between them.' : ''}</Text>
          {ocrAvailable() && (
            <Button
              title={reading ? 'Reading the image…' : 'From a screenshot or photo'}
              icon="image-outline"
              busy={reading}
              onPress={async () => {
                setReading(true);
                const r = await lyricsFromImage();
                setReading(false);
                if (r.ok) {
                  setText(r.text);
                  toast('Text read. Fix anything that looks wrong, then sort it.');
                } else if (!r.cancelled) toast(r.reason);
              }}
              testID="import-screenshot"
            />
          )}
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder="Paste here"
            placeholderTextColor={t.textFaint}
            textAlignVertical="top"
            style={[styles.paste, { color: t.text, backgroundColor: t.surface2, borderColor: t.border }]}
            testID="import-text"
            accessibilityLabel="Lyrics to import"
          />
          {hasCode ? (
            <Button title="Open the code" kind="primary" icon="gift-outline" busy={busy} onPress={() => void openIt()} testID="import-code" />
          ) : isAlbum ? (
            <Button title="Split into songs" kind="primary" icon="albums-outline" onPress={() => void splitIntoSongs()} testID="import-album" />
          ) : (
            <Button title="Sort into sections" kind="primary" icon="sparkles-outline" onPress={analyse} disabled={!text.trim()} testID="import-analyse" />
          )}
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.lg }} keyboardShouldPersistTaps="handled">
            {mode === 'new' && <Field label="Title" value={title} onChangeText={setTitle} placeholder="Untitled" testID="import-title" />}
            {sections.map((s, i) => (
              <View key={i} style={[styles.card, { borderColor: t.border }]} testID={`import-section-${i}`}>
                <Row>
                  <Chip
                    label={names[i]}
                    selected
                    onPress={async () => {
                      const k = await choose('This part is a…', SECTION_KINDS.map((x) => ({ label: SECTION_KIND_NAMES[x], value: x })));
                      if (k) patch(i, { kind: k as SectionKind, label: '', why: 'header' });
                    }}
                    testID={`import-kind-${i}`}
                  />
                  <Text style={{ color: t.textFaint, fontSize: font.small, flex: 1 }}>{WHY[s.why]}</Text>
                  {i > 0 && <IconButton icon="arrow-up" label="Join with the part above" size={18} color={t.textDim} onPress={() => mergeUp(i)} />}
                  <IconButton icon="close" label="Leave this part out" size={18} color={t.textDim} onPress={() => setSections((cur) => cur!.filter((_, k) => k !== i))} />
                </Row>
                {s.bars.length > 0 && <Text style={{ color: t.chord, fontWeight: '700', fontSize: font.small }}>{s.bars.join('  ')}</Text>}
                {s.lines.map((l, k) => (
                  <Text key={k} style={{ color: t.text, fontSize: font.body }}>
                    {l.chords.length > 0 && <Text style={{ color: t.chord, fontSize: font.tiny }}>{l.chords.map((c) => c.chord).join(' ')}  </Text>}
                    {l.text}
                  </Text>
                ))}
              </View>
            ))}
            <Button compact kind="ghost" icon={more ? 'chevron-up' : 'chevron-down'} title="More options" onPress={() => setMore(!more)} style={{ alignSelf: 'flex-start', marginTop: space.md }} testID="import-more" />
            {more && (
              <View style={{ gap: space.sm }}>
                <Row style={{ flexWrap: 'wrap' }}>
                  <Chip label="Humanize the replay" selected={human} onPress={() => setHuman(!human)} testID="import-human" />
                  {mode === 'append' && <Chip label="Add to the end instead" selected={atEnd} onPress={() => setAtEnd(!atEnd)} testID="import-at-end" />}
                </Row>
                <Text style={{ color: t.textDim, fontSize: font.small }}>Humanize: in “Watch it being written”, these words are typed out instead of appearing at once. You can do it later from there too.</Text>
              </View>
            )}
          </ScrollView>
          {mode === 'append' && (
            <Text style={{ color: t.textDim, fontSize: font.small, paddingHorizontal: space.lg, paddingTop: space.sm }} testID="import-what">
              {atEnd ? 'These go after the words you have.' : 'These replace the words in this song. The old ones are kept in Versions.'}
            </Text>
          )}
          <Row style={{ padding: space.lg, paddingTop: space.sm }}>
            <Button title="Back" onPress={() => setSections(null)} />
            <Button title={mode === 'new' ? 'Create song' : atEnd ? 'Add to this song' : 'Replace the words'} kind="primary" busy={busy} onPress={finish} style={{ flex: 1 }} disabled={!sections.length} testID="import-confirm" />
          </Row>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  paste: { flex: 1, minHeight: 200, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md, fontSize: font.body },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space.md, marginTop: space.md, gap: 2 },
});
