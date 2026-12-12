import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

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
  await context.addInitScript((key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 6, totalStars: 10, dotStickers: ['fish', 'airplane-cloud'], settings: { languageMode: 'he', reducedMotion: true },
      domains: { numberPairs: { level: 2, stars: 4, completedRounds: 4, attempts: 4, successes: 4 },
        sillyAlien: { level: 3, stars: 4, completedRounds: 4, attempts: 4, successes: 4 } },
    }));
    window.startedClips = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      if (args.length === 3) window.startedClips.push(args.slice(1));
      return result;
    };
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
  const expectedClip = await page.evaluate(async () => {
    const manifest = await (await fetch('/speech/manifest.json?rev=letter-pairs-v1')).json();
    return manifest.entries['he-IL\u0000האות בית'];
  });
  assert.equal(expectedClip.src, '/speech/letter-pairs-he-IL-v1.mp3');
  await portal.tap();
  const row = (side) => page.locator(`.number-pairs-row--${side} button`);
  const withGlyph = (side, glyph) => row(side).filter({ hasText: new RegExp(`^${glyph}$`) });
  await row('top').first().waitFor();
  const sizes = [];
  let printFont;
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
      await withGlyph('bottom', 'ב').tap();
      await page.waitForFunction(({ offset, duration }) => window.startedClips.some(([from, length]) =>
        from === offset && length === duration), expectedClip);
      await withGlyph('top', 'א').tap();
      assert.equal(await withGlyph('bottom', 'ב').getAttribute('aria-pressed'), 'true');
      assert.match(await withGlyph('top', 'א').getAttribute('class'), /is-wrong/);
      await withGlyph('top', 'ב').tap();
      assert.equal(await withGlyph('bottom', 'ב').isDisabled(), true);
    }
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
    recordedBet: expectedClip, numberStarsAfterSeparateWin: afterNumbers.domains.numberPairs.stars, pageErrors: errors };
  await writeFile(join(output, 'letter-journey.json'), JSON.stringify(receipt, null, 2));
  console.log(JSON.stringify(receipt));
} finally {
  await browser.close();
}
