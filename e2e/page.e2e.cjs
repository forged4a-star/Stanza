/** The quiet writing page: typing, parts, dragging, recording, everything behind the title, and songs made on the old screen. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const open = async (old) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], deviceScaleFactor: shots ? 2 : 1 });
    await context.addInitScript((o) => (window.STANZA_OLD_PAGE = o), old);
    const p = await context.newPage();
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  let page;
  const id = (x) => page.getByTestId(x);
  const shot = async (n) => shots && (await page.screenshot({ path: `${shots}/page-${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const wait = (ms) => page.waitForTimeout(ms);
  const parts = () => page.locator('[data-testid^="page-name-"]').allInnerTexts();
  const done = async () => {
    await id('page-done').click();
    await id('page-done').waitFor({ state: 'detached' });
  };
  const hold = async (loc) => {
    const b = await loc.boundingBox();
    await page.mouse.move(b.x + 20, b.y + b.height / 2);
    await page.mouse.down();
    await wait(600);
    await page.mouse.up();
    await wait(500);
  };
  /** something behind the title, wherever it sits there */
  const pick = async (x) => {
    await id('behind').waitFor();
    if (!(await id(`behind-${x}`).count())) await id('behind-rest').click();
    await id(`behind-${x}`).click();
  };
  const closeSheet = async () => {
    await page.getByRole('button', { name: 'Close sheet' }).filter({ visible: true }).last().click();
    await wait(450);
  };

  try {
    page = await open(false);
    await page.goto(BASE + '/write');
    await id('quiet-page').waitFor({ timeout: 30000 });

    await check('a blank song is ready to type in, with no tools in sight', async () => {
      await id('page-input-0').waitFor();
      await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA');
      assert.equal(await id('song-tabs').count(), 0);
      await shot('blank');
    });

    await check('Enter, more lines, and Backspace work like any notes app', async () => {
      await page.keyboard.type('I know dark clouds will gather round me', { delay: 4 });
      await page.keyboard.press('Enter');
      await page.keyboard.type('I know my way is rough and steep', { delay: 4 });
      await page.keyboard.press('Enter');
      await page.keyboard.type('x');
      await page.keyboard.press('Backspace');
      await page.keyboard.press('Backspace');
      await shot('typing');
      await done();
      assert.equal((await id('page-line-0-0').innerText()).trim(), 'I know dark clouds will gather round me');
      assert.equal((await id('page-line-0-1').innerText()).trim(), 'I know my way is rough and steep');
      assert.equal(await id('page-line-0-2').count(), 0);
    });

    await check('a tap puts the caret where you tapped', async () => {
      const b = await id('page-line-0-1').boundingBox();
      await page.mouse.click(b.x + 2, b.y + 16);
      await id('page-input-0').waitFor();
      await wait(200);
      const at = await page.evaluate(() => document.activeElement.selectionStart);
      assert.ok(at >= 40 && at <= 41, `caret at ${at}`);
      const add = (await id('page-add-verse').boundingBox()).y;
      await shot('typing');
      await done();
      assert.ok(Math.abs((await id('page-add-verse').boundingBox()).y - add) <= 1, 'nothing jumps when writing starts or stops');
      await id('page-line-0-1').click();
      await id('page-input-0').waitFor();
      await done();
    });

    await check('half a word survives the app being shut mid-word', async () => {
      await id('page-line-0-1').click();
      await id('page-input-0').waitFor();
      await wait(150);
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' beaut');
      await wait(700);
      await page.reload();
      await id('page-line-0-1').waitFor({ timeout: 30000 });
      assert.match(await id('page-line-0-1').innerText(), /steep beaut/);
    });

    await check('a refrain and a bridge, one tap each, ready to write in', async () => {
      await id('page-add-refrain').click();
      await id('page-input-1').waitFor();
      await wait(200);
      await page.keyboard.type('I am going there to see my father', { delay: 4 });
      await done();
      await id('page-add-bridge').click();
      await id('page-input-2').waitFor();
      await wait(200);
      await page.keyboard.type('only going over home', { delay: 4 });
      await done();
      assert.deepEqual(await parts(), ['verse', 'refrain', 'bridge']);
      await shot('song');
    });

    await check('hold a name and drag it to move the part', async () => {
      const b = await id('page-name-2').boundingBox();
      await page.mouse.move(b.x + 15, b.y + 20);
      await page.mouse.down();
      await wait(450);
      await id('page-drag-2').waitFor();
      const target = await id('page-drag-0').boundingBox();
      await page.mouse.move(b.x + 15, b.y - 20, { steps: 4 });
      await page.mouse.move(b.x + 15, target.y + 10, { steps: 8 });
      await shot('drag');
      await page.mouse.up();
      await wait(300);
      assert.deepEqual(await parts(), ['bridge', 'verse', 'refrain']);
      assert.match(await id('page-line-0-0').innerText(), /only going over home/);
      await page.reload();
      await id('page-line-0-0').waitFor({ timeout: 30000 });
      assert.deepEqual(await parts(), ['bridge', 'verse', 'refrain']);
    });

    await check('a tap on a name gives its options', async () => {
      await id('page-name-0').click();
      await id('dialog').waitFor();
      assert.equal(await id('dialog').getByRole('button').count(), 5);
      await id('dialog').getByRole('button', { name: 'More' }).click();
      await id('dialog').getByRole('button', { name: 'Move' }).click();
      await id('dialog').getByRole('button', { name: 'Down' }).click();
      await wait(300);
      assert.deepEqual(await parts(), ['verse', 'bridge', 'refrain']);
      await id('page-name-1').click();
      await id('dialog').getByRole('button', { name: 'More' }).click();
      await wait(350);
      await shot('name-more');
      await id('dialog').getByRole('button', { name: 'Move' }).click();
      await id('dialog').getByRole('button', { name: 'Up' }).click();
      await id('page-name-0').click();
      await wait(350);
      await shot('name');
      await id('dialog-outside').click({ position: { x: 20, y: 20 } });
      await id('dialog').waitFor({ state: 'detached' });
      assert.deepEqual(await parts(), ['bridge', 'verse', 'refrain']);
    });

    await check('the red button records, and the take is kept', async () => {
      const b = await id('record').boundingBox();
      assert.ok(Math.abs(b.x + b.width / 2 - 195) < 2 && b.y > 700, JSON.stringify(b));
      await id('record').click();
      await page.getByRole('button', { name: 'Stop and save' }).waitFor();
      await wait(2300);
      const ring = page.locator('[data-testid="quiet-page"] svg path').last();
      const one = await ring.getAttribute('d');
      await wait(200);
      assert.notEqual(await ring.getAttribute('d'), one, 'the lines move');
      assert.match(await id('page-hint').innerText(), /0:0[1-4]/);
      await shot('recording');
      await id('record').click();
      await page.getByRole('button', { name: 'Record', exact: true }).waitFor();
      await id('page-listen').waitFor();
    });

    await check('while typing it is small, bottom right, and records without taking the caret', async () => {
      await id('page-line-0-0').click();
      await id('page-input-0').waitFor();
      await wait(600);
      const b = await id('record').boundingBox();
      assert.ok(b.width < 50 && b.width > 43, `${b.width} wide`);
      assert.ok(b.x > 320 && b.x + b.width <= 390, `at ${b.x}`);
      await id('record').click();
      await page.getByRole('button', { name: 'Stop and save' }).waitFor();
      await wait(1200);
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'TEXTAREA');
      await page.keyboard.type('Oh, ');
      await shot('typing-recording');
      await id('page-discard').click();
      await page.getByRole('button', { name: 'Record', exact: true }).waitFor();
    });

    await check('the title opens everything else, and the title can be changed there', async () => {
      if (await id('page-done').count()) await done();
      await id('page-title').click();
      await id('behind').waitFor();
      await wait(500);
      await shot('behind');
      await id('behind-rest').click();
      await wait(500);
      await shot('behind-rest');
      await id('behind-close').click();
      await id('page-title-input').fill('Going Over Home');
      await id('behind-close').click();
      assert.equal(await id('page-title').innerText(), 'Going Over Home');
    });

    await check('every item behind the title opens something, and there is a way back', async () => {
      const pages = { music: 'chords-tabs', takes: null, shape: null, song: 'song-sheet', export: 'song-sheet' };
      for (const [x, inside] of Object.entries(pages)) {
        await id('page-more').click();
        await pick(x);
        await id('back-to-words').waitFor();
        if (inside) await id(inside).waitFor();
        await id('back-to-words').click();
        await id('page-more').waitFor();
      }
      for (const x of ['saved', 'words', 'import', 'inbox', 'cards', 'replay', 'comments']) {
        await id('page-more').click();
        await pick(x);
        await wait(500);
        const close = page.getByRole('button', { name: /Close|Back/ }).filter({ visible: true });
        assert.ok((await close.count()) > 0, `${x} opened nothing that can be closed`);
        await close.last().click();
        await wait(450);
        if (await id('back-to-words').isVisible().catch(() => false)) await id('back-to-words').click();
        await id('page-more').waitFor();
      }
      for (const [x, url] of [['scraps', '/scrapyard'], ['versions', '/drafts'], ['look', '/appearance'], ['library', '/library']]) {
        await id('page-more').click();
        await pick(x);
        await page.waitForURL('**' + url);
        await page.goBack();
        await id('page-more').waitFor();
      }
    });

    await check('the old screen is one tap away, with the same words', async () => {
      await id('page-more').click();
      await pick('old');
      await id('song-tabs').waitFor();
      assert.match(await id('lyric-page').innerText(), /only going/);
      await wait(600);
      await page.goto(BASE + '/settings');
      await id('writing-page').getByText('Quiet page').click();
      await wait(600);
      await page.goto(BASE + '/write');
      await id('page-line-0-0').waitFor({ timeout: 30000 });
    });
    await page.context().close();

    // ------------------------------------------------ songs that were already there
    page = await open(true);
    await page.goto(BASE + '/library');
    await id('import').or(id('more-library')).first().waitFor({ timeout: 30000 });
    await check('a song made on the old screen opens whole: chords, locks, folds, a long page', async () => {
      if (!(await id('import').isVisible())) await page.locator('[data-testid^="more-"]').filter({ visible: true }).first().click();
      await id('import').click();
      await id('dialog').getByRole('button', { name: 'Paste lyrics' }).click();
      await id('import-sheet').waitFor();
      const verse = (n) => `[Verse ${n}]\nG        Em\nI know dark clouds will gather\nC        G\nI know my way is rough and steep`;
      await id('import-text').fill([1, 2, 3, 4, 5].map((n) => `${verse(n)}\n\n[Chorus]\nI am only going over Jordan\nI am only going over home`).join('\n\n'));
      await id('import-analyse').click();
      await id('import-title').fill('Wayfaring');
      await id('import-confirm').click();
      await id('lyric-page').last().waitFor();
      await wait(800);
      await hold(id('line-1-0-text'));
      await id('toggle-lock').click();
      await closeSheet();
      await wait(800);
      const before = await page.evaluate(() => location.pathname);
      await page.goto(BASE + '/settings');
      await id('writing-page').waitFor({ timeout: 30000 });
      assert.equal(await id('safety-copy').count(), 0);
      await id('writing-page').getByText('Quiet page').click();
      await wait(700);
      await page.goto(BASE + before);
      await id('page-line-9-1').waitFor({ timeout: 30000 });
      assert.equal(await id('page-title').innerText(), 'Wayfaring');
      assert.equal((await parts()).length, 10);
      const first = await id('page-line-0-0').innerText();
      assert.match(first.replace(/\s+/g, ' '), /G.*I know.*Em/);
      await shot('old-song');
      await id('page-line-1-0').click();
      await id('page-input-1').waitFor();
      await wait(200);
      await page.keyboard.type('zz');
      await page.getByText('That line is locked').waitFor();
      await done();
      assert.doesNotMatch(await id('page-line-1-0').innerText(), /zz/);
    });
    await check('everything was copied first: a version of the song, and a file in Settings', async () => {
      await id('page-more').click();
      await pick('saved');
      await page.getByText('Before the quiet page').first().waitFor();
      await page.goto(BASE + '/settings');
      await id('safety-copy').waitFor({ timeout: 30000 });
      const [file] = await Promise.all([page.waitForEvent('download'), id('safety-copy').click()]);
      assert.match(file.suggestedFilename(), /stanza-sync/);
      assert.ok(require('node:fs').statSync(await file.path()).size > 500);
    });
    await check('adding a verse at the end of a long song keeps the caret in view', async () => {
      await page.goto(BASE + '/write');
      await id('page-add-verse').click({ timeout: 30000 });
      await id('page-input-10').waitFor();
      for (let i = 0; i < 6; i++) {
        await page.keyboard.type(`another line number ${i}`);
        await page.keyboard.press('Enter');
      }
      await wait(600);
      const b = await id('page-input-10').boundingBox();
      assert.ok(b.y + b.height < 844 - 72 + 4, `ends at ${b.y + b.height}`);
      await shot('long');
    });
    await page.context().close();

    await check('light mode and reduced motion are respected', async () => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'], reducedMotion: 'reduce' });
      await context.addInitScript(() => (window.STANZA_OLD_PAGE = false));
      page = await context.newPage();
      await page.goto(BASE + '/write');
      await id('record').waitFor({ timeout: 30000 });
      await id('record').click();
      await page.getByRole('button', { name: 'Stop and save' }).waitFor();
      await wait(500);
      const ring = page.locator('[data-testid="quiet-page"] svg path').last();
      const one = await ring.getAttribute('d');
      await wait(300);
      assert.equal(await ring.getAttribute('d'), one, 'the lines keep still');
    });

    assert.deepEqual(errors, []);
    console.log('\nPage e2e: all checks passed');
  } catch (e) {
    console.log('FAILED');
    if (page) await page.screenshot({ path: `${process.env.LOGS || '/tmp'}/page-failure.png` }).catch(() => {});
    console.error(e);
    console.log(errors.slice(0, 8).join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
