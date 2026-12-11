/** Calm, modular screens: essentials by default, the rest under More, every screen customisable; flat colour. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 400, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x);
  let n = 0;
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const shown = async (x) => (await id(x).count()) > 0 && (await id(x).first().isVisible());
  const close = async () => {
    await page.getByRole('button', { name: 'Close sheet' }).filter({ visible: true }).last().click();
    await page.waitForTimeout(400);
  };

  try {
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });

    await check('the song screen starts calm: two tools, four tabs, the rest under More', async () => {
      assert.ok(await shown('open-words'));
      assert.ok(await shown('open-sound'));
      for (const x of ['toggle-draft', 'toggle-sheet', 'open-cards', 'open-import', 'open-shape']) assert.ok(!(await shown(x)), `${x} is tucked away`);
      assert.ok(await shown('open-chords'));
      assert.ok(await shown('open-song-sheet'));
      await shot('song-calm');
    });

    await check('More holds the hidden tools and tabs, and they work from there', async () => {
      await id('more-song').click();
      await id('more-sheet').waitFor();
      await page.waitForTimeout(400);
      for (const x of ['toggle-draft', 'toggle-sheet', 'open-cards', 'open-import', 'open-shape']) assert.ok(await shown(x), `${x} in More`);
      await shot('song-more');
      await id('open-shape').click();
      await page.waitForTimeout(500);
      assert.ok(!(await shown('more-sheet')), 'More closes');
      assert.equal(await id('open-shape').getAttribute('aria-selected'), 'true', 'Shape opens and shows in the bar while open');
      await id('tab-write').click();
      await page.waitForTimeout(400);
      assert.ok(!(await shown('open-shape')), 'and leaves the bar again');
    });

    await check('customise this screen: turn a tool on and move it first; it stays after a reload', async () => {
      await id('more-song').click();
      await id('customize-screen').click();
      await id('mod-song.tools-import').waitFor();
      assert.equal(await id('mod-song.tools-import').getAttribute('aria-checked'), 'false');
      await id('mod-song.tools-import').click();
      assert.equal(await id('mod-song.tools-import').getAttribute('aria-checked'), 'true');
      for (let k = 0; k < 5; k++) await page.getByRole('button', { name: 'Move Import earlier' }).click();
      // a fixed module can't be turned off
      assert.equal(await id('mod-song.tabs-write').getAttribute('aria-disabled'), 'true');
      await shot('customise');
      await close();
      assert.ok(await shown('open-import'));
      await page.reload();
      await id('lyric-page').waitFor({ timeout: 30000 });
      await page.waitForTimeout(500);
      const order = await id('write-tools').locator('[data-testid^="open-"],[data-testid^="toggle-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
      assert.equal(order[0], 'open-import', order.join(','));
    });

    await check('Music keeps three tabs and a More with the rest', async () => {
      await id('open-chords').click();
      await id('chords-sheet').waitFor();
      await page.waitForTimeout(450);
      const tabs = await id('chords-tabs').getByRole('tab').allInnerTexts();
      assert.deepEqual(tabs.map((x) => x.trim()), ['Play', 'Ideas', 'Shapes', 'More']);
      await page.getByRole('tab', { name: 'More', exact: true }).click();
      await id('dialog').getByRole('button', { name: 'Practice', exact: true }).click();
      await page.waitForTimeout(300);
      assert.equal(await page.getByRole('tab', { name: 'Practice', exact: true }).getAttribute('aria-selected'), 'true');
      await id('tab-write').click();
    });

    await check('Songs list is calm: search, status, New song; folders, views and Trash under More', async () => {
      await page.goto(BASE + '/library');
      await id('new-song').waitFor({ timeout: 30000 });
      assert.ok(await shown('library-search'));
      assert.ok(await shown('library-status'));
      for (const x of ['library-folders', 'library-views', 'toggle-trash', 'import', 'open-inbox-screen']) assert.ok(!(await shown(x)), `${x} tucked away`);
      assert.ok(!(await shown('nav-sets')), 'Sets is off the main bar by default');
      await shot('library-calm');
      await id('more-library').click();
      await id('more-sheet').waitFor();
      await page.waitForTimeout(400);
      for (const x of ['library-folders', 'library-views', 'toggle-trash', 'import', 'open-setlists']) assert.ok(await shown(x), `${x} in More`);
      await shot('library-more');
      await id('open-setlists').click();
      await page.waitForURL(/setlists/);
    });

    await check('Settings → Interface: show everything, then calm again', async () => {
      await page.goto(BASE + '/settings');
      await id('open-interface').click();
      await id('interface-page').waitFor();
      await id('all-all').click();
      await page.goto(BASE + '/library');
      await id('new-song').waitFor({ timeout: 30000 });
      for (const x of ['library-folders', 'library-views', 'toggle-trash', 'nav-sets']) assert.ok(await shown(x), `${x} shown`);
      await page.goto(BASE + '/interface');
      await id('calm-all').click();
      await page.goto(BASE + '/library');
      await id('new-song').waitFor({ timeout: 30000 });
      assert.ok(!(await shown('library-folders')));
    });

    await check('flat buttons by default, gradient on request; quiet looks to choose from', async () => {
      await page.goto(BASE + '/library');
      await id('new-song').waitFor({ timeout: 30000 });
      const img = () => id('new-song').evaluate((el) => getComputedStyle(el).backgroundImage);
      const flat = await img();
      const cols = flat.match(/rgb\([^)]+\)/g) || [];
      assert.ok(cols.length === 0 || new Set(cols).size === 1, `one colour: ${flat}`);
      assert.equal(await id('new-song').evaluate((el) => getComputedStyle(el).boxShadow), 'none');
      await page.goto(BASE + '/appearance');
      await id('look-gallery-quiet').waitFor({ timeout: 30000 });
      assert.ok((await id('look-gallery-quiet').getByRole('button').count()) >= 16);
      await shot('looks');
      await id('fill-style').getByRole('tab', { name: 'Gradient buttons' }).click();
      await page.waitForTimeout(800); // look tweaks are saved a moment after the last change
      await page.goto(BASE + '/library');
      await id('new-song').waitFor({ timeout: 30000 });
      const grad = await img();
      assert.ok(new Set(grad.match(/rgb\([^)]+\)/g) || []).size >= 2, `two colours: ${grad}`);
    });

    assert.deepEqual(errors.filter((e) => !/favicon|DevTools|Download the React/i.test(e)), []);
    console.log('PASS calm');
  } catch (e) {
    console.error('\nFAIL', e.message);
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
