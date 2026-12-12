import type { ToddlerSettings } from '../domain/types';
import type { SpeechSegment } from '../services/speech';

export const SHORT_FEEDBACK = {
  win: { he: 'כָּל הַכָּבוֹד!', en: 'Well done!' },
  level: { he: 'עוֹבְרִים שָׁלָב!', en: 'Next level!' },
} as const;

export type FeedbackKey = keyof typeof SHORT_FEEDBACK;

export function shortFeedback(key: FeedbackKey, settings: Pick<ToddlerSettings, 'languageMode' | 'englishVoiceLocale'>): SpeechSegment {
  const english = settings.languageMode === 'en';
  return { text: SHORT_FEEDBACK[key][english ? 'en' : 'he'], locale: english ? settings.englishVoiceLocale : 'he-IL', feedbackKey: key };
}
