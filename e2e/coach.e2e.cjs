/** Sing-along coach in the browser: a steady sung C4 against a drawn melody of C4s, and key mode. */
const { chromium } = require('playwright');
const { navId, closeTop } = require('./nav.cjs');
const { steadyWav } = require('./fixtures.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const STEP = 22;
const ROW = 18;

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${steadyWav()}`, '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 400, height: 860 }, permissions: ['microphone'] });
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
  const rowOf = async (midi) => {
    const labels = await id('melody-0').evaluate((el) => [...el.querySelectorAll('div')].map((d) => d.textContent).filter((x) => /^[A-G]#?\d$/.test(x)));
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const topC = labels[0];
    const topCMidi = (Number(topC.slice(-1)) + 1) * 12 + names.indexOf(topC.slice(0, -1));
    const firstCRow = await id('melody-0').evaluate((el) => {
      const rows = [...el.querySelectorAll('div')].filter((d) => /^[A-G]#?\d$/.test(d.textContent || ''));
      const grid = el.querySelector('[data-testid="roll-grid-0"]').getBoundingClientRect();
      return Math.round((rows[0].getBoundingClientRect().top + 9 - grid.top) / 18);
    });
    return firstCRow + (topCMidi - midi);
  };
  const tapCell = async (step, row) => {
    const box = await id('roll-grid-0').boundingBox();
    await page.mouse.click(box.x + step * STEP + 6, box.y + row * ROW + 5);
    await page.waitForTimeout(150);
  };
  const score = async () => Number(await id('coach-score').innerText());

  try {
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });
    await id('song-title').fill('Coach Song');
    await id('line-0-0-text').click();
    await id('section-0-input').pressSequentially('beautiful morning', { delay: 3 });
    await settle();
    await id('open-chords').click();
    await id('chords-sheet').waitFor();
    await page.waitForTimeout(450);
    await tab('Ideas');
    await id('set-key-C').click();
    await closeTop(page);
    await page.waitForTimeout(400);
    // a melody of four C4s
    await id('section-0-menu').click();
    await id('dialog').getByRole('button', { name: 'Melody (piano roll)' }).click();
    await id('melody-0').waitFor();
    // probe one note to learn which row is C4 on this layout, then draw four C4s
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const midiOf = (label) => {
      const m = /^([A-G]#?)(\d)/.exec(label);
      return (Number(m[2]) + 1) * 12 + names.indexOf(m[1]);
    };
    let r = await rowOf(60);
    await tapCell(0, r);
    const probe = await id('melody-0').evaluate((el) => el.querySelector('[data-testid^="note-0-"]').getAttribute('aria-label'));
    r += midiOf(probe) - 60;
    if (!(await page.getByTestId('note-delete').isVisible())) await page.locator('[data-testid^="note-0-"]').first().click();
    await page.getByTestId('note-delete').click();
    await page.waitForTimeout(200);
    for (const s of [0, 4, 8, 12]) await tapCell(s, r);
    const labels = await id('melody-0').evaluate((el) => [...el.querySelectorAll('[data-testid^="note-0-"]')].map((x) => x.getAttribute('aria-label')));
    if (process.env.DEBUG) console.log(labels);
    assert.equal(labels.length, 4);
    assert.ok(labels.every((l) => l.startsWith('C4')), labels.join(' | '));
    await closeTop(page);
    await page.waitForTimeout(400);
    // a chorus with words and no melody
    await id('lyric-page').evaluate((el) => (el.scrollTop = el.scrollHeight));
    await id('add-section').click();
    await id('dialog').getByRole('button', { name: 'Chorus', exact: true }).click();
    await id('section-1-input').waitFor();
    await id('section-1-input').pressSequentially('sing it out loud', { delay: 3 });
    await settle();

    await check('the coach opens from Takes on the part with a melody', async () => {
      await id('open-coach').click();
      await id('coach-start').waitFor({ timeout: 15000 });
      assert.equal(await id('coach-part-0').getAttribute('aria-selected'), 'true');
      assert.match(await id('coach-mode').innerText(), /melody you drew/);
      await shot('coach');
    });

    await check('singing the tune: a count-in, then a high score and a line score', async () => {
      await id('coach-start').click();
      await id('coach-count').waitFor({ timeout: 3000 });
      await id('coach-live').waitFor({ timeout: 8000 });
      await id('coach-score').waitFor({ timeout: 15000 });
      const s = await score();
      assert.ok(s >= 80, `score ${s}`);
      assert.match(await id('coach-line-0').innerText(), /beautiful morning · \d+/);
      assert.match(await id('coach-history-count').innerText(), /^1 run/);
      await shot('scored');
    });

    await check('each run is kept; Again sings one line', async () => {
      await id('coach-again-0').click();
      assert.match(await id('coach-mode').innerText(), /just “beautiful morning”/);
      await id('coach-start').click();
      await id('coach-live').waitFor({ timeout: 8000 });
      await page.waitForFunction(() => /^2 runs/.test(document.querySelector('[data-testid="coach-history-count"]')?.textContent ?? ''), null, { timeout: 15000 });
    });

    await check('a part with no melody is scored on the key', async () => {
      await id('coach-part-1').click();
      assert.match(await id('coach-mode').innerText(), /key of C/);
      await id('coach-start').click();
      await id('coach-live').waitFor({ timeout: 8000 });
      await page.waitForTimeout(2500);
      await id('coach-stop').click();
      await id('coach-score').waitFor({ timeout: 10000 });
      const s = await score();
      assert.ok(s >= 80, `key score ${s}`);
      assert.match(await id('coach-history-count').innerText(), /^1 run/);
      await shot('key');
    });

    assert.deepEqual(errors, []);
    console.log('PASS coach');
  } catch (e) {
    console.error('\nFAIL', e.message);
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
