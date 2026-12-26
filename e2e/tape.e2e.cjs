/** The tape beside the words: singing first, finding words after, marking lines, and scraps. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { hum, write } = require('./fixtures.cjs');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

// two sung phrases with a breath between them, then a rest, round and round
const phrase = (n) => hum([[60, 0.4], [62, 0.4], [64, 0.5], [n, 0.5]]);
const quiet = (s) => new Array(Math.round(44100 * s)).fill(0);
const voice = write('tape', [...quiet(0.8), ...phrase(65), ...quiet(1), ...phrase(60), ...quiet(1.2)]);

(async () => {
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', `--use-file-for-fake-audio-capture=${voice}`],
  });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], deviceScaleFactor: shots ? 2 : 1 });
  await context.addInitScript(() => (window.STANZA_OLD_PAGE = false));
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x);
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (n) => shots && (await page.screenshot({ path: `${shots}/tape-${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const strips = () => page.locator('[data-testid^="tape-"]:not([data-testid="tape-live"])');
  const lines = async (s = 0) => (await page.locator(`[data-testid^="page-line-${s}-"]`).allInnerTexts()).map((x) => x.trim());
  const done = async () => {
    await id('page-done').click();
    await id('page-done').waitFor({ state: 'detached' });
  };
  const record = async (ms) => {
    await id('record').click();
    await page.getByRole('button', { name: 'Stop and save' }).waitFor();
    await wait(ms);
    await id('record').click();
    await page.getByRole('button', { name: 'Record', exact: true }).waitFor();
    await wait(300);
  };
  const swipe = async (loc, dx) => {
    const b = await loc.boundingBox();
    const y = b.y + b.height / 2;
    await page.mouse.move(b.x + 150, y);
    await page.mouse.down();
    await page.mouse.move(b.x + 150 + dx / 2, y + 3, { steps: 5 });
    await page.mouse.move(b.x + 150 + dx, y + 3, { steps: 5 });
    if (Math.abs(dx) > 90) await shot('swipe');
    await page.mouse.up();
    await wait(450);
  };

  try {
    await page.goto(BASE + '/write');
    await id('page-input-0').waitFor({ timeout: 30000 });

    await check('no takes: no tape column, the words start at the edge', async () => {
      assert.equal(await strips().count(), 0);
      const b = await id('page-name-0').boundingBox();
      assert.ok(b.x < 30, `starts at ${b.x}`);
      await done();
    });

    await check('sing first: every phrase becomes a line waiting for words', async () => {
      await id('record').click();
      await page.getByRole('button', { name: 'Stop and save' }).waitFor();
      await wait(2500);
      assert.match(await id('page-hint').innerText(), /0:0\d.*Sing\. Words can wait\./);
      await id('tape-live').waitFor();
      await shot('singing');
      await wait(3600);
      await id('record').click();
      await page.getByRole('button', { name: 'Record', exact: true }).waitFor();
      await strips().nth(1).waitFor();
      const all = await lines();
      assert.ok(all.length >= 2 && all.length <= 3 && all.every((x) => x === 'no words yet'), JSON.stringify(all));
      assert.equal(await strips().count(), all.length);
      await shot('sung');
    });

    await check('tap a wordless line: it repeats while you type, and Enter goes on to the next', async () => {
      const before = (await lines()).length;
      await id('page-line-0-0').click();
      await id('page-input-0').waitFor();
      await page.getByRole('button', { name: 'Stop repeating' }).waitFor();
      assert.match(await id('page-hint').innerText(), /repeats/);
      await page.keyboard.type('I know dark clouds', { delay: 15 });
      await shot('finding');
      const first = await page.getByRole('button', { name: 'Stop repeating' }).getAttribute('data-testid');
      await page.keyboard.press('Enter');
      await wait(300);
      await page.keyboard.type('will gather', { delay: 15 });
      const second = await page.getByRole('button', { name: 'Stop repeating' }).getAttribute('data-testid');
      assert.notEqual(second, first, 'the loop moves with you');
      await done();
      const after = await lines();
      assert.equal(after.length, before);
      assert.deepEqual(after.slice(0, 2), ['I know dark clouds', 'will gather']);
      assert.equal(await page.getByRole('button', { name: 'Stop repeating' }).count(), 0, 'done stops the loop');
    });

    await check('the tape is still there after the app is closed', async () => {
      const n = await strips().count();
      await wait(500);
      await page.reload();
      await strips().first().waitFor({ timeout: 30000 });
      await wait(400);
      assert.equal(await strips().count(), n);
      assert.equal((await lines())[0], 'I know dark clouds');
    });

    await check('a strip plays round and round until you tap it again', async () => {
      await strips().first().click();
      await page.getByRole('button', { name: 'Stop repeating' }).waitFor();
      await wait(3500);
      await page.getByRole('button', { name: 'Stop repeating' }).click();
      await id('page-listen').waitFor();
    });

    await check('sing a whole take onto one line, then mark where lines end while listening', async () => {
      await id('page-add-verse').click();
      await id('page-input-1').waitFor();
      await wait(200);
      await page.keyboard.type('one long line');
      const n = await strips().count();
      await record(5200);
      assert.equal(await strips().count(), n + 1, 'a line with words takes all of it');
      await done();
      await id('page-listen').click();
      await page.waitForFunction(() => {
        const box = document.querySelector('[data-testid="page-section-1"]');
        return box && /rgb/.test([...box.querySelectorAll('[data-testid^="tape-"] div')].map((d) => getComputedStyle(d).backgroundColor).join()) && new Set([...box.querySelectorAll('[data-testid^="tape-"] div')].map((d) => getComputedStyle(d).backgroundColor)).size > 1;
      }, null, { timeout: 20000 });
      await wait(1500);
      await shot('listening');
      await id('page-new-line').click();
      await wait(300);
      assert.deepEqual(await lines(1), ['one long line', 'no words yet']);
      assert.equal(await strips().count(), n + 2);
      await id('page-stop').click();
      await id('page-listen').waitFor();
    });

    await check('swipe a line away: kept in scraps, and undo brings it back with its tape', async () => {
      const n = await strips().count();
      await swipe(id('page-line-0-1'), 50);
      assert.equal((await lines())[1], 'will gather', 'a small drag changes nothing');
      await swipe(id('page-line-0-1'), -170);
      assert.ok(!(await lines()).includes('will gather'));
      assert.match(await id('page-hint').innerText(), /Kept in scraps/);
      await id('page-undo').click();
      await wait(300);
      assert.equal((await lines())[1], 'will gather');
      assert.equal(await strips().count(), n);
    });

    await check('a scrap can be pulled into another song', async () => {
      await swipe(id('page-line-0-1'), 170);
      await id('page-undo').waitFor();
      await wait(500);
      await page.goto(BASE + '/library');
      await id('new-song').click({ timeout: 30000 });
      await id('page-input-0').waitFor();
      await done();
      await id('page-more').click();
      await id('behind-scraps').click();
      await id('scrap-0').waitFor();
      await shot('scraps');
      assert.match(await id('scrap-0').innerText(), /will gather/);
      await id('scrap-0').click();
      await page.waitForURL('**/song/**');
      await wait(500);
      if (await id('page-done').count()) await done();
      assert.deepEqual(await lines(), ['will gather']);
      await id('page-more').click();
      await id('behind-scraps').click();
      await page.getByText('Nothing here yet').waitFor();
      await id('scraps-back').click();
    });

    await check('holding a line: its takes can be taken off and put back', async () => {
      await id('page-line-0-0').click();
      await id('page-input-0').waitFor();
      await record(1800);
      await done();
      assert.equal(await strips().count(), 1);
      const hold = async () => {
        const b = await id('page-line-0-0').boundingBox();
        await page.mouse.move(b.x + 90, b.y + b.height / 2);
        await page.mouse.down();
        await wait(600);
        await page.mouse.up();
        await id('dialog').waitFor();
        await wait(300);
      };
      await hold();
      await shot('line');
      await id('dialog').getByRole('button', { name: 'Takes' }).click();
      await id('dialog').getByRole('button', { name: 'None' }).click();
      await wait(300);
      assert.equal(await strips().count(), 0);
      await hold();
      await id('dialog').getByRole('button', { name: 'Takes' }).click();
      await id('dialog').getByRole('button', { name: /take 1/ }).click();
      await strips().first().waitFor();
    });

    await check('with nothing chosen, singing makes a new part at the end', async () => {
      await wait(500);
      await page.reload();
      await id('page-line-0-0').waitFor({ timeout: 30000 });
      await record(4200);
      assert.equal(await id('page-name-1').innerText(), 'just sung');
      assert.ok((await lines(1)).every((x) => x === 'no words yet'));
    });

    assert.deepEqual(errors, []);
    console.log('\nTape e2e: all checks passed');
  } catch (e) {
    console.log('FAILED');
    await page.screenshot({ path: `${process.env.LOGS || '/tmp'}/tape-failure.png` }).catch(() => {});
    console.error(e);
    console.log(errors.slice(0, 8).join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
