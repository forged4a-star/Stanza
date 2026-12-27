/** The piano: names what you play, macros, hold, recording into a song; the Play page's pads, scales and loop. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'dark' })).newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const shot = async (n) => shots && (await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const mid = async (x) => {
    const b = await id(x).boundingBox();
    return [b.x + b.width / 2, b.y + b.height - 14];
  };
  /** press a key or button like a finger would, for `ms` */
  const hold = async (x, ms = 60) => {
    await page.mouse.move(...(await mid(x)));
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  };
  try {
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });
    await id('tool-piano').click();
    await id('keyboard').waitFor();

    await check('a key says its name; keys held together make a chord', async () => {
      await hold('key-60');
      assert.equal(await id('piano-name').innerText(), 'C');
      for (const k of ['g', 'd', 'a']) await page.keyboard.down(k); // G E C
      assert.equal(await id('piano-name').innerText(), 'C');
      assert.match(await id('piano-notes').innerText(), /C major/);
      await shot('dock');
      for (const k of ['g', 'd', 'a']) await page.keyboard.up(k);
    });
    await check('the chord goes into the song', async () => {
      await id('piano-add').click();
      await page.getByText('Added to Verse').waitFor();
      await id('open-chords').click();
      assert.ok(await page.getByTestId('keyboard').isVisible());
      await id('tab-write').click();
    });
    await check('sliding a finger plays each key', async () => {
      await page.mouse.move(...(await mid('key-55')));
      await page.mouse.down();
      await page.mouse.move(...(await mid('key-57')), { steps: 6 });
      assert.equal(await id('piano-name').innerText(), 'A');
      await page.mouse.up();
    });
    await check('a pressed key goes darker, white or black', async () => {
      const shade = (m) => id(`key-${m}`).evaluate((e) => getComputedStyle(e).backgroundColor.match(/\d+/g).slice(0, 3).reduce((x, y) => x + +y, 0));
      const up = [await shade(60), await shade(61)];
      for (const k of ['a', 'w', 'g']) await page.keyboard.down(k);
      await page.waitForTimeout(100);
      const down = [await shade(60), await shade(61)];
      await shot('dark-keys');
      for (const k of ['a', 'w', 'g']) await page.keyboard.up(k);
      assert.ok(down[0] < up[0] && down[1] < up[1], `${up} → ${down}`);
    });
    await check('hold keeps notes down until they are pressed again', async () => {
      await id('piano-tab-keys').click();
      await shot('keys');
      await id('piano-hold').click();
      for (const k of ['key-48', 'key-51', 'key-55']) await hold(k);
      assert.match(await id('piano-notes').innerText(), /C minor/);
      const down = await id('key-48').evaluate((e) => getComputedStyle(e).backgroundColor);
      assert.equal(await id('key-55').evaluate((e) => getComputedStyle(e).backgroundColor), down);
      await id('piano-hold').click();
      assert.notEqual(await id('key-48').evaluate((e) => getComputedStyle(e).backgroundColor), down);
    });
    await check('what I play can become the melody', async () => {
      await id('piano-tab-record').click();
      await id('piano-record').click();
      for (const k of ['key-60', 'key-62', 'key-64']) await hold(k, 120);
      await id('piano-record').click();
      await id('piano-melody').click();
      await page.getByText('Now the melody of Verse').waitFor();
      await shot('record');
    });
    await check('the bar at the top makes the keys taller, and they stay that way', async () => {
      const tall = async () => (await id('keyboard').boundingBox()).height;
      const pull = async (dy) => {
        const g = await id('piano-grip').boundingBox();
        await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
        await page.mouse.down();
        await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + dy, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(200);
      };
      const was = await tall();
      await pull(-120);
      assert.ok(Math.abs((await tall()) - was - 120) < 3, `${was} → ${await tall()}`);
      await shot('tall');
      await hold('key-60');
      assert.equal(await id('piano-name').innerText(), 'C');
      await page.waitForTimeout(400);
      await page.reload();
      await id('tool-piano').click();
      assert.ok(Math.abs((await tall()) - was - 120) < 3, 'kept after a restart');
      await pull(600);
      assert.equal(await tall(), 84);
      await pull(-60);
    });
    await check('wider keys, and the small piano moves you along it', async () => {
      await id('piano-tab-keys').click();
      const w = (await id('key-60').boundingBox()).width;
      await id('keys-wider').click();
      assert.ok((await id('key-60').boundingBox()).width > w);
      await id('keys-narrower').click();
      const r = await id('piano-reach').boundingBox();
      await page.mouse.click(r.x + r.width * 0.93, r.y + r.height / 2);
      await id('key-84').waitFor();
      assert.equal(await page.getByTestId('key-48').count(), 0);
      await page.mouse.move(r.x + r.width * 0.93, r.y + r.height / 2);
      await page.mouse.down();
      await page.mouse.move(r.x + r.width * 0.39, r.y + r.height / 2, { steps: 8 });
      await page.mouse.up();
      await id('key-48').waitFor();
      await id('octave-up').click();
      assert.equal(await page.getByTestId('key-48').count(), 0);
      await id('octave-down').click();
    });
    await check('a macro: any notes on one button, kept after a restart', async () => {
      await id('piano-tab-chords').click();
      await id('macro-new').click();
      for (const k of ['key-48', 'key-55', 'key-64']) await hold(k);
      assert.match(await id('macro-notes').innerText(), /3 notes: C3 G3 E4/);
      await shot('macro');
      await id('macro-name').fill('Wide C');
      await id('macro-save').click();
      await hold('macro-Wide C', 150);
      assert.match(await id('piano-notes').innerText(), /C G E|C E G/);
      await page.waitForTimeout(400);
      await page.reload();
      await id('tool-piano').click();
      await id('macro-Wide C').waitFor();
    });
    await check('a macro can be deleted, and brought back', async () => {
      await id('macro-edit').click();
      await id('macro-Wide C').click();
      await id('macro-delete').click();
      assert.equal(await page.getByTestId('macro-Wide C').count(), 0);
      await id('toast-action').click();
      await id('macro-Wide C').waitFor();
    });
    await check('pads: a tap plays the chord and adds it to the loop; the loop plays and changes key', async () => {
      await page.goto(BASE + '/play');
      await id('pads').waitFor();
      for (const c of ['C', 'G', 'Am', 'F']) await hold(`pad-${c}`);
      assert.match(await id('loop-chords').innerText(), /C[\s\S]*G[\s\S]*Am[\s\S]*F/);
      await shot('pads');
      await id('loop-play').click();
      await page.waitForTimeout(500);
      assert.match(await id('loop-play').innerText(), /Stop/);
      await id('loop-play').click();
      await id('loop-rotate').click();
      assert.match(await id('loop-0').innerText(), /^G/);
      await id('loop-undo').click();
      assert.match(await id('loop-0').innerText(), /^C/);
      await page.getByRole('tab', { name: 'Scales' }).click();
      await id('play-root-2').click();
      await id('play-scale-dorian').click();
      assert.equal(await id('scale-name').innerText(), 'D dorian');
      await shot('scale');
      await page.getByRole('tab', { name: 'Chords' }).click();
      assert.equal(await id('pads-key').innerText(), 'D minor');
    });
    await check('the loop: tap steps, play, undo, keep it as a song', async () => {
      await page.getByRole('tab', { name: 'Loop' }).click();
      await id('grid-clear').click();
      await id('cell-g0-0').click();
      await id('cell-g4-4').click();
      assert.equal(await id('cell-g4-4').getAttribute('aria-checked'), 'true');
      await id('grid-play').click();
      await page.waitForTimeout(600);
      await shot('grid');
      await id('grid-play').click();
      await id('grid-undo').click();
      assert.equal(await id('cell-g4-4').getAttribute('aria-checked'), 'false');
      await id('grid-keep').click();
      await id('toast-action').click();
      await id('lyric-page').waitFor();
      assert.match(await id('song-title').inputValue(), /Loop in D dorian/);
    });
    assert.deepEqual(errors, []);
    console.log('piano: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 700), errors.slice(0, 3));
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
