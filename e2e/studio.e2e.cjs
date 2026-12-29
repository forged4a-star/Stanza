/** The desktop studio: band from chords, recording, clips, notes, mixing, export, and that it is all kept. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

/** loudest sample of a 24-bit WAV, and its length in seconds */
const readWav = (b) => {
  const [ch, sr] = [b.readUInt16LE(22), b.readUInt32LE(24)];
  assert.equal(b.readUInt16LE(34), 24);
  let top = 0;
  for (let i = 44; i + 2 < b.length; i += 3) top = Math.max(top, Math.abs(b.readIntLE(i, 3)) / 0x7fffff);
  return { ch, sr, top, sec: (b.length - 44) / 3 / ch / sr };
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', permissions: ['microphone'], acceptDownloads: true, deviceScaleFactor: Number(process.env.SHOT_SCALE || 1) });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const count = (sel) => page.locator(sel).count();
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (n) => shots && (await page.screenshot({ path: `${shots}/${n}.png` }));
  const bars = () => page.locator('#daw-bars').innerText();
  const drag = async (el, dx, dy, at = 0.5) => {
    const b = await el.boundingBox();
    const [x, y] = [b.x + b.width * at, b.y + b.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
  };
  const save = async (what) => {
    await id('studio-export').click();
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 40000 }), id(what).click()]);
    return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) };
  };
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  try {
    await page.goto(BASE + '/studio');
    await id('studio-home').waitFor({ timeout: 30000 });

    await check('start a song in the studio', async () => {
      await id('studio-new').click();
      await page.getByPlaceholder('You can change it later').fill('Night Bus');
      await page.getByText('Start', { exact: true }).click();
      await id('studio').waitFor();
      assert.equal(await id('studio-title').innerText(), 'Night Bus');
      await shot('empty');
    });

    await check('words can be written beside the timeline', async () => {
      await id('words-0').locator('textarea').fill('the last seat by the window\nstreetlights counting me home');
      assert.match(await id('words-0').locator('textarea').inputValue(), /counting me home/);
    });

    await check('the band brings drums even with no chords', async () => {
      await id('bring-band').click();
      await id('clip-0-0').waitFor();
    });

    await check('space plays and stops, and the clock moves', async () => {
      await id('ruler').click({ position: { x: 1, y: 40 } });
      assert.equal(await bars(), '1.1.1');
      await page.keyboard.press('Space');
      await wait(1500);
      const meter = await id('master-meter').evaluate((e) => Number(e.dataset.v) || 0);
      await page.keyboard.press('Space');
      assert.notEqual(await bars(), '1.1.1');
      assert.ok(meter > 0.02, `silent: ${meter}`);
      const at = await bars();
      await wait(300);
      assert.equal(await bars(), at);
    });

    await check('drums: a beat, and steps switched by hand', async () => {
      await id('clip-0-0').dblclick();
      await id('note-editor').waitFor();
      await id('beat-feel').selectOption('hiphop');
      const pressed = () => count('[data-testid^="step-"][aria-pressed="true"]');
      const n = await pressed();
      assert.ok(n > 20, String(n));
      await id('step-5-1').click();
      assert.equal(await pressed(), n + 1);
      await id('step-5-1').click();
      assert.equal(await pressed(), n + 1);
      await id('step-5-1').click();
      assert.equal(await pressed(), n);
      await shot('drums');
      await id('editor-close').click();
    });

    await check('an instrument: draw notes, change them, take them out', async () => {
      await id('add-keys').click();
      await id('lane-1').dblclick({ position: { x: 20, y: 40 } });
      await id('roll-notes').waitFor();
      const roll = await page.getByTestId('roll').boundingBox();
      const click = (x, y) => page.mouse.click(roll.x + 64 + x, roll.y + y);
      await click(10, 60);
      await click(110, 90);
      await click(210, 120);
      assert.equal(await count('.note'), 3);
      await page.keyboard.press('Delete');
      assert.equal(await count('.note'), 2);
      await page.keyboard.press('Control+z');
      assert.equal(await count('.note'), 3);
      const before = await page.locator('.note').first().getAttribute('title');
      await drag(page.locator('.note').first(), 0, -28, 0.3);
      assert.notEqual(await page.locator('.note').first().getAttribute('title'), before);
      await shot('notes');
      await id('editor-close').click();
    });

    await check('record the microphone, in the right place', async () => {
      await id('add-audio').click();
      await id('ruler').click({ position: { x: 1, y: 40 } });
      await page.keyboard.press('r');
      await id('live-clip').waitFor();
      await wait(5200);
      await shot('recording');
      await page.keyboard.press('r');
      await id('clip-2-0').waitFor();
      const b = await id('clip-2-0').boundingBox();
      const lane = await id('lane-2').boundingBox();
      assert.ok(Math.abs(b.x - lane.x) < 2 && b.width > 40, JSON.stringify([b, lane]));
      await id('side-takes').click();
      assert.match(await id('take-0').innerText(), /Studio take 1/);
    });

    await check('cut, move, trim and repeat a clip, and undo each', async () => {
      const n = () => count('[data-testid^="clip-2-"]');
      const lane = await id('lane-2').boundingBox();
      await id('ruler').click({ position: { x: 24, y: 40 } });
      await id('clip-2-0').click({ position: { x: 14, y: 40 } });
      await page.keyboard.press('s');
      assert.equal(await n(), 2);
      await drag(id('clip-2-1'), 96 * 2, 0, 0.5);
      const far = await id('clip-2-1').boundingBox();
      assert.ok(Math.abs(far.x - lane.x - 24 - 192) < 3, String(far.x - lane.x));
      const was = (await id('clip-2-0').boundingBox()).width;
      await drag(id('clip-2-0').locator('.e.r'), 48, 0);
      assert.ok((await id('clip-2-0').boundingBox()).width > was + 10);
      await page.keyboard.press('Control+z');
      assert.ok(Math.abs((await id('clip-2-0').boundingBox()).width - was) < 1);
      await id('clip-2-1').click({ position: { x: 14, y: 40 } });
      await page.keyboard.press('Control+d');
      assert.equal(await n(), 3);
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+z');
      assert.equal(await n(), 1);
    });

    await check('play an instrument with the letter keys while recording', async () => {
      await id('track-1').locator('.n').click();
      await id('ruler').click({ position: { x: 96 * 4 + 1, y: 40 } });
      await page.keyboard.press('r');
      await wait(3300);
      for (const k of ['a', 'd', 'g']) await page.keyboard.press(k, { delay: 200 });
      await page.keyboard.press('Escape');
      await id('studio-record').click();
      assert.equal(await count('[data-testid^="clip-1-"]'), 2);
      assert.equal(await count('.note'), 3);
      await id('editor-close').click();
      await page.keyboard.press('k');
    });

    let mix;
    await check('export: the whole song and every track', async () => {
      mix = await save('export-mix');
      assert.equal(mix.name, 'Night Bus.wav');
      const w = readWav(mix.data);
      assert.equal(w.ch, 2);
      assert.ok(w.top > 0.1 && w.top <= 1, String(w.top));
      const zip = await save('export-tracks');
      assert.match(zip.name, /tracks\.zip$/);
      assert.ok(zip.data.length > mix.data.length * 2);
    });

    await check('mute and the mixer change what is saved', async () => {
      for (const i of [0, 1, 2]) await id(`mute-${i}`).click();
      assert.ok(readWav((await save('export-mix')).data).top < 0.001);
      for (const i of [0, 1, 2]) await id(`mute-${i}`).click();
      await id('side-track').click();
      await id('knob-reverb').fill('0.5');
    });

    await check('a loop goes round', async () => {
      await page.locator('.part').first().dblclick();
      await id('loop-region').waitFor();
      await drag(id('loop-region').locator('[data-edge="b"]'), -96 * 3, 0);
      await page.keyboard.press('Home');
      await page.keyboard.press('Space');
      await wait(3600);
      assert.match(await bars(), /^1\./);
      await page.keyboard.press('Space');
    });

    await check('a sound file can be added', async () => {
      await id('side-takes').click();
      await page.getByTestId('sound-file').setInputFiles({ name: 'guitar loop.wav', mimeType: 'audio/wav', buffer: mix.data });
      await page.locator('.clip b', { hasText: 'guitar loop' }).waitFor();
    });

    await check('it is all there after closing', async () => {
      const clips = await count('.clip');
      const muted = await count('.head button.m');
      await wait(900);
      await page.reload();
      await id('studio').waitFor({ timeout: 30000 });
      assert.equal(await count('.clip'), clips);
      assert.equal(await count('.head button.m'), muted);
      await id('side-track').click();
      assert.equal(await id('loop-region').count(), 1);
      await id('side-lyrics').click();
      assert.match(await id('words-0').locator('textarea').inputValue(), /counting me home/);
      await id('studio-back').click();
      assert.match(await id('studio-song-0').innerText(), /Night Bus[\s\S]*In the studio/);
    });
    assert.deepEqual(errors, []);
    console.log('studio e2e passed');
  } catch (e) {
    console.error('\nFAILED:', e.message, errors);
    await page.screenshot({ path: 'studio-failure.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
