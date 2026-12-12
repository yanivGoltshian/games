import type { ToddlerSettings } from '../domain/types';
import { readAppLifecycleState, subscribeAppLifecycle } from '../platform/useAppLifecycle';
import { getSharedAudioContext } from './sound';
import { speechService } from './speech';

type Settings = Pick<ToddlerSettings, 'quietMode' | 'soundLevel'>;
type Colour = 'sine' | 'wood' | 'reed' | 'bill' | 'air';
type Layer = ReturnType<typeof layer>;

function layer(at: number, length: number, from: number, to: number, peak: number, colour: Colour = 'sine', flutter = 0) {
  return { at, length, from, to, peak, colour, flutter };
}

// For air layers the pitch contour sweeps a noise filter rather than an oscillator.
const objects = {
  fish: [
    layer(0, .09, 360, 750, .069), layer(.17, .08, 460, 960, .061), layer(.33, .13, 530, 1140, .057),
  ],
  sailboat: [
    layer(0, .79, 530, 1350, .079, 'air'), layer(.19, .23, 410, 180, .1, 'air'),
    layer(.49, .29, 470, 160, .095, 'air'), layer(.51, .12, 285, 198, .024),
  ],
  duck: [
    layer(0, .16, 310, 165, .16, 'bill', 31), layer(.01, .11, 1550, 650, .05, 'air'),
    layer(.24, .22, 288, 145, .15, 'bill', 28), layer(.25, .15, 1220, 530, .05, 'air'),
  ],
  teddy: [
    layer(0, .33, 166, 101, .082, 'reed', 23), layer(0, .29, 680, 330, .045, 'air'),
    layer(.41, .24, 144, 95, .072, 'reed', 21),
  ],
  airplane: [
    layer(0, .58, 135, 250, .067, 'wood', 31), layer(.52, .47, 250, 116, .053, 'wood', 24),
    layer(.06, .92, 1750, 480, .055, 'air'),
  ],
  butterfly: [0, .16, .37].flatMap((at, i) => [
    layer(at, .11, 1420, 2100, .081, 'air', 27),
    layer(at + .035, .09, 700 + 65 * i, 780 + 65 * i, .025),
  ]),
  car: [
    layer(0, .53, 100, 177, .031, 'wood'), ...[.055, .27].flatMap(at => [
      layer(at, .135, 388, 383, .053, 'reed'), layer(at, .135, 486, 478, .032, 'wood'),
    ]),
  ],
  tractor: [0, .18, .34, .49, .63, .76].flatMap(at => [
    layer(at, .112, 149, 78, .087, 'wood'), layer(at + .025, .04, 850, 300, .062, 'air'),
  ]),
  lion: [
    layer(0, .23, 90, 156, .062, 'reed', 25), layer(.16, .68, 156, 63, .087, 'reed', 22),
    layer(.05, .72, 1540, 360, .081, 'air', 21), layer(.70, .29, 840, 240, .045, 'air'),
  ],
  elephant: [
    layer(0, .24, 226, 510, .069, 'reed'), layer(.215, .44, 510, 305, .074, 'reed', 8),
    layer(.05, .50, 1650, 740, .043, 'air'),
  ],
  train: [
    ...[0, .22].flatMap((at, i) => [
      layer(at, i ? .38 : .17, 605, 680, .07), layer(at + .012, i ? .36 : .15, 778, 840, .053),
      layer(at, i ? .38 : .17, 2300, 1400, .045, 'air'),
    ]),
    ...[.55, .68, .80, .91].flatMap(at => [
      layer(at, .10, 178, 92, .10, 'wood'), layer(at, .09, 2100, 420, .09, 'air'),
    ]),
  ],
  spaceship: [
    layer(0, .91, 220, 2800, .104, 'air'), layer(.02, .87, 100, 640, .055, 'wood'),
  ],
  dinosaur: [
    layer(0, .14, 147, 63, .091, 'wood'), layer(.22, .15, 147, 65, .088, 'wood'),
    layer(.41, .53, 198, 83, .079, 'reed', 16), layer(.42, .46, 1300, 320, .061, 'air'),
  ],
  weather: [
    layer(0, .99, 2450, 1800, .043, 'air'),
    ...[.055, .16, .21, .35, .43, .56, .615, .78, .87].map((at, i) =>
      layer(at, .038 + (i % 3) * .007, 2300 + (i % 4) * 240, 1150, .049, 'air')),
  ],
} satisfies Record<string, Layer[]>;

