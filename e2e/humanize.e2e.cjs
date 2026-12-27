/** Importing over a song that is under way, and typing out what was pasted in the replay. */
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
  const drag = async (f, g) => {
    const b = await id('replay-range').boundingBox();
    await page.mouse.move(b.x + b.width * f, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * g, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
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
      await id('import-more').click();
      await id('import-human').waitFor();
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
    let was = 0;
    const length = async () => {
      const [, a, b] = (await id('replay-time').innerText()).match(/\/ (\d+):(\d+)/);
      return a * 60 + +b;
    };
    await check('the replay kept what came before the import', async () => {
      await behind('replay');
      await id('replay-caption').waitFor();
      await wait(700); // the sheet slides up
      await frac('replay-slider', 0.2);
      assert.match(await words(), /my own/);
      assert.doesNotMatch(await words(), /Traveling/);
      was = await length();
    });
    await check('a part with nothing pasted in it has nothing to humanize', async () => {
      await id('replay-menu').click();
      await id('choice-human').click();
      await id('replay-part').waitFor();
      assert.match(await id('replay-part-what').innerText(), /pastes? in this part/);
      await wait(300);
      await shot('2-highlight');
      const a = await id('replay-from').boundingBox();
      const r = await id('replay-range').boundingBox();
      await drag((a.x + a.width / 2 - r.x) / r.width, 0);
      await drag(0.99, 0.12);
      assert.match(await id('replay-part-what').innerText(), /Nothing was pasted/);
      assert.equal(await id('replay-humanize').isDisabled(), true);
      await shot('3-nothing');
    });
    await check('a highlighted paste is typed out, letter by letter, after the real writing', async () => {
      const b = await id('replay-to').boundingBox();
      const r = await id('replay-range').boundingBox();
      await drag((b.x + b.width / 2 - r.x) / r.width, 1);
      assert.equal(await id('replay-humanize').isDisabled(), false);
      await id('replay-humanize').click();
      await id('replay-play').waitFor();
      assert.match(await id('replay-play').innerText(), /Pause/);
      await wait(2500);
      await shot('4-typing');
      await id('replay-play').click();
      const seen = new Set();
      for (let i = 1; i < 20; i++) {
        await frac('replay-slider', i / 20);
        seen.add((await words()).length);
      }
      assert.ok(seen.size > 12, `${[...seen]}`);
      assert.ok((await length()) > was + 30, `${was} → ${await length()}`);
      await frac('replay-slider', 0.999);
      assert.match(await words(), /my own first line[\s\S]*toil nor danger[\s\S]*going over Jordan/);
    });
    await check('it can go back to how it really went', async () => {
      await id('replay-menu').click();
      await id('choice-human').click();
      await drag(0.99, 1);
      await id('replay-real').click();
      await page.getByText('Back to how it really went').waitFor();
      await wait(200);
      assert.equal(await length(), was);
    });
    assert.deepEqual(errors, []);
    console.log('humanize: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 700), errors.slice(0, 3));
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
