import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { installMixTap, recordWin } from './dot-win-capture.mjs';
import { installAudioTrace } from './game-audio-trace.mjs';

const url = new URL(process.argv[2]);
assert.equal(url.protocol, 'http:');
assert(['localhost', '127.0.0.1'].includes(url.hostname), 'Use a local production build and an isolated browser profile.');
const output = process.argv[3];
assert(output, 'Provide a directory for screenshots and the journey receipt.');
await mkdir(output, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
page.setDefaultTimeout(7500);
const failures = [];
page.on('pageerror', e => failures.push(e.message));
page.on('console', m => { if (/Drawing (narration unavailable|subject could not be loaded)/.test(m.text())) failures.push(m.text()); });
const receipt = { chrome: browser.version(), stages: [], captures: [], wins: [] };
const manifest = JSON.parse(await readFile(new URL('../public/speech/dot-counting-v2.manifest.json', import.meta.url), 'utf8'));
const feedbackPack = JSON.parse(await readFile(new URL('../public/speech/short-feedback-v2.json', import.meta.url), 'utf8'));
const units = ['אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע'];
const words = [...units, 'עשר', 'אחת עשרה', 'שתים עשרה', ...units.slice(2).map(u => `${u} עשרה`), 'עשרים'];
const clip = word => {
  const { offset, duration } = manifest.entries[`he-IL\0${word}`];
  return [offset, duration];
};
const cdp = await context.newCDPSession(page);
const finger = (type, points = []) => cdp.send('Input.dispatchTouchEvent', {
  type, touchPoints: points.map((p, i) => ({ ...p, id: i + 1 })),
});
const stage = page.locator('.living-dots__round');
const storageKey = 'sean-learning-adventure-progress';
const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
const hints = page.getByRole('button', { name: 'רמזים למספר הבא' });
const sound = page.locator('.living-dots__rail button[data-muted]');
const reset = page.getByRole('button', { name: 'סבב חדש', exact: true });
const album = page.locator('.living-dots__album');
const snapshot = async name => {
  await page.screenshot({ path: join(output, `${name}.png`) });
  receipt.captures.push(name);
};
const stageAt = n => page.locator(`.living-dots__round[data-stage="${n}"]:visible`).waitFor();
const setMuted = async muted => {
  for (let n = 0; n < 3 && (await sound.getAttribute('data-muted') === 'true') !== muted; n++) await sound.tap();
  assert.equal(await sound.getAttribute('data-muted'), String(muted));
};
const dot = async n => {
  const bounds = await stage.locator(`[data-number="${n}"] .living-dots__hit`).boundingBox();
  assert(bounds && bounds.width >= 48 && bounds.height >= 48 && bounds.x >= -.1 && bounds.y >= 0);
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
};
const confirmed = async (n, id) => {
  await page.waitForFunction(n => document.querySelector('.living-dots__round')?.dataset.confirmed === String(n),
    n, { timeout: 1500 }).catch(async error => {
    throw new Error(`${id}: expected ${n} confirmed, got ${await stage.getAttribute('data-confirmed')}; ${JSON.stringify(await stage.evaluate(el => ({
      viewport: [innerWidth, innerHeight], surface: el.querySelector('.living-dots__surface').getBoundingClientRect().toJSON(),
      transform: el.querySelector('.living-dots__board > g').getAttribute('transform'),
    })))}`, { cause: error });
  });
};
async function resize(width, height) {
  await page.setViewportSize({ width, height });
  // A viewport change precedes ResizeObserver delivery and React's geometry
  // commit. Don't derive a touch trajectory from the previous orientation.
  await page.waitForFunction(width => {
    const board = document.querySelector('.living-dots__board');
    const rect = board.getBoundingClientRect();
    const paper = board.querySelector('g').getScreenCTM();
    return rect.width === width && Math.abs(100 * paper.a - Math.min(rect.width, rect.height * 640 / 420, 1050)) < .1;
  }, width);
}

// Follow the original rendered pencil, including all curves between two numbers.
// Use the visible marks only to partition that path, never as the touch trajectory.
async function paperSegments(count) {
  return stage.locator('[data-mode="hint"] .dot-art__pencil').evaluate((pencil, count) => {
    const board = pencil.closest('.living-dots__board'), transform = pencil.getScreenCTM();
    const marks = [...board.querySelectorAll(':scope > [data-number], :scope > circle')];
    if (marks.length !== count) throw Error(`Incomplete paper: ${marks.length}/${count}`);
    const length = pencil.getTotalLength(), samples = [];
    for (let at = 0; at < length; at += .25) {
      const { x, y } = pencil.getPointAtLength(at).matrixTransform(transform);
      samples.push({ x, y });
    }
    let before = 0;
    return marks.map((el, i) => {
      const leader = el.querySelector('path');
      const circle = el.querySelector('.living-dots__hit') ?? el;
      const local = leader ? leader.getPointAtLength(0) : new DOMPoint(circle.cx.baseVal.value, circle.cy.baseVal.value);
      const mark = local.matrixTransform(el.getScreenCTM());
      let end = before, minimum = Infinity;
      for (let j = before; j < samples.length; j++) {
        const p = samples[j], d = Math.hypot(p.x - mark.x, p.y - mark.y);
        if (d < minimum) { minimum = d; end = j; }
      }
      if (minimum > 1.5 || (i && end === before)) throw Error(`Detached paper mark ${i + 1} (${minimum}px)`);
      const route = samples.slice(before + 1, end).filter((_, j) => j % 24 === 0);
      before = end;
      return [...route, samples[end]];
    });
  }, count);
}
async function assertBoard() {
  const fits = await stage.evaluate(el => {
    const labels = [...el.querySelectorAll('.living-dots__dot text')].map(t => t.getBoundingClientRect());
    const active = el.querySelector(`[data-number="${Number(el.dataset.confirmed) + 1}"] .living-dots__hit`).getBoundingClientRect();
    return labels.every((a, i) => labels.slice(i + 1).every(b => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom))
      && active.left >= 0 && active.right <= innerWidth && active.top >= 0 && active.bottom <= innerHeight
      && document.scrollingElement.scrollWidth === innerWidth && document.scrollingElement.scrollHeight === innerHeight;
  });
  assert(fits, 'Visible numbers must not overlap and the active target must fit the viewport.');
}
async function initializeAudioEvidence() {
  await page.addInitScript(installMixTap);
  await page.addInitScript(installAudioTrace);
  await page.addInitScript(() => {
    window.dotEnded = []; window.dotTruncated = []; window.dotCues = []; window.dotOnsets = []; window.dotAccepted = {}; window.dotDecodes = [];
    new MutationObserver(changes => {
      for (const { target } of changes) window.dotAccepted[`${target.dataset.stage}:${target.dataset.confirmed}`] ??= performance.now();
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-confirmed'] });
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (...args) {
      const result = decode.apply(this, args);
      result.then(buffer => window.dotDecodes.push(buffer.duration), () => {});
      return result;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (args.length === 3) {
        const from = this.context.currentTime, data = this.buffer.getChannelData(0), rate = this.buffer.sampleRate;
        const offset = Math.round(args[1] * rate);
        let i = offset;
        while (i < offset + args[2] * rate && Math.abs(data[i]) < .015) i++;
        window.dotOnsets.push({ wall: performance.now(), onset: (i - offset) / rate, clip: args.slice(1) });
        this.addEventListener('ended', () => {
          window.dotEnded.push(args.slice(1));
          if (this.context.currentTime - from < args[2] - .05) window.dotTruncated.push(args.slice(1));
        }, { once: true });
      } else if (!this.loop && this.buffer) window.dotCues.push({ start: args[0], duration: this.buffer.duration });
      return start.apply(this, args);
    };
  });
}
try {
  await initializeAudioEvidence();
  await page.goto(url.href);
  const enter = page.locator('[data-domain="connectDots"] button');
  await enter.waitFor();
  assert.equal(await page.locator('.portal-grid__item button').count(), 9);
  assert(await page.evaluate(() => {
    const gear = document.querySelector('.floating-gear').getBoundingClientRect();
    return [...document.querySelectorAll('.portal-grid__item button')].every(button => {
      const b = button.getBoundingClientRect();
      return b.width >= 48 && b.height >= 48 && b.bottom <= innerHeight && b.top >= gear.bottom;
    });
  }));
  await snapshot('home-320');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 45000 });
  await context.setOffline(true);
  await page.reload(); await enter.tap(); await stageAt(1);
  const { dotRun: { order, id: originalId } } = await saved();
  assert.equal(new Set(order).size, order.length);
  assert(['lion', 'snail', 'turtle', 'balloon'].every(id => order.includes(id)));
  const legacyStickers = [
    'fish', 'sailboat', 'duck', 'teddy', 'airplane', 'butterfly', 'car', 'tractor', 'house', 'elephant', 'dinosaur', 'train', 'spaceship',
    'fish-shell', 'sailboat-waves', 'duck-lilypad', 'teddy-scarf', 'airplane-cloud', 'butterfly-eyespots', 'car-rally', 'tractor-furrows',
    'house-doorway', 'elephant-water', 'dinosaur-egg', 'train-hills', 'spaceship-moon', 'dinosaur-volcano', 'weather',
  ];
  let testedFast = false;
  for (const [index, id] of order.entries()) {
    const s = index + 1, slow = s === 1;
    await stageAt(s);
    assert.equal(await stage.getAttribute('data-drawing'), id);
    const count = Number(await stage.getAttribute('data-count'));
    assert.equal(count, Math.min(20, 5 + 2 * index), `${id} on board ${s}`);
    const movie = id === 'house' || id === 'lion';
    const fast = !movie && !testedFast && count >= 12;
    const audible = movie || slow || fast || s === 2;
    await setMuted(!audible);
    const tablet = id === 'lion';
    await resize(tablet ? 768 : 320, tablet ? 1024 : 568);
    if (s === 2) await hints.tap();
    const independent = await hints.getAttribute('aria-pressed') === 'false';
    assert.equal(independent, !slow);
    if (independent) {
      assert.equal(await stage.locator('[data-next="true"]').count(), 0);
      assert(!/\d/.test(await stage.locator('.living-dots__status').innerText()));
    }
    if (slow || movie || s === 2) await snapshot(`${id}-board`);
    const baseline = await page.evaluate(() => {
      window.dotEnded = []; window.dotTruncated = []; window.dotOnsets = [];
      return window.dotCues.length;
    });
    let paper = await paperSegments(count);
    let capture;
    if (slow) {
      const wrong = paper[Math.floor(count / 2)].at(-1);
      await finger('touchStart', [wrong]); await finger('touchEnd'); await confirmed(0, id);
      const first = await dot(1);
      await finger('touchStart', [first]);
      await finger('touchStart', [first, wrong]); await finger('touchMove', [first, await dot(2)]);
      await finger('touchEnd'); await confirmed(1, id);
    }
    for (let n = 1; n <= count; n++) {
      await assertBoard();
      if (slow && n > 1) {
        const required = n === count ? n : n - 1;
        await page.waitForFunction(k => window.dotEnded.length >= k, required);
      }
      if (movie && n === count - 1) capture = await recordWin(page, output, id);
      if (n === 4 && s === 2) {
        await finger('touchEnd');
        page.once('dialog', d => d.dismiss());
        await reset.tap(); await confirmed(3, id);
        await resize(568, 320);
        paper = await paperSegments(count);
        await finger('touchStart', [paper[2].at(-1)]);
      }
      if (n === 1) await finger('touchStart', [slow ? await dot(1) : paper[0][0]]);
      else if (slow || fast) await finger('touchMove', [await dot(n)]);
      else for (const sample of paper[n - 1]) await finger('touchMove', [sample]);
      await confirmed(n, id);
      if (n > 1 && n < count) {
        const inkTip = await stage.locator('.living-dots__ink').evaluate(path => {
          const p = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
          return { x: p.x, y: p.y };
        });
        const mark = paper[n - 1].at(-1);
        assert(Math.hypot(inkTip.x - mark.x, inkTip.y - mark.y) < 1.5, `${id} ${n}: ink tip detached from paper landmark`);
      }
    }
    await finger('touchEnd');
    assert.equal(await stage.getAttribute('data-phase'), 'complete');
    const before = await saved();
    assert.equal(before.dotRun.completed, s);
    assert.equal(before.dotStickers.at(-1), id);
    assert.equal(before.totalStars, s);
    if (slow || movie) await snapshot(`${id}-awake`);
    if (slow || fast || s === 2) {
      const options = Object.entries(feedbackPack.entries).filter(([key]) => key.startsWith('he-IL\0'));
      await page.waitForFunction(options => window.dotEnded.some(([a,b]) => options.some(([,c]) => a === c.offset && b === c.duration)), options);
      const { ended, truncated, onsets, accepted, decoded } = await page.evaluate(() => ({
        ended: window.dotEnded, truncated: window.dotTruncated, onsets: window.dotOnsets, accepted: window.dotAccepted, decoded: window.dotDecodes,
      }));
      assert.deepEqual(truncated, []);
      const spoken = options.filter(([,c]) => ended.some(([a,b]) => a === c.offset && b === c.duration));
      assert.equal(spoken.length, 1);
      const [key, { offset, duration }] = spoken[0], praise = [offset, duration];
      (receipt.feedback ??= []).push({ stage: s, key, duration });
      if (slow) {
        const heard = [...words.slice(0, count - 1), 'עוד נקודה אחת!', words[count - 1]];
        assert.deepEqual(ended, [...heard.map(clip), praise]);
        receipt.slowTouchToVoiceMs = onsets.slice(0, count - 1).map((o,i) => o.wall + o.onset * 1000 - accepted[`1:${i + 1}`]);
        assert(receipt.slowTouchToVoiceMs.every(ms => ms >= -20 && ms < 300), JSON.stringify(receipt.slowTouchToVoiceMs));
        assert(onsets.every(o => o.onset < .20));
      } else if (fast) {
        const nums = ended.map(([a,b]) => words.findIndex(w => { const c = clip(w); return a === c[0] && b === c[1]; }) + 1).filter(Boolean);
        assert(nums.length < count && nums.at(-1) === count && nums.every((n,i) => n > (nums[i-1] ?? 0)));
        receipt.fastNumbers = nums; testedFast = true;
      }
      assert(Math.max(...decoded) < 60.1);
    }
    // House takes the automatic departure; lion explicitly tests immediate manual Next.
    if (!slow && id !== 'house') await stage.locator('.living-dots__next').tap();
    if (s < order.length) await stageAt(s + 1); else await album.waitFor();
    if (capture) receipt.wins.push(await capture());
    if (!audible) assert.deepEqual(await page.evaluate(() => [window.dotCues.length, window.dotOnsets.length]), [baseline, 0]);
    receipt.stages.push({ stage: s, id, dots: count, input: slow || fast ? 'number' : 'visible contour', ...page.viewportSize() });
    console.log(`Stage ${s}/${order.length}: ${id}, ${count} ordered dots.`);
    if (s === 2) {
      await page.reload(); await stageAt(3);
      assert.equal(await hints.getAttribute('aria-pressed'), 'false');
      assert.deepEqual((await saved()).dotRun, { id: originalId, order, completed: 2 });
    }
  }
  assert(testedFast && receipt.wins.length === 2);
  assert.notEqual(receipt.feedback[0].key, receipt.feedback[1].key);
  assert.deepEqual(await page.evaluate(() => window.liveSpeech), []);
  await snapshot('completed-album');
  assert.equal(await album.locator('li button').count(), order.length);
  await page.reload(); await album.waitFor();
  await album.locator('li button').first().tap();
  const replayCount = Number(await stage.getAttribute('data-count'));
  for (let n = 1; n <= replayCount; n++) await stage.locator(`[data-number="${n}"]`).press('Enter');
  await stage.locator('.living-dots__next').tap(); await album.waitFor();
  const earned = await saved();
  assert.equal(earned.totalStars, order.length);
  assert.equal(earned.dotStickerPoints, receipt.stages.reduce((n, s) => n + s.dots, 0));
  page.once('dialog', d => d.accept());
  await reset.tap(); await stageAt(1);
  await page.reload(); await stageAt(1);
  assert.equal(await stage.getAttribute('data-count'), '5');
  const restarted = await saved();
  assert.notEqual(restarted.dotRun.id, originalId); assert.notEqual(restarted.dotRun.order[0], order[0]);
  assert.equal(restarted.dotRun.completed, 0);
  for (const key of ['domains', 'dotStickers', 'dotStickerPoints', 'totalStars']) assert.deepEqual(restarted[key], earned[key]);
  // An old browser profile, including retired artwork and an unrelated game star.
  await page.evaluate(({ key, legacyStickers }) => {
    const progress = JSON.parse(localStorage.getItem(key));
    delete progress.dotRun; delete progress.dotStickerPoints;
    progress.dotStickers = legacyStickers; progress.domains.counting.stars = 1;
    progress.totalStars = progress.dotStickers.length + 1; progress.settings.reducedMotion = true;
    localStorage.setItem(key, JSON.stringify(progress));
  }, { key: storageKey, legacyStickers });
  await page.reload(); await stageAt(14);
  assert.equal(await stage.getAttribute('data-count'), '20');
  await page.getByRole('button', { name: /אוסף המדבקות/ }).tap(); await album.waitFor();
  assert.equal(await album.locator('li').count(), 28);
  await album.locator('li button').filter({ has: page.locator('[data-dot-art="airplane-cloud"]') }).tap();
  assert.equal(await stage.getAttribute('data-drawing'), 'airplane');
  const oldReplayCount = Number(await stage.getAttribute('data-count'));
  assert.equal(oldReplayCount, 13);
  await setMuted(false);
  for (let n = 1; n <= oldReplayCount; n++) await stage.locator(`[data-number="${n}"]`).press('Enter');
  await stage.locator('.living-dots__next').tap();
  const still = stage.locator('.living-dots__departure');
  await still.waitFor();
  assert.equal(await still.evaluate(el => getComputedStyle(el).animationName), 'none');
  assert.equal(await page.evaluate(() => window.dotCues.length), 2, 'The reduced-motion picture still plays its subject.');
  await album.waitFor();
  assert.deepEqual((await saved()).dotStickers, legacyStickers);
  assert.equal((await saved()).totalStars, 29);
  await snapshot('legacy-album');
  // Saved orders are authoritative, including a complex first subject and a
  // simple subject at the cap. Trace both real pencil contours, not the badges.
  const savedOrder = ['elephant', ...order.filter(id => id !== 'elephant' && id !== 'house'), 'house'];
  receipt.savedBoards = [];
  for (const [completed, count] of [[0, 5], [16, 20]]) {
    await page.evaluate(({ storageKey, savedOrder, completed }) => {
      const progress = JSON.parse(localStorage.getItem(storageKey));
      progress.dotRun = { id: 'existing-order', order: savedOrder, completed };
      localStorage.setItem(storageKey, JSON.stringify(progress));
    }, { storageKey, savedOrder, completed });
    await page.reload(); await stageAt(completed + 1);
    await resize(568, 320); await setMuted(true);
    const id = savedOrder[completed];
    assert.equal(await stage.getAttribute('data-drawing'), id);
    assert.equal(Number(await stage.getAttribute('data-count')), count);
    await snapshot(`${id}-${count}-saved`);
    const route = await paperSegments(count);
    await finger('touchStart', [route[0][0]]);
    for (let i = 1; i < count; i++) {
      for (const p of route[i]) await finger('touchMove', [p]);
      await confirmed(i + 1, id);
    }
    await finger('touchEnd');
    assert.equal((await saved()).dotRun.completed, completed + 1);
    assert.equal((await saved()).totalStars, 29);
    receipt.savedBoards.push({ id, stage: completed + 1, dots: count });
  }
  assert.deepEqual(failures, []);
  await writeFile(join(output, 'journey.json'), JSON.stringify(receipt, null, 2));
  console.log(`Chrome ${receipt.chrome}: ${order.length} offline drawings, two real mixed slide recordings, reset/reload/archived replay.`);
} finally {
  await browser.close();
}
