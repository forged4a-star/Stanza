/** The links of one thing: tap one to open it, remove one, or link something else in the same world. */
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { getDb } from '../../db/client';
import { link, unlink, type LinkType, type Ref } from '../../db/stories';
import { choose, toast } from '../../ui/Dialogs';
import { Button, IconButton, ListItem } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { linkTargets, linkViews, TYPE_NAME, type LinkView } from './links';

export function LinksBlock({ worldId, of, types, title = 'Linked', hint, testID = 'links' }: { worldId: string; of: Ref; types: LinkType[]; title?: string; hint?: string; testID?: string }) {
  const t = useTheme();
  const [items, setItems] = useState<LinkView[]>([]);
  const load = useCallback(async () => setItems(await linkViews(await getDb(), of)), [of.type, of.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    const type = types.length === 1 ? types[0] : ((await choose('Link to', types.map((x) => ({ label: TYPE_NAME[x], value: x })))) as LinkType | null);
    if (!type) return;
    const db = await getDb();
    const have = new Set(items.map((i) => `${i.ref.type}:${i.ref.id}`));
    const options = (await linkTargets(db, worldId, type)).filter((o) => !have.has(`${type}:${o.id}`) && !(type === of.type && o.id === of.id));
    if (!options.length) {
      toast(`No ${TYPE_NAME[type].toLowerCase()}s in this world to link yet.`);
      return;
    }
    const pick = await choose(`Link a ${TYPE_NAME[type].toLowerCase()}`, options.map((o) => ({ label: o.label, value: o.id })));
    if (!pick) return;
    await link(db, worldId, of, { type, id: pick });
    await load();
  };

  return (
    <View testID={testID}>
      <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700', marginBottom: 2 }}>{title}</Text>
      {!!hint && items.length === 0 && <Text style={{ color: t.textFaint, fontSize: font.small }}>{hint}</Text>}
      {items.map((i) => (
        <ListItem
          key={`${i.ref.type}:${i.ref.id}`}
          icon={i.icon}
          title={i.label}
          subtitle={i.note}
          onPress={() => router.push(i.route as never)}
          testID={`link-${i.label}`}
          right={
            <IconButton
              icon="close"
              label={`Unlink ${i.label}`}
              onPress={async () => {
                const db = await getDb();
                await unlink(db, of, i.ref);
                await load();
                toast(`Unlinked ${i.label}`, { label: 'Undo', run: () => void link(db, worldId, of, i.ref).then(load) });
              }}
              testID={`unlink-${i.label}`}
            />
          }
        />
      ))}
      <Button compact icon="link-outline" title="Link…" onPress={() => void add()} testID={`${testID}-add`} style={{ alignSelf: 'flex-start', marginTop: space.xs }} />
    </View>
  );
}
