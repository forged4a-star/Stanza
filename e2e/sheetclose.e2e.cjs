/** The chord sheet on the quiet page: it says what it is, and closes from the top or the bottom. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', deviceScaleFactor: Number(process.env.SHOT_SCALE || 1) });
  await ctx.addInitScript(() => (window.STANZA_OLD_PAGE = false));
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const open = async () => {
    await id('page-title').click();
    await id('behind-rest').click();
    await id('behind-sheet').click();
    await id('chord-sheet').waitFor();
  };
  try {
    await page.goto(BASE + '/write');
    await id('page-line-0-0').or(id('page-input-0')).first().waitFor({ timeout: 30000 });
    if (!(await page.getByTestId('page-input-0').count())) await id('page-line-0-0').click();
    await page.keyboard.type('the last seat by the window');
    await id('page-done').click();
    for (const how of ['sheet-close', 'page-words']) {
      await open();
      await page.waitForTimeout(500);
      if (shots) await page.screenshot({ path: `${shots}/${how}.png` });
      await id(how).click();
      await id('page-line-0-0').waitFor();
      assert.equal(await page.getByTestId('chord-sheet').count(), 0);
    }
    console.log('PASS sheetclose');
  } catch (e) {
    console.error('\nFAILED:', e.message);
    await page.screenshot({ path: 'sheetclose-failure.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
