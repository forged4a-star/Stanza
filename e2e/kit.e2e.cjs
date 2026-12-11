/** Release kit in the browser: opens from Export, defaults, look, caption, Make (downloads), checklist that persists. */
const { chromium } = require('playwright');
const { navId, openEditor } = require('./nav.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 400, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const downloads = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  const id = navId(page);
  let n = 0;
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png`, fullPage: true }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const settle = async () => {
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.waitForTimeout(350);
  };
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const checked = (tid) => id(tid).getAttribute('aria-checked');
  const openKit = async () => {
    await id('open-song-sheet').click();
    await tab('Export');
    await id('open-kit').click();
    await id('kit-make').waitFor({ timeout: 15000 });
    await page.waitForTimeout(300);
  };

  try {
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });
    await id('song-title').fill('Kit Song');
    await id('save-saved').waitFor({ timeout: 10000 });
    await openEditor(page, 'line-0-0-text', 'section-0-input');
    for (const l of ['walking down to the river', 'nothing left to say']) {
      await id('section-0-input').pressSequentially(l, { delay: 2 });
      if (l !== 'nothing left to say') await page.keyboard.press('Enter');
    }
    await settle();
    await id('lyric-page').evaluate((el) => (el.scrollTop = el.scrollHeight));
    await id('add-section').click();
    await id('dialog').getByRole('button', { name: 'Chorus', exact: true }).click();
    await id('section-1-input').waitFor();
    await id('section-1-input').pressSequentially('hold the light up high', { delay: 2 });
    await settle();

    await check('the kit opens from Export with the chorus as the hook and the defaults ticked', async () => {
      await openKit();
      assert.match(await id('kit-item-hook').innerText(), /Hook \(Chorus\)/);
      for (const k of ['hook', 'sections', 'carousel', 'video', 'caption']) assert.equal(await checked(`kit-choice-${k}`), 'true', k);
      assert.equal(await checked('kit-choice-story'), 'false');
      assert.match(await id('kit-item-video').innerText(), /Needs a take/);
      await shot('kit');
    });

    await check('a look can be picked and the story card added', async () => {
      const look = page.locator('[data-testid^="kit-look-"]').nth(3);
      await look.click();
      await page.waitForTimeout(250);
      assert.equal(await look.getAttribute('aria-selected'), 'true');
      await id('kit-choice-story').click();
      await id('kit-item-story').waitFor();
    });

    await check('the caption is only the writer’s own words, hashtags once each', async () => {
      await id('kit-hashtags').fill('newmusic #NewMusic, acoustic');
      await page.waitForTimeout(200);
      const cap = await id('kit-caption-text').innerText();
      assert.equal(cap.trim(), 'Kit Song\n\n#newmusic #acoustic');
      await id('kit-copy-caption').click();
      await page.waitForTimeout(250);
      assert.equal((await page.evaluate(() => navigator.clipboard.readText())).trim(), 'Kit Song\n\n#newmusic #acoustic');
    });

    await check('Make saves every card; the video is skipped without a take', async () => {
      downloads.length = 0;
      await id('kit-make').click();
      await page.getByText(/Skipped · Record a take/).waitFor({ timeout: 30000 });
      await page.waitForFunction(() => !document.querySelector('[data-testid="kit-state-caption"]')?.textContent?.match(/Making|Copied when made/), null, { timeout: 30000 });
      await page.waitForTimeout(800);
      for (const k of ['hook', 'section-0', 'section-1', 'carousel', 'story']) assert.match(await id(`kit-state-${k}`).innerText(), /^Done/, k);
      assert.match(await id('kit-state-caption').innerText(), /Done · Copied/);
      // hook + verse + chorus + carousel (all lines fit one card) + story
      assert.equal(downloads.length, 5, downloads.join(' | '));
      assert.ok(downloads.some((f) => /Hook/.test(f)) && downloads.every((f) => f.endsWith('.png')));
      await shot('made');
    });

    await check('checklist ticks and hashtags are kept with the song', async () => {
      await id('kit-check-cards').click();
      await page.waitForTimeout(700);
      await id('kit-back').click();
      await id('lyric-page').waitFor();
      await page.waitForTimeout(300);
      await openKit();
      assert.equal(await checked('kit-check-cards'), 'true');
      assert.equal(await checked('kit-check-video'), 'false');
      assert.equal(await checked('kit-choice-story'), 'true');
      assert.match(await id('kit-caption-text').innerText(), /#acoustic/);
    });

    assert.deepEqual(errors, []);
    console.log('PASS kit');
  } catch (e) {
    console.error('\nFAIL', e.message);
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
