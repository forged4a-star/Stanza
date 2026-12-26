/**
 * The song screen is split into tabs (Write, Music, Takes, Shape, Song).
 * These helpers let a test ask for a control by its test id and get there:
 * if the control lives on another tab, that tab is opened first.
 */

/** Controls that live on a tab page, and the tab button that shows them. */
const WHERE = {
  'open-web': 'open-shape',
  'open-arrange': 'open-shape',
  'open-compare': 'open-shape',
  progress: 'open-shape',
  'progress-title': 'open-shape',
  'progress-next': 'open-shape',
  'progress-items': 'open-shape',
  'open-full-take': 'open-takes',
  'open-coach': 'open-takes',
  'open-inbox': 'open-takes',
  'open-versions': 'open-song-sheet',
  'open-replay': 'open-song-sheet',
  'open-stage': 'open-song-sheet',
  'open-mic': 'open-song-sheet',
  'edit-tags': 'open-song-sheet',
  'move-world': 'open-song-sheet',
  'share-song': 'open-song-sheet',
  'song-sheet-tabs': 'open-song-sheet',
  'make-video': 'open-song-sheet',
};

/** Controls a calm screen layout may keep under its "More" panel. */
const MORE = new Set([
  // song: writing tools and tabs
  'toggle-draft', 'open-words', 'open-sound', 'toggle-sheet', 'open-cards', 'open-import',
  'open-chords', 'open-takes', 'open-shape', 'open-song-sheet',
  // songs list
  'toggle-trash', 'import', 'open-inbox-screen', 'open-scrapyard', 'open-setlists', 'library-views', 'library-folders', 'library-status',
]);

/** Song page controls that sit on its Details sub-tab. */
const DETAILS = new Set(['open-versions', 'open-replay', 'open-stage', 'open-mic', 'edit-tags', 'share-song', 'move-world']);

const ACTIONS = new Set(['click', 'dblclick', 'tap', 'hover', 'focus', 'fill', 'press', 'pressSequentially', 'type', 'check', 'uncheck', 'waitFor', 'boundingBox', 'dispatchEvent', 'scrollIntoViewIfNeeded', 'selectText', 'setInputFiles']);

async function sheetOpen(page) {
  return (await page.getByRole('button', { name: 'Close sheet' }).filter({ visible: true }).count()) > 0;
}

/**
 * Open a screen's "More" panel if the control is one of the tools that screen
 * is not showing (the calm default tucks extras away there).
 */
async function viaMore(page, testId) {
  const loc = page.getByTestId(testId).first();
  if (await loc.isVisible().catch(() => false)) return true;
  if (await sheetOpen(page)) return false;
  const more = page.locator('[data-testid^="more-"]:not([data-testid="more-sheet"])').filter({ visible: true }).first();
  // the screen may still be appearing: give it a moment to show either the control or its More button
  for (let k = 0; k < 25 && !(await more.count()); k++) {
    if (await loc.isVisible().catch(() => false)) return true;
    await page.waitForTimeout(200);
  }
  if (await loc.isVisible().catch(() => false)) return true;
  if (!(await more.count())) return false;
  await more.click();
  await page.waitForTimeout(450);
  if (await loc.isVisible().catch(() => false)) return true;
  await closeTop(page);
  return false;
}

/** Make the control with this test id reachable (switch tab, or look under More, if needed). */
async function reach(page, testId) {
  const loc = page.getByTestId(testId).first();
  if (await loc.isVisible().catch(() => false)) return;
  let tab = WHERE[testId];
  // present in the page but hidden: it is on the Write tab, which stays mounted
  if (!tab && (await page.getByTestId(testId).count()) > 0) tab = 'tab-write';
  // a tool the calm layout keeps under More: on the song screen that panel is on the Write tab
  if (!tab && MORE.has(testId) && (await page.getByTestId('song-tabs').count()) > 0) tab = 'tab-write';
  if (!tab) {
    if (MORE.has(testId)) await viaMore(page, testId);
    return;
  }
  if (await sheetOpen(page)) return;
  const btn = page.getByTestId(tab);
  if (!(await btn.isVisible().catch(() => false)) && MORE.has(tab)) {
    // the song screen's More sits on the Write tab
    const w = page.getByTestId('tab-write');
    if ((await w.getAttribute('aria-selected').catch(() => null)) === 'false' && (await w.isVisible().catch(() => false))) {
      await w.click();
      await page.waitForTimeout(250);
    }
    await viaMore(page, tab);
  }
  const selected = (await btn.getAttribute('aria-selected').catch(() => null)) === 'true';
  if (!selected && (await btn.isVisible().catch(() => false))) {
    await btn.click();
    await page.waitForTimeout(250);
  }
  if (DETAILS.has(testId) && !(await loc.isVisible().catch(() => false))) {
    await page.getByTestId('song-sheet').getByRole('tab', { name: 'Details', exact: true }).click().catch(() => {});
    await page.waitForTimeout(200);
  }
  if (MORE.has(testId) && !(await loc.isVisible().catch(() => false))) {
    const w = page.getByTestId('tab-write');
    if ((await w.getAttribute('aria-selected').catch(() => null)) === 'false' && (await w.isVisible().catch(() => false))) {
      await w.click();
      await page.waitForTimeout(250);
    }
    await viaMore(page, testId);
  }
}

