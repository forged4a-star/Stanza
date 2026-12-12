/** Story import: paste a manuscript from notes, preview what changes, import, and the old text is kept as a version. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (t) => page.getByTestId(t);
  let n = 0;
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const pick = async (label) => {
    await id('dialog').waitFor({ timeout: 5000 });
    await id('dialog').getByText(label, { exact: typeof label === 'string' }).first().click();
    await page.waitForTimeout(250);
  };
  const ask = async (text) => {
    await id('dialog-input').waitFor({ timeout: 5000 });
    await id('dialog-input').fill(text);
    await id('dialog-ok').click();
    await page.waitForTimeout(250);
  };
  let storyUrl = '';
  const SECTIONS = [
    ['Kitchen', 'Old kitchen words here.'],
    ['Bathing room', 'Old bath words.'],
    ['The Death', 'This one stays.'],
    ['Aftermath', 'Old aftermath.'],
  ];

  try {
    await check('a story with four written sections', async () => {
      await page.goto(BASE);
      await id('worlds-page').waitFor({ timeout: 30000 });
      await id('new-world').click();
      await id('world-name').fill('This is Soap');
      await id('world-create').click();
      await id('launcher-page').waitFor({ timeout: 10000 });
      await id('space-story').click();
      await id('stories-page').waitFor({ timeout: 10000 });
      await id('new-story').click();
      await ask('Key events');
      await id('story-page').waitFor({ timeout: 10000 });
      storyUrl = page.url();
      for (const [title, prose] of SECTIONS) {
        await id('add-section').click();
        await ask(title);
        await id('section-page').waitFor({ timeout: 10000 });
        await id('section-prose').fill(prose);
        await id('section-prose').blur();
        await page.waitForTimeout(700);
        await page.goto(storyUrl);
        await id(`node-${title}`).waitFor({ timeout: 10000 });
      }
    });

    await check('Import text is in the story menu and shows a paste box', async () => {
      await id('story-menu').click();
      await pick('Import text…');
      await id('story-import-page').waitFor({ timeout: 10000 });
      assert.equal(await id('story-import-go').isEnabled(), false);
    });

    await check('plain prose with no titles changes nothing', async () => {
      await id('story-import-text').fill('Just a paragraph with no titles in it.');
      await page.getByText('No section titles found').waitFor();
      assert.equal(await id('story-import-go').isEnabled(), false);
    });

    await check('pasting from the clipboard previews each section', async () => {
      const notes = [
        'Key events',
        '',
        'Kitchen',
        'New kitchen text, longer than before by a few words.',
        '',
        'Bathing room:',
        'New bath text.',
        '',
        'The Death',
        'This one stays.',
        '',
        'Aftermath',
        'A new ending.',
        '',
        '# Epilogue',
        'Years later.',
      ].join('\n');
      await page.evaluate((t) => navigator.clipboard.writeText(t), notes);
      await id('story-import-paste').click();
      await id('story-import-preview').getByText('Update 3 sections, add 1').waitFor({ timeout: 5000 });
      assert.match(await id('import-row-Kitchen').innerText(), /Will update · 4 → 10 words/);
      assert.match(await id('import-row-Bathing room').innerText(), /Will update/);
      assert.match(await id('import-row-The Death').innerText(), /No change/);
      assert.match(await id('import-row-Epilogue').innerText(), /New section · 2 words/);
      await shot('import-preview');
    });

    await check('import updates the sections and adds the new one at the end', async () => {
      await id('story-import-go').click();
      await id('story-page').waitFor({ timeout: 10000 });
      await page.getByText(/Updated 3 sections, added 1 new section/).waitFor({ timeout: 5000 });
      await id('node-Epilogue').waitFor({ timeout: 5000 });
      assert.match(await id('story-counts').innerText(), /^5 sections/);
      await shot('after-import');
    });

    await check('the new text is in the section and the old text is a Before import version', async () => {
      await id('node-Kitchen').click();
      await id('section-page').waitFor({ timeout: 10000 });
      assert.equal(await id('section-prose').inputValue(), 'New kitchen text, longer than before by a few words.');
      await id('section-menu').click();
      await pick('Versions…');
      await id('dialog').getByText(/^Before import ·/).first().waitFor({ timeout: 5000 });
      await pick(/^Before import ·/);
      await id('dialog-ok').click();
      await page.waitForTimeout(800);
      assert.equal(await id('section-prose').inputValue(), 'Old kitchen words here.');
    });

    await check('it is all still there after a reload', async () => {
      await page.goto(storyUrl);
      await id('node-Aftermath').waitFor({ timeout: 30000 });
      await id('node-Aftermath').click();
      await id('section-page').waitFor({ timeout: 10000 });
      assert.equal(await id('section-prose').inputValue(), 'A new ending.');
    });

    assert.deepEqual(errors, []);
    console.log('storyimport: all checks passed');
  } catch (e) {
    console.error('\nFAILED:', e.message);
    await page.screenshot({ path: 'storyimport-failure.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
