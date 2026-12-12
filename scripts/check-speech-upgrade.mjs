import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { installAudioTrace } from './game-audio-trace.mjs';

const [previous, candidate, output] = process.argv.slice(2);
assert(previous && candidate && output, 'Pass the previous and candidate production build directories and an evidence directory');
const mime = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json',
  '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
let root = resolve(previous);
const server = createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  const file = resolve(root, `.${name === '/' ? '/index.html' : name}`);
  if (!file.startsWith(`${root}${sep}`)) return res.writeHead(400).end();
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const context = await browser.newContext();
  await context.addInitScript(installAudioTrace);
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const shellCache = async root => (await readFile(join(root, 'sw.js'), 'utf8')).match(/const CACHE_NAME = '([^']+)'/)[1];
  const oldCache = await shellCache(previous);
  const newCache = await shellCache(candidate);
  assert.notEqual(oldCache, newCache);
  await page.waitForFunction(async key => (await caches.keys()).includes(key), oldCache);
  const before = await page.evaluate(() => caches.keys());
  const key = 'sean-learning-adventure-progress';
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ version: 6, totalStars: 1,
    dotStickers: ['house'], settings: { languageMode: 'bilingual' } })), key);
  root = resolve(candidate);
  await page.evaluate(async () => {
    const change = new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    await (await navigator.serviceWorker.ready).update();
    await change;
  });
  await page.waitForFunction(async key =>
    navigator.serviceWorker.controller?.state === 'activated' && (await caches.keys()).includes(key), newCache);
  const after = await page.evaluate(() => caches.keys());
  console.log('Worker handoff', before, after);
  await context.setOffline(true);
  await page.reload();
  const bundle = (await readFile(join(candidate, 'index.html'), 'utf8')).match(/src="(\/assets\/[^"]+\.js)"/)[1];
  assert.equal(await page.locator('script[type="module"]').getAttribute('src'), bundle);
  await page.locator('[data-domain="letterPairs"] button').click();
  const bet = page.locator('.number-pairs-row--top').getByRole('button', { name: 'בֵּית', exact: true });
  await bet.click();
  await page.waitForFunction(() => window.gameClips.some(c => c.src.endsWith('/letter-pairs-names-he-v2.mp3') && c.ended));
  assert.equal(await page.locator('.letter-pairs-name').textContent(), 'בֵּית');
  const clips = await page.evaluate(() => window.gameClips);
  const indexed = await page.evaluate(async () => (await (await fetch('/speech/letter-pairs-names-he-v2.json')).json()).entries['he-IL\0ב']);
  const names = clips.filter(c => c.src === indexed.src);
  assert.equal(names.length, 1);
  assert.equal(names[0].offset, indexed.offset);
  assert.equal(names[0].duration, indexed.duration);
  const prompts = await page.evaluate(async () => (await (await fetch('/speech/manifest.json?rev=letter-pairs-v1')).json()).entries);
  assert(clips.every(c => c.src === indexed.src || Object.entries(prompts).some(([k, v]) =>
    (k.endsWith('\0לחץ על הזוגות') || k.endsWith('\0Press the pairs')) && v.src === c.src && v.offset === c.offset && v.duration === c.duration)),
  'Only the real game prompt and the one recorded name may play');
  const state = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  assert.deepEqual(state.dotStickers, ['house']);
  assert.equal(state.totalStars, 1);
  const receipt = { chrome: browser.version(), before, after, profile: 'desktop, bilingual, upgraded offline', bet: names[0] };
  await writeFile(join(output, 'speech-upgrade.json'), JSON.stringify(receipt, null, 2));
  console.log(JSON.stringify(receipt));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
