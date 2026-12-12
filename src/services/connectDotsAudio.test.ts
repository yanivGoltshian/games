// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectDotsAudio, type DotSoundObject } from './connectDotsAudio';
import { soundService } from './sound';
import { speechService, type SpeechStatus } from './speech';

class Buffer {
  readonly pcm: Float32Array;
  constructor(length: number, readonly sampleRate: number) { this.pcm = new Float32Array(length); }
  getChannelData() { return this.pcm; }
  get duration() { return this.pcm.length / this.sampleRate; }
}

class Source {
  buffer!: Buffer;
  loop = false;
  onended: (() => void) | null = null;
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class Context extends EventTarget {
  state: AudioContextState = 'running';
  currentTime = 2;
  destination = {};
  mix = { gain: { value: 0, setTargetAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
  sources: Source[] = [];
  createGain = () => this.mix;
  createBuffer = (_channels: number, length: number, sampleRate: number) => new Buffer(length, sampleRate);
  createBufferSource = () => {
    const source = new Source();
    this.sources.push(source);
    return source;
  };
  transition(state: AudioContextState) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

const audible = { quietMode: false, soundLevel: .7 };
const objects: DotSoundObject[] = [
  'fish', 'sailboat', 'teddy', 'airplane', 'butterfly', 'car', 'tractor', 'lion', 'elephant', 'train', 'spaceship', 'dinosaur', 'duck', 'weather',
];

function peak(samples: Float32Array) {
  return samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
}

function crossings(buffer: Buffer, from: number, to: number) {
  const window = buffer.pcm.subarray(Math.round(from * buffer.sampleRate), Math.round(to * buffer.sampleRate));
  return window.reduce((n, value, i) => n + Number(i > 0 && value > 0 && window[i - 1]! <= 0), 0);
}

describe('connect-the-dots audio', () => {
  let context: Context;
  let audio: ConnectDotsAudio;
  let notifySpeech: (status: SpeechStatus) => void;
  let unsubscribe: ReturnType<typeof vi.fn>;
  const speaking = (active: boolean) => notifySpeech({ ...speechService.getStatus(), speaking: active });
  const latest = () => context.sources.at(-1)!;

  beforeEach(() => {
    context = new Context();
    vi.spyOn(soundService, 'getContext').mockReturnValue(context as unknown as AudioContext);
    unsubscribe = vi.fn();
    vi.spyOn(speechService, 'subscribe').mockImplementation(listener => {
      notifySpeech = listener;
      listener(speechService.getStatus());
      return unsubscribe;
    });
    audio = new ConnectDotsAudio(audible);
  });

  afterEach(() => { audio.dispose(); vi.restoreAllMocks(); });

  it('renders distinct short, bounded object sounds with silence at both edges', () => {
    const signatures = new Set<string>();
    for (const object of objects) {
      audio.playObject(object);
      const { buffer, loop, start } = latest();
      expect(loop).toBe(false);
      expect(start).toHaveBeenCalledOnce();
      expect(buffer.pcm.length / buffer.sampleRate).toBeLessThan(1.1);
      expect(peak(buffer.pcm)).toBeGreaterThan(.045);
      expect(peak(buffer.pcm)).toBeLessThan(.44);
      expect(Math.abs(buffer.pcm[0]!)).toBeLessThan(.0001);
      expect(Math.abs(buffer.pcm.at(-1)!)).toBeLessThan(.0001);
      // Audible rhythm and pitch/noise contour, independent of absolute level.
      const signature = Array.from({ length: 10 }, (_, i) => crossings(buffer, i / 10, (i + 1) / 10));
      signatures.add(signature.join(','));
    }
    expect(signatures.size).toBe(objects.length);
  });

  it('gives bubbles separated upward glides, the engine a pulsed idle, and the rocket a rising continuous burn', () => {
    audio.playObject('fish');
    const bubbles = latest().buffer;
    expect(crossings(bubbles, .050, .080)).toBeGreaterThan(crossings(bubbles, .005, .035));
    expect(crossings(bubbles, .10, .16)).toBe(0);
    expect(crossings(bubbles, .36, .44)).toBeGreaterThan(30);
    audio.playObject('tractor');
    const engine = latest().buffer;
    expect(crossings(engine, .13, .17)).toBe(0);
    expect(crossings(engine, .18, .25)).toBeGreaterThan(4);
    audio.playObject('spaceship');
    const launch = latest().buffer;
    expect(crossings(launch, .13, .17)).toBeGreaterThan(0);
    expect(crossings(launch, .66, .76)).toBeGreaterThan(crossings(launch, .09, .19));
  });

  it('gives the duck two separate, gently falling quacks', () => {
    audio.playObject('duck');
    const quack = latest().buffer;
    expect(crossings(quack, .015, .065)).toBeGreaterThan(crossings(quack, .1, .15));
    expect(crossings(quack, .17, .23)).toBe(0);
    expect(crossings(quack, .25, .32)).toBeGreaterThan(10);
  });

  it('renders the weather reveal as soft continuous rainfall without a sudden loud impact', () => {
    audio.playObject('weather');
    const rain = latest().buffer;
    expect(peak(rain.pcm)).toBeLessThan(.17);
    for (const t of [.1, .3, .5, .7]) {
      expect(crossings(rain, t, t + .1)).toBeGreaterThan(100);
    }
    expect(peak(rain.pcm.subarray(0, Math.round(.02 * rain.sampleRate)))).toBeLessThan(.001);
  });

  it('keeps the seamless music bed quieter than the short success chime and never stacks repeated music starts', () => {
    audio.startMusic();
    audio.startMusic();
    const music = latest();
    audio.playSuccess();
    const success = latest();
    expect(context.sources).toHaveLength(2);
    expect(music.loop).toBe(true);
    expect(success.loop).toBe(false);
    expect(success.buffer.pcm.length / success.buffer.sampleRate).toBeLessThan(.4);
    expect(peak(music.buffer.pcm)).toBeGreaterThan(.005);
    expect(peak(music.buffer.pcm)).toBeLessThan(peak(success.buffer.pcm) / 2);
    expect(music.buffer.pcm[0]).toBe(0);
    expect(music.buffer.pcm.at(-1)).toBe(0);
    expect(music.stop).not.toHaveBeenCalled();
  });

  it('ducks current and new voices on speech status changes, restoring the latest caregiver level', () => {
    speaking(true);
    audio.startMusic();
    audio.playObject('train');
    for (const source of context.sources) expect(source.connect).toHaveBeenCalledWith(context.mix);
    expect(context.mix.connect).toHaveBeenCalledWith(context.destination);
    expect(context.mix.gain.value).toBeGreaterThan(0);
    expect(context.mix.gain.value).toBeLessThan(audible.soundLevel / 5);
    const gainUpdates = context.mix.gain.setTargetAtTime;
    audio.setSettings({ ...audible, soundLevel: .25 });
    const duckedVolume = gainUpdates.mock.lastCall![0];
    expect(duckedVolume).toBeGreaterThan(0);
    expect(duckedVolume).toBeLessThan(.05);
    speaking(false);
    expect(gainUpdates.mock.lastCall![0]).toBe(.25);
    speaking(true);
    expect(gainUpdates.mock.lastCall![0]).toBe(duckedVolume);
    expect(context.sources).toHaveLength(2);
  });

  it('does not open the shared context from a muted profile or enable music the user switched off', () => {
    audio.dispose();
    audio = new ConnectDotsAudio({ quietMode: true, soundLevel: 1 });
    audio.startMusic();
    audio.playObject('sailboat');
    audio.playSuccess();
    expect(soundService.getContext).not.toHaveBeenCalled();
    audio.stopMusic();
    audio.setSettings(audible);
    expect(soundService.getContext).not.toHaveBeenCalled();
    audio.playObject('fish');
    expect(context.sources.map(s => s.loop)).toEqual([false]);
  });

  it('keeps music and effects ducked until direct offline narration finishes, even when a clip fails', async () => {
    audio.startMusic();
    const gainUpdates = context.mix.gain.setTargetAtTime;
    let finish!: () => void;
    const first = audio.withNarration(() => new Promise<void>(resolve => { finish = resolve; }));
    audio.playObject('fish');
    expect(latest().connect).toHaveBeenCalledWith(context.mix);
    const during = gainUpdates.mock.lastCall![0];
    expect(during).toBeLessThan(audible.soundLevel / 5);
    const error = new Error('clip unavailable');
    await expect(audio.withNarration(() => Promise.reject(error))).rejects.toBe(error);
    expect(gainUpdates.mock.lastCall![0]).toBe(during);
    finish();
    await first;
    expect(gainUpdates.mock.lastCall![0]).toBe(audible.soundLevel);
  });

  it.each([{ quietMode: true, soundLevel: .7 }, { quietMode: false, soundLevel: 0 }])(
    'silences both active channels with %o and restores opted-in music but never a stale effect',
    settings => {
      audio.startMusic();
      audio.playObject('teddy');
      audio.playSuccess();
      audio.setSettings(settings);
      for (const source of context.sources) {
        expect(source.stop).toHaveBeenCalledOnce();
        expect(source.disconnect).toHaveBeenCalledOnce();
      }
      audio.playSuccess();
      audio.playObject('house');
      expect(context.sources).toHaveLength(3);
      audio.setSettings(audible);
      expect(context.sources).toHaveLength(4);
      expect(latest().loop).toBe(true);
      audio.stopMusic();
      audio.setSettings(audible);
      audio.playObject('car');
      expect(latest().loop).toBe(false);
      expect(context.sources).toHaveLength(5);
    },
  );

  it('replaces rapid object effects, reuses their rendered buffers and lets success finish independently', () => {
    audio.playObject('car');
    const first = latest();
    audio.playSuccess();
    const chime = latest();
    audio.playObject('car');
    const replacement = latest();
    expect(first.stop).toHaveBeenCalledOnce();
    expect(replacement.buffer).toBe(first.buffer);
    expect(chime.stop).not.toHaveBeenCalled();
    chime.onended!();
    expect(chime.disconnect).toHaveBeenCalledOnce();
    audio.stop();
    expect(chime.stop).not.toHaveBeenCalled();
    expect(replacement.stop).toHaveBeenCalledOnce();
  });

  it('prepares the small offline noun without playing it, then starts it on the departure clock', async () => {
    const word = new Buffer(17750, 22050);
    Object.assign(context, { decodeAudioData: vi.fn().mockResolvedValue(word) });
    const get = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new ArrayBuffer(16)));
    await audio.prepareObject('house');
    expect(get).toHaveBeenCalledWith('/speech/drawing-house.mp3', expect.anything());
    expect(context.sources).toHaveLength(0);
    expect(audio.playObject('house')).toBe(word.duration);
    expect(latest().buffer).toBe(word);
    expect(latest().start).toHaveBeenCalledWith(context.currentTime);
    audio.stop();
    expect(latest().onended).toBeNull();
    expect(latest().stop).toHaveBeenCalledOnce();
  });

  it('does not queue locked effects and cannot revive stopped music after an unlock or a page hide', () => {
    context.transition('suspended');
    audio.startMusic();
    audio.playObject('dinosaur');
    expect(context.sources).toHaveLength(0);
    context.transition('running');
    expect(context.sources.map(s => s.loop)).toEqual([true]);
    audio.playObject('teddy');
    context.transition('suspended');
    expect(context.sources.every(s => s.stop.mock.calls.length === 1)).toBe(true);
    audio.stop();
    context.transition('running');
    expect(context.sources).toHaveLength(2);
    audio.startMusic();
    window.dispatchEvent(new Event('pagehide'));
    expect(latest().stop).toHaveBeenCalledOnce();
    audio.playObject('elephant');
    window.dispatchEvent(new Event('pageshow'));
    expect(context.sources).toHaveLength(3);
  });

  it('disposes all playback and subscriptions without suspending the shared context or leaving an unlock callback', () => {
    audio.startMusic();
    audio.playObject('airplane');
    audio.playSuccess();
    audio.dispose();
    audio.dispose();
    expect(context.sources.every(s => s.stop.mock.calls.length === 1 && s.disconnect.mock.calls.length === 1)).toBe(true);
    expect(context.mix.disconnect).toHaveBeenCalledOnce();
    expect(unsubscribe).toHaveBeenCalledOnce();
    audio.setSettings(audible);
    context.transition('running');
    audio.startMusic();
    audio.playSuccess();
    expect(context.sources).toHaveLength(3);
    expect(context.state).toBe('running');
  });
});
