/** Each of the nine exercises runs a whole round of ten to its result. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const DRILLS = ['intervals', 'chords', 'scales', 'degrees', 'progs', 'melody', 'rhythm', 'reading', 'keysigs'];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const run = async (list) => {
    const page = await (await browser.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'light' })).newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
    for (const d of list) {
      try {
        await page.goto(`${BASE}/learn/ear?drill=${d}`);
        await id('ear-start').waitFor({ timeout: 30000 });
        await id('ear-start').click();
        let answered = 0;
        for (let i = 0; i < 10; i++) {
          if (d === 'melody') {
            // try keys upwards until each note is found
            for (let guard = 0; guard < 200 && !(await page.getByTestId('ear-next').count()); guard++) {
              const keys = await page.getByTestId(/^key-\d+$/).all();
              const b = await keys[guard % keys.length].boundingBox();
              await page.mouse.move(b.x + b.width / 2, b.y + (b.height > 100 ? b.height - 8 : b.height / 2));
              await page.mouse.down();
              await page.mouse.up();
            }
          } else {
            const all = await page.getByTestId(/^ear-\d+$/).all();
            assert.ok(all.length > 1);
            await all[i % all.length].click();
            assert.ok((await id('ear-why').innerText()).length > 10);
          }
          answered++;
          if (shots && i === 0) await page.screenshot({ path: `${shots}/ear-${d}.png` });
          await id('ear-next').click();
        }
        assert.match(await id('ear-end').innerText(), /out of 10/);
        console.log(`• ${d}: ${answered} questions … ok`);
      } catch (e) {
        if (shots) await page.screenshot({ path: `${shots}/fail-${d}.png` });
        console.log(`FAILED ${d}: ${e.message.slice(0, 300)}`);
        process.exitCode = 1;
      }
    }
  };
  await Promise.all([run(['melody']), run(DRILLS.filter((d) => d !== 'melody'))]);
  await browser.close();
  if (errors.length) {
    console.log('FAILED', errors.slice(0, 3));
    process.exitCode = 1;
  }
  if (!process.exitCode) console.log('ear: all passed');
})();
