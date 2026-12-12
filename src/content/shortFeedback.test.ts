import { describe, expect, it, vi } from 'vitest';
import { nextFeedbackKey, shortFeedback } from './shortFeedback';

describe('short transition feedback', () => {
  it('draws afresh without adjacent repeats and never says next level for a regular win', () => {
    const random = vi.spyOn(Math, 'random');
    let previous;
    try {
      for (const advancing of [false, true, false]) {
        const keys = new Set<string>();
        for (const draw of [0, .99, .5, .99, 0, .5, .99, .01, .5]) {
          random.mockReturnValue(draw);
          const key = nextFeedbackKey(advancing);
          expect(key).not.toBe(previous);
          keys.add(key);
          previous = key;
        }
        expect(keys).toEqual(new Set(advancing ? ['win', 'yes', 'lovely', 'level'] : ['win', 'yes', 'lovely']));
      }
      expect(shortFeedback('yes', { languageMode: 'bilingual', englishVoiceLocale: 'en-US' }))
        .toEqual({ text: 'יֵשׁ! הִצְלַחְתָּ!', locale: 'he-IL', feedbackKey: 'yes' });
      expect(shortFeedback('lovely', { languageMode: 'en', englishVoiceLocale: 'en-GB' }))
        .toEqual({ text: 'Lovely!', locale: 'en-GB', feedbackKey: 'lovely' });
    } finally { random.mockRestore(); }
  });
});
