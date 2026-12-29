/** The song list: sorting, grid, board and shelves, saved views, and opening it from a world's status counts. */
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
  const home = async () => {
    await page.goto(BASE + '/world/open-world');
    await id('home').waitFor({ timeout: 30000 });
  };
  const newSong = async (title, line) => {
    await id('quick-new').click();
    await id('lyric-page').waitFor({ timeout: 15000 });
    await id('song-title').fill(title);
    await openEditor(page, 'line-0-0-text', 'section-0-input');
    await id('section-0-input').pressSequentially(line, { delay: 2 });
    await settle();
    await id('save-saved').waitFor({ timeout: 10000 });
    await home();
  };

  try {
    await check('new songs from the world page; the last one is first in the list', async () => {
      await home();
      await newSong('Zebra Song', 'stripes in the moonlight');
      await newSong('apple song', 'falling from the tree');
      await newSong('Home Song', 'the porch light is on');
      await page.getByTestId('recent-0').filter({ hasText: 'Home Song' }).waitFor();
      await id('recent-0-open').click();
      await id('lyric-page').waitFor();
      assert.equal(await id('song-title').inputValue(), 'Home Song');
    });

    await check('sort by title is A to Z', async () => {
      // view and sort are off in the calm Songs list: turn them on first
      await showModules(page, BASE, [['library.controls', 'views']]);
      await page.goto(BASE + '/library');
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
      await home();
      await page.goto(BASE + '/library');
      await id('board-col-idea').waitFor();
    });

    await check('the song list filters by status', async () => {
      await home();
      await id('world-menu').click();
      await id('choice-all').click();
      await id('library-search').waitFor();
      await page.getByTestId('library-status').getByText('Draft', { exact: true }).click();
      await id('lib-view-list').click();
      await page.waitForTimeout(400);
      const titles = await page.locator('[data-testid^="song-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).filter((x) => !/song-(sheet|title)/.test(x)));
      assert.deepEqual(titles, ['song-apple song']);
    });

    const real = errors.filter((e) => !/favicon|DevTools|Download the React|deprecated/i.test(e));
    if (real.length) console.log('\nBrowser errors:\n' + real.join('\n'));
    await browser.close();
    console.log('\nLibrary e2e: all checks passed');
  } catch (e) {
    console.log('FAILED');
    if (errors.length) console.log('Browser errors:\n' + errors.join('\n'));
    if (shots) await page.screenshot({ path: `${shots}/failure.png` }).catch(() => {});
    console.error(e);
    await browser.close();
    process.exit(1);
  }
})();
