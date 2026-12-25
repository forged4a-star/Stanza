/**
 * Library 2.0: the bar that picks how songs are shown (view, sort, group,
 * saved views) and the grid, board and shelf views. The list view stays in
 * the library screen.
 */
import { Pressable, ScrollView, Text, View } from 'react-native';
import { boardColumns, groupSongs, LIB_GROUPS, LIB_SORTS, LIB_VIEWS, nextStatus, type LibGroup, type LibSort, type LibView, type SavedView } from '../../core/library/view';
import type { Folder } from '../../core/model';
import { songProgress } from '../../core/song/progress';
import type * as repo from '../../db/repo';
import { Chip, Icon, Row, cardStyle, type IconName } from '../../ui/kit';
import { ACCENT_SWATCHES } from '../../ui/tweaks';
import { ProgressRing } from '../../ui/ProgressRing';
import { displayText, font, space, useTheme } from '../../ui/theme';

export const songColor = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return ACCENT_SWATCHES[h % ACCENT_SWATCHES.length];
};

const VIEW_INFO: Record<LibView, { label: string; icon: IconName }> = {
  list: { label: 'List', icon: 'reorder-four-outline' },
  grid: { label: 'Grid', icon: 'grid-outline' },
  board: { label: 'Board', icon: 'albums-outline' },
  shelves: { label: 'Shelves', icon: 'folder-open-outline' },
};
const SORT_LABEL: Record<LibSort, string> = { recent: 'Recent', title: 'A–Z', newest: 'Newest', progress: 'Most finished' };
const GROUP_LABEL: Record<LibGroup, string> = { none: 'No groups', status: 'By status', folder: 'By folder' };

