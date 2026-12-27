/** One Stanza: opens on the worlds, each world has its own background, and it follows you into its songs. No bars. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'dark' })).newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const back = (x) => id(x).evaluate((e) => getComputedStyle(e).backgroundColor);
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const closeSheet = async () => {
    await page.getByRole('button', { name: 'Close sheet' }).filter({ visible: true }).first().click();
    await page.waitForTimeout(400);
  };
  try {
    let soap = '';
    await check('opens on the worlds, then Learn, then everything else', async () => {
      await page.goto(BASE);
      await id('world-card-open-world').waitFor({ timeout: 30000 });
      assert.equal(await page.locator('[data-testid^="nav-"]').count(), 0);
      await id('dot-learn').click();
      await id('learn-card').waitFor();
      await id('dot-more').click();
      await page.waitForTimeout(600);
      await id('new-world').click();
      await id('world-name').fill('This is Soap');
      await id('world-create').click();
      await id('launcher-name').waitFor();
      assert.equal(await id('launcher-name').innerText(), 'This is Soap');
      soap = page.url().split('/world/')[1];
    });
    await check('painting a world changes it and no other world', async () => {
      await id('world-menu').click();
      await id('choice-paint').click();
      await id('bg-cobalt').click();
      await closeSheet();
      assert.equal(await back('backdrop'), 'rgb(10, 26, 74)');
      await page.goto(BASE);
      await id('dot-open-world').waitFor();
      assert.equal(await page.getByTestId(`world-card-${soap}-bg`).evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(10, 26, 74)');
      assert.equal(await page.getByTestId('world-card-open-world-bg').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgb(11, 16, 38)');
    });
    await check('the background follows into a song, and changes with the world', async () => {
      await page.goto(`${BASE}/world/${soap}`);
      await id('quick-new').click();
      await id('lyric-page').waitFor();
      assert.equal(await back('backdrop'), 'rgb(10, 26, 74)');
      const song = page.url();
      await page.goto(`${BASE}/world/open-world`);
      await id('launcher-name').waitFor();
      assert.equal(await back('backdrop'), 'rgb(11, 16, 38)');
      // straight to a song of the other world: its own background comes with it
      await page.goto(song);
      await id('lyric-page').waitFor();
      await page.waitForTimeout(500);
      assert.equal(await back('backdrop'), 'rgb(10, 26, 74)');
    });
    await check('your own colour is used exactly, and a photo can be the background', async () => {
      await page.goto(`${BASE}/world/${soap}`);
      await id('world-menu').click();
      await id('choice-paint').click();
      await page.getByRole('tab', { name: 'Your colours' }).click();
      await id('bg-top-hex').fill('#7a2e12');
      await id('bg-top-hex').press('Enter');
      await page.waitForTimeout(300);
      assert.equal(await back('backdrop'), 'rgb(122, 46, 18)');
      await page.getByRole('tab', { name: 'Photo' }).click();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), id('bg-photo').click()]);
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAv/gP9X6pQNwAAAABJRU5ErkJggg==', 'base64');
      await chooser.setFiles({ name: 'beach.png', mimeType: 'image/png', buffer: png });
      await id('bg-dim').waitFor();
      await closeSheet();
      await page.waitForTimeout(500);
      assert.ok(await page.locator('[data-testid="backdrop"] img').count());
      await page.reload();
      await id('launcher-name').waitFor();
      await page.waitForTimeout(500);
      assert.ok(await page.locator('[data-testid="backdrop"] img').count());
    });
    assert.deepEqual(errors, []);
    console.log('one: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 600), errors.slice(0, 3));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
