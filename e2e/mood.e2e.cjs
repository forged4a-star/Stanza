/** Walking into a world: it comes in with you, steps back when you write, nears when you sing, and never makes you wait. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const WORLDS = ['tide', 'rain', 'moss', 'ember', 'plum', 'aurora', 'violet', 'cobalt'];

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const open = async (o = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], ...o });
    await context.addInitScript(() => (window.STANZA_OLD_PAGE = false));
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    const id = (x) => page.getByTestId(x);
    return {
      page,
      context,
      id,
      wait: (ms) => page.waitForTimeout(ms),
      veil: () => id('veil').evaluate((e) => Number(getComputedStyle(e).opacity)),
      /** where the two halves of the picture stand */
      stand: () => id('backdrop').last().evaluate((e) => [...e.children].map((c) => getComputedStyle(c).transform + getComputedStyle(c).opacity).join('|')),
    };
  };
  const write = async (p, text) => {
    await p.page.goto(BASE + '/write');
    await p.id('page-input-0').waitFor({ timeout: 30000 });
    await p.page.keyboard.type(text);
    await p.id('page-done').click();
    await p.id('page-done').waitFor({ state: 'detached' });
    await p.wait(400);
  };
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const near = (a, b, d = 0.04) => Math.abs(a - b) < d;

  try {
    const p = await open();
    await write(p, 'I walk the road back home\nno one left to roam\nand the harbor lights go out');

    await check('at rest the world is there, and slowly moves', async () => {
      await p.wait(1900);
      assert.ok(near(await p.veil(), 0.5), `veil ${await p.veil()}`);
      const a = await p.stand();
      await p.wait(1500);
      assert.notEqual(await p.stand(), a);
    });

    await check('it steps back and holds still while you write', async () => {
      await p.id('page-line-0-1').click();
      await p.id('page-input-0').waitFor();
      await p.wait(1500);
      assert.ok(near(await p.veil(), 0.78), `veil ${await p.veil()}`);
      const a = await p.stand();
      await p.wait(700);
      assert.equal(await p.stand(), a);
      await p.id('page-done').click();
      await p.id('page-done').waitFor({ state: 'detached' });
    });

    await check('it comes nearer while you sing', async () => {
      await p.id('record').click();
      await p.page.getByRole('button', { name: 'Stop and save' }).waitFor();
      await p.wait(1500);
      assert.ok(near(await p.veil(), 0.2), `veil ${await p.veil()}`);
      await p.id('page-discard').click();
      await p.page.getByRole('button', { name: 'Record', exact: true }).waitFor();
    });

    await check('coming in, the whole world shows, and you can write at once', async () => {
      const url = p.page.url();
      await p.page.goto(BASE + '/library');
      await p.id('new-song').waitFor({ timeout: 30000 });
      await p.wait(600);
      await p.page.getByText('Untitled').first().click();
      await p.id('page-line-0-0').waitFor();
      // no waiting for anything to finish arriving
      await p.id('page-line-0-0').click({ force: true });
      await p.id('page-input-0').waitFor({ timeout: 1500 });
      await p.page.keyboard.press('End');
      await p.page.keyboard.type(' now');
      assert.match(await p.id('page-input-0').inputValue(), /home now/);
      await p.id('page-done').click();
      assert.equal(p.page.url(), url);
      await p.page.goto(BASE + '/library');
      await p.id('new-song').waitFor({ timeout: 30000 });
      await p.wait(600);
      await p.page.getByText('Untitled').first().click();
      await p.id('page-line-0-0').waitFor();
      let least = 1;
      for (let i = 0; i < 12; i++) {
        least = Math.min(least, await p.veil());
        await p.wait(40);
      }
      assert.ok(least < 0.25, `the world was never near: ${least}`);
      await p.wait(2300);
      assert.ok(near(await p.veil(), 0.5), `veil ${await p.veil()}`);
    });

    await check('the words stay easy to read over every kind of picture', async () => {
      const song = p.page.url();
      for (const w of WORLDS) {
        await p.page.goto(BASE + '/world/open-world');
        await p.id('world-menu').click({ timeout: 30000 });
      await p.id('choice-paint').click();
        await p.id(`bg-${w}`).click();
        await p.wait(300);
        await p.page.goto(song);
        await p.id('page-line-0-0').waitFor({ timeout: 30000 });
        await p.wait(2600);
        assert.ok(near(await p.veil(), 0.5, 0.06), `${w}: ${await p.veil()}`);
        if (shots) await p.page.screenshot({ path: `${shots}/mood-${w}.png` });
      }
    });
    await p.context.close();

    await check('with reduced motion nothing moves or comes and goes', async () => {
      const r = await open({ reducedMotion: 'reduce' });
      await write(r, 'still water');
      assert.ok(near(await r.veil(), 0.5));
      const a = await r.stand();
      await r.wait(1200);
      assert.equal(await r.stand(), a);
      await r.id('page-line-0-0').click();
      await r.wait(200);
      assert.ok(near(await r.veil(), 0.5));
      await r.context.close();
    });

    assert.deepEqual(errors, []);
    console.log('\nMood e2e: all checks passed');
  } catch (e) {
    console.log('FAILED');
    console.error(e);
    console.log(errors.slice(0, 8).join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
