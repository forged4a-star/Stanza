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
    if (shots) await page.screenshot({ path: `${shots}/failure.png` }).catch(() => {});
    console.error(e);
    await browser.close();
    process.exit(1);
  }
})();