const nouns = { house: true, snail: true, turtle: true, balloon: true } as const;
export type DotSoundObject = keyof typeof objects | keyof typeof nouns;

const cues = {
  ...objects,
  success: [layer(0, .14, 523, 523, .048, 'wood'), layer(.115, .23, 659, 659, .053)],
  music: [
    layer(0, 1.15, 196, 196, .009), layer(.14, .91, 392, 392, .013, 'wood'),
    layer(1.63, .91, 494, 494, .014), layer(3.21, 1.22, 220, 220, .009),
    layer(3.39, .92, 440, 440, .013, 'wood'), layer(5.15, 1.32, 330, 330, .014),
  ],
};

type Cue = keyof typeof cues;
type Channel = 'music' | 'object' | 'success';
const SAMPLE_RATE = 22050;
const TAU = 2 * Math.PI;

function renderCue(context: AudioContext, cue: Cue): AudioBuffer {
  const layers = cues[cue];
  const seconds = cue === 'music' ? 8 : Math.max(...layers.map(l => l.at + l.length));
  const buffer = context.createBuffer(1, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const samples = buffer.getChannelData(0);
  let seed = 7501;
  for (const { at, length, from, to, peak, colour, flutter } of layers) {
    const offset = Math.round(at * SAMPLE_RATE);
    const count = Math.min(samples.length - offset, Math.round(length * SAMPLE_RATE));
    let phase = 0;
    let filtered = 0;
    for (let i = 0; i < count; i++) {
      const progress = i / (count - 1);
      const hz = from + (to - from) * progress;
      let sample: number;
      if (colour === 'air') {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const white = seed / 0x80000000 - 1;
        filtered += (1 - Math.exp(-TAU * hz / SAMPLE_RATE)) * (white - filtered);
        sample = filtered;
      } else {
        phase += TAU * hz / SAMPLE_RATE;
        sample = Math.sin(phase);
        if (colour === 'wood') sample = .78 * sample + .22 * Math.sin(phase * 2);
        if (colour === 'reed') sample = .56 * sample + .28 * Math.sin(phase * 2) + .16 * Math.sin(phase * 3);
        // A duck's call is voiced and nasal, rather than a pair of pure glides.
        if (colour === 'bill') sample = .42 * sample + .18 * Math.sin(2 * phase)
          + .28 * Math.sin(4 * phase) + .17 * Math.sin(5 * phase) + .10 * Math.sin(8 * phase);
      }
      const envelope = Math.sin(Math.PI * progress) ** 2;
      const pulse = flutter ? .72 + .28 * Math.cos(TAU * flutter * i / SAMPLE_RATE) : 1;
      samples[offset + i] = samples[offset + i]! + sample * peak * envelope * pulse * (cue === 'music' ? 1 : 2.8);
    }
  }
  return buffer;
}

/** Mount one per dot game. Uses the app's audio unlock; never resumes or closes the shared context. */
export class ConnectDotsAudio {
  private context: AudioContext | null = null;
  private mix: GainNode | null = null;
  private readonly buffers = new Map<Cue | DotSoundObject, AudioBuffer>();
  private readonly tracks = new Map<Channel, AudioBufferSourceNode>();
  private musicWanted = false;
  private speaking = false;
  private activeNarrations = 0;
  private foreground = readAppLifecycleState() === 'foreground';
  private disposed = false;
  private readonly unsubscribeSpeech: () => void;
  private readonly unsubscribeLifecycle: () => void;

  constructor(private settings: Settings) {
    this.unsubscribeSpeech = speechService.subscribe(({ speaking }) => {
      if (this.speaking === speaking) return;
      this.speaking = speaking;
      this.updateGain();
    });
    this.unsubscribeLifecycle = subscribeAppLifecycle(state => {
      this.foreground = state === 'foreground';
      if (!this.foreground) this.stop();
    });
  }

  private get volume(): number {
    const { quietMode, soundLevel } = this.settings;
    return quietMode || !Number.isFinite(soundLevel) ? 0 : Math.max(0, Math.min(1, soundLevel));
  }

  private get ducked(): boolean {
    return this.speaking || this.activeNarrations > 0;
  }

  private get targetGain(): number {
    return this.volume * (this.ducked ? .12 : 1);
  }

  private updateGain(): void {
    if (!this.mix || !this.context) return;
    this.mix.gain.setTargetAtTime(this.targetGain, this.context.currentTime, this.ducked ? .008 : .04);
  }

  private readonly onContextState = () => {
    if (this.context?.state === 'running') this.ensureMusic();
    else this.clearTracks();
  };

  async prepareObject(object: DotSoundObject): Promise<void> {
    if (!(object in nouns) || this.buffers.has(object) || this.disposed || !this.volume) return;
    const context = getSharedAudioContext();
    if (!context) return;
    const response = await fetch(`/speech/drawing-${object}.mp3`, { signal: AbortSignal.timeout(3500) });
    if (!response.ok) throw new Error(`Drawing word ${object}: HTTP ${response.status}`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (!this.disposed) this.buffers.set(object, buffer);
  }

  private play(channel: Channel, cue: Cue | DotSoundObject): number {
    if (this.disposed || !this.foreground || !this.volume) return 0;
    const context = this.context ?? getSharedAudioContext();
    if (!context) return 0;
    if (!this.context) {
      this.context = context;
      context.addEventListener('statechange', this.onContextState);
    }
    if (context.state !== 'running') return 0;
    if (!this.mix) {
      this.mix = context.createGain();
      this.mix.gain.value = this.targetGain;
      this.mix.connect(context.destination);
    }
    const buffer = this.buffers.get(cue) ?? (Object.hasOwn(cues, cue) ? renderCue(context, cue as Cue) : null);
    if (!buffer) return 0;
    this.buffers.set(cue, buffer);
    this.stopTrack(channel);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = channel === 'music';
    source.connect(this.mix);
    source.onended = () => {
      if (this.tracks.get(channel) === source) this.tracks.delete(channel);
      source.disconnect();
    };
    this.tracks.set(channel, source);
    source.start(context.currentTime);
    return buffer.duration;
  }

  private stopTrack(channel: Channel): void {
    const source = this.tracks.get(channel);
    if (!source) return;
    this.tracks.delete(channel);
    source.onended = null;
    source.stop();
    source.disconnect();
  }

  private clearTracks(): void {
    for (const channel of this.tracks.keys()) this.stopTrack(channel);
  }

  private ensureMusic(): void {
    if (this.musicWanted && !this.tracks.has('music')) this.play('music', 'music');
  }

  setSettings(settings: Settings): void {
    this.settings = settings;
    this.updateGain();
    if (!this.volume) this.clearTracks();
    else this.ensureMusic();
  }

  startMusic(): void {
    if (this.disposed || !this.foreground) return;
    this.musicWanted = true;
    this.ensureMusic();
  }

  stopMusic(): void {
    this.musicWanted = false;
    this.stopTrack('music');
  }

  playObject(object: DotSoundObject): number { return this.play('object', object); }
  playSuccess(): number { return this.play('success', 'success'); }

  // Direct offline sprite playback doesn't publish SpeechService status.
  async withNarration<T>(play: () => Promise<T>): Promise<T> {
    this.activeNarrations++;
    this.updateGain();
    try {
      return await play();
    } finally {
      this.activeNarrations--;
      this.updateGain();
    }
  }

  stop(): void {
    this.musicWanted = false;
    this.clearTracks();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.unsubscribeSpeech();
    this.unsubscribeLifecycle();
    this.context?.removeEventListener('statechange', this.onContextState);
    this.mix?.disconnect();
    this.mix = this.context = null;
    this.buffers.clear();
  }
}
