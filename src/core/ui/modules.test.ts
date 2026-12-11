import { describe, expect, it } from 'vitest';
import { SLOTS, defaultSlot, everythingSlot, moveModule, normalizeModules, shownIn, hiddenIn, toggleModule, type SlotId } from './modules';

describe('screen modules', () => {
  it('every slot has unique module ids and at least one shown by default', () => {
    for (const id of Object.keys(SLOTS) as SlotId[]) {
      const ids = SLOTS[id].modules.map((m) => m.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(shownIn(defaultSlot(id), id).length).toBeGreaterThan(0);
    }
  });

  it('the calm default shows only a few tools on the song screen', () => {
    const shown = shownIn(defaultSlot('song.tools'), 'song.tools');
    expect(shown.length).toBeLessThanOrEqual(3);
    expect(hiddenIn(defaultSlot('song.tools'), 'song.tools').length).toBeGreaterThan(0);
  });

  it('show everything shows every module', () => {
    expect(hiddenIn(everythingSlot('song.tools'), 'song.tools')).toEqual([]);
  });

  it('cleans saved layouts: drops unknown and duplicate ids, appends new modules hidden', () => {
    const saved = { 'song.tools': [{ id: 'import', hidden: false }, { id: 'nope', hidden: false }, { id: 'import', hidden: true }] };
    const out = normalizeModules(saved);
    const l = out['song.tools'];
    expect(l[0]).toEqual({ id: 'import', hidden: false });
    expect(l.filter((m) => m.id === 'import').length).toBe(1);
    expect(l.some((m) => m.id === 'nope')).toBe(false);
    expect(l.length).toBe(SLOTS['song.tools'].modules.length);
    expect(l.slice(1).every((m) => m.hidden)).toBe(true);
    // slots never saved get the calm default
    expect(out['library.controls']).toEqual(defaultSlot('library.controls'));
  });

  it('garbage input gives the defaults', () => {
    const out = normalizeModules('x');
    expect(out['song.tabs']).toEqual(defaultSlot('song.tabs'));
  });

  it('a fixed module can never be hidden', () => {
    const l = defaultSlot('song.tabs');
    expect(toggleModule(l, 'song.tabs', 'write')).toEqual(l);
    const saved = normalizeModules({ 'song.tabs': [{ id: 'write', hidden: true }] });
    expect(saved['song.tabs'].find((m) => m.id === 'write')!.hidden).toBe(false);
  });

  it('toggles and moves', () => {
    let l = defaultSlot('song.tools');
    const hidden = hiddenIn(l, 'song.tools')[0];
    l = toggleModule(l, 'song.tools', hidden);
    expect(shownIn(l, 'song.tools')).toContain(hidden);
    const first = l[0].id;
    const second = l[1].id;
    l = moveModule(l, second, -1);
    expect(l[0].id).toBe(second);
    expect(l[1].id).toBe(first);
    expect(moveModule(l, l[0].id, -1)).toEqual(l);
  });
});
