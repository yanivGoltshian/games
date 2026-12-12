import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialSettings } from '../domain/progression';
import { HEBREW_LETTERS } from '../content/letterPairs';
import { SHORT_FEEDBACK, shortFeedback, type FeedbackKey } from '../content/shortFeedback';
import { letterNamePlayer, shortFeedbackPlayer } from './recordedSpeech';
import type {
  RecordedSpeechBackend,
  RecordedSpeechPlayOptions,
} from './recordedSpeech';
import { buildLocalizedSegments, buildPersonalizedPhraseSegments, SpeechService } from './speech';

class FakeRecordedSpeech implements RecordedSpeechBackend {
  readonly played: RecordedSpeechPlayOptions[] = [];
  unlockCount = 0;
  cancelCount = 0;
  overlapCount = 0;
  failNextPlay = false;
  private finishCurrent: (() => void) | null = null;

  isEnabled = () => true;

  unlock = async () => {
    this.unlockCount += 1;
  };

  play = (options: RecordedSpeechPlayOptions) => {
    if (this.failNextPlay) {
      this.failNextPlay = false;
      return Promise.reject(new Error('Recorded speech failed.'));
    }
    if (this.finishCurrent) {
      this.overlapCount += 1;
    }
    this.played.push(options);
    options.onStart();
    return new Promise<void>((resolve) => {
      this.finishCurrent = () => {
        this.finishCurrent = null;
        resolve();
      };
    });
  };

  cancel = () => {
    this.cancelCount += 1;
    this.complete();
  };

  complete(): void {
    this.finishCurrent?.();
  }
}

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

