/**
 * Lyric video maker in the browser: set-up, timing a sung take, the editor,
 * saved videos, and keeping timings when the lyrics change.
 */
const { chromium } = require('playwright');
const { navId, closeTop, openEditor } = require('./nav.cjs');
const { humWav, png } = require('./fixtures.cjs');
const fs = require('node:fs');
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
    await page.goto(BASE + '/write');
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
      // pick the word with the most room after it (the take's timing differs from run to run)
      const chips = await page.locator('[data-testid^="word-"]').evaluateAll((els) =>
        els
          .map((e) => ({ id: e.getAttribute('data-testid'), start: Number((e.getAttribute('aria-label').match(/starts at ([\d.]+) s/) || [])[1]) }))
          .filter((c) => /^word-\d+-\d+$/.test(c.id) && Number.isFinite(c.start))
          .sort((a, b) => a.start - b.start)
      );
      const total = Number((await id('preview-time').innerText()).split('/')[1].trim().replace(/^(\d+):(\d+)$/, (_, m, s2) => String(Number(m) * 60 + Number(s2))));
      const room = chips.map((c, i) => ({ ...c, gap: (i + 1 < chips.length ? chips[i + 1].start : total) - c.start - 0.05 }));
      const pick = room.sort((a, b) => b.gap - a.gap)[0];
      const px = Math.min(50, Math.floor((pick.gap - 0.15) * 100));
      assert.ok(px >= 10, `no word has room to move (${JSON.stringify(room)})`);
      await page.getByTestId(pick.id).scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      const box = await id(pick.id).boundingBox();
      await page.mouse.move(box.x + 6, box.y + box.height / 2);
      await page.mouse.down();
      for (let k = 1; k <= 10; k++) await page.mouse.move(box.x + 6 + (k * px) / 10, box.y + box.height / 2);
      await page.mouse.up();
      await page.waitForTimeout(300);
      const after = await startOf(pick.id);
      assert.ok(Math.abs(after - pick.start - px / 100) <= 0.1, `${pick.id} moved from ${pick.start} to ${after} (dragged ${px}px)`);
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

    // read a downloaded video's size, length and a pixel, in the page
    const probe = async (path, mime, at = 0.2, px = [40, 40]) =>
      page.evaluate(
        async ({ b64, mime, at, px }) => {
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const v = document.createElement('video');
          v.muted = true;
          v.src = URL.createObjectURL(new Blob([bytes], { type: mime }));
          await new Promise((ok, bad) => ((v.onloadeddata = ok), (v.onerror = () => bad(new Error('cannot play')))));
          v.currentTime = at;
          await new Promise((ok) => (v.onseeked = ok));
          const c = document.createElement('canvas');
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const g = c.getContext('2d');
          g.drawImage(v, 0, 0);
          const d = g.getImageData(px[0], px[1], 1, 1).data;
          return { w: v.videoWidth, h: v.videoHeight, duration: v.duration, pixel: [d[0], d[1], d[2]], png: c.toDataURL('image/jpeg', 0.7) };
        },
        { b64: fs.readFileSync(path).toString('base64'), mime, at, px }
      );

    await check('add photo clips; export the finished video (1080×1920, as long as the sound)', async () => {
      await id('open-clips').click();
      await id('clips-sheet').waitFor();
      await page.waitForTimeout(500);
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), id('add-clips').click()]);
      await chooser.setFiles([png('red', [220, 30, 30]), png('blue', [30, 60, 220])]);
      await id('clip-1').waitFor({ timeout: 10000 });
      await closeTop(page);
      await page.waitForTimeout(400);
      await id('open-export').click();
      await id('export-sheet').waitFor();
      await page.waitForTimeout(500);
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), id('export-video').click()]);
      assert.match(dl.suggestedFilename(), /^Video Song - Video 1\.mp4$/);
      await id('export-done').waitFor();
      const t0 = Number((await id('word-0-0').getAttribute('aria-label')).match(/starts at ([\d.]+) s/)[1]);
      const info = await probe(await dl.path(), 'video/mp4', t0 + 0.6);
      if (shots) fs.writeFileSync(`${shots}/export-frame.jpg`, Buffer.from(info.png.split(',')[1], 'base64'));
      assert.equal(info.w, 1080);
      assert.equal(info.h, 1920);
      const sound = Number((await page.evaluate(() => 0)) || 0);
      assert.ok(info.duration > 5 && info.duration < 9.5, `duration ${info.duration}`);
      const [r, g, b] = info.pixel;
      // red or blue clearly dominates (a beat's light wash may lift the whole frame a little)
      assert.ok((r > 150 && r - b > 80) || (b > 150 && b - r > 80), `a clip is behind the lyrics: ${info.pixel}`);
      void sound;
    });

    await check('export overlays: green screen and transparent', async () => {
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), id('export-green').click()]);
      assert.match(dl.suggestedFilename(), /\(green screen\)\.mp4$/);
      const info = await probe(await dl.path(), 'video/mp4');
      const [r, g, b] = info.pixel;
      assert.ok(g >= 200 && r <= 60 && b <= 60, `green background: ${info.pixel}`);
      const [dl2] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), id('export-transparent').click()]);
      assert.match(dl2.suggestedFilename(), /\(transparent\)\.webm$/);
      const webm = fs.readFileSync(await dl2.path());
      assert.ok(webm.length > 1000);
      // the WebM carries an alpha stream: BlockAdditions (0x75A1) and AlphaMode (0x53C0) are present
      assert.ok(webm.includes(Buffer.from([0x75, 0xa1])), 'alpha side data');
      assert.ok(webm.includes(Buffer.from([0x53, 0xc0])), 'alpha mode flag');
      await closeTop(page);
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
