/** Study shelf: paste someone else's song, read its structure, themes, pressure and rhyme, keep notes, compare two, stay apart from your songs. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

// invented for the test
const SONG = `[Verse 1]
I keep the porch light on for you
the kettle cold, the evening slow
I count the cars along the road
and every one is not you

[Pre-Chorus]
so tell me now
tell me now
don't let it burn

[Chorus]
come home, come home tonight
I'm burning like a fire
come home, come home tonight
I'll never let it go

[Verse 2]
the clock is quiet on the wall
your coat still hanging by the door
I fold the letters, read them all
and wonder what we waited for

[Chorus]
come home, come home tonight
I'm burning like a fire
come home, come home tonight
I'll never let it go

[Outro]
the porch light on
the porch light on`;
const OTHER = `[Verse]
the road is long, the night is cold
I drive until the morning comes
[Chorus]
fire in the dark, fire in the dark
burn it down and start again
fire in the dark, fire in the dark`;

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage();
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
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  let url = '';
  try {
    await check('the Study shelf opens from the world chooser, empty', async () => {
      await page.goto(BASE);
      await id('worlds-page').waitFor({ timeout: 30000 });
      await id('dot-learn').click();
      await id('learn-card').click();
      await id('learn-study').click();
      await id('study-page').waitFor({ timeout: 10000 });
      await page.getByText('Nothing on the shelf yet').waitFor();
    });

    await check('a pasted song opens straight into its reading', async () => {
      await id('study-add').click();
      await id('study-edit-page').waitFor();
      assert.equal(await id('study-save').getAttribute('aria-disabled'), 'true');
      await id('study-title').fill('Porch Light');
      await id('study-artist').fill('Someone Else');
      await id('study-text').fill(SONG);
      await id('study-save').click();
      await id('study-view').waitFor({ timeout: 10000 });
      url = page.url();
      assert.equal(await id('study-view-title').innerText(), 'Porch Light');
      assert.match(await id('study-view').innerText(), /V P C V C O · 21 lines/);
    });

    await check('the overview names the hook, the peak and the themes from the words', async () => {
      const notes = await id('study-notes').innerText();
      assert.match(notes, /comes back 4 times: “come home, come home tonight”/);
      assert.match(notes, /Pressure peaks in/);
      assert.match(await id('theme-home').innerText(), /porch/);
      await id('theme-fire').waitFor();
      await shot('overview');
    });

    await check('the pressure tab draws the curve and says where it builds and lets go', async () => {
      await tab('Pressure');
      await id('pressure-curve').waitFor();
      assert.match(await id('pressure-curve').getAttribute('aria-label'), /21 lines/);
      assert.match(await id('moment-rise-2').innerText(), /^Builds: Pre-chorus/);
      await id('moment-release-4').waitFor();
      await shot('pressure');
    });

    await check('the form tab shows the rhyme scheme of each section', async () => {
      await tab('Form');
      assert.equal(await id('scheme-4').innerText(), 'ABAB');
      assert.match(await id('form-section-5').innerText(), /repeats Chorus/);
      await tab('Lyrics');
      await id('lyrics-shade').click();
      await page.getByText('Plain text. Tap to shade by pressure.').waitFor();
    });

    await check('your notes are kept', async () => {
      await tab('Overview');
      await id('study-mynotes').fill('three-word pre-chorus lines before a long chorus');
      await id('study-mynotes').blur();
      await page.waitForTimeout(700);
      await page.goto(url);
      await id('study-mynotes').waitFor({ timeout: 30000 });
      assert.equal(await id('study-mynotes').inputValue(), 'three-word pre-chorus lines before a long chorus');
    });

    await check('two songs on the shelf show what they share', async () => {
      await page.goto(`${BASE}/study`);
      await id('study-add').click();
      await id('study-text').fill(OTHER);
      await id('study-save').click();
      await id('study-view').waitFor({ timeout: 10000 });
      assert.equal(await id('study-view-title').innerText(), 'the road is long, the night is cold');
      await page.goto(`${BASE}/study`);
      await id('shelf-compare').waitFor({ timeout: 10000 });
      assert.match(await id('shelf-compare').innerText(), /Across 2 songs/);
      assert.match(await id('shelf-compare').innerText(), /in the chorus/);
      await id('shared-fire').waitFor();
      await shot('shelf');
    });

    await check('studied songs stay out of your own songs', async () => {
      await page.goto(`${BASE}/library`);
      await page.waitForTimeout(1500);
      assert.equal(await page.getByText('Porch Light').count(), 0);
    });

    await check('removing a study can be undone, and Learn links the shelf', async () => {
      await page.goto(`${BASE}/study`);
      await id('study-menu-Porch Light').click();
      await id('dialog').getByText('Remove from shelf', { exact: true }).click();
      await page.waitForTimeout(400);
      assert.equal(await id('study-Porch Light').count(), 0);
      await page.getByText('Undo', { exact: true }).click();
      await id('study-Porch Light').waitFor({ timeout: 5000 });
      await page.goto(`${BASE}/learn`);
      await id('learn-study').click();
      await id('study-page').waitFor({ timeout: 10000 });
    });

    assert.deepEqual(errors, []);
    console.log('study: all checks passed');
  } catch (e) {
    console.error('\nFAILED:', e.message);
    await page.screenshot({ path: 'study-failure.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
