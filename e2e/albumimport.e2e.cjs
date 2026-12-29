/** Album paste import: one pasted block with several tracks becomes several songs in the world; pasting again updates them. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { newWorld } = require('./nav.cjs');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

const DRAFT = `# This is Soap (album draft)

---

**Track 1**
**Kitchen Light**

[Verse 1]
morning on the tiles
kettle in the hum

*spoken, close to the mic*

[Chorus]
leave the light on
leave the light on

[Bridge]
[Not yet written]

---

Track 2: Bathing Room

steam on the mirror
writing your name

hold it, hold it
till the water runs cold

---

Track 3
The Death

[Verse]
*whispered*
quiet now`;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (t) => page.getByTestId(t);
  let n = 0;
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const openImport = async () => {
    await page.goto(`${BASE}/library?import=1`);
    await id('import-sheet').waitFor({ timeout: 30000 });
    await page.waitForTimeout(400);
  };
  let libraryUrl = '';

  try {
    await check('a world with its Songs open', async () => {
      await page.goto(BASE);
      await id('worlds-page').waitFor({ timeout: 30000 });
      await newWorld(page);
      await id('world-name').fill('This is Soap');
      await id('world-create').click();
      await id('launcher-page').waitFor({ timeout: 10000 });
      await id('world-menu').waitFor({ timeout: 10000 });
      libraryUrl = `${BASE}/library`;
    });

    await check('a single song still goes to Sort into sections', async () => {
      await id('world-menu').click();
      await id('choice-import').click();
      await id('import-sheet').waitFor({ timeout: 10000 });
      await page.waitForTimeout(400);
      await id('import-text').fill('[Verse]\nla la\n\n[Chorus]\noh oh');
      await id('import-analyse').waitFor();
      assert.equal(await id('import-album').count(), 0);
    });

    await check('a pasted album offers Split into songs and shows each track', async () => {
      await id('import-text').fill(DRAFT);
      await id('import-album').click();
      await id('album-track-2').waitFor({ timeout: 5000 });
      assert.equal(await id('album-track-3').count(), 0);
      const one = await id('album-track-0').innerText();
      assert.match(one, /Track 1 · Kitchen Light/);
      assert.match(one, /New song/);
      assert.match(one, /Verse · Chorus · Bridge/);
      assert.match(one, /1 not written yet/);
      assert.match(await id('album-track-1').innerText(), /Verse 1 · Verse 2/);
      assert.match(await id('album-confirm').innerText(), /Import 3 songs/);
      await shot('album-preview');
    });

    await check('importing creates the three songs in this world', async () => {
      await id('album-confirm').click();
      await page.getByText('Added 3 songs').waitFor({ timeout: 5000 });
      for (const t of ['Kitchen Light', 'Bathing Room', 'The Death']) await id(`song-${t}`).waitFor({ timeout: 5000 });
    });

    await check('stage notes and placeholders are not lyrics', async () => {
      await id('song-Kitchen Light').click();
      await id('lyric-page').last().waitFor({ timeout: 10000 });
      await page.getByText('morning on the tiles').first().waitFor();
      const body = await id('lyric-page').last().innerText();
      assert.doesNotMatch(body, /\*spoken|\[Not yet written\]/);
      assert.match(body, /bridge/i);
      assert.match(body, /Not yet written/);
      await shot('song');
    });

    await check('pasting a newer draft updates the song and keeps the old lyrics as a version', async () => {
      await openImport();
      await id('import-text').fill(DRAFT.replace('[Not yet written]', 'and the door swings open'));
      await id('import-album').click();
      await id('album-track-0').waitFor({ timeout: 5000 });
      assert.match(await id('album-track-0').innerText(), /Updates “Kitchen Light”/);
      assert.match(await id('album-track-1').innerText(), /no change/i);
      assert.match(await id('album-confirm').innerText(), /Import 1 song$/);
      await id('album-confirm').click();
      await page.getByText('Updated 1 song').waitFor({ timeout: 5000 });
      await id('song-Kitchen Light').click();
      await page.getByText('and the door swings open').first().waitFor({ timeout: 10000 });
    });

    await check('a loosely matching title still updates the song', async () => {
      await openImport();
      await id('import-text').fill('Track 1: "kitchen light!" (draft)\n[Verse]\nloose title words\n---\nTrack 2: The Bathing Room\nsteam on the mirror\nwriting your name\n\nhold it, hold it\ntill the water runs cold');
      await id('import-album').click();
      await id('album-track-1').waitFor({ timeout: 5000 });
      assert.match(await id('album-action-0').innerText(), /Updates “Kitchen Light”/);
      assert.match(await id('album-action-1').innerText(), /“Bathing Room”/);
    });

    await check('Change points a track at any song, or skips it', async () => {
      await id('import-text').waitFor({ state: 'detached' }).catch(() => {});
      await openImport();
      await id('import-text').fill('Track 1: A Completely New Name\n[Verse]\nchosen by hand\n---\nTrack 2: Leave Me Out\nla la');
      await id('import-album').click();
      await id('album-track-1').waitFor({ timeout: 5000 });
      assert.match(await id('album-action-0').innerText(), /New song/);
      await id('album-change-0').click();
      await id('dialog').getByText('Update “The Death”').click();
      await page.waitForTimeout(300);
      assert.match(await id('album-action-0').innerText(), /Updates “The Death”/);
      await id('album-change-1').click();
      await id('dialog').getByText('Be skipped').click();
      await page.waitForTimeout(300);
      assert.match(await id('album-action-1').innerText(), /Skipped/);
      assert.match(await id('album-confirm').innerText(), /Import 1 song$/);
      await shot('album-change');
      await id('album-confirm').click();
      await page.getByText('Updated 1 song').waitFor({ timeout: 5000 });
      await id('song-The Death').waitFor({ timeout: 5000 });
      assert.equal(await id('song-Leave Me Out').count(), 0);
      assert.equal(await id('song-A Completely New Name').count(), 0);
      await id('song-The Death').click();
      await page.getByText('chosen by hand').first().waitFor({ timeout: 10000 });
    });

    assert.deepEqual(errors, []);
    console.log('albumimport: all checks passed');
  } catch (e) {
    console.error('\nFAILED:', e.message);
    await page.screenshot({ path: 'albumimport-failure.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
