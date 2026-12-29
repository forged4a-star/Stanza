/** The songs of a world: its albums, each in its set order, then the songs in no album, most recent first. */
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { looseSongs, trackName, whenLabel } from '../../core/song/album';
import { moveItem } from '../../core/song/setlist';
import { foldAlbum, orderAlbum, putInAlbum, type Album } from '../../db/albums';
import { getDb } from '../../db/client';
import type { SongListItem } from '../../db/repo';
import { alpha } from '../../ui/color';
import { BottomSheet } from '../../ui/BottomSheet';
import { DraggableList } from '../../ui/DraggableList';
import { Button, Icon, IconButton, type IconName } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';
import { MoveToWorld, type MoveTarget } from '../worlds/MoveToWorld';
import { albumMenu, copyAlbumLyrics, copySongLyrics, copyTracklist, openSongFromList, songMenu } from './actions';

/** how many loose songs show before the rest are asked for */
const FIRST = 12;

export function SongsPart({ songs, albums: saved, adding, onAdding, reload }: { songs: SongListItem[]; albums: Album[]; /** the album songs are being added to */ adding: string | null; onAdding: (id: string | null) => void; reload: () => void }) {
  const t = useTheme();
  const { fontScale } = useWindowDimensions();
  const [albums, setAlbums] = useState(saved);
  const [all, setAll] = useState(false);
  const [moving, setMoving] = useState<MoveTarget | null>(null);
  useEffect(() => setAlbums(saved), [saved]);

  const row = Math.round(56 * Math.max(1, fontScale));
  const byId = new Map(songs.map((s) => [s.id, s]));
  const patch = (id: string, p: Partial<Album>) => setAlbums((list) => list.map((a) => (a.id === id ? { ...a, ...p } : a)));
  const move = async (a: Album, from: number, to: number) => {
    const songIds = moveItem(a.songIds, from, to);
    patch(a.id, { songIds });
    await orderAlbum(await getDb(), a.id, songIds);
    reload();
  };
  const fold = async (a: Album) => {
    patch(a.id, { folded: !a.folded });
    await foldAlbum(await getDb(), a.id, !a.folded);
  };
  const line = (s: SongListItem, album: Album | null, front: ReactNode, right: string, id: string, lifted = false) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: row, borderBottomWidth: lifted ? 0 : 1, borderColor: alpha(t.text, 0.1), ...(lifted ? { backgroundColor: t.surface2, borderRadius: t.r.md } : null) }} testID={id}>
      {front}
      <Pressable fixed onPress={() => openSongFromList(s.id)} style={{ flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: space.sm }} accessibilityRole="button" accessibilityLabel={trackName(s.title)} testID={`${id}-open`}>
        {s.pinned && !album && <Icon name="pin" size={14} color={t.accent} />}
        <Text style={[{ flex: 1, color: t.text, fontSize: 19 }, t.fonts.lyric ? { fontFamily: t.fonts.lyric } : null]} numberOfLines={1}>
          {trackName(s.title)}
        </Text>
        {!!right && <Text style={{ color: t.textDim, fontSize: font.small }}>{right}</Text>}
      </Pressable>
      <IconButton icon="copy-outline" size={20} label={`Copy the lyrics of ${trackName(s.title)}`} onPress={() => void copySongLyrics(s.id)} testID={`${id}-copy`} />
      <IconButton icon="ellipsis-horizontal" size={20} label={`Options for ${trackName(s.title)}`} onPress={() => void songMenu(s, album, () => setMoving({ type: 'song', id: s.id, title: s.title, fromWorld: s.worldId }), reload)} style={{ marginRight: -space.sm }} testID={`${id}-menu`} />
    </View>
  );

  const loose = looseSongs(songs, albums);
  const shown = all || loose.length <= FIRST + 2 ? loose : loose.slice(0, FIRST);
  return (
    <View testID="songs-part">
      {albums.map((a, n) => {
        const list = a.songIds.map((x) => byId.get(x)).filter((x) => !!x);
        return (
          <View key={a.id} style={{ marginBottom: space.xl }} testID={`album-${n}`}>
            <Pressable fixed onPress={() => void fold(a)} style={{ minHeight: TAP + 4, flexDirection: 'row', alignItems: 'center', gap: space.sm }} accessibilityRole="button" accessibilityState={{ expanded: !a.folded }} accessibilityLabel={`${a.name}, ${list.length} ${list.length === 1 ? 'song' : 'songs'}`} testID={`album-${n}-fold`}>
              <Text style={[{ color: t.text, flexShrink: 1 }, displayText(t, 23)]} numberOfLines={2} accessibilityRole="header">
                {a.name}
              </Text>
              <Text style={{ color: t.textDim, fontSize: font.small + 1, flex: 1 }}>{list.length} {list.length === 1 ? 'song' : 'songs'}</Text>
              <Icon name={a.folded ? 'chevron-down' : 'chevron-up'} size={20} color={t.textDim} />
            </Pressable>
            {!a.folded && (
              <>
                <DraggableList
                  items={list}
                  keyOf={(s) => s.id}
                  rowHeight={row}
                  onMove={(from, to) => void move({ ...a, songIds: list.map((s) => s.id) }, from, to)}
                  renderHandle={() => (
                    <View style={{ width: 34, height: row, marginLeft: -6, justifyContent: 'center' }} testID={`album-${n}-grip`}>
                      <Icon name="reorder-two-outline" size={22} color={t.textDim} />
                    </View>
                  )}
                  renderRow={(s, i, handle, dragging) =>
                    line(
                      s,
                      a,
                      <>
                        {handle}
                        <Text style={{ width: 26, color: t.textDim, fontSize: font.body }}>{i + 1}</Text>
                      </>,
                      '',
                      `album-${n}-song-${i}`,
                      dragging
                    )
                  }
                />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: TAP + 4 }}>
                  {list.length > 0 ? (
                    <>
                      <Foot icon="copy-outline" title="Copy lyrics" onPress={() => void copyAlbumLyrics({ ...a, songIds: list.map((s) => s.id) })} testID={`album-${n}-lyrics`} />
                      <Foot icon="list-outline" title="Copy tracklist" onPress={() => void copyTracklist(a, list.map((s) => s.title))} testID={`album-${n}-tracklist`} />
                    </>
                  ) : (
                    <Foot icon="add" title="Add songs" onPress={() => onAdding(a.id)} testID={`album-${n}-add`} />
                  )}
                  <View style={{ flex: 1 }} />
                  <IconButton icon="ellipsis-horizontal" size={20} label={`Options for ${a.name}`} onPress={() => void albumMenu(a, albums, () => onAdding(a.id), reload)} style={{ marginRight: -space.sm }} testID={`album-${n}-menu`} />
                </View>
              </>
            )}
          </View>
        );
      })}

      {(loose.length > 0 || !albums.length) && (
        <View testID="block-recent">
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: TAP }}>
            <Text style={[{ color: t.text, flex: 1 }, displayText(t, 23)]} accessibilityRole="header">
              {albums.length ? 'Not in an album' : 'Songs'}
            </Text>
            {loose.length > 1 && <Text style={{ color: t.textDim, fontSize: font.small }}>Recent first</Text>}
          </View>
          {!loose.length && <Text style={{ color: t.textDim, fontSize: font.body }}>No songs yet. Your first one is a tap away.</Text>}
          {shown.map((s, i) => (
            <View key={s.id}>{line(s, null, null, whenLabel(s.updatedAt), `recent-${i}`)}</View>
          ))}
          {shown.length < loose.length && <Button kind="ghost" title={`Show all ${loose.length}`} onPress={() => setAll(true)} testID="recent-all" />}
        </View>
      )}

      <AddSongs album={albums.find((a) => a.id === adding) ?? null} albums={albums} songs={songs} onClose={() => onAdding(null)} reload={reload} />
      <MoveToWorld target={moving} onClose={() => setMoving(null)} onMoved={reload} />
    </View>
  );
}

