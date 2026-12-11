/** The redesign: Home built from blocks, the bottom bar, Library 2.0 views, and the start-screen setting. */
const { chromium } = require('playwright');
const { showModules, navId, openEditor } = require('./nav.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 400, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = navId(page);
  let n = 0;
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const settle = async () => {
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.waitForTimeout(400);
  };
  const shown = async (testId) => (await page.getByTestId(testId).count()) > 0 && (await page.getByTestId(testId).first().isVisible());
  const blockOrder = () => page.locator('[data-testid^="block-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).filter((x) => /^block-[a-z]+$/.test(x)));
  const newSong = async (title, line) => {
    await id('quick-new').click();
    await id('lyric-page').waitFor({ timeout: 15000 });
    await id('song-title').fill(title);
    await openEditor(page, 'line-0-0-text', 'section-0-input');
    await id('section-0-input').pressSequentially(line, { delay: 2 });
    await settle();
    await id('save-saved').waitFor({ timeout: 10000 });
    await id('open-home').click();
    await id('home').waitFor({ timeout: 15000 });
  };

  try {
    await check('the app opens on Home with the calm blocks', async () => {
      await page.goto(BASE + '/home');
      await id('home').waitFor({ timeout: 30000 });
      const order = await blockOrder();
      assert.deepEqual(order.slice(0, 3), ['block-continue', 'block-quick', 'block-recent']);
      assert.ok(await shown('nav-home'));
      assert.ok(!(await shown('block-idea')), 'calm Home has no idea of the day');
      await shot('home-empty');
    });

    await check('new songs from Home; Continue reopens the last one', async () => {
      await newSong('Zebra Song', 'stripes in the moonlight');
      await newSong('apple song', 'falling from the tree');
      await newSong('Home Song', 'the porch light is on');
      await page.waitForFunction(() => /Home Song/.test(document.querySelector('[data-testid="block-continue"]')?.innerText ?? ''), null, { timeout: 8000 }).catch(() => {});
      assert.match(await id('block-continue').innerText(), /Home Song/);
      assert.match(await id('block-continue').innerText(), /porch light/);
      await id('continue-open').click();
      await id('lyric-page').waitFor();
      assert.equal(await id('song-title').inputValue(), 'Home Song');
      await id('open-home').click();
      await id('home').waitFor();
      assert.ok(await shown('recent-0'));
      await shot('home-songs');
    });

    await check('edit Home: hide a block, move one up; it stays that way after a reload', async () => {
      await id('home-edit').click();
      await id('home-preset-writer').click();
      await page.waitForTimeout(300);
      await id('block-hide-idea').click();
      await id('block-up-stats').click();
      await id('home-done').click();
      await page.waitForTimeout(500);
      assert.ok(!(await shown('block-idea')));
      const before = await blockOrder();
      await page.goto(BASE + '/home');
      await id('home').waitFor({ timeout: 30000 });
      await page.waitForTimeout(500);
      assert.deepEqual(await blockOrder(), before);
      assert.ok(!(await shown('block-idea')));
    });

    await check('a layout preset changes the blocks', async () => {
      await id('home-edit').click();
      await id('home-preset-performer').click();
      await id('home-done').click();
      await page.waitForTimeout(300);
      const order = await blockOrder();
      assert.deepEqual(order.slice(0, 2), ['block-continue', 'block-sets']);
      await shot('home-performer');
    });

    await check('the bottom bar goes to Songs; sort by title is A to Z', async () => {
      // view and sort are off in the calm Songs list: turn them on first
      await showModules(page, BASE, [['library.controls', 'views']]);
      await page.goto(BASE + '/home');
      await id('home').waitFor({ timeout: 30000 });
      await id('nav-songs').click();
      await id('library-search').waitFor();
      await id('lib-sort-title').click();
      await page.waitForTimeout(300);
      const titles = await page.locator('[data-testid^="song-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).filter((x) => !/song-(sheet|title)/.test(x)));
      assert.deepEqual(titles.slice(0, 3), ['song-apple song', 'song-Home Song', 'song-Zebra Song']);
    });

    await check('grid, board (tap a status to move it) and shelves', async () => {
      await id('lib-view-grid').click();
      await id('grid-Zebra Song').waitFor();
      await id('lib-view-board').click();
      await id('board-col-idea').waitFor();
      assert.match(await id('board-col-idea').innerText(), /apple song/);
      await id('board-status-apple song').click();
      await page.waitForTimeout(500);
      assert.match(await id('board-col-draft').innerText(), /apple song/);
      assert.doesNotMatch(await id('board-col-idea').innerText(), /apple song/);
      await shot('board');
      await id('lib-view-shelves').click();
      await id('shelf-No folder').waitFor();
    });

    await check('save a view and bring it back', async () => {
      await id('lib-view-board').click();
      await id('lib-save-view').click();
      await id('dialog-input').fill('My board');
      await id('dialog-ok').click();
      await id('lib-view-chip-0').waitFor();
      await id('lib-view-list').click();
      await id('lib-view-chip-0').click();
      await page.waitForTimeout(300);
      assert.equal(await id('lib-view-board').getAttribute('aria-selected'), 'true');
      // the library remembers its view
      await id('nav-home').click();
      await id('home').waitFor();
      await id('nav-songs').click();
      await id('board-col-idea').waitFor();
    });

    await check('Home status block opens Songs filtered to that status', async () => {
      await id('nav-home').click();
      await id('home').waitFor();
      await id('home-edit').click();
      await id('home-preset-writer').click();
      await id('home-done').click();
      await id('status-draft').click();
      await id('library-search').waitFor();
      await id('lib-view-list').click();
      await page.waitForTimeout(400);
      const titles = await page.locator('[data-testid^="song-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).filter((x) => !/song-(sheet|title)/.test(x)));
      assert.deepEqual(titles, ['song-apple song']);
    });

    await check('Layout settings: start on the last song', async () => {
      await page.goto(BASE + '/appearance');
      await id('start-write').click();
      await page.waitForTimeout(500);
      // the app opens on the world chooser; Songs then starts where the setting says
      await page.goto(BASE);
      await id('world-card-open-world').click({ timeout: 30000 });
      await id('space-songs').click();
      await id('lyric-page').waitFor({ timeout: 30000 });
      assert.equal(await id('song-title').inputValue(), 'Home Song');
      await page.goto(BASE + '/appearance');
      await id('start-home').click();
      await page.waitForTimeout(500);
      await page.goto(BASE);
      await id('world-card-open-world').click({ timeout: 30000 });
      await id('space-songs').click();
      await id('home').waitFor({ timeout: 30000 });
    });

    const real = errors.filter((e) => !/favicon|DevTools|Download the React|deprecated/i.test(e));
    if (real.length) console.log('\nBrowser errors:\n' + real.join('\n'));
    await browser.close();
    console.log('\nHome e2e: all checks passed');
  } catch (e) {
    console.log('FAILED');
    if (errors.length) console.log('Browser errors:\n' + errors.join('\n'));
    if (shots) await page.screenshot({ path: `${shots}/failure.png` }).catch(() => {});
    console.error(e);
    await browser.close();
    process.exit(1);
  }
})();
