/** Learn: finish a lesson, a miss comes back in the daily review, a play-it task listens to the piano, search finds terms. */
const { chromium } = require('playwright');
const { openEditor } = require('./nav.cjs');
const assert = require('node:assert/strict');
const LESSONS = require('../src/core/studio/content/lessons.json');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const plain = (h) => h.replace(/<\/?(b|em)>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'dark' })).newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const shot = async (n) => shots && (await page.waitForTimeout(250), await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const L = LESSONS[0];
  try {
    await page.goto(BASE + '/worlds');
    await id('worlds-page').waitFor({ timeout: 30000 });
    await page.goto(BASE + '/learn');
    await id('learn-page').waitFor();
    await check('a new person starts at the first lesson, with nothing to review', async () => {
      assert.match(await id('learn-review').innerText(), /Starts after your first/);
      await shot('learn');
      await id('learn-continue').click();
      assert.equal(await id('lesson-title').innerText(), L.t);
      await shot('lesson');
    });
    await check('a wrong answer explains itself; the lesson is not finished until all are right', async () => {
      const wrong = (L.quiz[0][2] + 1) % L.quiz[0][1].length;
      await id(`quiz-0-${wrong}`).click();
      assert.match(await id('quiz-0-why').innerText(), /Not this time[\s\S]*You chose[\s\S]*Why/);
      await shot('quiz');
      for (let i = 1; i < L.quiz.length; i++) await id(`quiz-${i}-${L.quiz[i][2]}`).click();
      assert.match(await id('lesson-result').innerText(), new RegExp(`${L.quiz.length - 1} of ${L.quiz.length} right`));
      assert.match(await id('lesson-done').innerText(), /Mark as finished/);
      await id('lesson-retry').click();
      await id(`quiz-0-${L.quiz[0][2]}`).click();
      assert.match(await id('lesson-result').innerText(), /This lesson is finished/);
      assert.match(await id('lesson-done').innerText(), /Mark as unread/);
    });
    await check('the miss comes back in the daily review, even after a restart', async () => {
      await page.waitForTimeout(300);
      await page.goto(BASE + '/learn/review');
      await id('review-start').click();
      const all = LESSONS.flatMap((l) => [...l.quiz, ...l.body.filter((b) => b.check).map((b) => b.check)]);
      let saw = false;
      for (let n = 0; n < 12; n++) {
        const text = await id('review-page').innerText();
        const q = all.find((x) => text.includes(plain(x[0])));
        assert.ok(q, 'an unknown question');
        if (q[0] === L.quiz[0][0]) saw = true;
        const opts = await page.getByTestId(/^review-q-\d$/).all();
        for (const o of opts) if ((await o.innerText()).trim() === plain(q[1][q[2]])) { await o.click(); break; }
        assert.match(await id('review-q-why').innerText(), /Correct/);
        if (n === 0) await shot('review');
        const last = /See results/.test(await id('review-next').innerText());
        await id('review-next').click();
        if (last) break;
      }
      assert.ok(saw);
      assert.match(await id('review-title').innerText(), /out of/);
      await id('review-out').click();
      assert.match(await id('learn-review').innerText(), /Done for today/);
    });
    await check('a play-it task listens to the piano, and lets go of it when you leave', async () => {
      const T = LESSONS.find((l) => l.body.some((b) => b.task && b.task.seq));
      await page.goto(BASE + '/learn/lesson/' + T.id);
      await id('task-open').click();
      await id('key-60').waitFor();
      const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
      const seq = T.body.find((b) => b.task && b.task.seq).task.seq.split(' ').map((n) => PC[n.replace(/\d/g, '')]);
      let m = 59;
      for (const pc of seq) {
        do m++; while (m % 12 !== pc);
        if (!(await page.getByTestId(`key-${m}`).count())) { await id('octave-up').click().catch(() => {}); }
        const b = await id(`key-${m}`).boundingBox();
        await page.mouse.move(b.x + b.width / 2, b.y + b.height - 12);
        await page.mouse.down();
        await page.waitForTimeout(40);
        await page.mouse.up();
      }
      assert.match(await id('task-msg').innerText(), /That’s it/);
      await shot('task');
      await id('learn-back').click();
      await id('learn-page').waitFor();
      await page.getByTestId('keyboard').waitFor({ state: 'hidden', timeout: 3000 });
    });
    await check('one search finds terms, lessons and your own words', async () => {
      await page.goto(BASE + '/write');
      await id('lyric-page').waitFor();
      await openEditor(page, 'line-0-0-text', 'section-0-input');
      await id('section-0-input').fill('cadence of the rain');
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.waitForTimeout(900);
      await page.goto(BASE + '/search');
      await id('world-search-input').fill('cadence');
      await id('hit-term-Cadence').waitFor();
      await page.getByTestId(/^hit-song-/).first().waitFor();
      await shot('search');
      await id('hit-term-Cadence').click();
      await id('lesson-title').waitFor();
    });
    await check('one progress page holds writing and practice, with one streak', async () => {
      await page.goto(BASE + '/progress');
      await id('writing-stats').waitFor();
      await page.waitForFunction(() => /1 day/.test(document.querySelector('[data-testid="stat-streak"]')?.textContent ?? ''));
      assert.match(await id('stat-lessons').innerText(), /1 of 44/);
      await shot('progress');
    });
    assert.deepEqual(errors, []);
    console.log('learn: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 700), errors.slice(0, 3));
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
