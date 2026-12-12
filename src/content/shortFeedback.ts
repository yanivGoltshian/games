import type { ToddlerSettings } from '../domain/types';
import type { SpeechSegment } from '../services/speech';

export const SHORT_FEEDBACK = {
  win: { he: 'כָּל הַכָּבוֹד!', en: 'Well done!' },
  level: { he: 'עוֹבְרִים שָׁלָב!', en: 'Next level!' },
  yes: { he: 'יֵשׁ! הִצְלַחְתָּ!', en: 'Yes! You did it!' },
  lovely: { he: 'אֵיזֶה יֹפִי!', en: 'Lovely!' },
} as const;

export type FeedbackKey = keyof typeof SHORT_FEEDBACK;

const keys: readonly FeedbackKey[] = ['win', 'yes', 'lovely', 'level'];
let previous: FeedbackKey | undefined;

/** Call at the accepted game event, never while rendering or replaying a prompt. */
export function nextFeedbackKey(advancing: boolean): FeedbackKey {
  const choices = keys.filter(key => key !== previous && (advancing || key !== 'level'));
  previous = choices[Math.floor(Math.random() * choices.length)]!;
  return previous;
}

export function shortFeedback(key: FeedbackKey, settings: Pick<ToddlerSettings, 'languageMode' | 'englishVoiceLocale'>): SpeechSegment {
  const english = settings.languageMode === 'en';
  return { text: SHORT_FEEDBACK[key][english ? 'en' : 'he'], locale: english ? settings.englishVoiceLocale : 'he-IL', feedbackKey: key };
}
