// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOT_ENCOURAGEMENT, getDotNumberSpeech } from '../content/dotSpeech';
import { createInitialSettings } from '../domain/progression';
import { ConnectDotsAudio } from '../services/connectDotsAudio';
import { dotRecordedSpeechPlayer } from '../services/dotRecordedSpeech';
import { ConnectDotsGame } from './ConnectDotsGame';

// Collinear geometry makes ONE native move cross four targets; the real
// catalog is exercised by dotBoardLayout and the Chrome touch journey.
vi.mock('../content/dotDrawings', () => ({
  DOT_DRAWINGS: ['fish', 'sailboat'].map((id, stage) => ({
    id, nameHe: id === 'fish' ? 'דג' : 'סירה', soundId: id, starts: stage ? [0, 2] : [0], closed: false,
    points: Array.from({ length: 5 + 2 * stage }, (_, i) => ({ x: 8 + i * (stage ? 14 : 21), y: 50 })),
  })),
}));
vi.mock('../art/DotDrawingArt', () => ({ DotDrawingArt: () => <g /> }));

describe('drawing round audio and navigation', () => {
  let host: HTMLDivElement, root: Root;
  const complete = vi.fn();
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.useFakeTimers();
    complete.mockClear();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    vi.spyOn(ConnectDotsAudio.prototype, 'startMusic').mockImplementation(() => {});
    vi.spyOn(ConnectDotsAudio.prototype, 'playObject').mockImplementation(() => {});
    vi.spyOn(ConnectDotsAudio.prototype, 'playSuccess').mockImplementation(() => {});
  });
  afterEach(async () => {
    await act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals();
  });
  const render = (stickers: string[] = []) => act(() => root.render(<ConnectDotsGame settings={{ ...createInitialSettings(true), quietMode: false, soundLevel: 0.6 }}
    stickers={stickers} onComplete={complete} onBack={() => {}} />));
  const swipe = async () => {
    const board = host.querySelector<SVGSVGElement>('.living-dots__board')!;
    board.setPointerCapture = vi.fn();
    await act(async () => {
      for (const [type, n] of [['pointerdown', 1], ['pointermove', 5]] as const) {
        const circle = board.querySelector(`[data-number="${n}"] circle`)!;
        const event = new MouseEvent(type, { bubbles: true, clientX: Number(circle.getAttribute('cx')), clientY: Number(circle.getAttribute('cy')) });
        Object.defineProperties(event, { pointerId: { value: 7 }, isPrimary: { value: true } });
        board.dispatchEvent(event);
      }
    });
  };
  it('speaks every number from one swipe once, reveals immediately, and waits for the last number before celebration and automatic advance', async () => {
    let finishLast!: () => void;
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockImplementation(async options => {
      if (options.text === getDotNumberSpeech(5).he) await new Promise<void>(resolve => { finishLast = resolve; });
    });
    await render();
    await swipe();
    expect(complete).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ confirmed: 5, phase: 'complete' }), 'fish');
    expect(host.querySelector('[data-phase="complete"]')).not.toBeNull();
    expect(played.mock.calls.map(([clip]) => [clip.text, clip.locale, clip.volume])).toEqual(
      [1, 2, 3, 4, 5].map(n => [getDotNumberSpeech(n).he, 'he-IL', 0.6]));
    await act(() => vi.advanceTimersByTimeAsync(2250));
    expect(host.querySelector('[data-stage="1"]')).not.toBeNull();
    expect(ConnectDotsAudio.prototype.playSuccess).not.toHaveBeenCalled();
    await act(async () => { finishLast(); });
    expect(ConnectDotsAudio.prototype.playObject).toHaveBeenCalledExactlyOnceWith('fish');
    expect(played.mock.calls.at(-1)?.[0].text).toBe(DOT_ENCOURAGEMENT.praise.he);
    expect(host.querySelector('[data-stage="2"][data-confirmed="0"]')).not.toBeNull();
  });
  it('manual next cancels queued numerals and never lets an old-stage timer skip the next board', async () => {
    let finishFirst!: () => void;
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockImplementation(() => new Promise(resolve => { finishFirst = resolve; }));
    const cancel = vi.spyOn(dotRecordedSpeechPlayer, 'cancel');
    await render(); await swipe();
    expect(played).toHaveBeenCalledTimes(1);
    await act(() => host.querySelector<HTMLButtonElement>('.living-dots__next')!.click());
    expect(cancel).toHaveBeenCalled();
    await act(async () => { finishFirst(); await vi.advanceTimersByTimeAsync(5000); });
    expect(played).toHaveBeenCalledTimes(1);
    expect(ConnectDotsAudio.prototype.playObject).not.toHaveBeenCalled();
    expect(host.querySelector('[data-stage="2"][data-confirmed="0"]')).not.toBeNull();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('keeps the fresh-stroke instruction after an out-of-order touch between two strokes', async () => {
    vi.spyOn(dotRecordedSpeechPlayer, 'play').mockResolvedValue();
    await render(['fish']);
    const board = host.querySelector<SVGSVGElement>('.living-dots__board')!;
    board.setPointerCapture = vi.fn();
    const press = async (type: string, n: number) => {
      const circle = board.querySelector(`[data-number="${n}"] .living-dots__hit`)!;
      const event = new MouseEvent(type, { bubbles: true, clientX: Number(circle.getAttribute('cx')), clientY: Number(circle.getAttribute('cy')) });
      Object.defineProperties(event, { pointerId: { value: 7 }, isPrimary: { value: true } });
      await act(async () => { board.dispatchEvent(event); });
    };
    await press('pointerdown', 1);
    await press('pointermove', 2);
    await press('pointerdown', 5);
    expect(host.querySelector('.living-dots__status')?.textContent).toContain('מתחילים קו חדש ב־3');
    await press('pointerdown', 3);
    expect(host.querySelector('[data-confirmed="3"]')).not.toBeNull();
  });
});
