/** The one chord picker: every type, mood, staff, and inversions that change the chord. */
const { chromium } = require('playwright');
const { openEditor } = require('./nav.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'dark' })).newPage();
  page.setDefaultTimeout(15000);
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  try {
    await page.goto(BASE + '/write');
    await id('lyric-page').waitFor({ timeout: 30000 });
    await openEditor(page, 'line-0-0-text', 'section-0-input');
    await id('section-0-input').fill('hold the line');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await id('open-chords').click();
    await page.getByRole('tab', { name: 'Ideas', exact: true }).click();
    await id('set-key-D').click();
    await id('add-D').click();
    await id('tab-write').click();
    await id('add-bar-0').click();
    await page.waitForTimeout(400);
    await id('root-A').click();
    await id('q-m7').click();
    assert.equal((await id('picker-name').innerText()).trim(), 'Am7');
    assert.ok((await id('picker-mood').innerText()).length > 5);
    if (shots) await page.screenshot({ path: `${shots}/picker.png` });
    await id('inversion-1').click();
    assert.equal((await id('picker-name').innerText()).trim(), 'Am7/C');
    if (shots) await page.screenshot({ path: `${shots}/picker2.png` });
    await id('inversion-0').click();
    assert.equal((await id('picker-name').innerText()).trim(), 'Am7');
    console.log('picker: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 500));
    if (shots) await page.screenshot({ path: `${shots}/fail-picker.png` });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
