/** The coach on the writing page: about one line or part in a sheet, or the whole song, and only when called. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const HEART = 'I left the light on for you';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(() => (window.STANZA_OLD_PAGE = false));
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).last();
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (n) => shots && (await wait(700), await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const hold = async (x) => {
    const b = await id(x).boundingBox();
    await page.mouse.move(b.x + 20, b.y + b.height / 2);
    await page.mouse.down();
    await wait(600);
    await page.mouse.up();
    await wait(400);
  };
  const say = (name) => id('dialog').getByRole('button', { name, exact: true }).click();
  const done = async () => {
    await id('page-done').click();
    await id('page-done').waitFor({ state: 'detached' });
  };
  const caret = () => page.evaluate(() => (document.activeElement?.tagName === 'TEXTAREA' ? [document.activeElement.dataset.testid, document.activeElement.selectionStart] : null));
  const sheetGone = () => page.getByTestId('coach-sheet').waitFor({ state: 'detached' });
  const words = () => page.locator('[data-testid^="page-line-"]').allInnerTexts();
  let song;
  try {
    await page.goto(BASE + '/write');
    await id('page-input-0').waitFor({ timeout: 30000 });
    song = page.url().match(/song\/([^?]+)/)[1];
    await page.keyboard.type(`The bus was late again\n${HEART}\nThe kettle went cold`);
    await done();
    await id('page-add-verse').click();
    await id('page-input-1').waitFor();
    await page.keyboard.type(`Your chair is gone now\n${HEART}`);
    await done();
    const before = await words();

    await check('hold a line: one note about it, over the page', async () => {
      await hold('page-line-1-1');
      await shot('1-menu');
      await say('Coach this');
      await id('spot-meaning').waitFor();
      assert.match(await id('spot-found').innerText(), /after 2 new lines/);
      await shot('2-sheet');
      await id('spot-next').click();
      await id('spot-over').waitFor();
      await id('spot-close').click();
      await sheetGone();
      assert.equal(await caret(), null, 'you were not writing, so nothing opens');
      assert.deepEqual(await words(), before);
    });
    await check('closing it puts you back on the word you were writing', async () => {
      await id('page-line-0-0').click();
      await id('page-input-0').waitFor();
      await page.keyboard.press('Control+Home');
      for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight');
      await wait(200);
      const at = await caret();
      assert.deepEqual(at, ['page-input-0', 7]);
      await hold('page-line-1-0');
      await say('Coach this');
      await id('spot-once').waitFor();
      await page.getByLabel('Close', { exact: true }).last().click({ position: { x: 100, y: 60 } });
      await sheetGone();
      await wait(500);
      assert.deepEqual(await caret(), at);
      await done();
    });
    await check('a part is coached by its name, and the fix is written on the page', async () => {
      await id('page-name-0').click();
      await say('Coach this');
      await id('spot-meaning').waitFor();
      await id('spot-write').click();
      await sheetGone();
      await wait(500);
      assert.ok(await caret());
      await done();
    });
    await check('the passage and the way to an AI are one tap further, and lead back to the song', async () => {
      await hold('page-line-0-0');
      await say('Coach this');
      await id('spot-more').click();
      await shot('3-more');
      await id('spot-read').click();
      await id('lesson-title').waitFor();
      await page.goBack();
      await hold('page-line-0-0');
      await say('Coach this');
      await id('spot-more').click();
      await id('spot-ai').click();
      await id('ai-copy').click();
      const p = await page.evaluate(() => navigator.clipboard.readText());
      assert.match(p, /Start with this spot: “The bus was late again” in Verse 1/);
      await page.evaluate(() => navigator.clipboard.writeText('[Verse 1]\nThe bus was early'));
      await id('ai-paste').click();
      await id('ai-take').click();
      await page.waitForURL(/\/song\//);
      await wait(500);
      assert.match((await words()).join('\n'), /The bus was early/);
      assert.equal(await page.getByTestId('mix-step').filter({ visible: true }).count(), 0);
    });
    await check('the whole song goes to the coach from behind the title, with no prompt, and backing out leaves no trace', async () => {
      await id('page-title').click();
      await id('behind-coach').waitFor();
      await shot('4-behind');
      await id('behind-coach').click();
      await id('heart-0-0').waitFor();
      await page.goBack();
      await id('page-title').waitFor();
      await wait(400);
      assert.equal(await page.getByTestId('mix-step').filter({ visible: true }).count(), 0);
    });
    await check('it is saved back into the same song, and how it was stays', async () => {
      await id('page-title').click();
      await id('behind-coach').click();
      await id('heart-1-1').click();
      await id('coach-write').click();
      await page.waitForURL(new RegExp(song));
      await done();
      await id('mix-step').click();
      await id('coach-compare').click();
      await id('compare-keep').click();
      await id('page-title').waitFor();
      await wait(500);
      assert.equal(await page.getByTestId('mix-step').filter({ visible: true }).count(), 0);
      await page.goto(BASE + `/song/${song}?open=versions`);
      for (const n of ['Before the coach', 'With the coach']) await page.getByText(n).filter({ visible: true }).first().waitFor();
    });
    await check('the way back closes with its x, stays closed, and the coach is still behind the title', async () => {
      await page.goto(BASE + '/song/' + song);
      await id('page-title').click();
      await id('behind-coach').click();
      await id('heart-0-0').click();
      await id('coach-write').click();
      await page.waitForURL(new RegExp(song));
      await done();
      await id('mix-step').waitFor();
      await shot('6-way-back');
      await id('mix-hide').click();
      await id('mix-step').waitFor({ state: 'detached' });
      await shot('7-hidden');
      await page.goto(BASE + '/song/' + song);
      await id('page-title').waitFor();
      await wait(600);
      assert.equal(await page.getByTestId('mix-step').filter({ visible: true }).count(), 0);
      await id('page-title').click();
      await id('behind-coach').click();
      // the same session, where it was
      await id('coach-write').waitFor();
      await id('coach-more').click();
      await id('coach-leave').click();
      await id('page-title').waitFor();
    });
    await check('you can stop halfway and the page is quiet again', async () => {
      await page.goto(BASE + '/song/' + song);
      await id('page-title').click();
      await id('behind-coach').click();
      await id('heart-0-0').click();
      await id('coach-more').click();
      await id('coach-leave').click();
      await id('page-title').waitFor();
      await wait(400);
      assert.equal(await page.getByTestId('mix-step').filter({ visible: true }).count(), 0);
    });
    assert.deepEqual(errors, []);
    console.log('coachthis: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 900), errors.slice(0, 3), page.url());
    if (shots) await page.screenshot({ path: `${shots}/fail.png` });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