/** A drop-in for `(x) => page.getByTestId(x)` that switches tabs as needed. */
function navId(page) {
  return (testId) => {
    const loc = page.getByTestId(testId);
    return new Proxy(loc, {
      get(target, prop) {
        const v = target[prop];
        if (typeof v !== 'function') return v;
        if (prop === 'click' && /^line-\d+-\d+-text$/.test(testId))
          return async (...args) => {
            await reach(page, testId);
            // a tap on a line just opens its editor; one that lands in the instant a page is still settling can be lost, so tap again
            const input = `section-${testId.split('-')[1]}-input`;
            for (let k = 0; k < 4; k++) {
              await v.apply(target, args);
              await page.waitForTimeout(350);
              if ((await page.getByTestId(input).count()) > 0) return;
            }
          };
        if (ACTIONS.has(prop))
          return async (...args) => {
            await reach(page, testId);
            return v.apply(target, args);
          };
        return v.bind(target);
      },
    });
  };
}

/** Close the sheet on top, or (with none open) go back to the Write tab. */
async function closeTop(page) {
  const c = page.getByRole('button', { name: 'Close sheet' }).filter({ visible: true });
  if (await c.count()) await c.last().click();
  else {
    const w = page.getByTestId('tab-write');
    const selected = (await w.getAttribute('aria-selected').catch(() => null)) === 'true';
    if (!selected && (await w.isVisible().catch(() => false))) await w.click();
  }
  await page.waitForTimeout(400);
}

/** Tap a line until its editor is open (a tap in the instant after the page loads can land before it settles). */
async function openEditor(page, line, input) {
  for (let k = 0; k < 6; k++) {
    await page.getByTestId(line).click();
    await page.waitForTimeout(400);
    if ((await page.getByTestId(input).count()) > 0) return;
  }
  throw new Error(`could not open the editor for ${line}`);
}

/** Click a tab by name; a Music tab the calm layout keeps under its "More" tab is picked from there. */
async function clickTab(page, name) {
  const t = page.getByRole('tab', { name, exact: true }).filter({ visible: true });
  if ((await t.count()) > 0) return t.first().click();
  const more = page.getByTestId('chords-tabs').getByRole('tab', { name: 'More', exact: true });
  if ((await more.count()) === 0) return page.getByRole('tab', { name, exact: true }).click();
  await more.click();
  await page.getByTestId('dialog').getByRole('button', { name, exact: true }).click();
  await page.waitForTimeout(250);
}

/** Turn on screen modules (e.g. 'library.controls', 'views') from Appearance. */
async function showModules(page, base, pairs) {
  await page.goto(base + '/appearance');
  await page.getByTestId('appearance-scroll').waitFor({ timeout: 30000 });
  for (const [slot, mod] of pairs) {
    const t = page.getByTestId(`mod-${slot}-${mod}`);
    if ((await t.getAttribute('aria-checked')) !== 'true') await t.click();
  }
  await page.waitForTimeout(500);
}

/** From the opening, go to the last panel, let the scroll settle, and press New world. */
async function newWorld(page) {
  await page.getByTestId('dot-more').click();
  await page.waitForFunction(() => {
    const e = document.querySelector('[data-testid="worlds-scroll"]');
    return e && Math.abs(e.scrollTop + e.clientHeight - e.scrollHeight) < 2;
  });
  await page.getByTestId('new-world').click();
}

module.exports = { newWorld, showModules, clickTab, navId, closeTop, reach, viaMore, openEditor, WHERE };
