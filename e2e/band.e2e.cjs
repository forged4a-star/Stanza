/** Backing band in the browser: opens from Music, energy prefilled per part, feel kept, play, save as a take. */
const { chromium } = require('playwright');
const { navId, closeTop } = require('./nav.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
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
    await page.waitForTimeout(350);
  };
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const chords = async () => {
    await id('open-chords').click();
    await id('chords-sheet').waitFor();
    await page.waitForTimeout(450);
    await tab('Ideas');
    await page.getByRole('button', { name: 'Add Axis (I–V–vi–IV)' }).click();
    await closeTop(page);
    await page.waitForTimeout(400);
  };
  const openBand = async () => {
    await id('open-chords').click();
    await id('chords-sheet').waitFor();
    await page.waitForTimeout(450);
    await tab('Play');
    await id('open-band').click();
    await id('band-summary').waitFor({ timeout: 15000 });
  };

  try {
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });
    await id('song-title').fill('Band Song');
    await id('line-0-0-text').click();
    await id('section-0-input').pressSequentially('a verse to play under', { delay: 3 });
    await settle();
    // a fast tempo keeps the song short
    await id('open-chords').click();
    await id('chords-sheet').waitFor();
    await page.waitForTimeout(450);
    await tab('Ideas');
    await id('set-key-C').click();
    await tab('Play');
    await id('player-bpm').fill('300');
    await id('player-bpm').press('Enter');
    await closeTop(page);
    await page.waitForTimeout(400);
    await chords();
    await id('lyric-page').evaluate((el) => (el.scrollTop = el.scrollHeight));
    await id('add-section').click();
    await id('dialog').getByRole('button', { name: 'Chorus', exact: true }).click();
    await id('section-1-input').waitFor();
    await id('section-1-input').pressSequentially('and a chorus on top', { delay: 3 });
    await chords();

    await check('the band opens from Music with the energy set by each part', async () => {
      await openBand();
      assert.match(await id('band-summary').innerText(), /2 parts · 8 bars · 300 bpm/);
      assert.equal(await id('band-energy-0-mid').getAttribute('aria-selected'), 'true');
      assert.equal(await id('band-energy-1-high').getAttribute('aria-selected'), 'true');
      assert.equal(await id('band-feel-pop').getAttribute('aria-selected'), 'true');
      await shot('band');
    });

    await check('feel, energy and the mixer are kept with the song', async () => {
      await id('band-feel-rock').click();
      await id('band-energy-0-low').click();
      await id('band-mute-bass').click();
      assert.equal(await id('band-mute-bass').getAttribute('aria-checked'), 'false');
      await page.waitForTimeout(700);
      await id('band-back').click();
      await id('lyric-page').waitFor();
      await page.waitForTimeout(300);
      await openBand();
      assert.equal(await id('band-feel-rock').getAttribute('aria-selected'), 'true');
      assert.equal(await id('band-energy-0-low').getAttribute('aria-selected'), 'true');
      assert.equal(await id('band-mute-bass').getAttribute('aria-checked'), 'false');
      await id('band-mute-bass').click();
    });

    await check('play the song and stop it', async () => {
      await id('band-play').click();
      await page.getByTestId('band-play').getByText('Stop').waitFor({ timeout: 5000 });
      await page.waitForTimeout(800);
      await id('band-play').click();
      await page.getByTestId('band-play').getByText('Play the song').waitFor({ timeout: 5000 });
      await id('band-play-1').click();
      await page.waitForTimeout(400);
      await id('band-play-1').click();
    });

    await check('save as a take: “Band – Rock”, as long as the song', async () => {
      await id('band-bounce').click();
      await page.getByText('Saved as a take: Band – Rock').waitFor({ timeout: 20000 });
      await id('band-back').click();
      await id('lyric-page').waitFor();
      await id('open-takes').click();
      await id('takes-sheet').waitFor();
      await page.waitForTimeout(600);
      const text = await id('takes-sheet').innerText();
      assert.match(text, /Band – Rock/);
      // 8 bars at 300 bpm = 6.4 s, plus the ring-out
      assert.match(text, /0:0[78]/, text.slice(0, 400));
      await shot('take');
    });

    assert.deepEqual(errors, []);
    console.log('PASS band');
  } catch (e) {
    console.error('\nFAIL', e.message);
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
