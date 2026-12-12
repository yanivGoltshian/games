import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { installMixTap, recordPageMix } from './dot-win-capture.mjs';
import { installAudioTrace } from './game-audio-trace.mjs';

const [origin, output] = process.argv.slice(2);
const url = new URL(origin);
assert(['http:', 'https:'].includes(url.protocol) && ['127.0.0.1', 'localhost'].includes(url.hostname),
  'Use a loopback production build only.');
assert(output, 'Usage: node scripts/check-letter-pairs.mjs <loopback origin> <artifact directory>');
const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const key = 'sean-learning-adventure-progress';
try {
  await mkdir(output, { recursive: true });
  // Branded Chrome with an emulated touch profile selects the app's recorded-speech path.
  const context = await browser.newContext({ ...devices['iPad (gen 7)'], reducedMotion: 'reduce' });
  await context.addInitScript(installMixTap);
  await context.addInitScript(installAudioTrace);
  await context.addInitScript((key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 6, totalStars: 10, dotStickers: ['fish', 'airplane-cloud'], settings: { languageMode: 'he', reducedMotion: true },
      domains: { numberPairs: { level: 2, stars: 4, completedRounds: 4, attempts: 4, successes: 4 },
        sillyAlien: { level: 3, stars: 4, completedRounds: 4, attempts: 4, successes: 4 } },
    }));
  }, key);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const readSave = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
  await page.goto(`${url.origin}/#/games/sillyAlien?old=1`);
  await page.waitForURL(/#\/$/);
  const portal = page.getByRole('button', { name: 'זוגות אותיות', exact: true });
  assert.equal(await page.getByRole('button', { name: 'החייזר המבולבל' }).count(), 0);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  const initial = await readSave();
  assert.equal(initial.totalStars, 10);
  assert.deepEqual(initial.dotStickers, ['fish', 'airplane-cloud']);
  assert(!('sillyAlien' in initial.domains));
  assert.equal(initial.domains.letterPairs.stars, 0);
  const names = await page.evaluate(async () => (await (await fetch('/speech/letter-pairs-names-he-v3.json')).json()).entries);
  assert.equal(Object.keys(names).length, 22);
  const heard = new Set();
  const nameSrc = '/speech/letter-pairs-names-he-v3.mp3';
  const hear = async (side, glyph) => {
    const before = await page.evaluate(() => window.gameClips.length);
    await withGlyph(side, glyph).tap();
    const clip = names[`he-IL\0${glyph}`];
    assert.equal(clip.src, nameSrc);
    await page.waitForFunction(({ before, clip }) => window.gameClips.slice(before).some(c =>
      c.src === clip.src && c.offset === clip.offset && c.duration === clip.duration && c.ended && c.elapsed >= c.duration - .04),
    { before, clip });
    assert.equal(await page.locator('.letter-pairs-name').textContent(), await withGlyph(side, glyph).getAttribute('aria-label'));
    heard.add(glyph);
    assert.deepEqual(await page.evaluate(() => window.liveSpeech), []);
  };
  await portal.tap();
  const row = (side) => page.locator(`.number-pairs-row--${side} button`);
  const withGlyph = (side, glyph) => row(side).filter({ hasText: new RegExp(`^${glyph}$`) });
  await row('top').first().waitFor();
  const sizes = [];
  let printFont, sample;
  for (let size = 2; size <= 10; size++) {
    const top = await row('top').allTextContents();
    assert.equal(top.length, size);
    assert.equal(new Set(top).size, size);
    assert(top.every(glyph => /^[אבגדהוזחטיכלמנסעפצקרשת]$/.test(glyph)));
    assert.deepEqual(new Set(await row('bottom').allTextContents()), new Set(top));
    if (size === 2) {
      assert.deepEqual(new Set(top), new Set(['א', 'ב']));
      const session = await context.newCDPSession(page);
      await session.send('DOM.enable');
      await session.send('CSS.enable');
      const { root } = await session.send('DOM.getDocument');
      const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.number-pair-tile > span' });
      const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
      printFont = fonts.find(font => font.glyphCount > 0)?.familyName;
      assert(printFont && /Arial|Noto Sans Hebrew/i.test(printFont), `Expected a Hebrew print glyph, rendered ${printFont}`);
      await session.detach();
      await page.screenshot({ path: join(output, 'letter-board.png') });
      await page.waitForFunction(() => window.gameClips.some(c => c.ended));
      const finish = await recordPageMix(page, output, 'hebrew-letter-names.mp4');
      await hear('bottom', 'א');
      await hear('bottom', 'ב');
      const captured = await finish();
      const cues = await page.evaluate(src => window.gameClips.filter(c => c.src === src), nameSrc);
      assert.equal(cues.length, 2);
      sample = { frames: captured.frames, duration: captured.duration, rms: cues.map(captured.energyIn) };
      assert(sample.rms.every(rms => rms > .009));
      await page.screenshot({ path: join(output, 'pointed-bet.png') });
      await withGlyph('top', 'א').tap();
      assert.equal(await withGlyph('bottom', 'ב').getAttribute('aria-pressed'), 'true');
      assert.match(await withGlyph('top', 'א').getAttribute('class'), /is-wrong/);
      await withGlyph('top', 'ב').tap();
      assert.equal(await withGlyph('bottom', 'ב').isDisabled(), true);
    }
    for (const glyph of top) if (!heard.has(glyph)) await hear('top', glyph);
    for (const [index, glyph] of top.entries()) {
      if (await withGlyph('top', glyph).isDisabled()) continue;
      const bottomFirst = index % 2 !== 0;
      await withGlyph(bottomFirst ? 'bottom' : 'top', glyph).tap();
      await withGlyph(bottomFirst ? 'top' : 'bottom', glyph).tap();
    }
    const next = page.locator('.success-overlay__continue');
    await next.waitFor();
    if (size === 2 || size === 10) await page.screenshot({ path: join(output, `letter-win-${size}.png`) });
    const saved = await readSave();
    assert.equal(saved.totalStars, initial.totalStars + size - 1);
    assert.equal(saved.domains.letterPairs.stars, size - 1);
    assert.equal(saved.domains.letterPairs.recentResults.at(-1).attempts, size + Number(size === 2));
    assert.deepEqual(saved.domains.numberPairs, initial.domains.numberPairs);
    sizes.push(size);
    await next.tap();
    await row('top').first().waitFor();
    await page.locator('.number-pair-tile:disabled').first().waitFor({ state: 'hidden' });
  }
  assert.equal(await row('top').count(), 10);
  // Shuffle the current full-size board for any names not encountered yet.
  for (let attempt = 0; heard.size < 22 && attempt < 30; attempt++) {
    for (const glyph of await row('top').allTextContents()) if (!heard.has(glyph)) await hear('top', glyph);
    if (heard.size < 22) {
      const first = await row('top').allTextContents();
      await page.locator('.rail-button--restart').tap();
      await page.waitForFunction(old => [...document.querySelectorAll('.number-pairs-row--top button')].map(b => b.textContent).join('') !== old, first.join(''));
    }
  }
  assert.equal(heard.size, 22);
  const final = await readSave();
  assert.deepEqual(final.dotStickers, initial.dotStickers);
  await page.reload();
  await row('top').first().waitFor();
  assert.deepEqual(new Set(await row('top').allTextContents()), new Set(['א', 'ב']));
  assert.deepEqual(await readSave(), final);
  await page.getByRole('button', { name: 'חזרה לבית' }).tap();
  await page.getByRole('button', { name: 'זוגות מספרים' }).tap();
  await row('top').first().waitFor();
  assert.deepEqual(new Set(await row('top').allTextContents()), new Set(['1', '2']));
  for (const glyph of ['1', '2']) {
    await withGlyph('top', glyph).tap();
    await withGlyph('bottom', glyph).tap();
  }
  await page.locator('.success-overlay__continue').waitFor();
  const afterNumbers = await readSave();
  assert.deepEqual(afterNumbers.domains.letterPairs, final.domains.letterPairs);
  assert.equal(afterNumbers.domains.numberPairs.stars, initial.domains.numberPairs.stars + 1);
  assert.deepEqual(errors, []);
  const receipt = { chrome: browser.version(), profile: 'emulated iPad touch, offline', sizes,
    printFont, preservedStickers: final.dotStickers, letterStars: final.domains.letterPairs.stars, totalStars: final.totalStars, preservedNumberStars: final.domains.numberPairs.stars,
    playedGlyphs: [...heard], sample, numberStarsAfterSeparateWin: afterNumbers.domains.numberPairs.stars, pageErrors: errors };
  await writeFile(join(output, 'letter-journey.json'), JSON.stringify(receipt, null, 2));
  console.log(JSON.stringify(receipt));
} finally {
  await browser.close();
}
