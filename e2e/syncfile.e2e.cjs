/** The sync file between two separate "devices" (browser profiles): make one, open it on the other, merge. */
const { chromium } = require('playwright');
const { navId } = require('./nav.cjs');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const phone = await browser.newContext({ viewport: { width: 400, height: 860 }, acceptDownloads: true });
  const tablet = await browser.newContext({ viewport: { width: 400, height: 860 }, acceptDownloads: true });
  const a = await phone.newPage();
  const b = await tablet.newPage();
  const errors = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(e.message));
  const A = navId(a);
  const B = navId(b);
  let n = 0;
  const shot = async (p, name) => shots && (await p.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const makeFile = async (p, pick = async () => {}, name = /^stanza-computer-\d{4}-\d\d-\d\d\.stanza-sync$/) => {
    await p.goto(BASE + '/settings');
    await p.getByTestId('make-sync-file').waitFor({ timeout: 30000 });
    await p.getByTestId('make-sync-file').click();
    await p.getByTestId('sync-make').waitFor({ timeout: 15000 });
    await pick(p);
    await p.getByTestId('sync-summary').getByText(/MB/).waitFor({ timeout: 15000 });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.getByTestId('sync-make').click()]);
    assert.match(dl.suggestedFilename(), name);
    return dl.path();
  };
  const openFile = async (p, file, look) => {
    await p.goto(BASE + '/settings');
    await p.getByTestId('open-sync-file').waitFor({ timeout: 30000 });
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByTestId('open-sync-file').click()]);
    // any filter here makes Windows hide .stanza-sync files
    assert.equal(await chooser.element().getAttribute('accept'), '');
    await chooser.setFiles(file);
    await p.getByTestId('dialog').waitFor();
    const text = await p.getByTestId('dialog').innerText();
    await p.getByTestId('dialog-ok').click();
    if (look) await p.getByTestId('dialog').getByRole('button', { name: look }).click();
    return text;
  };

  try {
    await a.goto(BASE + '/write');
    await A('lyric-page').waitFor({ timeout: 30000 });
    await A('song-title').fill('Travel Song');
    await A('line-0-0-text').click();
    await A('section-0-input').pressSequentially('written on the phone', { delay: 3 });
    await a.evaluate(() => document.activeElement && document.activeElement.blur());
    await a.waitForTimeout(800);

    let file;
    await check('make a sync file on the phone', async () => {
      file = await makeFile(a);
    });

    await check('open it on the tablet: it asks first, then the song is there', async () => {
      await b.goto(BASE + '/library');
      await B('new-song').waitFor({ timeout: 30000 });
      const text = await openFile(b, file, 'No, keep this device as it is');
      assert.match(text, /Merge from your computer\?/);
      assert.match(text, /1 song and 0 takes/);
      await b.getByText(/1 new song/).waitFor({ timeout: 10000 });
      await shot(b, 'merged');
      await b.goto(BASE + '/library');
      await B('song-Travel Song').click();
      await B('lyric-page').waitFor({ timeout: 30000 });
      assert.match(await B('lyric-page').innerText(), /written on the phone/);
    });

    await check('the same file again: already up to date', async () => {
      await openFile(b, file, 'No, keep this device as it is');
      await b.getByText(/Already up to date/).waitFor({ timeout: 10000 });
    });

    await check('a newer edit on the phone replaces the tablet copy, which is kept in Versions', async () => {
      await a.goto(BASE + '/library');
      await A('song-Travel Song').click();
      await A('lyric-page').waitFor({ timeout: 30000 });
      await A('line-0-0-text').click();
      await A('section-0-input').fill('changed on the phone later');
      await a.evaluate(() => document.activeElement && document.activeElement.blur());
      await a.waitForTimeout(800);
      const newer = await makeFile(a);
      await openFile(b, newer, 'Yes: same accent, type and tools');
      await b.getByText(/1 updated \(your copy is in Versions\)/).waitFor({ timeout: 10000 });
      await b.goto(BASE + '/library');
      await B('song-Travel Song').click();
      await B('lyric-page').waitFor({ timeout: 30000 });
      assert.match(await B('lyric-page').innerText(), /changed on the phone later/);
      await B('open-versions').click();
      await b.getByText(/Before sync file from computer/).waitFor({ timeout: 10000 });
      await shot(b, 'versions');
    });

    await check('just one song: only it goes, and the rest of the tablet stays as it is', async () => {
      await a.goto(BASE + '/write');
      await A('lyric-page').waitFor({ timeout: 30000 });
      await a.goto(BASE + '/library');
      await A('new-song').click();
      await A('lyric-page').waitFor({ timeout: 30000 });
      await A('song-title').fill('Second Song');
      await a.evaluate(() => document.activeElement && document.activeElement.blur());
      await a.waitForTimeout(800);
      const one = await makeFile(
        a,
        async (p) => {
          await p.getByTestId('sync-kind-songs').click();
          await p.getByText('Pick at least one.').waitFor();
          assert.equal(await p.getByTestId('sync-make').isDisabled(), true);
          await p.getByTestId('sync-pick-Second Song').click();
          await p.getByTestId('sync-summary').getByText(/^1 song, 0 takes/).waitFor({ timeout: 10000 });
          await shot(p, 'pick-song');
        },
        /^stanza-second-song-computer-/
      );
      const text = await openFile(b, one);
      assert.match(text, /Song: Second Song, 1 song and 0 takes/);
      assert.match(text, /Nothing else on this device changes/);
      await b.getByText(/1 new song/).waitFor({ timeout: 10000 });
      await b.goto(BASE + '/library');
      await B('song-Second Song').waitFor({ timeout: 15000 });
      await B('song-Travel Song').waitFor({ timeout: 15000 });
    });

    await check('worlds, albums and just recordings each show their own list', async () => {
      await a.goto(BASE + '/sync-file');
      await A('sync-kind-worlds').click();
      await A('sync-pick-Open World').click();
      await a.getByTestId('sync-summary').getByText(/^\d+ songs?, /).waitFor({ timeout: 10000 });
      await A('sync-kind-albums').click();
      await a.getByText('No albums yet').waitFor();
      await A('sync-kind-recordings').click();
      await a.getByTestId('sync-summary').getByText(/^0 takes/).waitFor({ timeout: 10000 });
      assert.equal(await A('sync-make').isDisabled(), true);
      await A('sync-all-takes').click();
      await a.getByText('No recordings yet').waitFor();
    });

    await check('a file that is not a sync file is refused with a clear message', async () => {
      const fs = require('node:fs');
      const bad = require('node:path').join(require('node:os').tmpdir(), 'not-sync.stanza-sync');
      fs.writeFileSync(bad, 'hello');
      await b.goto(BASE + '/settings');
      await b.getByTestId('open-sync-file').waitFor({ timeout: 30000 });
      const [chooser] = await Promise.all([b.waitForEvent('filechooser'), b.getByTestId('open-sync-file').click()]);
      await chooser.setFiles(bad);
      await b.getByText('This is not a Stanza sync file.').waitFor({ timeout: 10000 });
    });

    assert.deepEqual(errors.filter((e) => !/favicon|DevTools|Download the React/i.test(e)), []);
    console.log('PASS syncfile');
  } catch (e) {
    console.error('\nFAIL', e.message);
    await shot(a, 'fail-phone');
    await shot(b, 'fail-tablet');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
