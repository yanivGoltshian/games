import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CelebrationArt } from '../art/celebrations';
import { shortFeedback } from '../content/shortFeedback';
import type { PraiseTier } from '../content/praise';
import type { InteractionMediaScope } from '../domain/interactionMedia';
import type { LevelRecommendation, ToddlerSettings } from '../domain/types';
import { selectCelebrationVariant, type CelebrationVariant } from '../games/celebrationVariants';
import {
  createInteractionMediaUnits,
  interactionMediaCoordinator,
} from '../services/interactionMediaCoordinator';
import { soundService } from '../services/sound';
import {
  speechService,
  type SpeechResult,
} from '../services/speech';
import { scheduleSuccessAdvance } from './successTiming';
import { cardPressFeedback } from './cardPressFeedback';

export interface SuccessOverlayProps {
  settings: ToddlerSettings;
  scope: string;
  /** Unique per round for the celebration artwork and speech request. */
  seed: string;
  /** A real card or tile selection already in progress, never a post-win recap. */
  beforeSpeech?: Promise<SpeechResult>;
  coordinatedSpeech?: {
    intentId: string;
    scope: InteractionMediaScope;
  };
  tier: PraiseTier;
  recommendation: LevelRecommendation | null;
  celebrationVariant?: CelebrationVariant;
  soundVariant?: 'standard' | 'memory';
  soundTiming?: 'start' | 'after-speech';
  onAdvance: () => void;
}

const STANDARD_MINIMUM_MS = 1400;
const MILESTONE_MINIMUM_MS = 1800;
const LIVENESS_GUARD_MS = 15_000;
let previousCelebrationVariant: CelebrationVariant | null = null;

/**
 * Inline, non-blocking success moment: puppy mascot, tasteful confetti,
 * locale-aware praise, a generated chime, and an optional light vibration.
 * Auto-advances only after target and praise speech finish. Tapping advances
 * immediately and intentionally interrupts the current success request.
 */
export function SuccessOverlay({
  settings,
  scope,
  seed,
  beforeSpeech,
  coordinatedSpeech,
  tier,
  recommendation,
  celebrationVariant: celebrationVariantOverride,
  soundVariant = 'standard',
  soundTiming = 'start',
  onAdvance,
}: SuccessOverlayProps) {
  const advanceRef = useRef(onAdvance);
  const advancedRef = useRef(false);
  const [celebrationVariant] = useState(() => {
    if (celebrationVariantOverride) {
      return celebrationVariantOverride;
    }
    const nextVariant = selectCelebrationVariant(seed, previousCelebrationVariant);
    previousCelebrationVariant = nextVariant;
    return nextVariant;
  });
  advanceRef.current = onAdvance;
  const acknowledgement = useMemo(
    () => shortFeedback(recommendation ? 'level' : 'win', settings),
    [recommendation, settings],
  );
  const advanceOnce = useCallback((interruptSpeech = false) => {
    if (advancedRef.current) {
      return;
    }
    advancedRef.current = true;
    if (interruptSpeech) {
      if (coordinatedSpeech) {
        interactionMediaCoordinator.notifyInteraction(
          coordinatedSpeech.scope,
          'round-replacement',
        );
      } else {
        speechService.cancelScope(scope, 'navigation');
      }
    }
    advanceRef.current();
  }, [coordinatedSpeech, scope]);

  useEffect(() => {
    let cancelled = false;
    let cancelFinishTimer: (() => void) | null = null;
    let cancelLivenessGuard = (): void => undefined;
    let feedbackPlayed = false;
    let finishScheduled = false;
    let livenessTimedOut = false;
    const startedAt = window.performance.now();
    const minimumDuration = tier === 'milestone' ? MILESTONE_MINIMUM_MS : STANDARD_MINIMUM_MS;
    const playFeedback = (): void => {
      if (feedbackPlayed) {
        return;
      }
      feedbackPlayed = true;
      if (soundVariant === 'memory') {
        soundService.playMemoryComplete(settings);
        soundService.vibrate(settings, [16, 40, 16]);
      } else if (tier === 'milestone') {
        soundService.playMilestone(settings);
        soundService.vibrate(settings, [16, 40, 16]);
      } else {
        soundService.playCelebrate(settings);
        soundService.vibrate(settings, 18);
      }
    };
    const scheduleFinish = (delayMs: number): void => {
      if (finishScheduled) {
        return;
      }
      finishScheduled = true;
      cancelFinishTimer = scheduleSuccessAdvance(delayMs, () => advanceOnce());
    };
    const interruptSpeech = (): void => {
      if (coordinatedSpeech) {
        interactionMediaCoordinator.notifyInteraction(
          coordinatedSpeech.scope,
          'round-replacement',
        );
      } else {
        speechService.cancelScope(scope, 'navigation');
      }
    };
    if (soundTiming === 'start') {
      playFeedback();
    }

    const speakAndAdvance = async (): Promise<void> => {
      await beforeSpeech;
      if (cancelled || livenessTimedOut || advancedRef.current) {
        return;
      }
      if (coordinatedSpeech) {
        await interactionMediaCoordinator.play({
          intentId: coordinatedSpeech.intentId,
          source: 'automatic',
          scope: coordinatedSpeech.scope,
          audioClass: 'mandatory',
          settings,
          units: createInteractionMediaUnits(coordinatedSpeech.scope, [acknowledgement]),
        });
      } else {
        await speechService.speakAcknowledgement(
          acknowledgement,
          settings,
          {
            scope,
            key: `success:${seed}`,
          },
        );
      }
      if (cancelled || livenessTimedOut || advancedRef.current) {
        return;
      }
      if (soundTiming === 'after-speech') {
        playFeedback();
        cancelLivenessGuard();
      }
      const remaining = soundTiming === 'after-speech'
        ? minimumDuration
        : Math.max(0, minimumDuration - (window.performance.now() - startedAt));
      scheduleFinish(remaining);
    };
    void speakAndAdvance();

    cancelLivenessGuard = scheduleSuccessAdvance(
      LIVENESS_GUARD_MS,
      () => {
        if (soundTiming === 'after-speech') {
          livenessTimedOut = true;
          interruptSpeech();
          playFeedback();
          scheduleFinish(minimumDuration);
          return;
        }
        advanceOnce(true);
      },
    );
    return () => {
      cancelled = true;
      cancelLivenessGuard();
      cancelFinishTimer?.();
    };
  }, [
    advanceOnce,
    beforeSpeech,
    coordinatedSpeech,
    acknowledgement,
    scope,
    seed,
    settings,
    soundTiming,
    soundVariant,
    tier,
  ]);
  const displayText = acknowledgement.text;
  return (
    <div className="success-overlay">
      <button
        className="success-overlay__continue"
        {...cardPressFeedback}
        type="button"
        autoFocus
        aria-label={settings.languageMode === 'en' ? 'Continue' : 'המשך'}
        onClick={() => advanceOnce(true)}
      />
      <p className="visually-hidden" role="status" aria-live="polite">{displayText}</p>
      <div
        className={`success-card success-card--${celebrationVariant} ${tier === 'milestone' ? 'success-card--milestone' : ''}`}
        data-celebration-variant={celebrationVariant}
      >
        <CelebrationArt variant={celebrationVariant} className="success-card__celebration" />
        <p className="success-card__praise">{displayText}</p>
      </div>
    </div>
  );
}
