// @vitest-environment jsdom
import { act, useState } from 'react';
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
    vi.spyOn(ConnectDotsAudio.prototype, 'playSuccess').mockReturnValue(.345);
  });
  afterEach(async () => {
    await act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals();
  });
  function Game({ stickers }: { stickers: string[] }) {
    const [dotHints, setHints] = useState(true);
    return <ConnectDotsGame settings={{ ...createInitialSettings(true), quietMode: false, soundLevel: 0.6, dotHints }}
      onHintsChange={setHints} stickers={stickers} onComplete={complete} onBack={() => {}} />;
  }
  const render = (stickers: string[] = []) => act(() => root.render(<Game stickers={stickers} />));
  const swipe = async (end = 5) => {
    const board = host.querySelector<SVGSVGElement>('.living-dots__board')!;
    board.setPointerCapture = vi.fn();
    await act(async () => {
      for (const [type, n] of [['pointerdown', 1], ['pointermove', end]] as const) {
        const circle = board.querySelector(`[data-number="${n}"] circle`)!;
        const event = new MouseEvent(type, { bubbles: true, clientX: Number(circle.getAttribute('cx')), clientY: Number(circle.getAttribute('cy')) });
        Object.defineProperties(event, { pointerId: { value: 7 }, isPrimary: { value: true } });
        board.dispatchEvent(event);
      }
    });
  };
  it('finishes the current word and skips superseded points rather than draining a fast swipe in FIFO order', async () => {
    let finishFirst!: () => void;
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockImplementation(async options => {
      if (options.text === getDotNumberSpeech(1).he) await new Promise<void>(resolve => { finishFirst = resolve; });
    });
    await render();
    await swipe(3);
    expect(played.mock.calls.map(([c]) => c.text)).toEqual([getDotNumberSpeech(1).he]);
    await act(async () => { finishFirst(); });
    expect(played.mock.calls.map(([c]) => c.text)).toEqual([1, 3].map(n => getDotNumberSpeech(n).he));
  });
  it.each(['manual', 'automatic'])('%s advance never waits for superseded speech or plays it on the next board', async mode => {
    let finishFirst!: () => void;
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockImplementation(() => new Promise(resolve => { finishFirst = resolve; }));
    const cancel = vi.spyOn(dotRecordedSpeechPlayer, 'cancel');
    await render(); await swipe();
    expect(complete).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ confirmed: 5, phase: 'complete' }), 'fish');
    expect(host.querySelector('.living-dots__victory')?.textContent).toContain('כל הכבוד');
    expect(ConnectDotsAudio.prototype.playSuccess).toHaveBeenCalledOnce();
    expect(ConnectDotsAudio.prototype.playObject).toHaveBeenCalledOnce();
    const oldSubjectEnded = vi.mocked(ConnectDotsAudio.prototype.playObject).mock.lastCall![2]!;
    if (mode === 'manual') await act(() => host.querySelector<HTMLButtonElement>('.living-dots__next')!.click());
    await act(() => vi.advanceTimersByTimeAsync(4300));
    expect(cancel).toHaveBeenCalled();
    expect(host.querySelector('[data-stage="2"][data-confirmed="0"]')).not.toBeNull();
    const calls = played.mock.calls.length;
    await act(async () => { oldSubjectEnded(); finishFirst(); await vi.advanceTimersByTimeAsync(5000); });
    expect(played).toHaveBeenCalledTimes(calls);
    expect(host.querySelector('[data-stage="2"][data-confirmed="0"]')).not.toBeNull();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('pauses automatic advance in the background without replaying lingering win audio on return', async () => {
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockResolvedValue();
    await render(); await swipe();
    const ended = vi.mocked(ConnectDotsAudio.prototype.playObject).mock.lastCall![2]!;
    const count = played.mock.calls.length;
    await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    await act(async () => { ended(); await vi.advanceTimersByTimeAsync(5000); });
    expect(played).toHaveBeenCalledTimes(count);
    expect(host.querySelector('[data-stage="1"][data-phase="complete"]')).not.toBeNull();
    await act(async () => { window.dispatchEvent(new Event('pageshow')); });
    await act(() => vi.advanceTimersByTimeAsync(4300));
    expect(host.querySelector('[data-stage="2"][data-confirmed="0"]')).not.toBeNull();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('speaks every deliberate point in Hebrew at the chosen volume, with the final word after the subject', async () => {
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockResolvedValue();
    await render();
    for (let n = 1; n <= 5; n++) {
      await act(async () => host.querySelector(`[data-number="${n}"]`)!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' })));
    }
    const early = [1, 2, 3, 4].map(n => getDotNumberSpeech(n).he);
    expect(played.mock.calls.map(([c]) => c.text)).toEqual([...early, DOT_ENCOURAGEMENT.oneLeft.he]);
    const [object, delay, ended] = vi.mocked(ConnectDotsAudio.prototype.playObject).mock.lastCall!;
    expect([object, delay]).toEqual(['fish', .345]);
    await act(async () => ended!());
    expect(played.mock.calls.map(([c]) => [c.text, c.locale, c.volume])).toEqual(
      [...early, DOT_ENCOURAGEMENT.oneLeft.he, getDotNumberSpeech(5).he, DOT_ENCOURAGEMENT.praise.he].map(text => [text, 'he-IL', .6]));
  });

  it('turns off answer styling and coaching without resetting an active stroke', async () => {
    vi.spyOn(dotRecordedSpeechPlayer, 'play').mockResolvedValue();
    await render();
    await swipe(2);
    const toggle = host.querySelector<HTMLButtonElement>('[aria-pressed]')!;
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    await act(() => toggle.click());
    expect(host.querySelector('[data-confirmed="2"]')).not.toBeNull();
    expect(host.querySelector('[data-next="true"], .living-dots__halo')).toBeNull();
    expect(host.querySelector('.living-dots__status')?.textContent).not.toMatch(/\d/);
    const board = host.querySelector<SVGSVGElement>('.living-dots__board')!;
    const hit = board.querySelector('[data-number="3"] .living-dots__hit')!;
    const move = new MouseEvent('pointermove', { bubbles: true, clientX: Number(hit.getAttribute('cx')), clientY: Number(hit.getAttribute('cy')) });
    Object.defineProperty(move, 'pointerId', { value: 7 });
    await act(() => { board.dispatchEvent(move); });
    expect(host.querySelector('[data-confirmed="3"] [data-number="3"][data-done="true"]')).not.toBeNull();
    await act(() => toggle.click());
    expect(host.querySelector('[data-number="4"][data-next="true"]')).not.toBeNull();
  });

  it('does not give a one-left voice hint when independent or start praise too late to finish', async () => {
    const played: string[] = [];
    vi.spyOn(dotRecordedSpeechPlayer, 'play').mockImplementation(async clip => {
      if (clip.shouldStart?.(1) !== false) { played.push(clip.text); clip.onStart(); }
    });
    await render();
    await act(() => host.querySelector<HTMLButtonElement>('[aria-pressed]')!.click());
    for (let n = 1; n <= 5; n++) {
      await act(async () => host.querySelector(`[data-number="${n}"]`)!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' })));
    }
    await act(() => vi.advanceTimersByTimeAsync(3700));
    await act(async () => vi.mocked(ConnectDotsAudio.prototype.playObject).mock.lastCall![2]!());
    expect(played).toEqual([1, 2, 3, 4, 5].map(n => getDotNumberSpeech(n).he));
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
