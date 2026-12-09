import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { installMixTap, recordWin } from './dot-win-capture.mjs';

const url = new URL(process.argv[2]);
assert.equal(url.protocol, 'http:');
assert(['localhost', '127.0.0.1'].includes(url.hostname), 'Use a local production build and an isolated browser profile.');
const output = process.argv[3];
assert(output, 'Provide a directory for screenshots and the journey receipt.');
await mkdir(output, { recursive: true });
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
const manifest = JSON.parse(await readFile(new URL('../public/speech/dot-counting-v2.manifest.json', import.meta.url), 'utf8'));
const units = ['אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע'];
const countWords = [...units, 'עשר', 'אחת עשרה', 'שתים עשרה', ...units.slice(2).map(u => `${u} עשרה`),
  ...['עשרים', 'שלושים', 'ארבעים', 'חמישים'].flatMap(t => [t, ...units.map(u => `${t} ו${u}`)])];
const receipt = { chrome: browser.version(), stages: [], captures: [], offlineNumbers: [], wins: [] };
const context = await browser.newContext({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
page.setDefaultTimeout(5000);
const failures = [];
page.on('pageerror', e => failures.push(e.message));
page.on('console', m => { if (m.text().includes('Drawing narration unavailable')) failures.push(m.text()); });
const cdp = await context.newCDPSession(page);
const finger = (type, points = []) => cdp.send('Input.dispatchTouchEvent', {
  type, touchPoints: points.map((p, i) => ({ ...p, id: i + 1 })),
});
const stage = page.locator('.living-dots__round');
const confirmed = async (n, id) => {
  await page.waitForFunction(n => document.querySelector('.living-dots__round')?.getAttribute('data-confirmed') === String(n),
    n, { timeout: 1500 }).catch(error => { throw new Error(`${id}: dot ${n} did not render`, { cause: error }); });
};
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('sean-learning-adventure-progress')));
const dot = async n => {
  const bounds = await stage.locator(`[data-number="${n}"] .living-dots__hit`).boundingBox();
  assert(bounds && bounds.width >= 48 && bounds.height >= 48, `${await stage.getAttribute('data-drawing')} dot ${n}: ${JSON.stringify(bounds)}`);
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
};
const snapshot = async name => {
  await page.screenshot({ path: join(output, `${name}.png`) });
  receipt.captures.push(name);
};
const layout = async () => {
  const result = await stage.evaluate(el => {
    const labels = [...el.querySelectorAll('.living-dots__dot text')].map(t => t.getBoundingClientRect());
    const overlaps = labels.some((a, i) => labels.slice(i + 1).some(b =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
    const active = el.querySelector(`[data-number="${Number(el.dataset.confirmed) + 1}"] .living-dots__hit`).getBoundingClientRect();
    return { overlaps, labels: labels.length, fits: active.left >= 0 && active.right <= innerWidth && active.top >= 0 &&
      active.bottom <= innerHeight && document.scrollingElement.scrollWidth === innerWidth &&
      document.scrollingElement.scrollHeight === innerHeight };
  });
  assert(!result.overlaps && result.fits, JSON.stringify(result));
  return result.labels;
};
const mute = async () => {
  const sound = page.locator('.living-dots__rail button').last();
  await sound.tap();
  assert.equal(await sound.getAttribute('aria-label'), 'השתקה');
  await sound.tap();
  assert.equal(await sound.getAttribute('data-muted'), 'true');
};
async function assertHeard(words) {
  const clips = words.map(word => {
    const clip = manifest.entries[`he-IL\0${word}`];
    assert(clip, word);
    return [clip.offset, clip.duration];
  });
  await page.waitForFunction(expected => {
    return window.dotEnded.length >= expected;
  }, clips.length, { timeout: Math.ceil(clips.reduce((total, [,duration]) => total + duration, 0) * 1000) + 10000 });
  assert.deepEqual(await page.evaluate(() => window.dotEnded), clips, 'Each real Hebrew clip must finish once, in order.');
  assert.deepEqual(await page.evaluate(() => window.dotTruncated), [], 'No number may be cut short by an automatic transition.');
  receipt.offlineNumbers.push(...words.filter(word => countWords.includes(word)));
}
try {
  await page.addInitScript(installMixTap);
  await page.addInitScript(() => {
    window.dotEnded = [];
    window.dotTruncated = [];
    window.dotDecodes = [];
    window.dotCues = [];
    window.dotOnsets = [];
    window.dotAccepted = {};
    new MutationObserver(changes => {
      for (const { target } of changes) {
        window.dotAccepted[`${target.dataset.stage}:${target.dataset.confirmed}`] ??= performance.now();
      }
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
        const from = this.context.currentTime;
        const data = this.buffer.getChannelData(0), rate = this.buffer.sampleRate;
        const offset = Math.round(args[1] * rate);
        let i = offset;
        while (i < offset + args[2] * rate && Math.abs(data[i]) < .015) i++;
        window.dotOnsets.push({ start: from, wall: performance.now(), onset: (i - offset) / rate, clip: args.slice(1) });
        this.addEventListener('ended', () => {
          window.dotEnded.push(args.slice(1));
          if (this.context.currentTime - from < args[2] - .05) window.dotTruncated.push(args.slice(1));
        }, { once: true });
      } else if (!this.loop && this.buffer) window.dotCues.push({ start: args[0], duration: this.buffer.duration });
      return start.apply(this, args);
    };
  });
  await page.goto(url.href);
  await page.locator('[data-domain="connectDots"] button').waitFor();
  assert.equal(await page.locator('.portal-grid__item button').count(), 9);
  const cleanHome = await page.evaluate(() => {
    const gear = document.querySelector('.floating-gear').getBoundingClientRect();
    return [...document.querySelectorAll('.portal-grid__item button')].every(button => {
      const b = button.getBoundingClientRect();
      return b.width >= 48 && b.height >= 48 && b.bottom <= innerHeight && b.top >= gear.bottom;
    });
  });
  assert(cleanHome, 'Settings must not cover any game.');
  await snapshot('home-320');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 45000 });
  await context.setOffline(true);
  await page.reload();
  await page.locator('[data-domain="connectDots"] button').tap();
  for (let s = 1; s <= 28; s++) {
    const count = 2 * s + 3;
    await page.waitForFunction(n => document.querySelector('.living-dots__round')?.dataset.stage === String(n), s);
    if (s === 28) {
      // Isolated browser profile: exercise the longest final count without
      // the extra departure-animation time or any network fallback.
      await page.evaluate(() => {
        const key = 'sean-learning-adventure-progress';
        const profile = JSON.parse(localStorage.getItem(key));
        profile.settings.reducedMotion = true;
        localStorage.setItem(key, JSON.stringify(profile));
      });
      await page.reload();
      await page.locator('.living-dots[data-motion="reduced"] [data-stage="28"]').waitFor();
    }
    const id = await stage.getAttribute('data-drawing');
    let touching = false;
    let minLabels = count;
    let endMovie;
    const hints = page.getByRole('button', { name: 'רמזים למספר הבא' });
    const sound = page.locator('.living-dots__rail button[data-muted]');
    if (id === 'train') await page.setViewportSize({ width: 768, height: 1024 });
    if (id === 'duck' || id === 'train') await sound.tap(); // Return from mute to normal volume.
    if ([1, 3, 11, 28].includes(s)) await snapshot(`${id}-board`);
    if (s === 1) {
      await finger('touchStart', [await dot(3)]);
      await finger('touchEnd');
      assert.equal(await stage.getAttribute('data-confirmed'), '0');
      const first = await dot(1);
      await finger('touchStart', [first]);
      await finger('touchStart', [first, await dot(3)]);
      await finger('touchMove', [first, await dot(2)]);
      await finger('touchEnd');
      assert.equal(await stage.getAttribute('data-confirmed'), '1', 'A second finger must not trace for the primary finger.');
    }
    if (s === 2) await mute();
    const silentBaseline = s === 2 && await page.evaluate(() => [window.dotOnsets.length, window.dotCues.length]);
    if (s === 3) {
      await hints.tap();
      assert.equal(await hints.getAttribute('aria-pressed'), 'false');
      await snapshot('duck-without-hints');
    }
    if (id === 'train') await snapshot('train-tablet-without-hints');
    if (s === 28) {
      if (await sound.getAttribute('data-muted') === 'true') await sound.tap();
      await page.evaluate(() => { window.dotEnded = []; window.dotTruncated = []; });
    }
    for (let n = 1; n <= count; n++) {
      if (s === 1 && n > 1) await page.waitForFunction(k => window.dotEnded.length >= k, n === 5 ? 5 : n - 1);
      if (['duck', 'train'].includes(id) && n === count - 5) endMovie = await recordWin(page, output, id);
      if (endMovie) await page.waitForTimeout(170); // Preserve several visible strokes in the sample.
      if (n === 5 && s === 11) {
        await finger('touchEnd');
        await page.setViewportSize({ width: 568, height: 320 });
        await page.waitForFunction(() => document.querySelector('.living-dots__surface').clientWidth === 568);
        assert.equal(await stage.getAttribute('data-confirmed'), '4');
        await finger('touchStart', [await dot(4)]);
        touching = true;
      }
      minLabels = Math.min(minLabels, await layout());
      const needsPress = await stage.locator('.living-dots__status').innerText();
      if (s >= 3) {
        assert(!/\d/.test(needsPress), 'The independent footer must not give away the answer.');
        assert.equal(await stage.locator('[data-next="true"]').count(), 0);
        if (s === 28 && n < count) assert(await stage.locator('[role="button"][aria-disabled="false"]').count() >= 2);
      }
      if (touching && needsPress.includes('קו חדש')) { await finger('touchEnd'); touching = false; }
      if (!touching) {
        if (n !== 1 && !needsPress.includes('קו חדש')) await finger('touchStart', [await dot(n - 1)]);
        else {
          await finger('touchStart', [await dot(n)]);
          touching = true;
          await confirmed(n, id);
          continue;
        }
        touching = true;
      }
      await finger('touchMove', [await dot(n)]);
      await confirmed(n, id);
    }
    if (touching) await finger('touchEnd');
    assert.equal(await stage.getAttribute('data-phase'), 'complete');
    if (silentBaseline) assert.deepEqual(await page.evaluate(() => [window.dotOnsets.length, window.dotCues.length]), silentBaseline);
    const profile = await saved();
    assert.equal(profile.totalStars, s);
    assert.equal(profile.dotStickers.at(-1), id);
    if ([1, 3, 11, 28].includes(s) || id === 'train') {
      await page.waitForFunction(() => {
        const style = getComputedStyle(document.querySelector('.living-dots__finished-ink'));
        return style.opacity === '0' || style.display === 'none';
      });
      await snapshot(`${id}-awake`);
    }
    if (s === 1) {
      await assertHeard([...countWords.slice(0, 4), 'עוד נקודה אחת!', countWords[4], 'כל הכבוד!']);
      const slow = await page.evaluate(() => [0, 1, 2, 3, 5].map((j,i) => {
        const c = window.dotOnsets[j];
        return { onset: c.onset, latency: Math.round(c.wall + c.onset * 1000 - window.dotAccepted[`1:${i + 1}`]) };
      }));
      receipt.slowOnsets = slow.map(c => c.onset);
      assert(Math.max(...receipt.slowOnsets) < .20, 'Recorded voice should begin without the old padded lead-in.');
      receipt.slowTouchToVoiceMs = slow.map(c => c.latency);
      assert(receipt.slowTouchToVoiceMs.slice(0, -1).every(ms => ms >= 0 && ms < 300));
    }
    if (endMovie) {
      const praise = manifest.entries[`he-IL\0${s % 2 ? 'כל הכבוד!' : 'מצוין!'}`];
      await page.waitForFunction(c => window.dotEnded.at(-1)?.[0] === c.offset && window.dotEnded.at(-1)?.[1] === c.duration, praise);
      receipt.wins.push(await endMovie());
    }
    if (s === 28) {
      const final = manifest.entries[`he-IL\0${countWords[count - 1]}`];
      await page.waitForFunction(clip => window.dotEnded.some(([a,b]) => a === clip.offset && b === clip.duration), final);
      const praise = manifest.entries['he-IL\0מצוין!'];
      await page.waitForFunction(clip => window.dotEnded.at(-1)?.[0] === clip.offset && window.dotEnded.at(-1)?.[1] === clip.duration, praise);
      const truncated = await page.evaluate(() => window.dotTruncated);
      assert(!truncated.some(([a,b]) => [final,praise].some(c => c.offset === a && c.duration === b)));
      const played = await page.evaluate(() => window.dotEnded);
      const numbers = played.map(([a,b]) => countWords.findIndex(w => {
        const clip = manifest.entries[`he-IL\0${w}`];
        return clip?.offset === a && clip.duration === b;
      }) + 1).filter(n => n > 0);
      assert(numbers.length < count / 2 && numbers.at(-1) === count);
      assert(numbers.every((n,i) => n > (numbers[i - 1] ?? 0)), 'Fast speech must advance, not replay stale words.');
      receipt.fastNumbers = numbers;
      receipt.decodedDurations = await page.evaluate(() => window.dotDecodes);
      assert(receipt.decodedDurations.length >= 2 && Math.max(...receipt.decodedDurations) < 60.1,
        `Unexpected decoded audio duration: ${receipt.decodedDurations}`);
    }
    receipt.stages.push({ stage: s, id, dots: count, minVisibleLabels: minLabels, ...page.viewportSize() });
    console.log(`Stage ${s}: ${id}, ${count} ordered dots.`);
    if (s !== 1 && s !== 28) await stage.locator('.living-dots__next').tap();
    if (s === 3) {
      await page.reload();
      await page.locator('.living-dots__round[data-stage="4"]').waitFor();
      assert.equal(await hints.getAttribute('aria-pressed'), 'false', 'Preference survives offline reload.');
      await mute();
    }
  }
  await page.locator('.living-dots__album').waitFor();
  assert.equal(await page.locator('.living-dots__album li button').count(), 28);
  await snapshot('completed-album');
  await page.locator('.living-dots__album li button').first().tap();
  for (let n = 1; n <= 5; n++) await stage.locator(`[data-number="${n}"]`).press('Enter');
  await stage.locator('.living-dots__next').tap();
  assert.equal((await saved()).totalStars, 28);
  await page.locator('.living-dots__rail button').first().tap();
  await page.reload();
  await page.locator('[data-domain="connectDots"] button').tap();
  await page.locator('.living-dots__album').waitFor();
  assert.equal(await page.locator('.living-dots__album li button').count(), 28);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.locator('.living-dots__album li button').first().tap();
  await snapshot('desktop-fish');
  assert.deepEqual(failures, []);
  await writeFile(join(output, 'journey.json'), JSON.stringify(receipt, null, 2));
  console.log(`Chrome ${receipt.chrome}: 28/28 offline touch stages; 896 ordered targets; 28 unique stickers; deliberate speech, coalesced fast speech and two in-game win recordings.`);
} finally {
  await browser.close();
}
