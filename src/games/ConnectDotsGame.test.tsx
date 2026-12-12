// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOT_ENCOURAGEMENT, getDotNumberSpeech } from '../content/dotSpeech';
import { createInitialSettings } from '../domain/progression';
import type { DotRun, ToddlerSettings } from '../domain/types';
import { ConnectDotsAudio } from '../services/connectDotsAudio';
import { dotRecordedSpeechPlayer } from '../services/dotRecordedSpeech';
import { shortFeedbackPlayer } from '../services/recordedSpeech';
import { ConnectDotsGame } from './ConnectDotsGame';
import { SHORT_FEEDBACK, type FeedbackKey } from '../content/shortFeedback';
import type * as DrawingCatalog from '../content/dotDrawings';

// Collinear geometry makes ONE native move cross four targets; the real
// catalog is exercised by dotBoardLayout and the Chrome touch journey.
vi.mock('../content/dotDrawings', async importOriginal => ({
  ...await importOriginal<typeof DrawingCatalog>(),
  DOT_PAPER: { width: 160, height: 105 },
  DOT_ARCHIVED_STICKERS: [],
  DOT_DRAWINGS: ['fish', 'sailboat'].map((id, stage) => ({
    id, nameHe: id === 'fish' ? 'דג' : 'סירה', soundId: id, starts: [0], closed: false, segments: ['M0 50'], outline: 'M0 50L100 50',
    points: Array.from({ length: 5 + 2 * stage }, (_, i) => ({ x: 8 + i * (stage ? 14 : 21), y: 50 })),
    start: [12, 50], contour: [[35, 50], [58, 50], [81, 50], [104, 50], [127, 50], [148, 50], [12, 50]],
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
    vi.spyOn(shortFeedbackPlayer, 'play').mockResolvedValue();
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    vi.spyOn(ConnectDotsAudio.prototype, 'startMusic').mockImplementation(() => {});
    vi.spyOn(ConnectDotsAudio.prototype, 'playObject').mockReturnValue(.805);
    vi.spyOn(ConnectDotsAudio.prototype, 'playSuccess').mockReturnValue(.345);
  });
  afterEach(async () => {
    await act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals();
  });
  function Game({ stickers, languageMode }: { stickers: string[]; languageMode: ToddlerSettings['languageMode'] }) {
    const [dotHints, setHints] = useState(true);
    const [run, setRun] = useState<DotRun>({ id: 'initial', order: ['fish', 'sailboat'], completed: stickers.length });
    return <ConnectDotsGame settings={{ ...createInitialSettings(true), languageMode, englishVoiceLocale: 'en-US', quietMode: false, soundLevel: 0.6, dotHints }}
      onHintsChange={setHints} stickers={stickers} savedRun={run} onRunChange={setRun} onComplete={complete} onBack={() => {}} />;
  }
  const render = (stickers: string[] = [], languageMode: ToddlerSettings['languageMode'] = 'he') =>
    act(() => root.render(<Game stickers={stickers} languageMode={languageMode} />));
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
  it.each(['manual', 'automatic'])('%s advance plays the subject once during departure, never on reveal or the next board', async mode => {
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockResolvedValue();
    const cancel = vi.spyOn(dotRecordedSpeechPlayer, 'cancel');
    await render(); await swipe();
    expect(complete).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ confirmed: 5, phase: 'complete' }), 'fish', 'initial');
    expect(Object.values(SHORT_FEEDBACK).map(f => f.he)).toContain(host.querySelector('.living-dots__victory strong')?.textContent);
    expect(ConnectDotsAudio.prototype.playSuccess).toHaveBeenCalledOnce();
    expect(ConnectDotsAudio.prototype.playObject).not.toHaveBeenCalled();
    if (mode === 'manual') await act(() => {
      host.querySelector<HTMLButtonElement>('.living-dots__next')!.click();
      host.querySelector<HTMLButtonElement>('.living-dots__next')!.click();
    });
    await act(() => vi.advanceTimersByTimeAsync(mode === 'manual' ? 350 : 4200));
    await act(() => vi.advanceTimersByTimeAsync(5));
    expect(ConnectDotsAudio.prototype.playObject).toHaveBeenCalledExactlyOnceWith('fish');
    expect(host.querySelector('.living-dots__departure')).not.toBeNull();
    expect(played.mock.calls.map(([clip]) => clip.text)).toContain(getDotNumberSpeech(5).he);
    await act(() => vi.advanceTimersByTimeAsync(900));
    expect(cancel).toHaveBeenCalled();
    expect(host.querySelector('[data-stage="2"][data-confirmed="0"]')).not.toBeNull();
    const calls = played.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(played).toHaveBeenCalledTimes(calls);
    expect(host.querySelector('[data-stage="2"][data-confirmed="0"]')).not.toBeNull();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('pauses automatic advance in the background without replaying lingering win audio on return', async () => {
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockResolvedValue();
    await render(); await swipe();
    const count = played.mock.calls.length;
    await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(played).toHaveBeenCalledTimes(count);
    expect(host.querySelector('[data-stage="1"][data-phase="complete"]')).not.toBeNull();
    await act(async () => { window.dispatchEvent(new Event('pageshow')); });
    await act(() => vi.advanceTimersByTimeAsync(4200));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(host.querySelector('[data-stage="2"][data-confirmed="0"]')).not.toBeNull();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it.each(['en', 'he', 'bilingual'] as const)('keeps every deliberate Hebrew count and speaks only one %s acknowledgement', async mode => {
    const played = vi.spyOn(dotRecordedSpeechPlayer, 'play').mockResolvedValue();
    await render([], mode);
    for (let n = 1; n <= 5; n++) {
      await act(async () => host.querySelector(`[data-number="${n}"]`)!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' })));
    }
    const early = [1, 2, 3, 4].map(n => getDotNumberSpeech(n).he);
    expect(played.mock.calls.map(([c]) => c.text)).toEqual([...early, DOT_ENCOURAGEMENT.oneLeft.he]);
    await act(() => vi.advanceTimersByTimeAsync(350));
    expect(ConnectDotsAudio.prototype.playObject).not.toHaveBeenCalled();
    expect(played.mock.calls.map(([c]) => [c.text, c.locale, c.volume])).toEqual(
      [...early, DOT_ENCOURAGEMENT.oneLeft.he, getDotNumberSpeech(5).he].map(text => [text, 'he-IL', .6]));
    const key = vi.mocked(shortFeedbackPlayer.play).mock.calls[0]![0].text as FeedbackKey;
    expect(host.querySelector('.living-dots__victory strong')?.textContent).toBe(SHORT_FEEDBACK[key][mode === 'en' ? 'en' : 'he']);
    expect(shortFeedbackPlayer.play).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: key, locale: mode === 'en' ? 'en-US' : 'he-IL', volume: .6 }));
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
    vi.mocked(shortFeedbackPlayer.play).mockImplementation(async clip => {
      if (clip.shouldStart?.(5) !== false) played.push(clip.text);
    });
    await render();
    await act(() => host.querySelector<HTMLButtonElement>('[aria-pressed]')!.click());
    for (let n = 1; n <= 5; n++) {
      await act(async () => host.querySelector(`[data-number="${n}"]`)!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' })));
    }
    await act(() => vi.advanceTimersByTimeAsync(3700));
    expect(played).toEqual([1, 2, 3, 4, 5].map(n => getDotNumberSpeech(n).he));
  });

  it('resumes a single contour from the last accepted point, not an unrelated future number', async () => {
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
    await press('pointerup', 2);
    await press('pointerdown', 5);
    expect(host.querySelector('.living-dots__status')?.textContent).toContain('ממשיכים מנקודה 2');
    await press('pointerdown', 2);
    await press('pointermove', 3);
    expect(host.querySelector('[data-confirmed="3"]')).not.toBeNull();
  });

  it('guards a new run during a trace and from the album, and cancels outstanding round audio', async () => {
    vi.spyOn(dotRecordedSpeechPlayer, 'play').mockResolvedValue();
    const dialog = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await render(); await swipe(2);
    const reset = [...host.querySelectorAll('button')].find(b => b.textContent === 'סבב חדש')!;
    await act(() => reset.click());
    expect(host.querySelector('[data-confirmed="2"]')).not.toBeNull();
    await act(() => host.querySelector<HTMLButtonElement>('[aria-label^="אוסף המדבקות"]')!.click());
    dialog.mockReturnValue(true);
    await act(() => reset.click());
    expect(host.querySelector('.living-dots__album')).toBeNull();
    expect(host.querySelector('[data-stage="1"][data-confirmed="0"][data-drawing="sailboat"]')).not.toBeNull();
    expect(complete).not.toHaveBeenCalled();
  });
});
