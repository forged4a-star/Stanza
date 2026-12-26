/** Movement: it shows where things went, never leaves anything half-drawn, and stays away when the person asks for less. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'dark', ...opts });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    return { page, id: (x) => page.getByTestId(x).filter({ visible: true }).first() };
  };
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  /** the opacity a thing is really seen at: its own times every parent's */
  const seen = (loc) =>
    loc.evaluate((el) => {
      let o = 1;
      for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      return o;
    });
  const until = async (fn, what) => {
    let last;
    for (let i = 0; i < 40; i++) {
      last = await fn();
      if (last === true) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${what}: ${JSON.stringify(last)}`);
  };
  const whole = (loc, what) => until(async () => ((await seen(loc)) > 0.99 ? true : seen(loc)), what);
  const scale = (loc) => loc.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
  try {
    const { page, id } = await open();
    await page.goto(BASE + '/worlds');
    await id('world-card-open-world').waitFor({ timeout: 30000 });
    await check('the opening: every panel is whole when it is in place', async () => {
      await whole(id('world-card-open-world-text'), 'first panel');
      await id('dot-learn').click();
      await whole(id('learn-card-text'), 'Learn panel');
      await id('dot-more').click();
      await whole(id('worlds-settings'), 'last row of the last panel');
    });
    await check('the opening: a mark shows where you are', async () => {
      const on = (x) => id(`dot-${x}`).evaluate((e) => Number(getComputedStyle(e.lastElementChild).opacity));
      await until(async () => (await on('more')) > 0.95 && (await on('learn')) < 0.05, 'marks');
    });
    await page.goto(BASE + '/world/open-world');
    await check('a world arrives whole', async () => {
      for (const x of ['launcher-name', 'continue-open', 'quick-search']) await whole(id(x), x);
    });
    await check('a press sinks a few pixels and comes back', async () => {
      const b = id('continue-open');
      await b.hover();
      await page.mouse.down();
      await until(async () => {
        const s = await scale(b);
        return s < 0.995 && s > 0.97 ? true : s;
      }, 'pressed');
      await page.mouse.move(5, 5);
      await page.mouse.up();
      await until(async () => (Math.abs((await scale(b)) - 1) < 0.001 ? true : scale(b)), 'released');
      assert.match(page.url(), /open-world/);
    });
    await check('scrolling a world: the name moves into the bar, and each part is whole when reached', async () => {
      const copies = page.getByText('Open World', { exact: true });
      assert.equal(await seen(copies.last()), 0);
      for (const x of ['stories-page', 'comics-page', 'world-cast', 'block-sets', 'world-scrapyard']) {
        await id(x).evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await whole(id(x), x);
      }
      await page.getByTestId('world-scroll').evaluate((e) => (e.scrollTop = e.scrollHeight));
      await whole(id('world-scrapyard'), 'the end of the page');
      await whole(copies.last(), 'small name');
      if (shots) await page.screenshot({ path: `${shots}/world-end.png` });
    });
    await check('the marker slides to the tab you choose', async () => {
      await page.goto(BASE + '/play');
      const tabs = id('play-tabs');
      await whole(tabs, 'tabs');
      const off = (name) =>
        tabs.evaluate((e, n) => {
          const tab = [...e.querySelectorAll('[role=tab]')].find((x) => x.textContent === n).getBoundingClientRect();
          const mark = e.querySelector('[role=tab]').previousElementSibling.getBoundingClientRect();
          return Math.abs(tab.left - mark.left) + Math.abs(tab.width - mark.width);
        }, name);
      await until(async () => ((await off('Chords')) < 1.5 ? true : off('Chords')), 'starts in place');
      await page.getByRole('tab', { name: 'Loop', exact: true }).click();
      await until(async () => ((await off('Loop')) < 1.5 ? true : off('Loop')), 'arrives');
    });
    await check('a long title tucks into the bar as you scroll', async () => {
      await page.goto(BASE + '/settings');
      await id('paste-code').waitFor();
      assert.equal(await page.getByText('Settings', { exact: true }).count(), 1);
      await id('paste-code').scrollIntoViewIfNeeded();
      await until(async () => (await page.getByText('Settings', { exact: true }).count()) === 2, 'small title');
    });
    await check('with reduced motion everything is in place at once and nothing drifts', async () => {
      const r = await open({ reducedMotion: 'reduce' });
      await r.page.goto(BASE + '/worlds');
      await r.id('world-card-open-world').waitFor({ timeout: 30000 });
      const styles = () => r.page.getByTestId('worlds-page').evaluate((e) => [...e.querySelectorAll('*')].map((x) => getComputedStyle(x).transform).join());
      // the list may still be adding its panels; once it has, a drift would never hold still for this long
      await until(async () => {
        const before = await styles();
        await r.page.waitForTimeout(900);
        return (await styles()) === before || 'still moving';
      }, 'the opening');
      await r.page.goto(BASE + '/world/open-world');
      await r.id('quick-search').waitFor();
      for (const x of ['launcher-name', 'quick-search']) assert.equal(await seen(r.id(x)), 1);
      assert.equal(await seen(r.page.getByTestId('world-scrapyard')), 1);
      await r.id('new-story').click();
      await r.id('dialog').waitFor();
      assert.equal(await seen(r.id('dialog')), 1);
    });
    assert.deepEqual(errors, []);
    console.log('all good');
  } catch (e) {
    console.error('\nFAILED:', e.message);
    if (shots) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: `${shots}/fail.png` });
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
