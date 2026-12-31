/** The BAND track: eight parts from zero to master class, the filter for what you play, a lesson whose links open the exact theory it uses, tab and grooves that play, a finished lesson that counts. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BAND = require('../src/core/studio/content/band.json');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' })).newPage();
  page.setDefaultTimeout(10000);
  // every sound the page makes passes through here, so what is played can be measured
  await page.addInitScript(() => {
    window.__made = [];
    const old = AudioBuffer.prototype.copyToChannel;
    AudioBuffer.prototype.copyToChannel = function (d, ...r) {
      window.__made.push({ sr: this.sampleRate, d: Float32Array.from(d) });
      return old.call(this, d, ...r);
    };
  });
  const errors = [];
  page.on('console', (m) => /Recorded .* unavailable/.test(m.text()) && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const shot = async (n, fullPage = false) => shots && (await page.waitForTimeout(300), await page.screenshot({ path: `${shots}/${n}.png`, fullPage }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const open = async (to, want) => (await page.goto(BASE + to), await id(want).waitFor({ timeout: 30000 }));
  const wideOK = async (what, p = page) => {
    const over = await p.evaluate(() => [...document.querySelectorAll('[data-testid=tab],[data-testid=groove],[data-testid=lesson-uses]')].flatMap((e) => [...e.querySelectorAll('*')]).filter((e) => e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1).length);
    assert.equal(over, 0, `${what}: something runs off the side`);
  };
  try {
    await check('BAND is a third tab with every part in it', async () => {
      await open('/learn', 'learn-page');
      await page.getByRole('tab', { name: 'BAND' }).click();
      for (const p of ['sfx', 'lead', 'rhythm', 'keys', 'drums', 'bass', 'vocals', 'together']) await id(`band-${p}`).waitFor();
      await shot('band-home');
      await id('band-lead').click();
      assert.equal(await id('band-title').innerText(), 'Lead guitar');
      for (const u of [0, 1, 2, 3]) await id(`band-level-${u}`).waitFor();
      await shot('band-lead');
    });
    await check('the filter leaves only what a drummer needs in every tab, and is remembered', async () => {
      await open('/learn?track=music', 'plays-all');
      const n = () => page.locator('[data-testid^="lesson-"]').filter({ visible: true }).count();
      const all = await n();
      await id('plays-drums').click();
      await page.getByTestId('lesson-modes').waitFor({ state: 'detached' });
      const some = await n();
      assert.ok(some > 5 && some < all, `${some} of ${all}`);
      await id('lesson-meter').waitFor();
      assert.equal(await page.getByTestId('learn-ear-chords').count(), 0);
      await id('learn-ear-rhythm').waitFor();
      await shot('filter-music', true);
      await page.getByRole('tab', { name: 'Songwriting' }).click();
      await id('craft-next').waitFor();
      assert.ok((await n()) < 25);
      await shot('filter-craft', true);
      await page.getByRole('tab', { name: 'BAND' }).click();
      assert.equal(await id('band-title').innerText(), 'Drums');
      await id('band-together').waitFor();
      assert.equal(await page.getByTestId('band-lead').count(), 0);
      await shot('filter-band', true);
      await page.waitForTimeout(500);
      await open('/learn?track=music', 'plays-drums');
      await page.getByTestId('lesson-modes').waitFor({ state: 'detached' });
      assert.equal(await id('plays-drums').getAttribute('aria-selected'), 'true');
      await id('lesson-odd-meter').waitFor();
      await id('plays-all').click();
      await id('lesson-modes').waitFor();
      await page.waitForTimeout(500);
      await open('/learn/band/lead', 'band-title');
    });
    await check('a lead guitar lesson links to the exact music theory it uses, and that lesson links back', async () => {
      await id('lesson-band-lead-modes').click();
      await id('lesson-uses').scrollIntoViewIfNeeded();
      assert.match(await id('lesson-uses').innerText(), /Uses from music theory/);
      await shot('band-uses');
      await id('use-modes@Making a mode stick').click();
      await page.waitForURL(/lesson\/modes\?at=/);
      await page.waitForTimeout(1200);
      const y = await page.getByRole('heading', { name: 'Making a mode stick' }).filter({ visible: true }).first().evaluate((e) => e.getBoundingClientRect().top);
      assert.ok(y > 0 && y < 400, `the heading is in view (${y})`);
      await id('band-link-band-lead-modes').click();
      await page.waitForURL(/lesson\/band-lead-modes/);
    });
    await check('tab and a drum pattern play and light up as they go', async () => {
      const lit = (box) => page.waitForFunction((b) => [...document.querySelectorAll(`[data-testid=${b}] *`)].some((e) => /0\.28\)$/.test(getComputedStyle(e).backgroundColor)), box);
      await open('/learn/lesson/band-lead-space', 'tab');
      await id('tab-play').click();
      await lit('tab');
      await shot('band-tab');
      await open('/learn/lesson/band-bass-kick', 'groove');
      await id('tab-play').click();
      await lit('groove');
      await shot('band-groove');
    });
    await check('the guitar and bass are the recordings, and every note is in tune', async () => {
      const worst = async (to, box, least) => {
        await open(to, box);
        await page.evaluate(() => (window.__made = []));
        await id('tab-play').click();
        await page.waitForFunction((n) => window.__made.filter((x) => x.d.length > x.sr).length >= n, least);
        await page.waitForTimeout(500);
        return page.evaluate(() =>
          window.__made.filter((x) => x.d.length > x.sr).map(({ sr, d }) => {
            // the strongest repeat length, then its nearest equal-tempered note
            const a = Math.floor(sr * 0.25);
            const n = Math.floor(sr * 0.25);
            const y = d.subarray(a, a + n * 2);
            const score = (lag) => { let s = 0, e = 0, f = 0; for (let i = 0; i < n; i += 2) { s += y[i] * y[i + lag]; e += y[i] ** 2; f += y[i + lag] ** 2; } return s / Math.sqrt(e * f); };
            let c = []; for (let l = Math.floor(sr / 1100); l < sr / 35; l++) c.push([l, score(l)]);
            const top = Math.max(...c.map((x) => x[1]));
            const k = c.findIndex((x, i) => i && i < c.length - 1 && x[1] > top * 0.985 && x[1] >= c[i - 1][1] && x[1] >= c[i + 1][1]);
            const near = Math.round(69 + 12 * Math.log2(sr / c[k][0] / 440));
            // then how far each of its first four tones is from true, the louder ones counting for more
            const from = Math.floor(sr * 0.15), len = sr;
            const loud = (hz) => { let re = 0, im = 0; for (let i = 0; i < len; i += 4) { const g = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / len), w = (2 * Math.PI * hz * i) / sr; re += g * d[from + i] * Math.cos(w); im += g * d[from + i] * Math.sin(w); } return Math.hypot(re, im); };
            let sum = 0, all = 0;
            for (let h = 1; h <= 4; h++) { let at = 0, top = 0; for (let q = -40; q <= 40; q += 2) { const v = loud(440 * 2 ** ((near - 69) / 12) * h * 2 ** (q / 1200)); if (v > top) (top = v), (at = q); } sum += at * top; all += top; }
            return { midi: near, cents: Math.round((sum / all) * 10) / 10 };
          })
        );
      };
      for (const [to, box, least] of [['/learn/lesson/band-lead-box', 'tab', 10], ['/learn/lesson/band-bass-lines', 'tab', 4]]) {
        const all = await worst(to, box, least);
        console.log('\n   ', to.split('/').pop(), all.map((x) => `${x.midi}:${x.cents}`).join(' '));
        for (const x of all) assert.ok(Math.abs(x.cents) < 3, `${to} note ${x.midi} is ${x.cents} cents out`);
      }
    });
    await check('a lesson is finished by its quiz and counts in the part and in progress', async () => {
      const L = BAND.find((l) => l.id === 'band-bass-kick');
      for (let i = 0; i < L.quiz.length; i++) await id(`quiz-${i}-${L.quiz[i][2]}`).click();
      assert.match(await id('lesson-result').innerText(), /finished/);
      await page.waitForTimeout(800);
      await open('/progress', 'progress-page');
      assert.match(await id('stat-band').innerText(), /^1 of \d+/);
      await open('/learn?track=band', 'band-bass');
      assert.match(await id('band-bass').innerText(), /1\/\d/);
    });
    await check('every lesson opens on a small phone with nothing off the side', async () => {
      // three browsers share the lessons (one browser lets only one tab at the songs)
      const todo = [...BAND];
      await Promise.all([0, 1, 2].map(async () => {
        const own = await browser.newContext({ colorScheme: 'dark' });
        const p = await own.newPage();
        p.on('pageerror', (e) => errors.push(e.message));
        await p.setViewportSize({ width: 340, height: 740 });
        for (let l; (l = todo.shift()); ) {
          await p.goto(`${BASE}/learn/lesson/${l.id}`);
          await p.getByTestId('lesson-try').filter({ visible: true }).first().waitFor({ timeout: 30000 }).catch(() => assert.fail(`${l.id} did not open`));
          assert.ok(await p.getByTestId('lesson-uses').count(), l.id);
          await wideOK(l.id, p);
        }
        await own.close();
      }));
    });
    assert.deepEqual(errors, []);
    console.log('\nBand: all passed');
  } catch (e) {
    if (shots) await page.screenshot({ path: `${shots}/band-FAIL.png` });
    console.error('\nFAILED', e.message, errors);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
