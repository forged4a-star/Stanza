/** Albums on a world's page: make one, put songs in, drag them into order, copy, fold, move, take out, delete with undo; and the More menu on the writing page. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const SCALE = Number(process.env.SHOT_SCALE || 1);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SCALE, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => (globalThis.STANZA_OLD_PAGE = false));
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (n) => shots && (await wait(700), await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (n, f) => {
    process.stdout.write(`• ${n} … `);
    await f();
    console.log('ok');
  };
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  const world = async () => {
    await page.goto(BASE + '/world/open-world');
    await id('launcher-name').waitFor({ timeout: 30000 });
    await id('songs-part').waitFor();
  };
  const song = async (title, words) => {
    await world();
    await id('quick-new').click();
    await id('page-input-0').waitFor();
    await page.keyboard.type(words);
    await id('page-done').click();
    await id('page-done').waitFor({ state: 'detached' });
    await id('page-title').click();
    await id('page-title-input').fill(title);
    await id('behind-close').click();
    await wait(700);
  };
  const names = async (n) => page.locator(`[data-testid^="album-${n}-song-"][data-testid$="-open"]`).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  const loose = async () => page.locator('[data-testid^="recent-"][data-testid$="-open"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  const until = async (f, want) => {
    for (let i = 0; i < 40; i++) {
      if (JSON.stringify(await f()) === JSON.stringify(want)) return;
      await wait(100);
    }
    assert.deepEqual(await f(), want);
  };

  try {
    await check('with no albums, songs are listed most recent first', async () => {
      for (const [t, w] of [['Any Questions', 'does anybody know'], ['Receipt', 'one loaf, one bulb'], ['Paper Boats', 'fold it twice'], ['Loose One', 'nobody keeps me']]) await song(t, w);
      await world();
      await until(loose, ['Loose One', 'Paper Boats', 'Receipt', 'Any Questions']);
      await shot('1-no-albums');
    });
    await check('nothing counts drafts or measures songs', async () => {
      for (const x of ['block-status', 'block-continue', 'status-draft']) assert.equal(await page.getByTestId(x).count(), 0);
      assert.equal(await page.getByLabel(/parts done/).count(), 0);
    });
    await check('a new album asks for its songs straight away', async () => {
      await id('quick-album').click();
      await id('dialog-input').fill('Night Shift');
      await page.getByRole('button', { name: 'Create', exact: true }).click();
      await id('album-songs').waitFor();
      for (const t of ['Any Questions', 'Receipt', 'Paper Boats']) await page.getByRole('checkbox', { name: new RegExp(t) }).click(), await wait(250);
      await shot('2-add-songs');
      await page.getByRole('button', { name: 'Close sheet' }).filter({ visible: true }).last().click();
      await until(() => names(0), ['Any Questions', 'Receipt', 'Paper Boats']);
      await until(loose, ['Loose One']);
    });
    await check('dragging a handle reorders it, and the order stays', async () => {
      await wait(500);
      const grip = await page.getByTestId('album-0-grip').nth(2).boundingBox();
      await page.mouse.move(grip.x + 14, grip.y + grip.height / 2);
      await page.mouse.down();
      await page.mouse.move(grip.x + 14, grip.y - 20, { steps: 6 });
      await shot('3-dragging');
      await page.mouse.move(grip.x + 14, grip.y - grip.height * 1.6, { steps: 6 });
      await page.mouse.up();
      await until(() => names(0), ['Paper Boats', 'Any Questions', 'Receipt']);
      await wait(700); // let it reach the disk
      await world();
      await until(() => names(0), ['Paper Boats', 'Any Questions', 'Receipt']);
    });
    await check('copy: the tracklist, the album, one song', async () => {
      await id('album-0-tracklist').click();
      await wait(300);
      assert.equal(await clip(), 'Night Shift\n\n1. Paper Boats\n2. Any Questions\n3. Receipt\n');
      await id('album-0-lyrics').click();
      await wait(500);
      const all = await clip();
      assert.ok(all.indexOf('1. Paper Boats') < all.indexOf('2. Any Questions') && all.indexOf('fold it twice') < all.indexOf('does anybody know'), all);
      await id('album-0-song-2-copy').click();
      await wait(400);
      assert.match(await clip(), /^Receipt[\s\S]*one loaf, one bulb/);
    });
    await check('a second album from a song’s menu; a song is in one album at a time', async () => {
      await id('album-0-song-2-menu').click();
      await wait(300);
      await shot('4-song-menu');
      await id('choice-album').click();
      await id('choice-new').click();
      await id('dialog-input').fill('Bread');
      await page.getByRole('button', { name: 'Create', exact: true }).click();
      await until(() => names(1), ['Receipt']);
      await until(() => names(0), ['Paper Boats', 'Any Questions']);
      await wait(3000);
      await shot('5-two-albums');
      await page.mouse.move(195, 500);
      await page.mouse.wheel(0, 60);
      await shot('5b-scrolled');
      await page.mouse.wheel(0, -400);
    });
    await check('folding stays; deleting an album keeps its songs and can be undone', async () => {
      await id('album-1-fold').click();
      await wait(300);
      await world();
      await until(() => names(1), []);
      await id('album-1-fold').click();
      await until(() => names(1), ['Receipt']);
      await id('album-1-menu').click();
      await wait(300);
      await shot('6-album-menu');
      await id('choice-delete').click();
      await until(async () => (await loose()).sort(), ['Loose One', 'Receipt']);
      await id('toast-action').click();
      await until(() => names(1), ['Receipt']);
    });
    await check('taking a song out leaves it in the world', async () => {
      await id('album-1-song-0-menu').click();
      await id('choice-out').click();
      await until(async () => (await loose()).sort(), ['Loose One', 'Receipt']);
    });
    await check('the world’s own menu', async () => {
      await id('world-menu').click();
      await wait(300);
      await shot('7-world-menu');
      await id('choice-paint').waitFor();
      await id('choice-edit').click();
      await page.goBack().catch(() => {});
    });
    await check('More on the writing page: main tools first, album and copy work', async () => {
      await world();
      await id('recent-0-open').click();
      await id('page-more').click();
      await wait(500);
      await shot('8-more');
      for (const x of ['music', 'piano', 'takes', 'words', 'coach', 'scraps', 'copy', 'export']) await id(`behind-${x}`).waitFor();
      await id('behind-rest').click();
      await wait(500);
      await shot('9-more-rest');
      await id('behind-album').click();
      await id('choice-new').waitFor();
      await page.getByRole('button', { name: 'Bread', exact: true }).click();
      await page.getByText('Now in Bread').waitFor();
      await wait(700);
      await world();
      await until(async () => (await names(1)).length, 1);
    });
    assert.deepEqual(errors, []);
    console.log('albums: all passed');
  } catch (e) {
    console.log('FAILED', e.message, errors);
    if (shots) await page.screenshot({ path: `${shots}/fail.png` });
    process.exitCode = 1;
  }
  await browser.close();
})();
