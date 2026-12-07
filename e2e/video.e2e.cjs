/**
 * Lyric video maker in the browser: set-up, timing a sung take, the editor,
 * saved videos, and keeping timings when the lyrics change.
 */
const { chromium } = require('playwright');
const { navId, closeTop, openEditor } = require('./nav.cjs');
const { humWav } = require('./fixtures.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${humWav()}`, '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 400, height: 860 }, permissions: ['microphone', 'clipboard-read', 'clipboard-write'], acceptDownloads: true });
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

  try {
    await page.goto(BASE);
    await id('lyric-page').waitFor({ timeout: 30000 });
    await id('song-title').fill('Video Song');
    await id('save-saved').waitFor({ timeout: 10000 });
    await openEditor(page, 'line-0-0-text', 'section-0-input');
    const verse = ['see me now', 'hold the light', 'never fall', 'we are home'];
    for (let i = 0; i < verse.length; i++) {
      await id('section-0-input').pressSequentially(verse[i], { delay: 3 });
      if (i < verse.length - 1) await page.keyboard.press('Enter');
    }
    await settle();
    await id('section-0-record').click();
    await id('capture-bar').waitFor();
    await page.waitForTimeout(8000);
    await id('capture-stop').click();
    await page.getByText(/Saved: Verse take 1/).waitFor({ timeout: 15000 });
    await page.waitForTimeout(800);

    await check('make a video: pick the section and the take, then time the lyrics', async () => {
      await id('open-song-sheet').click();
      await tab('Export');
      await id('make-video').click();
      await id('video-setup').waitFor({ timeout: 15000 });
      await id('video-section-0').waitFor();
      assert.equal(await id('video-section-0').getAttribute('aria-selected'), 'true', 'the verse is picked to start with');
      await id('sound-take-0').click();
      await id('sound-trim').waitFor();
      assert.match(await id('sound-range').innerText(), /0:00 – 0:0[5-9]/);
      await shot('setup');
      await id('time-lyrics').click();
      await id('video-editor').waitFor({ timeout: 45000 });
      const chips = await page.locator('[data-testid^="word-"]').count();
      assert.ok(chips >= 3, `expected timed word chips, got ${chips}`);
      await shot('editor');
    });

    await check('preview plays and shows the time', async () => {
      await id('preview-frame').waitFor();
      assert.match(await id('preview-time').innerText(), /^0:00/);
      await id('preview-play').click();
      await page.waitForTimeout(2200);
      await id('preview-play').click();
      assert.doesNotMatch(await id('preview-time').innerText(), /^0:00 /, 'time moved on');
    });

    await check('the preview shows the sung words, spaced apart', async () => {
      const at = await id('word-0-0').getAttribute('aria-label');
      const t0 = Number(at.match(/starts at ([\d.]+) s/)[1]);
      const ruler = await id('timeline-ruler').boundingBox();
      await page.mouse.click(ruler.x + (t0 + 0.6) * 100, ruler.y + ruler.height / 2);
      await page.waitForTimeout(300);
      await page.getByTestId('video-editor').evaluate((el) => el.scrollTo({ top: 0 }));
      await page.waitForTimeout(200);
      const boxes = await page.getByTestId('preview-frame').evaluate((el) =>
        [...el.querySelectorAll('div[dir="auto"]')].filter((d) => d.textContent && d.textContent.trim() && !/Transparent/.test(d.textContent)).map((d) => ({ t: d.textContent, r: d.getBoundingClientRect() }))
      );
      const words = boxes.map((b) => b.t);
      assert.ok(words.includes('see'), `preview shows ${JSON.stringify(words)}`);
      const sorted = boxes.filter((b) => b.r.top === boxes[0].r.top).sort((a, b) => a.r.left - b.r.left);
      for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].r.left >= sorted[i - 1].r.right + 2, `${sorted[i - 1].t} and ${sorted[i].t} run together`);
      await shot('preview-words');
    });

    const startOf = async (tid) => Number((await id(tid).getAttribute('aria-label')).match(/starts at ([\d.]+) s/)[1]);
    await check('drag a word to retime it', async () => {
      const before = await startOf('word-0-1');
      const box = await id('word-0-1').boundingBox();
      await page.mouse.move(box.x + 6, box.y + box.height / 2);
      await page.mouse.down();
      for (let k = 1; k <= 10; k++) await page.mouse.move(box.x + 6 + k * 5, box.y + box.height / 2);
      await page.mouse.up();
      await page.waitForTimeout(300);
      const after = await startOf('word-0-1');
      assert.ok(Math.abs(after - before - 0.5) <= 0.1 || after > before, `moved from ${before} to ${after}`);
    });

    await check('tap a word: give it an accent; the line gets max intensity and the preview flashes', async () => {
      await id('word-0-1').click();
      await id('word-sheet').waitFor();
      await page.waitForTimeout(600);
      await id('accent-grow').click();
      await page.waitForTimeout(200);
      await closeTop(page);
      assert.match(await id('word-0-1').getAttribute('aria-label'), /grow/);
      await id('line-label-0').click();
      await id('line-sheet').waitFor();
      await page.waitForTimeout(600); // let the sheet finish sliding up before measuring
      const s = await id('line-intensity').boundingBox();
      await page.mouse.move(s.x + 4, s.y + s.height / 2);
      await page.mouse.down();
      await page.mouse.move(s.x + s.width - 2, s.y + s.height / 2, { steps: 6 });
      await page.mouse.up();
      assert.equal(await id('line-intensity').getAttribute('aria-valuenow'), '100');
      await closeTop(page);
      await id('word-0-1').click();
      await id('word-sheet').waitFor();
      await id('word-play').click();
      await page.waitForTimeout(300);
      await closeTop(page);
      const op = await id('preview-flash').evaluate((el) => Number(getComputedStyle(el).opacity));
      assert.ok(op > 0.3, `flash opacity ${op}`);
      await shot('flash');
    });

    await check('add a look shift and switch to a green background', async () => {
      const lane = await id('timeline-look').boundingBox();
      await page.mouse.move(lane.x + 40, lane.y + lane.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(800);
      await page.mouse.up();
      await id('look-sheet').waitFor();
      await id('look-big').click();
      await page.waitForTimeout(300);
      await id('shift-0').waitFor();
      await id('bg-green').click();
      await page.waitForTimeout(300);
      assert.equal(await id('preview-frame').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(0, 255, 0)');
      await id('bg-clips').click();
      await shot('green');
    });

    await check('the video is saved on the song and reopens', async () => {
      await id('video-back').click();
      await id('open-song-sheet').click();
      await tab('Export');
      await id('video-Video 1').waitFor();
      await id('video-Video 1').click();
      await id('video-editor').waitFor({ timeout: 15000 });
      assert.ok((await page.locator('[data-testid^="word-"]').count()) >= 3);
      await id('video-back').click();
    });

    await check('editing a lyric line marks only that line for timing again', async () => {
      await id('tab-write').click();
      await openEditor(page, 'line-0-0-text', 'section-0-input');
      await id('section-0-input').press('End');
      await id('section-0-input').pressSequentially(' again', { delay: 3 });
      await settle();
      await page.waitForTimeout(800);
      await id('open-song-sheet').click();
      await tab('Export');
      await id('video-Video 1').click();
      await id('video-editor').waitFor({ timeout: 15000 });
      await id('line-untimed-0').waitFor();
      assert.equal(await page.locator('[data-testid^="word-1-"]').count() + await page.locator('[data-testid^="word-2-"]').count() > 0, true, 'other lines keep their words');
      await id('video-back').click();
    });

    await check('sections that do not follow each other are refused', async () => {
      await id('tab-write').click();
      await settle();
      await id('lyric-page').evaluate((el) => (el.scrollTop = el.scrollHeight));
      for (const kind of ['Chorus', 'Verse']) {
        await id('add-section').click();
        await id('dialog').getByRole('button', { name: kind, exact: true }).click();
        await page.waitForTimeout(300);
        await id(`section-${kind === 'Chorus' ? 1 : 2}-input`).pressSequentially(`${kind.toLowerCase()} words here`, { delay: 3 });
        await settle();
      }
      await id('open-song-sheet').click();
      await tab('Export');
      await id('make-video').click();
      await id('video-setup').waitFor({ timeout: 15000 });
      await id('video-section-2').click();
      await page.getByText('Pick sections that follow each other').waitFor();
      assert.equal(await id('time-lyrics').isDisabled(), true);
      await id('video-back').click();
    });

    const real = errors.filter((e) => !/favicon|DevTools|Download the React|deprecated/i.test(e));
    if (real.length) console.log('\nBrowser errors:\n' + real.join('\n'));
    await browser.close();
    console.log('\nVideo e2e: all checks passed');
  } catch (e) {
    console.log('FAILED');
    if (errors.length) console.log('Browser errors:\n' + errors.join('\n'));
    if (shots) await page.screenshot({ path: `${shots}/failure.png` }).catch(() => {});
    console.error(e);
    await browser.close();
    process.exit(1);
  }
})();
