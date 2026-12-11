/** Interface presets: the style gallery, Poster + Tabs (posters, world tabs), it survives a reload, and Legacy comes back. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 400, height: 860 } })).newPage();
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
  const bg = () => page.evaluate(() => document.body.style.backgroundColor);
  const has = async (tid) => (await id(tid).count()) > 0;
  const style = async () => {
    await page.goto(BASE + '/style');
    await id('style-page').waitFor({ timeout: 30000 });
  };

  try {
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });
    await id('song-title').fill('Loose One');
    await page.waitForTimeout(900);

    let legacyBg = '';
    await check('this build starts on Legacy, with its light/dark setting and no note', async () => {
      await page.goto(BASE + '/settings');
      await id('open-style').waitFor({ timeout: 30000 });
      assert.match(await id('open-style').innerText(), /Legacy/);
      assert.ok(await has('theme-picker'));
      await page.goto(BASE);
      await id('worlds-page').waitFor({ timeout: 30000 });
      assert.ok(!(await has('preset-note')));
      legacyBg = await bg();
    });

    await check('the gallery lists every style, Legacy marked in use', async () => {
      await style();
      assert.equal(await id('preset-legacy').getAttribute('aria-selected'), 'true');
      assert.equal(await id('preset-poster-tabs').getAttribute('aria-selected'), 'false');
      await shot('gallery');
    });

    await check('choosing Poster + Tabs applies it at once', async () => {
      await id('preset-poster-tabs').click();
      await page.waitForFunction(() => document.body.style.backgroundColor === 'rgb(17, 18, 20)', null, { timeout: 5000 });
      assert.equal(await id('preset-poster-tabs').getAttribute('aria-selected'), 'true');
    });

    let soapId = '';
    await check('worlds show as posters, with names and counts', async () => {
      await page.goto(BASE);
      await id('worlds-page').waitFor({ timeout: 30000 });
      assert.ok(!(await has('preset-note')), 'choosing a style counts as seeing the note');
      assert.match(await id('world-card-open-world').innerText(), /Open World[\s\S]*1 SONG/i);
      await shot('posters');
      await id('new-world').click();
      await id('world-name').fill('This is Soap');
      await id('world-create').click();
      await id('launcher-page').waitFor({ timeout: 10000 });
      soapId = page.url().split('/world/')[1].split(/[/?#]/)[0];
    });

    await check('a world home has tabs: Songs, Story and Comics (next update), Cast', async () => {
      await id('world-tabs').waitFor({ timeout: 10000 });
      assert.equal(await id('launcher-name').innerText(), 'This is Soap');
      assert.match(await id('space-story').getAttribute('aria-label'), /coming in the next update/);
      await id('space-comics').click();
      await page.getByText(/arrives in the next update/).waitFor({ timeout: 5000 });
      await id('wtab-cast').click();
      await id('world-cast').click();
      await id('cast-page').waitFor({ timeout: 10000 });
      await id('add-entity').click();
      await id('entity-name').fill('Soap');
      await id('entity-save').click();
      await page.waitForTimeout(500);
      await page.goto(`${BASE}/world/${soapId}`);
      await id('wtab-cast').click();
      await id('wcast-Soap').waitFor({ timeout: 10000 });
      await shot('cast-tab');
    });

    await check('the Songs tab opens the Songs workspace, and its songs list on the tab', async () => {
      await id('wtab-songs').click();
      await id('space-songs').click();
      await id('home').waitFor({ timeout: 15000 });
      await page.goto(BASE + '/library');
      await id('new-song').click();
      await id('song-title').waitFor({ timeout: 15000 });
      await id('song-title').fill('Soap Song');
      await page.waitForTimeout(900);
      await page.goto(`${BASE}/world/${soapId}`);
      await id('wsong-Soap Song').waitFor({ timeout: 10000 });
      assert.ok(!(await has('wsong-Loose One')));
      await shot('songs-tab');
    });

    await check('the style survives a reload; Settings hides light/dark; Look & feel keeps accent and fonts', async () => {
      await page.reload();
      await id('world-tabs').waitFor({ timeout: 30000 });
      assert.equal(await bg(), 'rgb(17, 18, 20)');
      await page.goto(BASE + '/settings');
      await id('open-style').waitFor({ timeout: 30000 });
      assert.ok(!(await has('theme-picker')));
      await id('open-appearance').click();
      await id('appearance-preset').waitFor({ timeout: 10000 });
      assert.ok(!(await has('look-gallery')));
      assert.ok(await has('accent-look'));
    });

    await check('every style draws the chooser and a world home with all their controls', async () => {
      await style();
      const ids = await page.$$eval('[data-testid^="preset-"]', (els) => els.map((e) => e.getAttribute('data-testid').slice(7)));
      assert.equal(ids.length, 16, `found ${ids.join(', ')}`);
      for (const p of ids) {
        await style();
        await id(`preset-${p}`).click();
        await page.waitForFunction((x) => document.querySelector(`[data-testid="preset-${x}"]`)?.getAttribute('aria-selected') === 'true', p, { timeout: 5000 });
        await page.goto(BASE);
        await id('worlds-page').waitFor({ timeout: 30000 });
        for (const tid of ['world-card-open-world', `world-card-${soapId}`, 'new-world', 'skip-chooser', 'worlds-settings']) assert.ok(await has(tid), `${p}: ${tid} on the chooser`);
        if (shots) await page.screenshot({ path: `${shots}/style-${p}-worlds.png` });
        await id(`world-card-${soapId}`).click();
        await id('launcher-page').waitFor({ timeout: 10000 });
        await id('launcher-name').waitFor({ timeout: 10000 });
        for (const tid of ['space-songs', 'space-story', 'space-comics', 'world-edit', 'switch-world']) assert.ok(await has(tid), `${p}: ${tid} on the world home`);
        if (await has('wtab-cast')) await id('wtab-cast').click();
        assert.ok(await has('world-cast'), `${p}: characters & places`);
        if (shots) await page.screenshot({ path: `${shots}/style-${p}-world.png` });
        await page.goto(BASE + '/home');
        await id('home').waitFor({ timeout: 30000 });
        for (const tid of ['nav-home', 'nav-songs', 'nav-capture']) assert.ok(await has(tid), `${p}: ${tid} in the bar`);
      }
    });

    await check('Legacy brings the old interface back', async () => {
      await style();
      await id('preset-legacy').click();
      await page.waitForFunction((b) => document.body.style.backgroundColor === b, legacyBg, { timeout: 5000 });
      await page.goto(`${BASE}/world/${soapId}`);
      await id('launcher-page').waitFor({ timeout: 30000 });
      assert.ok(!(await has('world-tabs')));
      assert.equal(await id('space-songs').getAttribute('aria-label'), 'Songs');
      await page.goto(BASE + '/settings');
      await id('theme-picker').waitFor({ timeout: 30000 });
    });

    assert.deepEqual(errors, []);
    console.log('presets: all checks passed');
  } catch (e) {
    console.error('\nFAILED:', e.message);
    await page.screenshot({ path: 'presets-failure.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
