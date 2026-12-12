import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Test-only, parallel tap of the actual game output. Never replace playback,
// inject audio, capture a microphone or record another tab.
export function installMixTap() {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (destination, ...args) {
    if (destination === this.context.destination) {
      window.dotMix ??= this.context.createGain();
      connect.call(this, window.dotMix);
    }
    return connect.call(this, destination, ...args);
  };
  window.startWinCapture = async () => {
    const ctx = window.dotMix.context;
    const module = URL.createObjectURL(new Blob([`
      registerProcessor('win-capture', class extends AudioWorkletProcessor {
        process([input]) {
          if (input[0]) this.port.postMessage([currentFrame, input[0]]);
          return true;
        }
      });
    `], { type: 'text/javascript' }));
    try { await ctx.audioWorklet.addModule(module); } finally { URL.revokeObjectURL(module); }
    const tap = new AudioWorkletNode(ctx, 'win-capture');
    const samples = [];
    tap.port.onmessage = ({ data }) => samples.push(data);
    window.dotMix.connect(tap);
    connect.call(tap, ctx.destination); // Silent output keeps the tap rendering.
    const epoch = Date.now() / 1000 - ctx.currentTime;
    const motion = [];
    let raf;
    const measure = () => {
      const art = document.querySelector('.living-dots__departure');
      if (art) {
        const style = getComputedStyle(art);
        const matrix = new DOMMatrixReadOnly(style.transform);
        if (style.opacity > .1 && matrix.e > 0) motion.push({ time: ctx.currentTime, x: matrix.e });
      }
      raf = requestAnimationFrame(measure);
    };
    measure();
    window.stopWinCapture = () => {
      cancelAnimationFrame(raf);
      window.dotMix.disconnect(tap);
      tap.disconnect();
      tap.port.close();
      const first = samples[0][0];
      const last = samples.at(-1);
      const pcm = new Int16Array(last[0] - first + last[1].length);
      for (const [frame, data] of samples) {
        for (let i = 0; i < data.length; i++) pcm[frame - first + i] = Math.round(Math.max(-1, Math.min(1, data[i])) * 32767);
      }
      const bytes = new Uint8Array(pcm.buffer);
      let raw = '';
      for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return { data: btoa(raw), rate: ctx.sampleRate, start: first / ctx.sampleRate, epoch, motion };
    };
  };
}

export async function recordPageMix(page, output, filename) {
  const frames = [];
  let running = true;
  await page.evaluate(() => window.startWinCapture());
  // Capture the emulated page viewport, not Chrome's outer desktop surface
  // (which crops tall mobile pages in a headless CDP screencast).
  const capture = async () => {
    const deadline = Date.now() + 10000;
    while (running && Date.now() < deadline) {
      const before = Date.now();
      const data = await page.screenshot({ type: 'jpeg', quality: 85, timeout: 2000 });
      frames.push({ time: (before + Date.now()) / 2000, data });
      await new Promise(resolve => setTimeout(resolve, 35));
    }
  };
  const captured = capture().then(() => null, error => error);
  return async () => {
    const audio = await page.evaluate(() => window.stopWinCapture());
    running = false;
    const error = await captured;
    if (error) throw error;
    assert(frames.length > 3, 'Expected live frames from the drawing and reveal');
    const pcm = Buffer.from(audio.data, 'base64');
    const duration = pcm.length / (2 * audio.rate);
    const energyIn = cue => {
      let energy = 0;
      const offset = Math.round((cue.start - audio.start) * audio.rate);
      const n = Math.round(cue.duration * audio.rate);
      assert(offset >= 0 && (offset + n) * 2 <= pcm.length, 'Whole cue must be inside the actual output recording');
      for (let i = 0; i < n; i++) energy += (pcm.readInt16LE(2 * (offset + i)) / 32768) ** 2;
      return Math.sqrt(energy / n);
    };
    const tmp = await mkdtemp(join(output, 'frames-'));
    try {
      const lines = [];
      const zero = audio.epoch + audio.start;
      for (let i = 0; i < frames.length; i++) {
        const from = i === 0 ? 0 : Math.max(0, frames[i].time - zero);
        const to = Math.min(duration, frames[i + 1] ? frames[i + 1].time - zero : duration);
        if (to <= from) continue;
        await writeFile(join(tmp, `${i}.jpg`), frames[i].data);
        lines.push(`file '${i}.jpg'`, `duration ${to - from}`);
      }
      lines.push(lines.at(-2));
      await writeFile(join(tmp, 'frames.txt'), lines.join('\n'));
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', join(tmp, 'frames.txt'),
        '-f', 's16le', '-ar', String(audio.rate), '-ac', '1', '-i', 'pipe:0', '-t', String(duration),
        '-vf', 'fps=25,pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-movflags', '+faststart', join(output, filename)], { input: pcm });
    } finally { await rm(tmp, { recursive: true }); }
    return { duration, frames: frames.length, motion: audio.motion, energyIn };
  };
}

export async function recordWin(page, output, id) {
  const cueIndex = await page.evaluate(() => window.dotCues.length);
  const finish = await recordPageMix(page, output, `${id}-win.mp4`);
  return async () => {
    const { duration, frames, motion, energyIn } = await finish();
    const cues = await page.evaluate(i => window.dotCues.slice(i), cueIndex);
    assert.equal(cues.length, 2, 'Exactly one chime and one subject must reach the output.');
    const [chime, subject] = cues;
    assert(subject.start >= chime.start + chime.duration - .001, 'Victory sounds must not mask each other');
    const rms = cues.map(energyIn);
    assert(rms.every(r => r > .015), `In-game chime and subject must be audible: ${rms}`);
    assert(motion.length > 3 && motion.at(-1).x > motion[0].x + 5, 'The illustration must visibly travel.');
    const start = Math.max(subject.start, motion[0].time);
    const overlap = Math.min(subject.start + subject.duration, motion.at(-1).time) - start;
    assert(overlap > .22, `Expected perceptible overlap with actual motion, measured ${overlap}s`);
    const overlapRms = energyIn({ start, duration: overlap });
    assert(overlapRms > .015, `Expected audible subject during the visible slide, RMS ${overlapRms}`);
    return { id, duration, frames, cues, mixRms: rms, visibleOverlapSeconds: overlap, overlapRms };
  };
}