function Foot({ icon, title, onPress, testID }: { icon: IconName; title: string; onPress: () => void; testID: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ minHeight: TAP, flexDirection: 'row', alignItems: 'center', gap: 7 }} accessibilityRole="button" testID={testID}>
      <Icon name={icon} size={18} color={t.accent} />
      <Text style={{ color: t.accent, fontSize: font.small + 1, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

/** Tap songs in and out of an album. Each tap is kept straight away. */
function AddSongs({ album, albums, songs, onClose, reload }: { album: Album | null; albums: Album[]; songs: SongListItem[]; onClose: () => void; reload: () => void }) {
  const t = useTheme();
  const toggle = async (s: SongListItem, on: boolean) => {
    await putInAlbum(await getDb(), s.id, on ? null : album!.id);
    reload();
  };
  return (
    <BottomSheet visible={!!album} onClose={onClose} title={album ? `Songs in ${album.name}` : ''} height={0.75} testID="album-songs">
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.xxl }}>
        {!songs.length && <Text style={{ color: t.textDim, fontSize: font.body }}>No songs in this world yet.</Text>}
        {songs.map((s, i) => {
          const on = !!album?.songIds.includes(s.id);
          const other = on ? undefined : albums.find((a) => a.songIds.includes(s.id));
          return (
            <Pressable key={s.id} onPress={() => void toggle(s, on)} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.md }} accessibilityRole="checkbox" accessibilityState={{ checked: on }} testID={`album-pick-${i}`}>
              <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? t.accent : t.textDim} />
              <Text style={{ flex: 1, color: t.text, fontSize: 18 }} numberOfLines={1}>
                {trackName(s.title)}
              </Text>
              {other && <Text style={{ color: t.textDim, fontSize: font.small, maxWidth: '40%' }} numberOfLines={1}>{`in ${other.name}`}</Text>}
            </Pressable>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}
