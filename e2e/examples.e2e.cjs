/** Lesson examples: press one chord to hear it, play the whole thing, or break the chords up. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: Number(process.env.WIDTH || 400), height: 860 }, colorScheme: process.env.SCHEME || 'dark' })).newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // when each note was asked to sound
  await page.addInitScript(() => {
    window.__notes = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
      window.__notes.push(when);
      return start.call(this, when, ...rest);
    };
  });
  const shot = async (n) => shots && (await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  /** press it, and give the distinct times its notes sounded at, with how many in all */
  const sounded = async (el, wait = 500) => {
    await page.evaluate(() => (window.__notes = []));
    await el.click();
    await page.waitForTimeout(wait);
    const notes = await page.evaluate(() => window.__notes);
    return { notes: notes.length, times: new Set(notes.map((x) => x.toFixed(2))).size };
  };
  try {
    await page.goto(BASE + '/learn/lesson/leading-tone');
    const stairs = page.getByRole('button', { name: 'Play D♯°7', exact: true });
    await stairs.waitFor({ timeout: 30000 });
    const [play, arp] = ['Play this example', 'Arpeggio'];
    await check('one chord on the staff sounds all at once, and lights up', async () => {
      await stairs.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      const s = await sounded(stairs);
      assert.deepEqual(s, { notes: 4, times: 1 });
      await shot('chord');
      assert.notEqual(await stairs.locator('div').first().evaluate((e) => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)');
      await page.waitForFunction((e) => getComputedStyle(e.querySelector('div')).backgroundColor === 'rgba(0, 0, 0, 0)', await stairs.elementHandle());
    });
    await check('a worked example lets you press its chords by name', async () => {
      const e7 = page.getByTestId('clip').getByRole('button', { name: 'Play E°7', exact: true });
      assert.deepEqual(await sounded(e7), { notes: 4, times: 1 });
    });
    await check('the arpeggio switch breaks up single chords and whole examples, everywhere', async () => {
      await page.getByRole('switch', { name: arp }).last().click();
      for (const s of await page.getByRole('switch', { name: arp }).all()) assert.equal(await s.getAttribute('aria-checked'), 'true');
      assert.deepEqual(await sounded(stairs, 1100), { notes: 4, times: 4 });
      const whole = await sounded(page.getByRole('button', { name: play }).last(), 5500);
      assert.ok(whole.notes >= 16 && whole.times === whole.notes, JSON.stringify(whole));
      await shot('arpeggio');
    });
    await check('the choice is remembered, and can be turned off again', async () => {
      await page.waitForTimeout(400);
      await page.reload();
      await stairs.waitFor();
      const sw = page.getByRole('switch', { name: arp }).last();
      assert.equal(await sw.getAttribute('aria-checked'), 'true');
      await sw.click();
      assert.deepEqual(await sounded(stairs), { notes: 4, times: 1 });
    });
    if (shots)
      for (const [l, text] of [['leading-tone', 'Worked example'], ...(process.env.MORE || '').split(',').filter(Boolean).map((x) => [x, 'Arpeggio'])]) {
        await page.goto(BASE + '/learn/lesson/' + l);
        await page.getByText(text, { exact: true }).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(700);
        await shot(l);
      }
    assert.deepEqual(errors, []);
    console.log('examples: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 700), errors.slice(0, 3));
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
