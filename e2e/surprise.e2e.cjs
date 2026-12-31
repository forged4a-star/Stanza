/**
 * Band parts (every chair, the sound, the link, a stranger's phone, a broken link, two tabs), hum to find (a drawn
 * melody and a recording), and the vanishing click (tapped steady, tapped rushing, played into the microphone).
 */
const { chromium } = require('playwright');
const { hum, write } = require('./fixtures.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

const code = (d) => {
  const b = Buffer.from(JSON.stringify(d)).toString('base64url');
  let h = 2166136261;
  for (const c of b) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return `STZ1.${b}.${(h >>> 0).toString(36)}~`;
};
const sec = (kind, bars, words, melody = []) => ({ kind, label: '', repeats: 1, bars: bars.map((b) => b.split(' ')), lines: words.map((text) => ({ text, chords: [] })), melody });
const song = (title, key, sections) => ({ title, key, bpm: 100, capo: 0, timeSig: [4, 4], feel: '', sections });
const line = (pitches, len) => pitches.map((pitch, i) => ({ pitch, start: i * len, length: len }));
/** half steps from the first note: the tune that will be hummed */
const TUNE = [0, 2, 4, 7, 5, 4, 0, -1, 0, 4, 7, 9];
const SONGS = [
  song('Glass River', 'C', [sec('verse', ['C', 'G/B', 'Am7', 'F', 'C', 'G/B', 'Am7', 'F'], ['Light on the water', 'Nobody told me why']), sec('chorus', ['F G', 'C Am', 'Dm7 G7', 'C'], ['Run back to the river'], line(TUNE.map((x) => 60 + x), 4))]),
  song('Other One', 'Em', [sec('verse', ['Em', 'C'], ['Something else'], line([64, 64, 67, 66, 64, 62, 59, 62, 64, 71, 69, 67, 66], 4))]),
];

(async () => {
  // it starts anywhere in the tune, as a loop, a fourth down and slower than it was drawn
  const mic = write('hum-tune', hum(TUNE.map((x) => [55 + x, 0.72]), 0.04));
  const sr = 44100;
  // a muted pluck every half second, exactly
  const plucks = write('plucks', Array.from({ length: sr * 8 }, (_, i) => { const k = i % (sr / 2); return k < 9000 ? 0.5 * Math.exp(-k / 1800) * (Math.sin((k / sr) * 6.283 * 220) + 0.6 * Math.sin((k / sr) * 6.283 * 1310)) : 0; }));
  const start = (file) => chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${file}`, '--autoplay-policy=no-user-gesture-required'] });
  const [browser, second] = await Promise.all([start(mic), start(plucks)]);
  const errors = [];
  const phone = async (b, opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', permissions: ['microphone', 'clipboard-read', 'clipboard-write'], ...opts });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
    return {
      ctx,
      page,
      id,
      shot: async (n, tall = false) => {
        if (!shots) return;
        // the page scrolls inside itself, so to see all of it the window is made taller
        const v = page.viewportSize();
        if (tall) await page.setViewportSize({ ...v, height: 2600 });
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${shots}/${n}.png` });
        if (tall) await page.setViewportSize(v);
      },
    };
  };
  const { ctx, page, id, shot } = await phone(browser);
  const check = async (name, fn) => {
    const t = Date.now();
    await fn();
    console.log(`• ${name} … ok (${Math.round((Date.now() - t) / 100) / 10}s)`);
  };
  const wideOK = async (p, what) => {
    const over = await p.evaluate(() => [...document.querySelectorAll('[data-testid=parts] *')].filter((e) => e.getBoundingClientRect().width && e.getBoundingClientRect().right > innerWidth + 1).length);
    assert.equal(over, 0, `${what}: something runs off the side`);
  };

  /** the click page: taps from inside the page, so the test's own delays don't count */
  const taps = async (p, bpm, rushFrom) => {
    await p.evaluate(({ bpm, rushFrom }) => {
      const pad = document.querySelector('[data-testid=click-pad]');
      const say = document.querySelector('[data-testid=click-say]');
      const hit = () => {
        const o = { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: 200, clientY: 400 };
        pad.dispatchEvent(new MouseEvent('mousedown', o));
        setTimeout(() => pad.dispatchEvent(new MouseEvent('mouseup', { ...o, buttons: 0 })), 40);
      };
      const dots = [...document.querySelector('[data-testid=click-dots]').children];
      const lit = () => dots.findIndex((e) => getComputedStyle(e).backgroundColor !== getComputedStyle(dots[3]).backgroundColor);
      const beat = 60000 / bpm;
      let next = 0;
      let last = -1;
      window.__tapping = setInterval(() => {
        if (!pad.isConnected) return clearInterval(window.__tapping);
        const now = performance.now();
        const l = lit();
        // lock onto the second beat of the first bar, then keep a clock of our own
        if (!next && l === 1 && last === 0) next = now + beat;
        last = l;
        if (!next || now < next) return;
        hit();
        const alone = /on your own/.test(say.textContent) && Number(/(\d+) bar/.exec(say.textContent)[1]) >= rushFrom;
        window.__early ??= 0;
        if (alone) window.__early += beat * 0.07;
        else if (window.__early) (next += window.__early), (window.__early = 0);
        next += beat * (alone ? 0.93 : 1);
      }, 2);
    }, { bpm, rushFrom });
  };
  const clickPage = async (p, x, faster) => {
    await p.goto(BASE + '/learn/click');
    await x('click-start').waitFor({ timeout: 30000 });
    for (let i = 0; i < faster; i++) await x('click-faster').click();
  };

  // three people who don't need each other's page run side by side
  const clicker = async () => {
    const a = await phone(second);
    await check('vanishing click: tapping steady holds it, rushing is caught and named', async () => {
      await clickPage(a.page, a.id, 12);
      await a.shot('click-ready');
      assert.equal(await a.id('click-bpm').innerText(), '150');
      await a.id('click-start').click();
      await a.id('click-pad').waitFor();
      await taps(a.page, 150, 4);
      await a.page.getByText('Keep going').waitFor();
      await a.shot('click-quiet');
      await a.id('round-2').waitFor({ timeout: 20000 });
      await a.id('click-start').waitFor({ timeout: 45000 });
      await a.shot('click-done', true);
      const text = await a.id('click-rounds').innerText();
      assert.match(await a.id('round-1').innerText(), /Dead on|Held it/, text);
      assert.match(await a.id('round-2').innerText(), /Dead on|Held it/, text);
      assert.match(await a.id('round-3').innerText(), /early: you sped up from 150 to about 1(5[6-9]|6[0-4])/, text);
      assert.match(await a.id('click-say').innerText(), /rush/);
      assert.match(await a.id('click-best').innerText(), /2 bars of silence at 150/);
      await a.page.reload();
      await a.id('click-best').waitFor({ timeout: 30000 });
    });
    await a.ctx.close();
  };
  const player = async () => {
    const a = await phone(second);
    await check('vanishing click: it hears someone playing steadily', async () => {
      await clickPage(a.page, a.id, 6);
      await a.page.getByRole('tab', { name: 'I play or clap' }).click();
      await a.id('click-start').click();
      await a.id('round-2').waitFor({ timeout: 45000 });
      const text = await a.id('click-rounds').innerText();
      assert.match(await a.id('round-1').innerText(), /Dead on|Held it/, text);
      assert.match(await a.id('round-2').innerText(), /Dead on|Held it/, text);
      await a.id('click-stop').click();
      await a.id('click-start').waitFor();
    });
    await a.ctx.close();
  };
  const writer = async () => {
    await page.goto(BASE + '/settings');
    await id('paste-code').click({ timeout: 30000 });
    await id('dialog-input').fill(code({ s: SONGS }));
    await id('dialog-ok').click();
    await page.getByText('Add 2 songs?').waitFor();
    await id('dialog-ok').click();
    await page.waitForTimeout(800);
    let link = '';
    await check('band parts: every chair has something for every section, and it plays', async () => {
      await page.goto(BASE + '/library');
      await page.getByText('Glass River').first().click({ timeout: 30000 });
      await id('open-song-sheet').click();
      await page.getByText('Export', { exact: true }).last().click();
      await id('open-parts').click();
      assert.equal(await id('parts-title').innerText(), 'Glass River');
      for (const c of ['sfx', 'lead', 'rhythm', 'keys', 'drums', 'bass', 'vocals']) {
        await id(`chair-${c}`).click();
        await id('part-1').waitFor();
        const n = await page.getByTestId({ drums: 'groove', lead: 'tab', rhythm: 'tab', bass: 'tab' }[c] ?? 'part-0').count();
        assert.ok(n >= 1, c);
        await wideOK(page, c);
        await shot(`parts-${c}`, true);
      }
      await id('chair-bass').click();
      await id('without-1').click();
      await page.waitForFunction(() => /Stop/.test(document.querySelector('[data-testid=without-1]').innerText));
      await page.waitForTimeout(2500);
      await id('without-1').click();
      await id('full-0').click();
      await page.waitForTimeout(1500);
      await id('full-0').click();
    });
    await check('band parts: the link carries the song, with or without the words', async () => {
      await id('parts-send').click();
      await page.waitForTimeout(300);
      const said = await page.evaluate(() => navigator.clipboard.readText());
      link = /https:\S+/.exec(said)[0];
      assert.match(link, /^https:\/\/forged4a-star\.github\.io\/Stanza\/parts#bass\./);
      assert.ok(link.length < 1200, `${link.length} characters`);
      await id('chair-vocals').click();
      await id('parts-words').click();
      await id('parts-send').click();
      await page.waitForTimeout(300);
      const bare = /https:\S+/.exec(await page.evaluate(() => navigator.clipboard.readText()))[0];
      const other = await phone(browser, { viewport: { width: 340, height: 700 }, colorScheme: 'light' });
      const at = (l) => BASE + '/parts' + new URL(l).hash;
      await other.page.goto(at(link));
      assert.equal(await other.id('parts-title').innerText({ timeout: 30000 }), 'Glass River');
      assert.equal(await other.page.getByTestId('parts-send').count(), 0);
      assert.match(await other.id('part-0').innerText(), /Verse[\s\S]*G\/B/);
      await wideOK(other.page, 'a small phone');
      await other.shot('parts-sent', true);
      await other.id('chair-vocals').click();
      assert.match(await other.id('part-0').innerText(), /Light on the water/);
      // somebody who has the page open already gets the new one
      await other.page.evaluate((h) => (location.hash = h), new URL(bare).hash);
      await other.page.waitForFunction(() => !/Light on the water/.test(document.body.innerText));
      assert.match(await other.id('part-1').innerText(), /First note/);
      await other.page.evaluate(() => (location.hash = '#bass.zzzz'));
      await other.page.getByText('cut off on the way').waitFor();
      // a second tab in the same browser, where the song storage is taken by the first
      const tab = await other.ctx.newPage();
      await tab.goto(at(link));
      await tab.getByTestId('parts-title').waitFor({ timeout: 30000 });
      await tab.close();
      await other.page.goto(BASE + '/library');
      await other.page.waitForTimeout(1500);
      assert.equal(await other.page.getByText('Glass River').count(), 0, 'opening a link must not add the song');
      await other.ctx.close();
    });
    await check('hum to find: the drawn melody, in another key and speed', async () => {
      await page.goto(BASE + '/search');
      await id('search-hum').click({ timeout: 30000 });
      await id('hum-go').click();
      await page.getByText('Humming').waitFor();
      await page.waitForTimeout(7000);
      await shot('hum-on');
      await id('hum-go').click();
      await page.getByText('Tap to hum again').waitFor({ timeout: 30000 });
      await shot('hum-found', true);
      const first = await id('hum-hit-0').innerText();
      assert.match(first, /Glass River[\s\S]*Chorus, the melody you drew/);
      assert.match(await id('hum-sure-0').innerText(), /That’s it/);
      await id('hum-play-0').click();
      await page.waitForTimeout(500);
    });
    await check('hum to find: a recording, heard once and remembered', async () => {
      await page.goto(BASE + '/inbox');
      await page.getByText('Hum', { exact: true }).first().click({ timeout: 30000 });
      await page.waitForTimeout(11000);
      await (await captureStop()).click();
      await page.waitForTimeout(1500);
      await page.goto(BASE + '/hum');
      await id('hum-go').click({ timeout: 30000 });
      await page.getByText('Humming').waitFor();
      await page.waitForTimeout(6000);
      await id('hum-go').click();
      await page.getByText('Tap to hum again').waitFor({ timeout: 40000 });
      const hits = await page.locator('[data-testid^="hum-hit-"]').allInnerTexts();
      assert.ok(hits.some((h) => /Loose idea, at \d:\d\d/.test(h)), hits.join(' | '));
      await shot('hum-recording', true);
      const k = await page.locator('[data-testid^="hum-hit-"]').filter({ hasText: 'Loose idea' }).getAttribute('data-testid');
      await id(k.replace('hit', 'play')).click();
      await page.waitForFunction((b) => /Stop/.test(document.querySelector(`[data-testid=${b}]`)?.getAttribute('aria-label')), k.replace('hit', 'play'));
      await id(k.replace('hit', 'open')).click();
      await page.getByText('Inbox').first().waitFor();
    });
  };
  const captureStop = async () => {
    for (const x of ['capture-stop', 'capture-done', 'rec-stop']) if (await page.getByTestId(x).filter({ visible: true }).count()) return id(x);
    const all = await page.locator('[data-testid^="capture"],[data-testid*="stop"]').evaluateAll((e) => e.map((x) => x.dataset.testid));
    throw new Error(`no stop button: ${all}`);
  };
  try {
    const r = await Promise.allSettled([writer(), clicker(), player()]);
    for (const x of r) if (x.status === 'rejected') throw x.reason;
    assert.deepEqual(errors, []);
    console.log('surprise: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 900), e.stack?.split('\n').filter((l) => /surprise/.test(l)).slice(0, 3).join('\n'), errors.slice(0, 3));
    await shot('fail').catch(() => {});
    process.exitCode = 1;
  } finally {
    await Promise.all([browser.close(), second.close()]);
  }
})();
