/** Story: a story in a world, folders and sections, prose and outline, versions, focus mode, the plot map, links, appears-in, search, export, reload. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, acceptDownloads: true });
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
  const type = async (tid, text) => {
    await id(tid).fill(text);
    await id(tid).blur();
    await page.waitForTimeout(700);
  };
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  let worldId = '';
  let storyUrl = '';
  let sectionUrl = '';

  try {
    await check('a world with a character, and its Story workspace is open', async () => {
      await page.goto(BASE);
      await id('worlds-page').waitFor({ timeout: 30000 });
      await id('new-world').click();
      await id('world-name').fill('This is Soap');
      await id('world-create').click();
      await id('launcher-page').waitFor({ timeout: 10000 });
      worldId = page.url().split('/world/')[1].split(/[/?#]/)[0];
      await page.goto(`${BASE}/world/${worldId}/cast`);
      await id('add-entity').click();
      await id('entity-name').fill('Soap');
      await id('entity-save').click();
      await page.waitForTimeout(400);
      await page.goto(`${BASE}/world/${worldId}`);
      await id('space-story').click();
      await id('stories-page').waitFor({ timeout: 10000 });
    });

    await check('a new story opens on an empty manuscript', async () => {
      await id('new-story').click();
      await ask('The Long Wash');
      await id('story-page').waitFor({ timeout: 10000 });
      storyUrl = page.url();
      assert.equal(await id('story-title').innerText(), 'The Long Wash');
      await page.getByText('An empty manuscript').waitFor();
    });

    await check('a folder holds a section, which opens to write in', async () => {
      await id('add-folder').click();
      await ask('Part one');
      await id('node-Part one').waitFor();
      await id('node-menu-Part one').click();
      await pick('Add a section inside');
      await ask('Chapter 1');
      await id('section-page').waitFor({ timeout: 10000 });
      sectionUrl = page.url();
      assert.equal(await id('section-title').innerText(), 'Chapter 1');
    });

    await check('prose is counted as you write; the outline is kept beside it', async () => {
      await id('section-prose').fill('Soap waits by the dryer. The drum turns.');
      await page.waitForTimeout(200);
      assert.match(await id('section-words').innerText(), /^8 words/);
      await id('section-prose').blur();
      await page.waitForTimeout(700);
      await tab('Outline');
      await id('add-point').click();
      await id('point-1').waitFor();
      await type('point-1', 'Soap arrives');
      await id('point-menu-1').click();
      await pick('Add a point after');
      await type('point-2', 'the machine eats a sock');
      await id('point-menu-2').click();
      await pick('Indent');
      assert.match(await id('section-words').innerText(), /^2 points/);
      await tab('Prose');
      assert.equal(await id('section-prose').inputValue(), 'Soap waits by the dryer. The drum turns.');
      await shot('section');
    });

    await check('a saved version comes back, and what was there is kept too', async () => {
      await id('section-menu').click();
      await pick('Save a version');
      await ask('First');
      await type('section-prose', 'Rewritten.');
      await id('section-menu').click();
      await pick('Versions…');
      await pick(/^First ·/);
      await id('dialog-ok').click();
      await page.waitForTimeout(600);
      assert.equal(await id('section-prose').inputValue(), 'Soap waits by the dryer. The drum turns.');
      await id('section-menu').click();
      await pick('Versions…');
      await id('dialog').getByText(/^Before restoring ·/).waitFor();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    });

    await check('focus mode leaves only the text', async () => {
      await id('focus-mode').click();
      assert.equal(await id('section-title').count(), 0);
      assert.equal(await id('section-links').count(), 0);
      await id('section-prose').waitFor();
      await id('focus-exit').click();
      await id('section-title').waitFor();
    });

    await check('the manuscript tree moves sections into and out of folders', async () => {
      await page.goto(storyUrl);
      await id('node-Chapter 1').waitFor({ timeout: 10000 });
      await id('add-section').click();
      await ask('Epilogue');
      await id('section-page').waitFor();
      await page.goto(storyUrl);
      await id('node-menu-Epilogue').click();
      await pick('Move into a folder…');
      await pick('Part one');
      await page.waitForTimeout(400);
      const order = await page.locator('[data-testid^="node-"]:not([data-testid^="node-menu"])').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
      assert.deepEqual(order, ['node-Part one', 'node-Chapter 1', 'node-Epilogue']);
      assert.match(await id('story-counts').innerText(), /^2 sections · 8 words/);
      await id('node-menu-Epilogue').click();
      await pick('Move out of this folder');
      await page.waitForTimeout(400);
      await shot('manuscript');
    });

    await check('the plot map starts from a template and draws the tension line', async () => {
      await tab('Plot map');
      await id('template-three-act').click();
      await id('act-3').waitFor({ timeout: 10000 });
      await id('tension-line').waitFor();
      assert.match(await id('tension-line').getAttribute('aria-label'), /7 beats/);
      await id('beat-Inciting incident').click();
      await id('beat-page').waitFor({ timeout: 10000 });
      assert.equal(await id('beat-tension-value').innerText(), '4');
      await id('tension-up').click();
      await page.waitForTimeout(250);
      await id('tension-up').click();
      await page.waitForTimeout(250);
      assert.equal(await id('beat-tension-value').innerText(), '6');
      await id('beat-kind-twist').click();
      await page.waitForTimeout(250);
      assert.equal(await id('beat-kind-twist').getAttribute('aria-selected'), 'true');
    });

    await check('a beat links to a section, and the section shows it back', async () => {
      await id('beat-links-add').click();
      await pick('Section');
      await pick('Chapter 1 · The Long Wash');
      await id('link-Chapter 1').waitFor({ timeout: 5000 });
      await page.goto(sectionUrl);
      await id('link-Inciting incident').waitFor({ timeout: 10000 });
      await page.goto(`${storyUrl}?tab=plot`);
      await id('beat-Inciting incident').waitFor({ timeout: 10000 });
      assert.match(await id('beat-Inciting incident').innerText(), /Twist · tension 6/);
      await shot('plot-map');
    });

    await check('the manuscript exports as Markdown in reading order', async () => {
      await id('story-export').click();
      const [dl] = await Promise.all([page.waitForEvent('download'), pick('Markdown')]);
      const md = require('node:fs').readFileSync(await dl.path(), 'utf8');
      assert.match(md, /^# The Long Wash/);
      assert.match(md, /## Part one\n\n### Chapter 1\n\nSoap waits by the dryer\. The drum turns\./);
      assert.match(md, /## Epilogue/);
    });

    await check('a comic page says which story part it adapts', async () => {
      await page.goto(`${BASE}/world/${worldId}/comics`);
      await id('new-comic').click();
      await ask('Issue 1');
      await id('page-links').waitFor({ timeout: 10000 });
      await id('page-links-add').click();
      await pick('Section');
      await pick('Chapter 1 · The Long Wash');
      await id('link-Chapter 1').waitFor({ timeout: 5000 });
      await page.goto(sectionUrl);
      await id('link-Issue 1, page 1').waitFor({ timeout: 10000 });
    });

    await check('a character shows where they appear', async () => {
      await page.goto(`${BASE}/world/${worldId}/cast`);
      await id('entity-Soap').click();
      await id('appears-in').waitFor({ timeout: 10000 });
      await id('appears-Chapter 1').waitFor({ timeout: 10000 });
      assert.match(await id('appears-Chapter 1').innerText(), /Soap waits by the dryer/);
      await shot('appears-in');
    });

    await check('search finds the section across the world', async () => {
      await page.goto(`${BASE}/world/${worldId}`);
      await id('world-search').click();
      await id('world-search-input').fill('dryer');
      await id('hit-section-Chapter 1').waitFor({ timeout: 10000 });
      await id('world-search-input').fill('zzzz');
      await id('search-none').waitFor({ timeout: 5000 });
    });

    await check('everything is still there after a reload, and the story shows in its world', async () => {
      await page.goto(sectionUrl);
      await id('section-prose').waitFor({ timeout: 30000 });
      assert.equal(await id('section-prose').inputValue(), 'Soap waits by the dryer. The drum turns.');
      await page.goto(`${BASE}/world/${worldId}/stories`);
      await id('story-The Long Wash').waitFor({ timeout: 10000 });
      assert.match(await id('story-The Long Wash').innerText(), /2 sections · 8 words/);
      await page.goto(BASE);
      await id(`world-card-${worldId}`).waitFor({ timeout: 30000 });
      assert.match(await id(`world-card-${worldId}`).innerText(), /1 story/);
    });

    assert.deepEqual(errors, []);
    console.log('story: all checks passed');
  } catch (e) {
    console.error('\nFAILED:', e.message);
    await page.screenshot({ path: 'story-failure.png' }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
