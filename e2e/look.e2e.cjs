/** The whole song, counted: what stands out, what to keep, the numbers, an opinion to go and get, and the lessons behind it. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const ODD = 'I counted every single window on the way back home from your mother’s';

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
  const done = async () => {
    await id('page-done').click();
    await id('page-done').waitFor({ state: 'detached' });
  };
  try {
    await page.goto(BASE + '/write');
    await id('page-input-0').waitFor({ timeout: 30000 });
    const song = page.url().match(/song\/([^?]+)/)[1];
    await page.keyboard.type(`The car was cold\nI feel so lonely and empty\n${ODD}\nThe sky was low`);
    await done();
    await id('page-add-verse').click();
    await id('page-input-1').waitFor();
    await page.keyboard.type(`You set my heart on fire\n${ODD}`);
    await done();

    await check('from a line to the whole song: a few things, and one of them is to keep', async () => {
      const b = await id('page-line-0-1').boundingBox();
      await page.mouse.move(b.x + 20, b.y + b.height / 2);
      await page.mouse.down();
      await wait(600);
      await page.mouse.up();
      await wait(400);
      await id('dialog').getByRole('button', { name: 'Coach this', exact: true }).click();
      await page.getByTestId(/^spot-named-/).waitFor();
      await shot('1-sheet');
      await id('spot-more').click();
      await id('spot-look').click();
      await id('look-page').waitFor();
      await page.waitForURL(new RegExp(`/mix/look/${song}`));
      assert.ok((await page.getByTestId('look-item').count()) <= 3);
      assert.match(await id('look-page').innerText(), /Keep this/);
      assert.match(await id('look-page').innerText(), /no score/);
      await shot('2-look');
    });
    await check('one opens to a question, its passage and its drill', async () => {
      await id('look-named').getByTestId('look-item').click();
      assert.match(await id('look-ask').innerText(), /camera/);
      await shot('3-open');
      await id('look-read').click();
      await id('lesson-title').waitFor();
      assert.match(await id('lesson-title').innerText(), /Show, don’t name/);
      await page.goBack();
      await id('look-drill').click();
      await id('drill-page').waitFor();
      await page.goBack();
      await id('look-page').waitFor();
    });
    await check('the numbers are there when you want them', async () => {
      assert.equal(await page.getByTestId('look-table').count(), 0);
      await id('look-numbers').click();
      assert.match(await id('look-table').innerText(), /6 lines are sung\. 5 of them are different/);
      await id('look-numbers').scrollIntoViewIfNeeded();
      await shot('4-numbers');
    });
    await check('the prompt asks for an opinion, and says which part is counted', async () => {
      await id('look-ai').click();
      await id('ai-page').waitFor();
      await id('ai-copy').click();
      const p = await page.evaluate(() => navigator.clipboard.readText());
      for (const x of ['My opinion:', 'facts, not opinions', '6 lines are sung', ODD]) assert.ok(p.includes(x), x);
      await shot('5-ai');
      await page.goBack();
    });
    await check('it goes to the line on the page', async () => {
      await id('look-page').waitFor();
      await id('look-write').click();
      await page.waitForURL(new RegExp(`/song/${song}`));
      await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA');
      assert.match(await page.evaluate(() => document.activeElement.value), /lonely and empty/);
    });
    await check('a song with no words has nothing to count', async () => {
      await page.goto(BASE + '/mix/song-3-4');
      await id('mix-own').click();
      await page.waitForURL(/\/song\/(?!song-)/);
      const empty = page.url().match(/song\/([^?]+)/)[1];
      await page.goto(`${BASE}/mix/look/${empty}`);
      await page.getByText('Put words to it first').waitFor();
    });
    await check('practice shows a few and then all, and a Mix leads to the others', async () => {
      await page.goto(BASE + '/learn/practice');
      const n = () => page.locator('[data-testid^="practice-"][role=button]:not([data-testid="practice-all"])').count();
      await id('practice-all').waitFor();
      assert.equal(await n(), 4);
      await shot('6-practice');
      await id('practice-all').click();
      assert.equal(await n(), 20);
      await page.goto(BASE + '/mix/song-3-4');
      await id('mix-others').click();
      await shot('7-mixes');
      await id('mix-to-song-4-12').click();
      await page.getByText('Car Radio').first().waitFor();
    });
    await check('a lesson says where it comes from, and what has no source', async () => {
      await page.goto(BASE + '/learn/lesson/song-3-3');
      await id('lesson-unsourced').waitFor();
      assert.ok((await page.getByTestId('lesson-source').count()) >= 3);
      await shot('8-lesson');
    });
    assert.deepEqual(errors, []);
    console.log('look: all good');
  } catch (e) {
    console.log('FAILED', e.message, errors);
    if (shots) await page.screenshot({ path: `${shots}/fail.png` });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
