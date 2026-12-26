/** One lesson all the way: read it, practice it, write a song with it, take it to an AI and back, and keep both versions. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const L = require('../src/core/studio/content/songcraft.json').find((l) => l.no === '3.4');

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', permissions: ['microphone', 'clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => (window.STANZA_OLD_PAGE = false));
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).last();
  const shot = async (n) => shots && (await page.waitForTimeout(900), await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const inView = async (loc) => {
    await page.waitForTimeout(900);
    const b = await loc.boundingBox();
    return b.y > 40 && b.y < 600;
  };
  const seen = (text) => page.getByText(text, { exact: true }).filter({ visible: true }).last();
  const HEART = 'I left the light on for you';
  let song;
  try {
    await page.goto(BASE + '/learn?track=songwriting');
    await id('way-mix').waitFor({ timeout: 30000 });
    await check('Learn offers three ways in', async () => {
      for (const w of ['textbook', 'practice', 'mix']) await id('way-' + w).waitFor();
      await shot('1-learn');
    });
    await check('the textbook says where each idea comes from', async () => {
      await page.goto(BASE + '/learn/lesson/' + L.id);
      await id('lesson-title').waitFor();
      assert.equal(await page.getByTestId('lesson-source').count(), 3);
      await shot('2-textbook');
    });
    await check('a wrong answer takes you back to the very passage', async () => {
      const wrong = (L.quiz[0][2] + 1) % 3;
      await id(`quiz-0-${wrong}`).click();
      await id('quiz-0-see').click();
      assert.ok(await inView(seen(L.quiz[0][5])));
      await page.goto(BASE + `/learn/lesson/${L.id}?at=${encodeURIComponent(L.covers[2][0])}`);
      await id('lesson-title').waitFor();
      await page.waitForTimeout(500);
      assert.ok(await inView(seen(L.covers[2][0])));
    });
    await check('a drill counts the changed words, keeps what you type, and remembers it was hard', async () => {
      await page.goto(BASE + '/learn/practice');
      await id('practice-one-word').click();
      await id('drill-box-0').fill('I will wait for you');
      await id('drill-box-1').click();
      assert.equal(await id('drill-box-1').inputValue(), 'I will wait for you');
      assert.match(await id('drill-count').innerText(), /the same so far/);
      await id('drill-box-1').fill('I would wait for you');
      assert.match(await id('drill-count').innerText(), /^One word/);
      await shot('3-drill');
      await page.waitForTimeout(400);
      await page.reload();
      await id('drill-box-1').waitFor();
      assert.equal(await id('drill-box-1').inputValue(), 'I would wait for you');
      await id('drill-hard').click();
      await id('drill-keep').click();
      await page.waitForTimeout(400);
      await page.goto(BASE + '/learn/practice');
      await id('practice-page').waitFor();
      assert.equal(await page.locator('[data-testid^="practice-"][role=button]').first().getAttribute('data-testid'), 'practice-one-word');
      await shot('4-practice');
    });
    await check('a Mix starts with something to write about, on the real page, and stays out of the way', async () => {
      await page.goto(BASE + '/mix/' + L.id);
      const a = await id('mix-idea').innerText();
      await id('mix-another').click();
      const idea = await id('mix-idea').innerText();
      assert.notEqual(a, idea);
      await shot('5-start');
      await id('mix-start').click();
      await page.waitForURL(/\/song\//);
      song = page.url().match(/song\/([^?]+)/)[1];
      assert.equal(await id('mix-prompt').innerText(), idea);
      await id('page-input-0').waitFor();
      assert.equal(await page.getByTestId('mix-step').count(), 0);
      await page.keyboard.type(`The bus was late again\n${HEART}\nThe kettle went cold`);
      await shot('6-writing');
      await id('page-done').click();
      await id('mix-step').waitFor();
      await shot('7-draft');
    });
    await check('you choose the line; the coach points at one spot', async () => {
      await id('mix-step').click();
      await id('heart-0-1').waitFor();
      await shot('8-heart');
      await id('heart-0-1').click();
      await id('note-once').waitFor();
      assert.match(await id('note-found').innerText(), /once/);
      assert.equal(await page.locator('[data-testid^="note-"][data-testid$="found"]').count(), 1);
      await shot('9-note');
    });
    await check('the fix is written on the page, with the ask in sight, and the note moves on', async () => {
      await id('coach-write').click();
      await id('page-input-0').waitFor();
      await page.keyboard.press('End');
      await id('page-done').click();
      await id('mix-step').waitFor();
      assert.match(await id('mix-step').innerText(), /Let it come back/);
      await shot('10-ask');
      await id('page-add-verse').click();
      await id('page-input-1').waitFor();
      await page.keyboard.type(`Your chair is gone now\n${HEART}`);
      await id('page-done').click();
      await id('mix-step').click();
      await id('note-meaning').waitFor();
      assert.match(await id('note-found').innerText(), /after 2 new lines/);
    });
    await check('the note opens its passage and its drill, and the song is still there', async () => {
      await id('coach-more').click();
      await id('coach-read').click();
      await id('lesson-title').waitFor();
      await page.goBack();
      await id('coach-drill').click();
      await id('drill-page').waitFor();
      await page.goBack();
      await id('coach-keep').click();
      await id('note-middle').waitFor();
      await id('coach-keep').click();
      await id('coach-over').waitFor();
      await shot('11-over');
    });
    await check('the prompt holds the song and the rules, and copies whole', async () => {
      await id('coach-ai').click();
      await id('ai-copy').click();
      const p = await page.evaluate(() => navigator.clipboard.readText());
      for (const x of ['[Verse 1]', HEART, 'One note at a time', 'smallest change']) assert.ok(p.includes(x), x);
      await shot('12-ai');
      await id('ai-paste').click();
      assert.equal(await page.getByTestId('ai-parts').count(), 0, 'its own prompt is not a song');
    });
    await check('the words come back as a new version, new lines marked, the rest left alone', async () => {
      await page.evaluate((h) => navigator.clipboard.writeText(`Here it is:\n\n**[Verse 2]**\n\nYour chair is by the road\n${h}\n\n[Bridge]\nSomebody took it by noon`), HEART);
      await id('ai-paste').click();
      await id('ai-parts').waitFor();
      await shot('13-back');
      const said = await id('ai-parts').innerText();
      assert.match(said, /2 lines are new/);
      assert.match(said, /Verse 1 isn’t in what you pasted, so it stays/);
      await id('ai-take').click();
      await id('coach-mix').waitFor();
    });
    await check('both versions stand side by side, and a lost line comes back', async () => {
      await id('coach-compare').click();
      await id('compare-page').waitFor();
      await id('now-0-0').waitFor();
      await shot('14-compare');
      await page.goto(BASE + '/song/' + song);
      await id('page-line-0-2').click();
      await id('page-input-0').waitFor();
      await page.keyboard.press('Control+A');
      await page.keyboard.type(`The bus was late again\n${HEART}`);
      await id('page-done').click();
      await page.waitForTimeout(500);
      await page.goto(BASE + '/mix/compare/' + song);
      await id('was-0-2').click();
      await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="now-0-2"]')].some((e) => e.textContent === 'The kettle went cold'));
    });
    await check('keeping it names both versions in the song and ends the Mix', async () => {
      await id('compare-title').fill('Light on');
      await id('compare-keep').click();
      await page.waitForURL(/\/song\//);
      await id('page-title').waitFor();
      assert.equal(await page.getByTestId('mix-step').filter({ visible: true }).count(), 0);
      await page.waitForTimeout(500);
      await page.goto(BASE + '/song/' + song + '?open=versions');
      for (const n of ['Raw draft', 'Before the new words', 'Developed']) await page.getByText(n).filter({ visible: true }).first().waitFor();
      await page.goto(BASE + '/mix/' + L.id);
      await id('mix-start').waitFor();
      await page.waitForTimeout(600);
      assert.equal(await page.getByTestId('mix-resume').count(), 0);
    });
    await check('one that was only sung asks for words first, and can be picked up again', async () => {
      await id('mix-own').click();
      await page.waitForURL(/\/song\//);
      const s = page.url().match(/song\/([^?]+)/)[1];
      await page.waitForTimeout(400);
      await page.goto(BASE + '/mix/song/' + s);
      await id('coach-write').waitFor();
      assert.match(await id('coach-mix').innerText(), /Put words to it first/);
      await page.goto(BASE + '/mix/' + L.id);
      await id('mix-resume').click();
      await page.waitForURL(new RegExp(s));
    });
    assert.deepEqual(errors, []);
    console.log('mix: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 900), errors.slice(0, 3), page.url());
    if (shots) await page.screenshot({ path: `${shots}/fail.png` });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
