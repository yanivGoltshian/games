import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DOT_ENCOURAGEMENT, DOT_NUMBER_SPEECH } from '../src/content/dotSpeech.js';
import type { RecordedSpeechManifest } from '../src/services/recordedSpeech.js';

const sampleRate = 24_000;
const legacy = '/speech/he-IL.mp3';
const compact = '/speech/dot-counting-he-IL-v1.wav';
const index = 'public/speech/dot-counting-v2.manifest.json';
const grouped = /^\/speech\/dot-numbers-he-IL-v[1-9]\d*\.mp3$/;
const write = process.argv.includes('--write');

function decode(path: string): Buffer {
  // Use the portable fixed-point MP3 decoder for reproducible PCM on ARM and x86.
  const decoder = path.endsWith('.mp3') ? ['-cpuflags', '0', '-c:a', 'mp3'] : [];
  return execFileSync('ffmpeg', ['-v', 'error', ...decoder, '-i', `public${path}`,
    '-ar', String(sampleRate), '-ac', '1', '-f', 's16le', '-c:a', 'pcm_s16le', '-'],
  { maxBuffer: 128 * 1024 * 1024 });
}

const original: RecordedSpeechManifest = JSON.parse(readFileSync('public/speech/manifest.json', 'utf8'));
const manifest: RecordedSpeechManifest = { version: original.version, entries: {} };
const source = decode(legacy);
const parts: Buffer[] = [];
let frames = 0;
const lines = [...DOT_NUMBER_SPEECH, ...Object.values(DOT_ENCOURAGEMENT)];
for (const [i, { he }] of lines.entries()) {
  const key = `he-IL\u0000${he}`;
  const clip = original.entries[key];
  if (!clip || manifest.entries[key]) throw new Error(`Missing or duplicate dot clip: ${he}`);
  if (i >= 10) {
    if (!grouped.test(clip.src)) throw new Error(`Unexpected dot sprite for ${he}: ${clip.src}`);
    manifest.entries[key] = clip;
    continue;
  }
  if (clip.src !== legacy) throw new Error(`Expected ${he} in ${legacy}, found ${clip.src}`);
  const start = Math.round(clip.offset * sampleRate);
  const end = Math.round((clip.offset + clip.duration) * sampleRate);
  if (start < 0 || end <= start || end * 2 > source.length) throw new Error(`Invalid source range for ${he}`);
  parts.push(source.subarray(start * 2, end * 2));
  manifest.entries[key] = { src: compact, offset: frames / sampleRate, duration: (end - start) / sampleRate };
  frames += end - start;
}

const pcm = Buffer.concat(parts);
if (frames > 12 * sampleRate) throw new Error('First-dot decode exceeds its 12-second mono budget.');
const wavPath = `public${compact}`;
if (write && !existsSync(wavPath)) {
  execFileSync('ffmpeg', ['-v', 'error', '-n', '-f', 's16le', '-ar', String(sampleRate), '-ac', '1',
    '-i', 'pipe:0', '-c:a', 'pcm_s16le', '-fflags', '+bitexact', wavPath], { input: pcm });
}
const stream = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0',
  '-show_entries', 'stream=codec_name,sample_rate,channels', '-of', 'csv=p=0', wavPath], { encoding: 'utf8' }).trim();
if (stream !== 'pcm_s16le,24000,1' || !pcm.equals(decode(compact))) {
  throw new Error('Compact WAV must contain the exact ten original 24 kHz mono PCM excerpts in order.');
}
// Skip only the quiet outer padding, leaving breath/consonant margins on
// either side. The shipped recordings, internal pauses and speed never change.
for (const src of new Set(Object.values(manifest.entries).map(clip => clip.src))) {
  const samples = src === compact ? pcm : decode(src);
  if (samples.length > 60 * sampleRate * 2) throw new Error(`Oversized dot sprite: ${src}`);
  for (const clip of Object.values(manifest.entries).filter(c => c.src === src)) {
    const first = Math.round(clip.offset * sampleRate);
    const end = Math.min(samples.length / 2, Math.round((clip.offset + clip.duration) * sampleRate));
    let a = first, b = end;
    while (a < b && Math.abs(samples.readInt16LE(2 * a)) < 24) a++;
    while (b > a && Math.abs(samples.readInt16LE(2 * (b - 1))) < 24) b--;
    if (b === a) throw new Error(`Silent dot clip: ${src} at ${clip.offset}`);
    a = Math.max(first, a - .035 * sampleRate);
    b = Math.min(end, b + .050 * sampleRate);
    clip.offset = a / sampleRate;
    clip.duration = (b - a) / sampleRate;
  }
}
const json = `${JSON.stringify(manifest, null, 2)}\n`;
if (write && !existsSync(index)) writeFileSync(index, json, { flag: 'wx' });
if (readFileSync(index, 'utf8') !== json) throw new Error('Dot speech index differs; publish a new version.');
console.log(`Verified ${lines.length} dot speech keys; first ten match ${frames} original PCM frames `
  + `(${(frames / sampleRate).toFixed(6)}s); all dot buffers fit the 60-second mono budget.`);