describe('SpeechService recorded fallback', () => {
  let backend: FakeRecordedSpeech;
  let service: SpeechService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      setTimeout,
      clearTimeout,
      addEventListener: vi.fn(),
    });
    vi.stubGlobal('SpeechSynthesisUtterance', vi.fn(() => {
      throw new Error('Web Speech must not run in Apple mobile WebKit contexts.');
    }));
    backend = new FakeRecordedSpeech();
    service = new SpeechService(backend);
  });

  afterEach(() => {
    service.cancelAll('navigation');
    expect(backend.overlapCount).toBe(0);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('holds speech until the first genuine activation unlocks recorded audio', async () => {
    const done = service.speakSegments(
      [{ text: 'אוטו', locale: 'he-IL' }],
      createInitialSettings(),
    );
    await flush();
    expect(backend.played).toHaveLength(0);

    service.unlock(createInitialSettings());
    await flush();
    expect(backend.unlockCount).toBe(1);
    expect(backend.played.map((item) => item.text)).toEqual(['אוטו']);

    backend.complete();
    await expect(done).resolves.toMatchObject({ status: 'completed' });
  });

  it('uses a distinct glyph recording on every platform and does not treat the letter Bet as house', async () => {
    const names = vi.spyOn(letterNamePlayer, 'play').mockResolvedValue();
    const feedback = vi.spyOn(shortFeedbackPlayer, 'play').mockResolvedValue();
    backend.isEnabled = () => false;
    const settings = createInitialSettings();
    try {
      service.unlock(settings, true);
      for (const mode of ['he', 'en', 'bilingual'] as const) {
        const segments = buildLocalizedSegments(HEBREW_LETTERS, mode, 'en-GB');
        expect(segments.map(s => s.text)).toEqual(HEBREW_LETTERS.map(l => l.he));
        expect(segments.every(s => s.locale === 'he-IL')).toBe(true);
        await expect(service.speakSegments(segments, settings)).resolves.toMatchObject({ status: 'completed' });
        expect(names.mock.calls.splice(0).map(([o]) => o.text)).toEqual(HEBREW_LETTERS.map(l => l.glyph));
      }
      for (const languageMode of ['he', 'bilingual', 'en'] as const) {
        for (const key of Object.keys(SHORT_FEEDBACK) as FeedbackKey[]) {
          const configured = { ...settings, languageMode, englishVoiceLocale: 'en-GB' as const };
          await service.speakAcknowledgement(shortFeedback(key, configured), configured);
          expect(feedback).toHaveBeenLastCalledWith(expect.objectContaining({ text: key, locale: languageMode === 'en' ? 'en-GB' : 'he-IL' }));
        }
      }
      expect(backend.played).toEqual([]);
      const house = service.speakSegments([{ text: 'בַּיִת', locale: 'he-IL' }], settings);
      await flush();
      expect(backend.played.map(c => c.text)).toEqual(['בַּיִת']);
      expect(names).not.toHaveBeenCalled();
      backend.complete();
      await house;
    } finally {
      names.mockRestore();
      feedback.mockRestore();
    }
  });

  it('does not fall back to a general voice for a missing letter or play an acknowledgement on mute', async () => {
    const names = vi.spyOn(letterNamePlayer, 'play').mockRejectedValue(new Error('Missing local name'));
    const feedback = vi.spyOn(shortFeedbackPlayer, 'play').mockResolvedValue();
    const settings = createInitialSettings();
    try {
      service.unlock(settings, true);
      await expect(service.speakSegments(buildLocalizedSegments([HEBREW_LETTERS[0]!], 'en', 'en-US'), settings))
        .resolves.toMatchObject({ status: 'error' });
      await expect(service.speakAcknowledgement({ text: 'Well done!', locale: 'en-US', feedbackKey: 'win' }, { ...settings, quietMode: true }))
        .resolves.toMatchObject({ status: 'skipped' });
      expect(feedback).not.toHaveBeenCalled();
      expect(backend.played).toEqual([]);
    } finally { names.mockRestore(); feedback.mockRestore(); }
  });

  it('keeps model then encouragement serialized without Web Speech or cancellation', async () => {
    service.unlock(createInitialSettings());
    await flush();
    const done = service.speakRetrySequence(
      [{ text: 'three', locale: 'en-US' }],
      [{ text: 'Try again', locale: 'en-US' }],
      createInitialSettings(),
      { scope: 'counting' },
    );
    await flush();

    expect(backend.played.map((item) => item.text)).toEqual(['three']);
    service.unlock(createInitialSettings());
    await flush();
    expect(backend.unlockCount).toBe(2);
    expect(backend.cancelCount).toBe(0);
    backend.complete();
    await vi.advanceTimersByTimeAsync(260);
    await flush();
    expect(backend.played.map((item) => item.text)).toEqual(['three', 'Try again']);

    backend.complete();
    await expect(done).resolves.toMatchObject({ status: 'completed' });
    expect(backend.cancelCount).toBe(0);
  });

  it('keeps bilingual locale changes serialized through the recorded queue', async () => {
    service.unlock(createInitialSettings());
    await flush();
    const done = service.speakSegments(
      [
        { text: 'אוטו', locale: 'he-IL', pauseAfterMs: 100 },
        { text: 'car', locale: 'en-US' },
      ],
      createInitialSettings(),
    );
    await flush();

    expect(backend.played.map(({ locale, text }) => `${locale}:${text}`)).toEqual([
      'he-IL:אוטו',
    ]);
    backend.complete();
    await vi.advanceTimersByTimeAsync(100);
    await flush();
    expect(backend.played.map(({ locale, text }) => `${locale}:${text}`)).toEqual([
      'he-IL:אוטו',
      'en-US:car',
    ]);

    backend.complete();
    await expect(done).resolves.toMatchObject({ status: 'completed' });
  });

  it('reports the first recorded playback start exactly once per request', async () => {
    service.unlock(createInitialSettings());
    await flush();
    const onStart = vi.fn();
    const done = service.speakSegments(
      [
        { text: 'אוטו', locale: 'he-IL' },
        { text: 'car', locale: 'en-US' },
      ],
      createInitialSettings(),
      { onStart },
    );
    await flush();

    expect(onStart).toHaveBeenCalledOnce();
    backend.complete();
    await flush();
    expect(onStart).toHaveBeenCalledOnce();
    backend.complete();
    await expect(done).resolves.toMatchObject({ status: 'completed' });
  });

  it('uses generic recorded clips for a custom name without speaking the old name', async () => {
    const settings = {
      ...createInitialSettings(),
      childName: 'נוֹעָה',
      languageMode: 'bilingual' as const,
    };
    const segments = buildPersonalizedPhraseSegments({
      he: 'כל הכבוד, שון!',
      en: 'Great job, Sean!',
      recordedFallbackHe: 'יופי!',
      recordedFallbackEn: 'Great!',
    }, settings);

    expect(segments.map((segment) => segment.text)).toEqual([
      'כל הכבוד, נוֹעָה!',
      'Great job, נוֹעָה!',
    ]);
    expect(segments.map((segment) => segment.recordedText)).toEqual(['יופי!', 'Great!']);

    service.unlock(settings);
    await flush();
    const done = service.speakSegments(segments, settings);
    await flush();
    expect(backend.played.map((item) => item.text)).toEqual(['יופי!']);

    backend.complete();
    await vi.advanceTimersByTimeAsync(220);
    await flush();
    expect(backend.played.map((item) => item.text)).toEqual(['יופי!', 'Great!']);
    expect(backend.played.some((item) => /שון|Sean/u.test(item.text))).toBe(false);

    backend.complete();
    await expect(done).resolves.toMatchObject({ status: 'completed' });
  });

  it('skips live-only fragments while still playing the recorded instruction', async () => {
    const settings = {
      ...createInitialSettings(),
      childName: 'נוֹעָה',
    };
    const segments = [
      { text: settings.childName, locale: 'he-IL' as const, recordedText: null },
      { text: 'לחץ על הזוגות', locale: 'he-IL' as const },
    ];

    service.unlock(settings);
    await flush();
    const done = service.speakSegments(segments, settings);
    await flush();

    expect(backend.played.map((item) => item.text)).toEqual(['לחץ על הזוגות']);

    backend.complete();
    await expect(done).resolves.toMatchObject({ status: 'completed' });
  });

  it('surfaces recorded playback failures through the existing error result', async () => {
    service.unlock(createInitialSettings());
    await flush();
    backend.failNextPlay = true;

    await expect(service.speakSegments(
      [{ text: 'car', locale: 'en-US' }],
      createInitialSettings(),
    )).resolves.toMatchObject({ status: 'error' });
    expect(backend.played).toHaveLength(0);
  });

  it('continues with the next queued request after a recorded playback failure', async () => {
    service.unlock(createInitialSettings());
    await flush();
    backend.failNextPlay = true;

    const failed = service.speakSegments(
      [{ text: 'broken', locale: 'en-US' }],
      createInitialSettings(),
      { scope: 'listening', key: 'broken' },
    );
    const queued = service.speakSegments(
      [{ text: 'next prompt', locale: 'en-US' }],
      createInitialSettings(),
      { scope: 'listening', key: 'next' },
    );

    await expect(failed).resolves.toMatchObject({ status: 'error' });
    await flush();
    expect(backend.played.map((item) => item.text)).toEqual(['next prompt']);

    backend.complete();
    await expect(queued).resolves.toMatchObject({ status: 'completed' });
  });

  it('lets an active retry word finish before coalescing the newer retry', async () => {
    service.unlock(createInitialSettings());
    await flush();
    const first = service.speakRetrySequence(
      [{ text: 'first model', locale: 'en-US' }],
      [{ text: 'old encouragement', locale: 'en-US' }],
      createInitialSettings(),
      { scope: 'sorting' },
    );
    await flush();
    const second = service.speakRetrySequence(
      [{ text: 'new model', locale: 'en-US' }],
      [{ text: 'new encouragement', locale: 'en-US' }],
      createInitialSettings(),
      { scope: 'sorting' },
    );

    expect(backend.cancelCount).toBe(0);
    backend.complete();
    await expect(first).resolves.toMatchObject({ status: 'superseded' });
    await flush();
    expect(backend.played.map((item) => item.text)).toEqual(['first model', 'new model']);

    backend.complete();
    await vi.advanceTimersByTimeAsync(260);
    backend.complete();
    await expect(second).resolves.toMatchObject({ status: 'completed' });
  });
});
