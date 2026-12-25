/** One code for everything: a song from the piano chord app arrives with repeats and rhythm, and goes out again. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const OLD = 'MTS1.eyJtIjpbeyJuYW1lIjoiSG9tZSIsIm4iOls0OCw2MCw2NCw2N119XSwicyI6W3sibmFtZSI6IlBvcmNoIGNhZsOpIiwia2V5IjoiRyIsImJwbSI6OTIsImNhcG8iOjIsImZlZWwiOiJiYWxsYWQiLCJiYXNzIjp0cnVlLCJkcnVtcyI6ZmFsc2UsInBhcnRzIjpbeyJuIjoiVmVyc2UiLCJ4IjoyLCJjIjpbIkciLCJEL0YjIEVtNyIsIkNhZGQ5Il0sInciOiJHICAgICAgICBEXG5MaWdodCBvbiB0aGUgd2F0ZXJcblxuRW1cblNsb3cgYWdhaW4ifSx7Im4iOiJTb2xvIiwieCI6MSwiYyI6WyJFbSJdLCJ3IjoiIn1dfV19.bnoyup~';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const shot = async (n) => shots && (await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const paste = async (code) => {
    await id('paste-code').click();
    await id('dialog-input').fill(code);
    await id('dialog-ok').click();
  };
  try {
    await page.goto(BASE + '/settings');
    await id('paste-code').waitFor({ timeout: 30000 });
    await check('a damaged code is refused and adds nothing', async () => {
      await paste(OLD.replace('eyJ', 'eyK'));
      await page.getByText('This code was changed or cut off').waitFor();
    });
    await check('a chord app code says what is in it, then adds it', async () => {
      await paste(OLD);
      await page.getByText('Add 1 song, 1 macro?').waitFor();
      await shot('confirm');
      await id('dialog-ok').click();
      await id('toast-action').click();
      await id('lyric-page').waitFor();
      assert.equal(await id('song-title').inputValue(), 'Porch café');
      assert.match(await id('section-0').innerText(), /VERSE\s*×2/i);
      assert.match(await id('section-0').innerText(), /Light[\s\S]*Slow/);
      await shot('song');
    });
    await check('its macro is on the piano', async () => {
      await id('tool-piano').click();
      await id('macro-Home').waitFor();
      await id('piano-close').click();
    });
    await check('how often a part is played can be changed', async () => {
      await id('section-0-menu').click();
      await page.getByText('Played twice').click();
      await page.getByText('3 times').click();
      assert.match(await id('section-0').innerText(), /×3/);
    });
    await check('it goes out as one code and comes back the same', async () => {
      await id('open-song-sheet').click();
      await page.getByText('Export', { exact: true }).last().click();
      await id('export-code').click();
      await page.waitForTimeout(400);
      const code = await page.evaluate(() => navigator.clipboard.readText());
      assert.match(code, /^STZ1\./);
      await page.goto(BASE + '/settings');
      await paste(code);
      await page.getByText('Add 1 song?').waitFor();
      await id('dialog-ok').click();
      await id('toast-action').click();
      assert.match(await id('section-0').innerText(), /×3/);
    });
    assert.deepEqual(errors, []);
    console.log('share: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 700), errors.slice(0, 3));
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
