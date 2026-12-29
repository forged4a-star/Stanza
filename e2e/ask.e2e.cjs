/** Asking for rhymes, echoes and counts, which then leave; and older drafts, a line at a time. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1 });
  await context.addInitScript(() => (window.STANZA_OLD_PAGE = false));
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x);
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (n) => shots && (await page.screenshot({ path: `${shots}/ask-${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const lines = async (s = 0) => (await page.locator(`[data-testid^="page-line-${s}-"]`).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))) ;
  const done = async () => {
    await id('page-done').click();
    await id('page-done').waitFor({ state: 'detached' });
  };
  const counts = async () => (await id('page-count').allInnerTexts()).map(Number);
  const reload = async () => {
    await wait(500);
    await page.reload();
    await id('page-line-0-0').waitFor({ timeout: 30000 });
    await wait(500);
  };
  const drafts = async () => {
    await id('page-more').click();
    await id('behind-rest').click();
      await id('behind-versions').click();
    await id('draft-page').waitFor();
  };

  try {
    await page.goto(BASE + '/write');
    await id('page-input-0').waitFor({ timeout: 30000 });

    await check('nothing to ask about on a blank page, and nothing shown until asked', async () => {
      assert.equal(await id('page-ask').count(), 0);
      await page.keyboard.type('I walk the road back home\nno one left to roam\n');
      await id('page-ask').waitFor();
      assert.equal(await id('page-count').count(), 0);
      assert.equal(await id('ask-strip').count(), 0);
    });

    await check('ask on an empty line answers for the line above, and typing goes on', async () => {
      await id('page-ask').click();
      await id('ask-strip').waitFor();
      await wait(500);
      const said = await id('ask-strip').innerText();
      assert.match(said, /rhymes with roam/);
      assert.match(said, /home/);
      assert.deepEqual(await counts(), [6, 5]);
      await page.keyboard.type('only the foam');
      assert.deepEqual(await counts(), [6, 5, 4], 'counts follow what you type');
      assert.match(await id('page-input-0').inputValue(), /only the foam$/, 'the caret never left');
      const box = await id('ask-strip').boundingBox();
      const bar = await id('page-done').boundingBox();
      assert.ok(box.y + box.height <= bar.y + 2, 'the answer sits above the bar');
      await shot('typing');
    });

    await check('the glowing letters sit exactly on the words', async () => {
      const off = await page.evaluate(() => {
        const input = document.querySelector('[data-testid="page-input-0"]').getBoundingClientRect();
        const lit = [...document.querySelectorAll('[aria-hidden="true"]')].filter((e) => e.textContent.startsWith('I walk'));
        return lit.map((e) => [e.getBoundingClientRect().x - input.x, e.getBoundingClientRect().y - input.y]);
      });
      assert.ok(off.length && off.some(([x, y]) => Math.abs(x) < 1 && Math.abs(y) < 1), JSON.stringify(off));
    });

    await check('“enough” sends it away', async () => {
      await id('page-ask').click();
      await id('ask-strip').waitFor({ state: 'detached' });
      assert.equal(await id('page-count').count(), 0);
    });

    await check('it leaves by itself', async () => {
      await id('page-ask').click();
      await id('ask-strip').waitFor();
      await done();
      await wait(600);
      assert.equal(await id('ask-strip').count(), 1, 'still there after done');
      await shot('idle');
      await id('ask-strip').waitFor({ state: 'detached', timeout: 25000 });
      assert.equal(await id('page-count').count(), 0);
    });

    await check('hold a line for its rhymes, and tap the answer for all of them', async () => {
      const b = await id('page-line-0-0').boundingBox();
      await page.mouse.move(b.x + 60, b.y + b.height / 2);
      await page.mouse.down();
      await wait(600);
      await page.mouse.up();
      await id('dialog').getByRole('button', { name: /Rhymes for “home”/ }).click();
      await id('ask-strip').waitFor();
      await wait(500);
      await id('ask-strip').click();
      await page.getByText('Near', { exact: true }).first().waitFor();
      await page.keyboard.press('Escape');
    });

    await check('no older drafts at first', async () => {
      await reload();
      await drafts();
      await page.getByText('Nothing older yet').waitFor();
      await id('drafts-back').click();
      await id('page-more').waitFor();
    });

    await check('an older draft: what is still here is dim, what changed can come back', async () => {
      // one line rewritten, one cut
      await id('page-line-0-1').click();
      await id('page-input-0').waitFor();
      await id('page-input-0').fill('I walk the road back home\nnobody left out here\nonly the foam');
      await done();
      const b = await id('page-line-0-2').boundingBox();
      await page.mouse.move(b.x + 150, b.y + 15);
      await page.mouse.down();
      await page.mouse.move(b.x + 60, b.y + 17, { steps: 5 });
      await page.mouse.move(b.x - 20, b.y + 17, { steps: 5 });
      await page.mouse.up();
      await wait(500);
      assert.deepEqual(await lines(), ['I walk the road back home', 'nobody left out here']);
      await drafts();
      await id('draft-line-0-0').waitFor();
      assert.equal(await id('draft-line-0-0').getAttribute('role'), null, 'still in the song: nothing to tap');
      assert.match(await id('draft-line-0-1').innerText(), /no one left to roam\s+now: nobody left out here/);
      await shot('draft');
      await id('draft-line-0-2').click();
      assert.match(await id('draft-hint').innerText(), /Back in verse/);
      await shot('back');
      await id('draft-line-0-1').click();
      await id('drafts-back').click();
      await id('page-more').waitFor();
      assert.deepEqual(await lines(), ['I walk the road back home', 'no one left to roam', 'only the foam']);
    });

    await check('undo puts it back the way it was, and it is all still there after a restart', async () => {
      await reload();
      assert.deepEqual(await lines(), ['I walk the road back home', 'no one left to roam', 'only the foam']);
      await id('page-line-0-0').click();
      await id('page-input-0').waitFor();
      await id('page-input-0').fill('Changed again\nno one left to roam\nonly the foam');
      await done();
      await drafts();
      await id('draft-line-0-0').click();
      await id('draft-undo').click();
      await id('drafts-back').click();
      await id('page-more').waitFor();
      assert.equal((await lines())[0], 'Changed again');
    });

    await check('the whole draft can come back, and today’s words become a draft', async () => {
      await drafts();
      await id('draft-all').click();
      await id('dialog').getByRole('button', { name: 'Bring it back' }).click();
      await id('page-more').waitFor();
      await wait(400);
      assert.equal((await lines())[0], 'I walk the road back home');
      await drafts();
      await page.getByText('Changed again', { exact: true }).waitFor();
      await id('drafts-back').click();
    });

    assert.deepEqual(errors, []);
    console.log('\nAsk e2e: all checks passed');
  } catch (e) {
    console.log('FAILED');
    await page.screenshot({ path: `${process.env.LOGS || '/tmp'}/ask-failure.png` }).catch(() => {});
    console.error(e);
    console.log(errors.slice(0, 8).join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
