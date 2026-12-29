/** Importing over a song that is under way: the words are replaced, can come back, and the replay keeps both. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

const NEW = `[Verse]
my own first line
I am a poor wayfaring stranger
Traveling through this world of woe
Yet there is no sickness, toil nor danger

[Chorus]
I am going there to see my father
I am only going over Jordan`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', deviceScaleFactor: Number(process.env.SHOT_SCALE || 1) });
  await ctx.addInitScript(() => (window.STANZA_OLD_PAGE = false));
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const wait = (ms) => page.waitForTimeout(ms);
  const shot = async (n) => shots && (await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const behind = async (what) => {
    await id('page-title').click();
    await id('behind-rest').click();
    await id(`behind-${what}`).click();
  };
  const words = () => id('replay-view').innerText();
  const frac = async (x, f) => {
    const b = await id(x).boundingBox();
    await page.mouse.click(b.x + b.width * f, b.y + b.height / 2);
    await wait(150);
  };
  try {
    await page.goto(BASE + '/write');
    await id('page-line-0').or(id('page-input-0')).first().waitFor({ timeout: 30000 });
    if (!(await page.getByTestId('page-input-0').count())) await id('page-line-0').click();
    for (const w of ['my own', ' first line', '\nsomething I will', ' throw away']) {
      await page.keyboard.type(w, { delay: 15 });
      await wait(1000);
    }
    await id('page-done').click();

    await check('importing into a song that is under way replaces its words', async () => {
      await behind('import');
      await id('import-text').fill(NEW);
      await id('import-analyse').click();
      await id('import-what').waitFor();
      assert.match(await id('import-what').innerText(), /replace the words/);
      await id('import-at-end').waitFor();
      await shot('1-import');
      await id('import-confirm').click();
      await page.getByText('New words in').waitFor();
      await wait(500);
      const all = await page.locator('[data-testid^="page-line-"]').allInnerTexts();
      assert.ok(all.join('\n').includes('Traveling through this world of woe'), all.join('|'));
      assert.ok(!all.join('\n').includes('throw away'), all.join('|'));
      assert.equal(all.filter((x) => /my own first line/.test(x)).length, 1);
    });
    await check('undo brings the old words back; importing again', async () => {
      await id('toast-action').click();
      await page.getByText('throw away').first().waitFor();
      assert.equal(await page.getByText('Traveling through').count(), 0);
      await wait(900);
      await behind('import');
      await id('import-text').fill(NEW);
      await id('import-analyse').click();
      await id('import-confirm').click();
      await page.getByText('Traveling through').first().waitFor();
      await wait(1200);
    });
    await check('the replay kept what came before the import', async () => {
      await behind('replay');
      await id('replay-caption').waitFor();
      await wait(700); // the sheet slides up
      await frac('replay-slider', 0.2);
      assert.match(await words(), /my own/);
      assert.doesNotMatch(await words(), /Traveling/);
    });
    await check('and ends on the new words', async () => {
      await frac('replay-slider', 0.999);
      assert.match(await words(), /my own first line[\s\S]*toil nor danger[\s\S]*going over Jordan/);
      assert.equal(await page.getByText(/humanize/i).count(), 0);
      await shot('2-replay');
    });
    assert.deepEqual(errors, []);
    console.log('importover: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 700), errors.slice(0, 3));
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
