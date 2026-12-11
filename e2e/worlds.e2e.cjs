/** Worlds: the chooser, a new world, its launcher, songs kept apart per world, characters, moving a song, Open World tools. */
const { chromium } = require('playwright');
const { navId } = require('./nav.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = navId(page);
  let n = 0;
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const title = async (t) => {
    await id('song-title').fill(t);
    await page.waitForTimeout(900);
  };
  const library = async () => {
    await page.goto(BASE + '/library');
    await page.getByTestId('new-song').waitFor({ timeout: 30000 });
    await page.waitForTimeout(600);
  };
  const has = async (tid) => (await page.getByTestId(tid).count()) > 0;
  let soapId = '';

  try {
    // a song from before worlds: it lives in Open World
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });
    await title('Loose One');

    await check('the app opens on the world chooser, with Open World', async () => {
      await page.goto(BASE);
      await id('worlds-page').waitFor({ timeout: 30000 });
      await id('world-card-open-world').waitFor();
      assert.match(await id('world-card-open-world').innerText(), /Open World[\s\S]*1 song/);
      await shot('chooser');
    });

    await check('a new world opens on its launcher: Songs ready, Story and Comics next', async () => {
      await id('new-world').click();
      await id('world-name').fill('This is Soap');
      await id('world-create').click();
      await id('launcher-page').waitFor({ timeout: 10000 });
      assert.equal(await id('launcher-name').innerText(), 'This is Soap');
      soapId = page.url().split('/world/')[1].split(/[/?#]/)[0];
      assert.ok(soapId && soapId !== 'open-world');
      assert.match(await id('space-story').getAttribute('aria-label'), /coming in the next update/);
      assert.match(await id('space-comics').getAttribute('aria-label'), /coming in the next update/);
      assert.equal(await id('space-songs').getAttribute('aria-label'), 'Songs');
      await id('space-comics').click();
      await page.getByText(/arrives in the next update/).waitFor({ timeout: 5000 });
      await shot('launcher');
    });

    await check('Songs in a world: Home names the world, and its library holds only its songs', async () => {
      await id('space-songs').click();
      await id('home').waitFor({ timeout: 15000 });
      await page.waitForFunction(() => /This is Soap/.test(document.querySelector('[data-testid="home-world"]')?.textContent ?? ''), null, { timeout: 10000 });
      await library();
      assert.ok(!(await has('song-Loose One')), 'Open World song must not show in This is Soap');
      await id('new-song').click();
      await id('song-title').waitFor({ timeout: 15000 });
      await title('Soap Song');
      await library();
      await id('song-Soap Song').waitFor({ timeout: 10000 });
      assert.ok(!(await has('song-Loose One')));
    });

    await check('characters and places are kept per world, after a reload', async () => {
      await page.goto(`${BASE}/world/${soapId}/cast`);
      await id('add-entity').click();
      await id('entity-name').fill('Soap');
      await id('entity-role').fill('narrator');
      await id('entity-save').click();
      await id('entity-Soap').waitFor({ timeout: 10000 });
      await page.getByRole('tab', { name: 'Places' }).click().catch(async () => page.getByText('Places', { exact: true }).click());
      await id('add-entity').click();
      await id('entity-name').fill('The Laundromat');
      await id('entity-save').click();
      await id('entity-The Laundromat').waitFor({ timeout: 10000 });
      await page.reload();
      await id('entity-Soap').waitFor({ timeout: 30000 });
      assert.match(await id('entity-Soap').innerText(), /narrator/);
      await shot('cast');
    });

    await check('a song moves to another world from its menu', async () => {
      await library();
      await id('song-Soap Song').click();
      await id('lyric-page').waitFor({ timeout: 15000 });
      await id('move-world').click();
      await id('move-to-open-world').click();
      await id('move-confirm').click();
      await page.getByText('Moved to Open World').waitFor({ timeout: 5000 });
      await library();
      assert.ok(!(await has('song-Soap Song')), 'moved song left This is Soap');
      await page.goto(BASE);
      await id('world-card-open-world').waitFor({ timeout: 30000 });
      assert.match(await id('world-card-open-world').innerText(), /2 songs/);
    });

    await check('Open World tools: capture to the inbox, collect it, filter, promote it to a world', async () => {
      await id('world-card-open-world').click();
      await id('world-organise').click();
      await id('organise-page').waitFor({ timeout: 10000 });
      await id('org-capture').fill('a bar of soap on the windowsill');
      await id('org-capture-save').click();
      await id('org-item-a bar of soap on the windowsill').waitFor({ timeout: 5000 });
      await id('new-collection').click();
      await id('dialog-input').fill('Maybe for Soap');
      await id('dialog-ok').click();
      await id('collection-Maybe for Soap').waitFor({ timeout: 5000 });
      await id('org-menu-a bar of soap on the windowsill').click();
      await page.getByTestId('dialog').getByText('Add to collection…').click();
      await page.getByTestId('dialog').getByText('Maybe for Soap').click();
      await page.waitForTimeout(400);
      await id('collection-Maybe for Soap').click();
      await page.waitForTimeout(400);
      assert.ok(await has('org-item-a bar of soap on the windowsill'));
      assert.ok(!(await has('org-item-Loose One')), 'collection filter hides the rest');
      await id('collection-all').click();
      await id('org-type-song').click();
      await page.waitForTimeout(300);
      assert.ok(await has('org-item-Loose One'));
      assert.ok(!(await has('org-item-a bar of soap on the windowsill')));
      await id('org-type-all').click();
      await id('org-stale').click();
      await page.waitForTimeout(300);
      assert.ok(!(await has('org-item-Loose One')), 'nothing is 30 days old yet');
      await id('org-stale').click();
      await shot('organise');
      // promote the idea into This is Soap
      await id('org-menu-a bar of soap on the windowsill').click();
      await page.getByTestId('dialog').getByText('Promote to a world…').click();
      await id(`move-to-${soapId}`).click();
      await id('move-confirm').click();
      await page.waitForTimeout(500);
      assert.ok(!(await has('org-item-a bar of soap on the windowsill')));
      await page.goto(BASE);
      await id(`world-card-${soapId}`).waitFor({ timeout: 30000 });
      assert.match(await id(`world-card-${soapId}`).innerText(), /1 idea/);
    });

    await check('"Open straight into the last world" skips the chooser', async () => {
      await id(`world-card-${soapId}`).click();
      await id('launcher-page').waitFor();
      await id('switch-world').click();
      await id('worlds-page').waitFor();
      await id('skip-chooser').click();
      await page.waitForTimeout(600);
      await page.goto(BASE);
      await id('home').waitFor({ timeout: 30000 });
      await page.waitForFunction(() => /This is Soap/.test(document.querySelector('[data-testid="home-world"]')?.textContent ?? ''), null, { timeout: 10000 });
      await id('home-world').click();
      await id('launcher-page').waitFor({ timeout: 10000 });
    });

    assert.deepEqual(errors.filter((e) => !/favicon|DevTools|Download the React/i.test(e)), []);
    console.log('PASS worlds');
  } catch (e) {
    console.error('\nFAIL', e.message);
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
