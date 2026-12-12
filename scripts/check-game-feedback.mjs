import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { installAudioTrace } from './game-audio-trace.mjs';
import { installMixTap, recordPageMix } from './dot-win-capture.mjs';

const [origin, output] = process.argv.slice(2);
const url = new URL(origin);
assert(['localhost', '127.0.0.1'].includes(url.hostname) && output);
const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
const receipt = {};
const saveKey = 'sean-learning-adventure-progress';
const feedback = '/speech/short-feedback-v2.mp3';
try {
  const context = await browser.newContext({ ...devices['iPad (gen 7)'], reducedMotion: 'reduce' });
  await context.addInitScript(installAudioTrace);
  await context.addInitScript(installMixTap);
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url.href);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  const pack = await page.evaluate(async () => (await (await fetch('/speech/short-feedback-v2.json')).json()).entries);
  const [words, letters] = await page.evaluate(() => Promise.all(['/speech/manifest.json?rev=letter-pairs-v1', '/speech/letter-pairs-names-he-v3.json']
    .map(async path => (await (await fetch(path)).json()).entries)));
  const games = ['listening', 'counting', 'sorting', 'puzzle', 'memory', 'numberPairs', 'letterPairs', 'wordGarden'];
  const modes = ['he', 'bilingual', 'en', 'bilingual', 'en', 'en', 'bilingual', 'he'];
  for (const [i, game] of games.entries()) {
    const mode = modes[i];
    console.log(`Starting ${game} (${mode})`);
    await page.evaluate(({ mode, saveKey }) => {
      localStorage.setItem(saveKey, JSON.stringify({ version: 6, settings: {
        languageMode: mode, englishVoiceLocale: 'en-GB', reducedMotion: true,
      } }));
    }, { mode, saveKey });
    await page.goto(`${url.origin}/#/`);
    await page.reload();
    await page.locator(`[data-domain="${game}"] button`).tap();
    const buttons = selector => page.locator(selector);
    receipt[game] = [];
    for (let round = 1; round <= 2; round++) {
      const start = await page.evaluate(() => window.gameClips.length);
      const transitions = await page.evaluate(() => window.overlayTimes.length);
      let finalTeaching, finishSample;
      if (game === 'listening') {
        const group = buttons('.choice-grid');
        const prompt = await group.getAttribute('aria-label');
        await page.waitForFunction(() => window.gameClips.some(c => c.ended));
        finishSample = await recordPageMix(page, output, `short-stage-transition-${round}.mp4`);
        const choices = group.getByRole('button');
        for (const choice of await choices.all()) {
          if (prompt.includes(await choice.getAttribute('aria-label'))) { await choice.tap(); break; }
        }
      } else if (game === 'counting') {
        const count = Number(await buttons('.counting-cloud').getAttribute('data-count'));
        for (const choice of await buttons('.choice-button').all()) {
          if (await choice.locator('.number-dots__dot').count() === count) { await choice.tap(); break; }
        }
      } else if (game === 'puzzle' || game === 'sorting') {
        const puzzle = game === 'puzzle';
        if (puzzle && await buttons('[data-puzzle-source="built-in"]').count()) await buttons('[data-puzzle-source="built-in"]').tap();
        const pieces = buttons(puzzle ? '.puzzle-piece:not(.is-placed)' : '.draggable-chip:not(.is-placed)');
        await pieces.first().waitFor();
        const count = await pieces.count();
        for (let n = 0; n < count; n++) {
          const piece = pieces.first();
          let target;
          if (puzzle) {
            const image = piece.locator('image');
            const [x, y] = await Promise.all(['x', 'y'].map(k => image.getAttribute(k)));
            target = buttons('.puzzle-slot').filter({ has: buttons(`image[x="${x}"][y="${y}"]`) });
          } else {
            const [, color] = (await piece.locator('svg').getAttribute('data-art-id')).split('-');
            target = buttons('.sort-zone').filter({ has: buttons(`[data-art-id^="shape-${color}-"]`) });
          }
          await piece.tap();
          await target.tap();
          assert.equal(await pieces.count(), count - n - 1);
        }
      } else if (game === 'memory') {
        const cards = buttons('.memory-card');
        await cards.first().waitFor();
        const art = await cards.evaluateAll(els => els.map(el => {
          const pic = el.querySelector('.memory-face__art');
          return pic.dataset.contentId ?? pic.dataset.memoryArt ?? pic.dataset.artId;
        }));
        for (const picture of new Set(art)) {
          const pair = art.map((id, idx) => id === picture ? idx : -1).filter(idx => idx !== -1);
          assert.equal(pair.length, 2);
          await cards.nth(pair[0]).tap();
          await cards.nth(pair[1]).tap();
          finalTeaching = words[`en-GB\0${await cards.nth(pair[1]).getAttribute('aria-label')}`];
        }
      } else if (game === 'wordGarden') {
        const board = buttons('.sentence-train');
        const before = await board.getAttribute('data-sentence');
        const card = buttons('.sentence-train__card.is-target');
        for (let n = 0; n < 3; n++) await card.tap();
        await buttons('.sentence-train__next').waitFor();
        assert.equal(await page.evaluate(src => window.gameClips.filter(c => c.src === src).length, feedback), round - 1);
        await page.evaluate(() => { window.gardenAdvance = performance.now(); });
        await buttons('.sentence-train__next').tap();
        assert.notEqual(await board.getAttribute('data-sentence'), before);
      } else {
        await buttons('.number-pairs-row--top button').first().waitFor();
        for (const value of await buttons('.number-pairs-row--top button').allTextContents()) {
          for (const side of ['top', 'bottom']) await buttons(`.number-pairs-row--${side} button`).filter({ hasText: new RegExp(`^${value}$`) }).tap();
          if (game === 'letterPairs') finalTeaching = letters[`he-IL\0${value}`];
        }
      }
      if (game !== 'wordGarden') await buttons('.success-overlay').waitFor();
      await page.waitForFunction(({ start, src }) => window.gameClips.slice(start).some(c => c.src === src && c.ended), { start, src: feedback });
      if (game !== 'wordGarden') await buttons('.success-overlay').waitFor({ state: 'hidden' });
      const { clips, overlaySpeech, overlayMs } = await page.evaluate(({ src, game, start, transitions }) => {
        const all = window.gameClips.slice(start);
        const clips = all.filter(c => c.src === src);
        const overlaySpeech = game === 'wordGarden' ? all.filter(c => c.wall >= window.gardenAdvance && c.wall <= clips[0].wall)
          : all.filter(c => c.inOverlay);
        const times = window.overlayTimes.slice(transitions);
        return { clips, overlaySpeech, overlayMs: times.length === 2 ? times[1].wall - times[0].wall : null };
      }, { src: feedback, game, start, transitions });
      assert.equal(clips.length, 1, game);
      const actual = clips[0];
      const key = Object.keys(pack).find(k => pack[k].offset === actual.offset && pack[k].duration === actual.duration);
      assert(key?.startsWith(`${mode === 'en' ? 'en-GB' : 'he-IL'}\0`), `${game} ${mode}: ${key}`);
      assert(actual.duration <= 2 && actual.elapsed >= actual.duration - .04);
      const teaching = overlaySpeech.filter(c => c.src !== feedback);
      if (game === 'letterPairs' || game === 'memory') {
        assert(finalTeaching && teaching.length <= 1 && teaching.every(c => c.src === finalTeaching.src &&
          c.offset === finalTeaching.offset && c.duration === finalTeaching.duration && c.wall < actual.wall));
      } else {
        assert.deepEqual(teaching, [], `${game}: unexpected speech during the transition`);
      }
      assert.equal(overlaySpeech.filter(c => c.src === feedback).length, 1);
      const stars = await page.evaluate(({ game, saveKey }) => JSON.parse(localStorage.getItem(saveKey)).domains[game].stars, { game, saveKey });
      assert.equal(stars, round, game);
      if (round > 1) assert.notEqual(key, receipt[game][round - 2].key, `${game}: repeated consecutive feedback`);
      const result = { key, mode, clipCount: clips.length, duration: actual.duration, stars, overlayMs,
        allNarration: overlaySpeech.map(({ src, offset, duration }) => ({ src, offset, duration })) };
      if (finishSample) {
        const sample = await finishSample();
        const rms = sample.energyIn(actual);
        assert(rms > .009);
        result.sample = { frames: sample.frames, duration: sample.duration, rms };
      }
      receipt[game].push(result);
      console.log(game, JSON.stringify(result));
    }
    assert.deepEqual(await page.evaluate(() => window.liveSpeech), [], `${game}: offline speech substitution`);
    await page.locator('.rail-button--home').tap();
  }
  assert.deepEqual(errors, []);
  await writeFile(join(output, 'game-feedback.json'), JSON.stringify({ chrome: browser.version(), offline: true, games: receipt }, null, 2));
} finally {
  await browser.close();
}
