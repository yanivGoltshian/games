import type {
  DomainProgress,
  ProgressUpdateSummary,
  RecordedRound,
  ToddlerSettings,
} from '../domain/types';
import type { CelebrationVariant } from './celebrationVariants';
import type { SpeechResult, SpeechStatus } from '../services/speech';
import type { PraiseTier } from '../content/praise';
import type { FeedbackKey } from '../content/shortFeedback';
import type { InteractionMediaScope } from '../domain/interactionMedia';

export interface ToddlerGameProps {
  domainProgress: DomainProgress;
  settings: ToddlerSettings;
  overallStars: number;
  mediaReady: boolean;
  speechStatus: SpeechStatus;
  onBack: () => void;
  onCompleteRound: (round: RecordedRound) => ProgressUpdateSummary;
}

/** State each game keeps to drive the shared SuccessOverlay after a correct round. */
export interface CelebrationInfo {
  seed: string;
  beforeSpeech?: Promise<SpeechResult>;
  coordinatedSpeech?: {
    intentId: string;
    scope: InteractionMediaScope;
  };
  tier: PraiseTier;
  feedbackKey: FeedbackKey;
  celebrationVariant?: CelebrationVariant;
  soundVariant?: 'standard' | 'memory';
  soundTiming?: 'start' | 'after-speech';
}
