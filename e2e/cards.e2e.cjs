/** Lyric Card Studio in the browser: presets, every module, styles, undo, PNG and carousel export. */
const { chromium } = require('playwright');
const fs = require('node:fs');
const { navId, closeTop, openEditor } = require('./nav.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 400, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  const page = await context.newPage();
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
    await page.waitForTimeout(350);
  };
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const preview = () => page.getByTestId('card-preview');
  const previewText = () => preview().evaluate((el) => [...el.querySelectorAll('text')].map((t) => t.textContent).join(' '));
  const firstFill = () => preview().evaluate((el) => {
    const r = el.querySelector('rect');
    return r ? r.getAttribute('fill') : null;
  });
  const count = (sel) => preview().evaluate((el, s) => el.querySelectorAll(s).length, sel);

  try {
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });
    await id('song-title').fill('Card Song');
    await id('save-saved').waitFor({ timeout: 10000 });
    await openEditor(page, 'line-0-0-text', 'section-0-input');
    const verse = Array.from({ length: 16 }, (_, i) => `line number ${i + 1} of the long verse here`);
    verse[0] = 'first light on the water';
    for (let i = 0; i < verse.length; i++) {
      await id('section-0-input').pressSequentially(verse[i], { delay: 1 });
      if (i < verse.length - 1) await page.keyboard.press('Enter');
    }
    await settle();

    await check('the studio opens from the Song tab with the verse on the card', async () => {
      await id('open-song-sheet').click();
      await tab('Export');
      await id('open-card-image').click();
      await id('card-studio').waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);
      assert.match(await previewText(), /first/);
      await shot('studio');
    });

    await check('hundreds of presets, by category and search; picking one keeps the words', async () => {
      const total = Number((await id('preset-count').innerText()).match(/\d+/)[0]);
      assert.ok(total >= 300, `${total} presets`);
      await id('cat-Neon').click();
      const neon = Number((await id('preset-count').innerText()).match(/\d+/)[0]);
      assert.ok(neon >= 8 && neon < total);
      const labels = await page.locator('[data-testid^="preset-"][aria-label]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')).filter(Boolean));
      assert.ok(labels.length > 0 && labels.every((l) => /Neon/.test(l)), labels.slice(0, 3).join(' | '));
      await id('cat-All').click();
      await id('preset-search').fill('sunset');
      await page.waitForTimeout(300);
      assert.ok(Number((await id('preset-count').innerText()).match(/\d+/)[0]) >= 1);
      await id('preset-search').fill('');
      const before = await firstFill();
      await id('cat-Dark').click();
      await page.locator('[data-testid^="preset-night"]').first().click();
      await page.waitForTimeout(300);
      assert.notEqual(await firstFill(), before);
      assert.match(await previewText(), /first/);
      await shot('preset');
    });

    await check('text: upper case, and a marker highlight on one word', async () => {
      await tab('Text');
      await id('case-upper').click();
      await page.waitForTimeout(200);
      assert.match(await previewText(), /FIRST/);
      const rects = await count('rect');
      await id('emph-marker').click();
      await id('word-0-1').click();
      await page.waitForTimeout(200);
      assert.ok((await count('rect')) > rects, 'a marker rect appears');
    });

    await check('colours: gradient and pattern backgrounds', async () => {
      await tab('Colours');
      await id('bg-linear').click();
      await page.waitForTimeout(200);
      assert.ok((await count('linearGradient')) >= 1);
      await id('bg-pattern').click();
      await id('pattern-dots').click();
      await page.waitForTimeout(200);
      assert.ok((await count('pattern')) >= 1);
    });

    await check('extras: double frame and quote marks; credits: hide the title; undo brings it back', async () => {
      await tab('Extras');
      await id('frame-double').click();
      await id('quotes').click();
      await page.waitForTimeout(200);
      assert.match(await previewText(), /“/);
      await tab('Credits');
      assert.match(await previewText(), /Card Song/);
      await id('credit-title').click();
      await page.waitForTimeout(200);
      assert.doesNotMatch(await previewText(), /Card Song/);
      await id('undo').click();
      await page.waitForTimeout(200);
      assert.match(await previewText(), /Card Song/);
      await id('redo').click();
      await id('undo').click();
      await shot('edited');
    });

    let code = '';
    await check('save a style and share it as a code', async () => {
      await tab('Presets');
      await id('save-style').click();
      await id('dialog-input').fill('Mine');
      await id('dialog-ok').click();
      await id('style-0').waitFor();
      await id('style-code-0').click();
      await page.waitForTimeout(300);
      code = await page.evaluate(() => navigator.clipboard.readText());
      assert.match(code, /^STZ1\./);
    });

    let bg = '';
    await check('export a PNG the size of the card, coloured like the preview', async () => {
      await tab('Colours');
      await id('bg-solid').click();
      await page.waitForTimeout(200);
      bg = await firstFill();
      await id('open-card-export').click();
      await id('card-export').waitFor();
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), id('export-png').click()]);
      assert.match(dl.suggestedFilename(), /\.png$/);
      const b64 = fs.readFileSync(await dl.path()).toString('base64');
      const info = await page.evaluate(async (b) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const d = x.getImageData(20, 20, 1, 1).data;
        return { w: img.naturalWidth, h: img.naturalHeight, px: '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('') };
      }, b64);
      assert.deepEqual({ w: info.w, h: info.h }, { w: 1080, h: 1350 });
      // within a few steps: a vignette or grain can darken the corner slightly
      const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const diff = Math.max(...rgb(info.px).map((v, i) => Math.abs(v - rgb(bg)[i])));
      assert.ok(diff <= 12, `corner pixel ${info.px} vs background ${bg}`);
    });

    await check('a long verse exports as a carousel of several cards', async () => {
      const pages = Number((await id('export-carousel').innerText()).match(/(\d+) cards/)?.[1] ?? 0);
      assert.ok(pages >= 2, `carousel pages ${pages}`);
      const downloads = [];
      page.on('download', (d) => downloads.push(d.suggestedFilename()));
      await id('export-carousel').click();
      await page.waitForTimeout(4000);
      assert.ok(downloads.length >= 2, downloads.join(', '));
      assert.ok(downloads.every((d) => /\(\d+ of \d+\)\.png$/.test(d)), downloads.join(', '));
      await closeTop(page);
    });

    await check('reopening the studio brings the card back; a style code applies on another song', async () => {
      await id('card-back').click();
      await id('open-song-sheet').click();
      await tab('Export');
      await id('open-card-image').click();
      await id('card-studio').waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);
      assert.match(await previewText(), /FIRST/);
      assert.equal(await firstFill(), bg);
      await id('card-back').click();
      // another song
      await id('open-library').click();
      await id('new-song').click();
      await id('song-title').fill('Other');
      await openEditor(page, 'line-0-0-text', 'section-0-input');
      await id('section-0-input').pressSequentially('second song words', { delay: 2 });
      await settle();
      await id('open-song-sheet').click();
      await tab('Export');
      await id('open-card-image').click();
      await id('card-studio').waitFor({ timeout: 15000 });
      await page.waitForTimeout(400);
      await id('import-style').click();
      await id('dialog-input').fill(code);
      await id('dialog-ok').click();
      await page.waitForTimeout(300);
      await id('dialog-ok').click(); // adds what the code holds
      await page.waitForTimeout(400);
      assert.equal(await firstFill(), bg);
      assert.match(await previewText(), /SECOND/);
    });

    const real = errors.filter((e) => !/favicon|DevTools|Download the React|deprecated/i.test(e));
    if (real.length) console.log('\nBrowser errors:\n' + real.join('\n'));
    await browser.close();
    console.log('\nCards e2e: all checks passed');
  } catch (e) {
    console.log('FAILED');
    if (errors.length) console.log('Browser errors:\n' + errors.join('\n'));
    if (shots) await page.screenshot({ path: `${shots}/failure.png` }).catch(() => {});
    console.error(e);
    await browser.close();
    process.exit(1);
  }
})();
