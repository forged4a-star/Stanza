/** Songwriting lessons: what opens when, drills that lead into your songs, the autopsy and the two-song project. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const ALL = require('../src/core/studio/content/songcraft.json');
const BASE = process.env.BASE_URL || 'http://localhost:8081';
const shots = process.argv[2] || null;
const at = (no) => ALL.find((l) => l.no === no);
(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'dark', permissions: ['microphone'] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const id = (x) => page.getByTestId(x).filter({ visible: true }).first();
  const shot = async (n) => shots && (await page.waitForTimeout(700), await page.screenshot({ path: `${shots}/${n}.png` }));
  const check = async (name, fn) => {
    process.stdout.write(`• ${name} … `);
    await fn();
    console.log('ok');
  };
  const settled = () => page.waitForTimeout(350);
  const lesson = async (no) => {
    await settled();
    await page.goto(BASE + '/learn/lesson/' + at(no).id);
    await id('lesson-title').waitFor({ timeout: 30000 });
  };
  const answer = async (L) => {
    for (let i = 0; i < L.quiz.length; i++) await id(`quiz-${i}-${L.quiz[i][2]}`).click();
    assert.match(await id('lesson-result').innerText(), /This lesson is finished/);
  };
  const newSong = async (tool, title) => {
    await id('drill-' + tool).click();
    await page.getByText('New song', { exact: true }).filter({ visible: true }).last().click();
    await page.waitForURL(/\/song\//);
    if (title) {
      await id('song-title').fill(title);
      await settled();
    }
    return page.url().match(/song\/([^?]+)/)[1];
  };
  try {
    await page.goto(BASE + '/learn');
    await id('learn-page').waitFor({ timeout: 30000 });
    await check('it sits beside the music lessons, and both keep their own place', async () => {
      assert.equal(await page.getByTestId('craft-next').count(), 0);
      await page.getByRole('tab', { name: 'Songwriting', exact: true }).click();
      assert.equal(await id('craft-next').innerText(), at('1.1').t);
      await shot('track');
      await page.getByRole('tab', { name: 'Music', exact: true }).click();
      await id('learn-continue').waitFor();
      await page.getByRole('tab', { name: 'Songwriting', exact: true }).click();
    });
    await check('you can go two ahead and no further; a locked lesson says why', async () => {
      await id('lesson-song-1-4').click();
      await page.getByText('You can skip ahead by two').filter({ visible: true }).first().waitFor();
      assert.match(page.url(), /\/learn/);
      await lesson('1.4');
      await id('lesson-locked').waitFor();
      assert.equal(await page.getByTestId('lesson-drill').count(), 0);
      await shot('locked');
      await id('locked-go').click();
      await page.waitForFunction((t) => [...document.querySelectorAll('[data-testid="lesson-title"]')].some((e) => e.textContent === t), at('1.1').t);
    });
    await check('a lesson shows its idea, topics, a song to find, a drill and a check', async () => {
      await lesson('1.1');
      assert.equal(await page.getByTestId('lesson-listen').count(), 1);
      for (const [topic] of at('1.1').covers) await page.getByText(topic, { exact: true }).first().waitFor();
      await shot('lesson');
      await answer(at('1.1'));
      await id('lesson-next').click();
      await page.waitForURL(/song-1-2/);
    });
    let song;
    await check('its drill opens the right place in one of your songs, and the feeling stays', async () => {
      await lesson('1.1');
      song = await newSong('song');
      await id('song-feeling').fill('Relief that it is over');
      await id('song-notes').fill('Hook: the riff');
      await settled();
      await page.goto(BASE + `/song/${song}?open=shape:energy`);
      await id('shape-sheet').waitFor();
      assert.equal(await page.getByRole('tab', { name: 'Energy', exact: true }).getAttribute('aria-selected'), 'true');
      await page.goto(BASE + `/song/${song}?open=versions`);
      await id('versions-sheet').waitFor();
      await page.goto(BASE + `/song/${song}?open=song`);
      await id('song-feeling').waitFor();
      assert.equal(await id('song-feeling').inputValue(), 'Relief that it is over');
      assert.equal(await id('song-notes').inputValue(), 'Hook: the riff');
    });
    await check('a question can be heard before it is answered', async () => {
      await lesson('1.2');
      await answer(at('1.2'));
      await lesson('1.3');
      await answer(at('1.3'));
      await lesson('1.6');
      await id('quiz-0-hear').click();
      await id(`quiz-0-${at('1.6').quiz[0][2]}`).click();
      assert.match(await id('quiz-0-why').innerText(), /Correct/);
    });
    /** from an open lesson, answer and go on to the next until `stop` */
    const walk = async (from, stop) => {
      let i = ALL.indexOf(at(from));
      for (; ALL[i].no !== stop; i++) {
        const L = ALL[i];
        await page.waitForFunction((t) => [...document.querySelectorAll('[data-testid="lesson-title"]')].some((e) => e.textContent === t), L.t);
        if (!(await page.getByTestId('lesson-passed').count())) await answer(L);
        if (L.project) {
          assert.equal(await id('lesson-next').isDisabled(), true, `${L.no} should hold the next level back`);
          await id('drill-done').click();
        }
        await id('lesson-next').click();
      }
    };
    await check('the next level waits for the last drill, as well as every quiz', async () => {
      await lesson('1.4');
      await walk('1.4', '1.11');
      await answer(at('1.11'));
      await settled();
      await page.goto(BASE + '/learn?track=songwriting');
      assert.match(await id('level-2').innerText(), /Do the drill in 1\.11/);
      await lesson('2.1');
      await id('lesson-locked').waitFor();
      await lesson('1.11');
      await walk('1.11', '2.1');
      await id('lesson-drill').waitFor();
    });
    await check('every lesson up to your own song can be passed in order', async () => {
      await lesson('2.1');
      await walk('2.1', '5.10');
      await shot('ownsong');
    });
    await check('the autopsy finishes its lesson only when it is full, changed and recorded', async () => {
      await page.goto(BASE + '/autopsy/' + song);
      await id('autopsy-page').waitFor();
      const boxes = await page.locator('[data-testid^="autopsy-"]:is(textarea,input)').all();
      assert.equal(boxes.length, 20);
      for (const b of boxes) await b.fill('Something honest');
      assert.match(await id('autopsy-progress').innerText(), /20 of 20/);
      await id('autopsy-changed').click();
      assert.match(await id('autopsy-progress').innerText(), /20 of 20/);
      await shot('autopsy');
      await record(song);
      await page.goto(BASE + '/autopsy/' + song);
      await id('autopsy-lesson').waitFor();
      assert.match(await id('autopsy-progress').innerText(), /top change is recorded/);
      await lesson('5.10');
      assert.match(await id('lesson-result').innerText(), /finished/);
    });
    await check('the last project closes the track when both songs have a feeling and a demo', async () => {
      await lesson('5.11');
      const two = await newSong('new', 'Second song');
      await page.goto(BASE + `/song/${two}?open=song`);
      await id('song-feeling').fill('Missing someone who is still here');
      await record(two);
      await lesson('5.11');
      await id('capstone-a-pick').click();
      await page.getByRole('button', { name: 'Second song', exact: true }).last().click();
      await id('capstone-b-pick').click();
      await page.getByText('Untitled', { exact: true }).filter({ visible: true }).last().click();
      await id('capstone-cold').click();
      assert.equal(await page.getByTestId('lesson-result').count(), 0);
      await id('capstone-shared').fill('The same bell');
      await id('lesson-result').waitFor();
      await shot('capstone');
      await settled();
      await page.goto(BASE + '/learn?track=songwriting');
      assert.equal(await id('craft-next').innerText(), 'You finished the track');
    });
    await check('every tool a drill offers opens where it says', async () => {
      const place = { song: 'song-feeling', 'song-write': 'lyric-page', overview: 'shape-sheet', energy: 'shape-sheet', feeling: 'feeling-arc', contrast: 'shape-sheet', versions: 'versions-sheet', arrange: 'arrange-sheet', sound: 'sound-sheet', music: 'player-bpm', takes: 'takes-sheet', melody: 'scale-lock', band: 'band', autopsy: 'autopsy-page', draft: 'draft-page', inbox: 'inbox-add-line', record: 'capture-stop', loop: 'play-tabs', study: 'study-page', library: 'library-search', cast: 'cast-page', story: 'stories-page', new: 'lyric-page' };
      const needsNone = ['draft', 'inbox', 'record', 'loop', 'study', 'library', 'cast', 'story', 'new'];
      const bad = [];
      for (const [tool, where] of Object.entries(place)) {
        const L = ALL.find((l) => l.tools.includes(tool));
        assert.ok(L, tool);
        await lesson(L.no);
        await id('drill-' + tool).click();
        if (!needsNone.includes(tool)) await page.getByRole('button', { name: 'Second song', exact: true }).last().click();
        await id(where).waitFor({ timeout: 5000 }).catch(() => bad.push(`${tool} → ${where} at ${page.url()}`));
        if (tool === 'record') await id('capture-stop').click();
      }
      assert.deepEqual(bad, []);
    });
    await check('progress and search know the track', async () => {
      await page.goto(BASE + '/progress');
      await page.waitForFunction(() => /59 of 59/.test(document.querySelector('[data-testid="stat-craft"]')?.textContent ?? ''));
    });
    assert.deepEqual(errors, []);
    console.log('songcraft: all passed');
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 700), errors.slice(0, 3));
    await shot('fail');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
  async function record(s) {
    await settled();
    await page.goto(BASE + '/record?song=' + s);
    await id('capture-stop').waitFor();
    await page.waitForTimeout(1200);
    await id('capture-stop').click();
    await page.waitForTimeout(1500);
  }
})();
