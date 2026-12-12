import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

it.each(['navigate', 'same-origin'] as const)('reads only this build during an offline %s request when an older worker has written again', async mode => {
  const origin = 'https://local.example';
  const worker = readFileSync('public/sw.js', 'utf8');
  const current = worker.match(/const CACHE_NAME = '([^']+)'/)![1]!;
  const listeners = new Map<string, (event: { request: Partial<Request>; respondWith(p: Promise<Response>): void }) => void>();
  const serviceWorker = { location: { origin }, addEventListener: listeners.set.bind(listeners) };
  const storage = { match: async (_key: unknown, options?: { cacheName?: string }) =>
    new Response(options?.cacheName === current ? 'current' : 'previous') };
  new Function('self', 'caches', 'fetch', worker)(serviceWorker, storage, () => Promise.reject(new Error('offline')));
  const result = await new Promise<Response>(resolve => listeners.get('fetch')!({
    request: { url: `${origin}/${mode === 'navigate' ? '' : 'speech/short-feedback-v1.json'}`, mode, method: 'GET' },
    respondWith: resolve,
  }));
  expect(await result.text()).toBe('current');
});

it.each(['fresh', 'v32', 'v33', 'v34', 'v35', 'v36', 'v37', 'v38', 'v39', 'v40', 'v41'])('installs a fresh story catalog without stranding old Garden tabs (upgrade=%s)', async (upgrade) => {
  const install = new Map<string, (event: { waitUntil: (p: Promise<void>) => void }) => void>();
  const self = { addEventListener: install.set.bind(install), skipWaiting: vi.fn() };
  const fresh = { version: 2, entries: { question: 'corrected', story: 'new' } };
  const old = Response.json({ version: 2, entries: { question: 'obsolete', retired: 'original' } });
  const stored = new Map<string, string>();
  const origin = 'https://local.example';
  const cache = {
    match: async (key: string) => new Response(stored.get(key)),
    put: async (key: string, value: Response) => { stored.set(key, await value.text()); },
    addAll: async (items: (string | Request)[]) => {
      for (const item of items) {
        if (typeof item === 'string') stored.set(item, 'bundled');
        else {
          expect(item.cache).toBe('reload');
          const path = item.url.slice(origin.length);
          stored.set(path, path.startsWith('/speech/manifest.json') ? JSON.stringify(fresh) : 'bundled');
        }
      }
    },
  };
  const storage = {
    open: async () => cache,
    match: async (key: string, options: CacheQueryOptions & { cacheName: string }) =>
      upgrade !== 'fresh' && options.cacheName.endsWith(upgrade) &&
        (key === '/speech/manifest.json' || (key.endsWith('garden-stories-v1') && upgrade !== 'v32')) ? old.clone() : undefined,
  };
  class LocalRequest extends Request {
    constructor(path: string, init?: RequestInit) { super(new URL(path, origin), init); }
  }
  new Function('self', 'caches', 'fetch', 'Request', readFileSync('public/sw.js', 'utf8'))(
    self, storage, async () => new Response('<script src="/assets/test.js"></script>'), LocalRequest);
  let done: Promise<void> | undefined;
  install.get('install')!({ waitUntil: p => { done = p; } });
  await done;
  expect(JSON.parse(stored.get('/speech/manifest.json?rev=garden-stories-v2')!)).toEqual(fresh);
  expect(JSON.parse(stored.get('/speech/manifest.json?rev=dot-numbers-v2')!)).toEqual(fresh);
  expect(JSON.parse(stored.get('/speech/manifest.json?rev=dot-numbers-v3')!)).toEqual(fresh);
  expect(JSON.parse(stored.get('/speech/manifest.json?rev=letter-pairs-v1')!)).toEqual(fresh);
  for (const pack of ['letter-pairs-names-he-v2', 'short-feedback-v1', 'letter-pairs-names-he-v3', 'short-feedback-v2']) {
    expect(stored.get(`/speech/${pack}.json`)).toBe('bundled');
    expect(stored.get(`/speech/${pack}.mp3`)).toBe('bundled');
  }
  expect(stored.get('/speech/dot-numbers-he-IL-v1.mp3')).toBe('bundled');
  expect(stored.get('/speech/dot-numbers-he-IL-v2.mp3')).toBe('bundled');
  expect(stored.get('/speech/dot-numbers-he-IL-v3.mp3')).toBe('bundled');
  expect(stored.get('/speech/dot-counting-v1.manifest.json')).toBe('bundled');
  expect(stored.get('/speech/dot-counting-v2.manifest.json')).toBe('bundled');
  expect(stored.get('/speech/dot-counting-he-IL-v1.wav')).toBe('bundled');
  expect(JSON.parse(stored.get('/speech/manifest.json?rev=garden-stories-v1')!).entries)
    .toEqual(upgrade !== 'fresh' && upgrade !== 'v32' ? { retired: 'original', ...fresh.entries } : fresh.entries);
  expect(JSON.parse(stored.get('/speech/manifest.json')!).entries)
    .toEqual(upgrade !== 'fresh' ? { retired: 'original', ...fresh.entries } : fresh.entries);
  expect(stored.get('/assets/garden/story-art.svg')).toBe('bundled');
  for (const file of ['garden-question-he-IL', 'garden-stories-he-IL', 'garden-stories-en-US', 'garden-stories-en-GB']) {
    expect(stored.get(`/speech/${file}-v1.mp3`)).toBe('bundled');
    if (file.startsWith('garden-stories')) expect(stored.get(`/speech/${file}-v2.mp3`)).toBe('bundled');
  }
  expect(self.skipWaiting).toHaveBeenCalledOnce();
});
