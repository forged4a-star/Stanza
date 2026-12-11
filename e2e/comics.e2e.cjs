/** Comics/Manga: start a comic in a world, panels and lines with a character, art on a panel and a page, pages, split, undo, manga order, export, reload. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
// an 8x8 red PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC', 'base64');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (t) => page.getByTestId(t);
  let n = 0;
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const has = async (tid) => (await id(tid).count()) > 0;
  const pickOption = async (label) => {
    await id('dialog').waitFor({ timeout: 5000 });
    await id('dialog').getByText(label, { exact: true }).click();
    await page.waitForTimeout(250);
  };
  const type = async (tid, text) => {
    await id(tid).fill(text);
    await id(tid).blur();
    await page.waitForTimeout(400);
  };
  const attach = async (button) => {
    const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), id(button).click()]);
    await fc.setFiles({ name: 'ibis-export.png', mimeType: 'image/png', buffer: PNG });
  };
  let worldId = '';
  let comicUrl = '';

  try {
    await check('a world with a character, and its Comics workspace is open', async () => {
      await page.goto(BASE);
      await id('worlds-page').waitFor({ timeout: 30000 });
      await id('new-world').click();
      await id('world-name').fill('This is Soap');
      await id('world-create').click();
      await id('launcher-page').waitFor({ timeout: 10000 });
      worldId = page.url().split('/world/')[1].split(/[/?#]/)[0];
      await page.goto(`${BASE}/world/${worldId}/cast`);
      await id('add-entity').click();
      await id('entity-name').fill('Soap');
      await id('entity-save').click();
      await page.waitForTimeout(400);
      await page.goto(`${BASE}/world/${worldId}`);
      await id('space-comics').click();
      await id('comics-page').waitFor({ timeout: 10000 });
    });

    await check('a new comic opens on page 1 with panel 1', async () => {
      await id('new-comic').click();
      await id('dialog-input').fill('This is Soap #1');
      await id('dialog-ok').click();
      await id('comic-page').waitFor({ timeout: 10000 });
      await id('panel-1').waitFor({ timeout: 10000 });
      comicUrl = page.url();
      assert.equal(await id('comic-title').innerText(), 'This is Soap #1');
      assert.equal(await id('page-title').innerText(), 'Page 1');
    });

    await check('a panel takes what is drawn, a shot, and lines: dialogue for Soap, a caption, SFX', async () => {
      await type('panel-desc-1', 'A laundromat at night. Soap alone with the machines.');
      await id('panel-shot-1-Wide').click();
      await page.waitForTimeout(300);
      assert.equal(await id('panel-shot-1-Wide').getAttribute('aria-selected'), 'true');
      await id('add-caption-1').click();
      await id('line-text-1-1').waitFor();
      await type('line-text-1-1', 'Tuesday. Again.');
      await id('add-dialogue-1').click();
      await id('line-text-1-2').waitFor();
      assert.match(await id('line-who-1-2').innerText(), /Soap/, 'dialogue goes to the world’s character');
      await type('line-text-1-2', 'Not again.');
      await id('add-sfx-1').click();
      await type('line-text-1-3', 'THUNK');
      await page.getByText(/Panel 1 · 5 words/).waitFor({ timeout: 5000 });
    });

    await check('art attaches to a panel and to the whole page, and opens full screen', async () => {
      await attach('panel-attach-1');
      await id('panel-art-1').waitFor({ timeout: 10000 });
      await attach('page-attach');
      await id('page-art').waitFor({ timeout: 10000 });
      await page.waitForFunction(() => [...document.querySelectorAll('img')].some((i) => i.complete && i.naturalWidth === 8), null, { timeout: 10000 });
      await id('panel-art-1').click();
      await id('art-viewer').waitFor({ timeout: 5000 });
      await shot('art-viewer');
      await id('art-close').click();
      await page.waitForTimeout(300);
    });

    await check('panels: add, duplicate, move, split onto a new page', async () => {
      await id('add-panel').click();
      await id('panel-2').waitFor();
      await type('panel-desc-2', 'Close on the dryer door.');
      await id('panel-menu-1').click();
      await pickOption('Duplicate panel');
      await id('panel-3').waitFor();
      assert.match(await id('panel-desc-2').inputValue(), /laundromat/);
      await id('panel-menu-2').click();
      await pickOption('Move down');
      assert.match(await id('panel-desc-2').inputValue(), /dryer/);
      await id('panel-menu-3').click();
      await pickOption('Start a new page here');
      await id('page-chip-2').waitFor({ timeout: 5000 });
      assert.equal(await id('page-title').innerText(), 'Page 2');
      assert.match(await id('panel-desc-1').inputValue(), /laundromat/);
      await shot('page-2');
    });

    await check('deleting a panel and a page can be undone', async () => {
      await id('panel-menu-1').click();
      await pickOption('Delete panel');
      assert.ok(!(await has('panel-1')));
      await page.getByText('Undo', { exact: true }).click();
      await id('panel-1').waitFor({ timeout: 5000 });
      await id('page-menu').click();
      await pickOption('Delete page');
      assert.ok(!(await has('page-chip-2')));
      await page.getByText('Undo', { exact: true }).click();
      await id('page-chip-2').waitFor({ timeout: 5000 });
    });

    await check('manga turns the page strip right to left', async () => {
      await id('comic-menu').click();
      await pickOption('Read right to left (manga)');
      await page.getByText(/Manga, right to left/).waitFor({ timeout: 5000 });
      const x1 = (await id('page-chip-1').boundingBox()).x;
      const x2 = (await id('page-chip-2').boundingBox()).x;
      assert.ok(x2 < x1, 'page 2 sits left of page 1');
    });

    await check('the script exports with numbered lettering and the lettering list by character', async () => {
      await id('comic-export').click();
      const [dl] = await Promise.all([page.waitForEvent('download'), pickOption('Script (text)')]);
      const text = require('node:fs').readFileSync(await dl.path(), 'utf8');
      assert.match(text, /^THIS IS SOAP #1\n2 pages · 3 panels\nManga: read right to left/);
      assert.match(text, /PAGE 1 \(2 panels\)\n\nPanel 1\nWide\.\nA laundromat at night\. Soap alone with the machines\.\n1\. CAPTION: Tuesday\. Again\.\n2\. SOAP: Not again\.\n3\. SFX: THUNK/);
      await id('comic-export').click();
      const [dl2] = await Promise.all([page.waitForEvent('download'), pickOption('Lettering list by character')]);
      const letters = require('node:fs').readFileSync(await dl2.path(), 'utf8');
      assert.match(letters, /SOAP\n {2}1\.1 {2}Not again\./);
    });

    await check('everything is still there after a reload, and the comic shows in its world', async () => {
      await page.goto(comicUrl);
      await id('panel-1').waitFor({ timeout: 30000 });
      assert.match(await id('panel-desc-1').inputValue(), /laundromat/);
      assert.equal(await id('line-text-1-2').inputValue(), 'Not again.');
      await id('panel-art-1').waitFor({ timeout: 10000 });
      await page.goto(`${BASE}/world/${worldId}/comics`);
      await id('comic-This is Soap #1').waitFor({ timeout: 10000 });
      assert.match(await id('comic-This is Soap #1').innerText(), /2 pages · 3 panels · Manga/);
      await page.goto(BASE);
      await id(`world-card-${worldId}`).waitFor({ timeout: 30000 });
      assert.match(await id(`world-card-${worldId}`).innerText(), /1 comic/);
    });

    assert.deepEqual(errors, []);
    console.log('comics: all checks passed');
  } catch (e) {
    console.error('\nFAILED:', e.message);
    await page.screenshot({ path: 'comics-failure.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
