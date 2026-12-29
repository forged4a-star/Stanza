import { describe, expect, it } from 'vitest';
import { openTestDb } from '../test/nodeDb';
import * as s from './stories';
import { OPEN_WORLD } from './worlds';
import { importSummary, planImport } from '../core/stories/importText';

describe('importing a manuscript into a story', () => {
  it('updates matched sections, keeps a Before import version, and adds new ones at the end', async () => {
    const db = await openTestDb();
    const st = await s.createStory(db, { world: OPEN_WORLD, title: 'Key events' });
    const k = await s.addNode(db, st.id, { kind: 'section', title: 'Kitchen' });
    const d = await s.addNode(db, st.id, { kind: 'section', title: 'The Death' });
    await s.updateNode(db, k.id, { prose: 'old kitchen' });
    await s.updateNode(db, d.id, { prose: 'stays the same', mode: 'outline' });

    const tree = await s.loadTree(db, st.id);
    const targets = s.flatten(tree).filter((f) => f.node.kind === 'section').map((f) => f.node);
    const plan = planImport('Kitchen\nnew kitchen words\n\nThe Death\nstays the same\n\n# Aftermath\nafter text', targets);
    expect(importSummary(plan)).toBe('Update 1 section, add 1');

    const done = await s.applyImport(db, st.id, plan);
    expect(done).toEqual({ updated: 1, added: 1 });

    const after = s.flatten(await s.loadTree(db, st.id)).map((f) => f.node);
    expect(after.map((n) => [n.title, n.prose, n.words])).toEqual([
      ['Kitchen', 'new kitchen words', 3],
      ['The Death', 'stays the same', 3],
      ['Aftermath', 'after text', 2],
    ]);
    // the untouched section keeps its own mode; an updated one shows its prose
    expect(after[0].mode).toBe('prose');
    expect(after[1].mode).toBe('outline');
    const versions = await s.listVersions(db, k.id);
    expect(versions.map((v) => [v.label, v.prose])).toEqual([['Before import', 'old kitchen']]);
    expect(await s.listVersions(db, d.id)).toEqual([]);
  });
});
