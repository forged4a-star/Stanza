/** Draft mode: a clean black page with one Tools menu; switching views keeps every word. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 400, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x);
  let n = 0;
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const shown = async (x) => (await id(x).count()) > 0 && (await id(x).first().isVisible());

  try {
    await page.goto(BASE + '/home');
    await id('home').waitFor({ timeout: 30000 });

    await check('Draft on Home opens a clean black page: no sections, no tab bar', async () => {
      await id('world-menu').click();
      await id('choice-draft').click();
      await id('draft-text-0').waitFor({ timeout: 15000 });
      const bg = await id('draft').evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.equal(bg, 'rgb(0, 0, 0)');
      assert.ok(!(await shown('open-chords')), 'tab bar hidden');
      assert.ok(!(await shown('section-0-menu')), 'no section header');
      assert.ok(!(await shown('open-words')), 'no tool strip');
      await id('song-title').fill('Rough Idea');
      await id('draft-text-0').fill('first thought in the dark\nsecond line here\n\nafter a gap it keeps going');
      await page.waitForTimeout(900);
      await shot('draft');
    });

    await check('every tool is in one Tools menu, and you come back to the draft', async () => {
      await id('draft-tools').click();
      await id('draft-tool-words').waitFor({ timeout: 5000 });
      await page.waitForTimeout(400);
      for (const t of ['words', 'sound', 'cards', 'import', 'record', 'takes', 'music', 'shape', 'song', 'sections']) assert.ok(await shown(`draft-tool-${t}`), t);
      await shot('tools');
      await id('draft-tool-music').click();
      await id('chords-sheet').waitFor();
      await id('back-to-draft').click();
      await id('draft-text-0').waitFor();
      assert.match(await id('draft-text-0').inputValue(), /after a gap/);
    });

    await check('show sections: the same words in the full view, and back to the draft', async () => {
      await id('draft-tools').click();
      await id('draft-tool-sections').waitFor();
      await page.waitForTimeout(400);
      await id('draft-tool-sections').click();
      await id('lyric-page').waitFor();
      const words = await id('lyric-page').innerText();
      assert.match(words, /first thought in the dark/);
      assert.match(words, /after a gap it keeps going/);
      assert.ok(await shown('open-chords'));
      // Draft mode sits under More in the calm layout
      await id('more-song').click();
      await id('toggle-draft').click();
      await id('draft-text-0').waitFor();
      assert.equal(await id('draft-text-0').inputValue(), 'first thought in the dark\nsecond line here\n\nafter a gap it keeps going');
    });

    await check('the draft is kept after a reload, still in draft mode', async () => {
      await page.waitForTimeout(800);
      await page.reload();
      await id('draft-text-0').waitFor({ timeout: 30000 });
      assert.match(await id('draft-text-0').inputValue(), /second line here/);
      assert.equal(await id('song-title').inputValue(), 'Rough Idea');
    });

    assert.deepEqual(errors, []);
    console.log('PASS draft');
  } catch (e) {
    console.error('\nFAIL', e.message);
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