export function ViewBar({ view, sort, group, saved, onView, onSort, onGroup, onApply, onSave, onDelete }: { view: LibView; sort: LibSort; group: LibGroup; saved: SavedView[]; onView: (v: LibView) => void; onSort: (s: LibSort) => void; onGroup: (g: LibGroup) => void; onApply: (v: SavedView) => void; onSave: () => void; onDelete: (v: SavedView) => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', gap: 4 }} accessibilityRole="tablist">
        {LIB_VIEWS.map((v) => {
          const on = v === view;
          return (
            <Pressable
              key={v}
              onPress={() => onView(v)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              accessibilityLabel={VIEW_INFO[v].label}
              testID={`lib-view-${v}`}
              style={{ flex: 1, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', minHeight: 36, borderRadius: t.r.md, backgroundColor: on ? t.surface : t.surface2, borderWidth: on ? 1 : 0, borderColor: t.accent }}
            >
              <Icon name={VIEW_INFO[v].icon} size={16} color={on ? t.accent : t.textDim} />
              <Text style={{ color: on ? t.text : t.textDim, fontSize: font.small, fontWeight: on ? '700' : '500' }}>{VIEW_INFO[v].label}</Text>
            </Pressable>
          );
        })}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingVertical: 2 }}>
        {LIB_SORTS.map((s) => (
          <Chip key={s} label={SORT_LABEL[s]} selected={s === sort} onPress={() => onSort(s)} testID={`lib-sort-${s}`} />
        ))}
        {(view === 'list' || view === 'grid') &&
          LIB_GROUPS.map((g) => <Chip key={g} label={GROUP_LABEL[g]} selected={g === group} onPress={() => onGroup(g)} testID={`lib-group-${g}`} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingVertical: 2 }}>
        {saved.map((v, i) => (
          <Chip key={v.id} label={`★ ${v.name}`} onPress={() => onApply(v)} onLongPress={() => onDelete(v)} testID={`lib-view-chip-${i}`} />
        ))}
        <Chip label="+ Save this view" onPress={onSave} testID="lib-save-view" />
      </ScrollView>
    </View>
  );
}

export function SongTile({ s, width, onOpen, onMenu }: { s: repo.SongListItem; width: number; onOpen: () => void; onMenu: () => void }) {
  const t = useTheme();
  const p = songProgress({ title: s.title, ...s.progress });
  return (
    <Pressable onPress={onOpen} onLongPress={onMenu} accessibilityRole="button" accessibilityHint="Long-press for options" testID={`grid-${s.title || 'untitled'}`} style={[cardStyle(t, { accentEdge: songColor(s.id), padded: true }), { width, minHeight: 120, borderRadius: t.r.lg }]}>
      <Row style={{ alignItems: 'flex-start' }}>
        <Text style={[{ flex: 1, color: t.text }, displayText(t, 16)]} numberOfLines={2}>
          {s.pinned ? '📌 ' : ''}
          {s.title || 'Untitled'}
        </Text>
        <ProgressRing done={p.done} total={p.total} size={22} label={false} />
      </Row>
      <Text style={{ color: t.textDim, fontSize: font.small, marginTop: 4 }} numberOfLines={3}>
        {s.match ?? (s.preview || 'Empty')}
      </Text>
      <Text style={{ color: t.textFaint, fontSize: font.tiny, marginTop: 'auto', textTransform: 'uppercase', letterSpacing: 0.6 }}>{s.status}</Text>
    </Pressable>
  );
}

export function SongGrid({ songs, width, group, folders, onOpen, onMenu }: { songs: repo.SongListItem[]; width: number; group: LibGroup; folders: Folder[]; onOpen: (s: repo.SongListItem) => void; onMenu: (s: repo.SongListItem) => void }) {
  const t = useTheme();
  const cols = width >= 640 ? 3 : 2;
  const tileW = Math.floor((width - space.lg * 2 - space.sm * (cols - 1)) / cols);
  return (
    <>
      {groupSongs(songs, group, folders).map((g) => (
        <View key={g.key} style={{ marginBottom: space.md }}>
          {!!g.title && <Text style={[{ color: t.textDim, marginBottom: space.xs }, displayText(t, 16)]}>{g.title}</Text>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {g.items.map((s) => (
              <SongTile key={s.id} s={s} width={tileW} onOpen={() => onOpen(s)} onMenu={() => onMenu(s)} />
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

export function SongBoard({ songs, onOpen, onMenu, onStatus }: { songs: repo.SongListItem[]; onOpen: (s: repo.SongListItem) => void; onMenu: (s: repo.SongListItem) => void; onStatus: (s: repo.SongListItem) => void }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingRight: space.lg }}>
      {boardColumns(songs).map((c) => (
        <View key={c.status} testID={`board-col-${c.status}`} style={{ width: 250, backgroundColor: t.surface2, borderRadius: t.r.lg, padding: space.sm }}>
          <Text style={[{ color: t.text, marginBottom: space.sm }, displayText(t, 17)]}>
            {c.title} · {c.items.length}
          </Text>
          {c.items.map((s) => (
            <Pressable key={s.id} onPress={() => onOpen(s)} onLongPress={() => onMenu(s)} accessibilityRole="button" style={[cardStyle(t, { accentEdge: songColor(s.id), padded: true }), { borderRadius: t.r.md, marginBottom: space.xs }]}>
              <Text style={{ color: t.text, fontWeight: '600' }} numberOfLines={1}>
                {s.title || 'Untitled'}
              </Text>
              <Text style={{ color: t.textDim, fontSize: font.small }} numberOfLines={1}>
                {s.preview || 'Empty'}
              </Text>
              <Pressable
                onPress={() => onStatus(s)}
                accessibilityRole="button"
                accessibilityLabel={`Move ${s.title || 'Untitled'} to ${nextStatus(s.status)}`}
                testID={`board-status-${s.title || 'untitled'}`}
                hitSlop={6}
                style={{ alignSelf: 'flex-start', marginTop: space.xs, flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: t.border, borderRadius: t.r.pill, paddingHorizontal: 8, paddingVertical: 2 }}
              >
                <Text style={{ color: t.textDim, fontSize: font.tiny, textTransform: 'uppercase' }}>{s.status}</Text>
                <Icon name="arrow-forward" size={12} color={t.textDim} />
              </Pressable>
            </Pressable>
          ))}
          {!c.items.length && <Text style={{ color: t.textFaint, fontSize: font.small }}>Nothing here</Text>}
        </View>
      ))}
    </ScrollView>
  );
}

export function Shelves({ songs, folders, onOpen, onMenu }: { songs: repo.SongListItem[]; folders: Folder[]; onOpen: (s: repo.SongListItem) => void; onMenu: (s: repo.SongListItem) => void }) {
  const t = useTheme();
  return (
    <>
      {groupSongs(songs, 'folder', folders).map((g) => (
        <View key={g.key} testID={`shelf-${g.title}`} style={{ marginBottom: space.lg }}>
          <Text style={[{ color: t.text, marginBottom: space.xs }, displayText(t, 18)]}>
            {g.title} <Text style={{ color: t.textDim, fontSize: font.small }}>· {g.items.length}</Text>
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
            {g.items.map((s) => (
              <SongTile key={s.id} s={s} width={150} onOpen={() => onOpen(s)} onMenu={() => onMenu(s)} />
            ))}
          </ScrollView>
        </View>
      ))}
    </>
  );
}
