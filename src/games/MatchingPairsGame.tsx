import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { GameShell } from '../components/GameShell';
import { cardPressFeedback } from '../components/cardPressFeedback';
import { gameMeta } from '../content/games';
import { nextFeedbackKey } from '../content/shortFeedback';
import { HEBREW_LETTERS } from '../content/letterPairs';
import { NUMBER_PAIRS_MAX_VALUE } from '../domain/progression';
import {
  NUMBER_WORDS_EN,
  NUMBER_WORDS_HE,
  generateLetterPairsRound,
  generateNumberPairsRound,
  getNumberPairsRoundSignature,
} from '../domain/rounds';
import { soundService } from '../services/sound';
import { buildLocalizedSegments, buildPhraseSegments, speechService } from '../services/speech';
import {
  INITIAL_NUMBER_PAIRS_STATE,
  reduceNumberPairs,
  type NumberPairsState,
} from './numberPairsState';
import { RoundSuccessOverlay } from './RoundSuccessOverlay';
import type { CelebrationInfo, ToddlerGameProps } from './types';
import { useAdaptiveRound } from './useAdaptiveRound';
import { useRetryFeedback } from './useRetryFeedback';

const NUMBER_PAIRS = {
  domain: 'numberPairs',
  scope: 'game:number-pairs',
  kind: 'number',
  generate: generateNumberPairsRound,
  tile: (value: number) => ({
    glyph: String(value), he: NUMBER_WORDS_HE[value]!, en: NUMBER_WORDS_EN[value]!,
  }),
  top: { he: 'מספרים למעלה', en: 'Top numbers' },
  bottom: { he: 'מספרים למטה', en: 'Bottom numbers' },
} as const;

const LETTER_PAIRS = {
  domain: 'letterPairs',
  scope: 'game:letter-pairs',
  kind: 'letter',
  generate: generateLetterPairsRound,
  tile: (value: number) => HEBREW_LETTERS[value - 1]!,
  top: { he: 'אותיות למעלה', en: 'Top letters' },
  bottom: { he: 'אותיות למטה', en: 'Bottom letters' },
} as const;

export function NumberPairsGame(props: ToddlerGameProps) {
  return <MatchingPairsGame {...props} game={NUMBER_PAIRS} />;
}

export function LetterPairsGame(props: ToddlerGameProps) {
  return <MatchingPairsGame {...props} game={LETTER_PAIRS} />;
}

function MatchingPairsGame({
  game,
  domainProgress,
  settings,
  mediaReady,
  onBack,
  onCompleteRound,
}: ToddlerGameProps & { game: typeof NUMBER_PAIRS | typeof LETTER_PAIRS }) {
  const [state, setState] = useState<NumberPairsState>(INITIAL_NUMBER_PAIRS_STATE);
  const [celebration, setCelebration] = useState<CelebrationInfo | null>(null);
  const [selectedName, setSelectedName] = useState('');
  const [visitPairCount, setVisitPairCount] = useState(2);
  const { round, roundKey, startNextRound } = useAdaptiveRound(
    game.domain,
    domainProgress,
    (_progress, seed, history) => game.generate(visitPairCount, seed, history),
    { getSignature: getNumberPairsRoundSignature, limit: 8 },
  );
  const { retryVisible, beginInteraction, runRetry } = useRetryFeedback({
    scope: game.scope,
    roundKey,
    settings,
  });
  const englishOnly = settings.languageMode === 'en';
  const prompt = englishOnly ? round.promptEn : round.promptHe;

  const speakPrompt = useCallback(async (interrupt = false): Promise<void> => {
    await speechService.speakSegments(
      buildPhraseSegments(
        round.promptHe,
        round.promptEn,
        settings.languageMode,
        settings.englishVoiceLocale,
      ),
      settings,
      {
        scope: game.scope,
        key: `prompt:${roundKey}`,
        priority: interrupt ? 'replay' : 'prompt',
        interrupt,
      },
    );
  }, [game.scope, round.promptEn, round.promptHe, roundKey, settings]);
  const speakPromptRef = useRef(speakPrompt);
  speakPromptRef.current = speakPrompt;

  useEffect(() => {
    setState(INITIAL_NUMBER_PAIRS_STATE);
    setCelebration(null);
    setSelectedName('');
    if (mediaReady) {
      void speakPromptRef.current();
    }
  }, [mediaReady, roundKey]);
  const tileSegments = (value: number) => buildLocalizedSegments(
    [game.tile(value)], settings.languageMode, settings.englishVoiceLocale,
  );
  const speakTile = (value: number, interrupt = false) => {
    return speechService.speakSegments(tileSegments(value), settings, {
      scope: game.scope,
      key: `${game.kind}-label`,
      priority: 'label',
      interrupt,
    });
  };

  const chooseTile = (row: 'top' | 'bottom', index: number): void => {
    const top = row === 'top';
    if (state.completed || celebration || (retryVisible && (top ? state.wrongTopIndex : state.wrongBottomIndex) === index)) {
      return;
    }
    const chosenValue = (top ? round.topRow : round.bottomRow)[index]!;
    const anchorIndex = top ? state.selectedBottomIndex : state.selectedTopIndex;
    const nextState = reduceNumberPairs(state, { type: top ? 'select-top' : 'select-bottom', index }, round);
    if (nextState === state) {
      return;
    }
    beginInteraction();
    if (game.kind === 'letter') setSelectedName(game.tile(chosenValue).he);
    soundService.playTap(settings);
    setState(nextState);

    if (anchorIndex === null) {
      void speakTile(chosenValue);
      return;
    }

    if (nextState.wrongTopIndex !== null || nextState.wrongBottomIndex !== null) {
      const selectedValue = (top ? round.bottomRow : round.topRow)[anchorIndex]!;
      const missCount = nextState.attempts - nextState.matchedTopIndices.length;
      runRetry({
        missCount,
        seed: `${roundKey}:${nextState.attempts}:${selectedValue}`,
        modelLines: [chosenValue, selectedValue].map((value) => ({
          ...game.tile(value),
          pauseAfterMs: 220,
        })),
        phraseScope: 'number-pairs',
      });
      return;
    }

    soundService.playSuccess(settings);
    if (!nextState.completed) {
      void speakTile(chosenValue);
      return;
    }

    const finalName = game.kind === 'letter' ? speakTile(chosenValue, true) : null;
    setVisitPairCount(Math.min(NUMBER_PAIRS_MAX_VALUE, round.selectedValues.length + 1));
    const summary = onCompleteRound({
      attempts: nextState.attempts,
      requiredActions: round.selectedValues.length,
      concepts: round.selectedValues.map((value) => `${game.kind}-${game.tile(value).glyph}`),
    });
    setCelebration({
      seed: `${game.kind}-pairs-${roundKey}-${round.signature}-${nextState.attempts}`,
      ...(finalName && { beforeSpeech: finalName }),
      tier: summary.milestone ? 'milestone' : 'standard',
      feedbackKey: nextFeedbackKey(round.selectedValues.length < NUMBER_PAIRS_MAX_VALUE),
      celebrationVariant: 'trophy-spark',
    });
  };

  const rowStyle = { '--pair-count': round.topRow.length } as CSSProperties;
  return (
    <GameShell
      ariaLabel={gameMeta[game.domain].title}
      languageMode={settings.languageMode}
      accentClass={gameMeta[game.domain].accentClass}
      reducedMotion={settings.reducedMotion}
      onHome={onBack}
      onRestart={() => {
        speechService.cancelScope(game.scope);
        startNextRound();
      }}
      restartLabel={englishOnly ? 'New game' : 'משחק חדש'}
      homeLabel={englishOnly ? 'Back home' : 'חזרה לבית'}
      liveStatus={prompt}
      railCaption={game.kind === 'letter' && <span className="letter-pairs-name" lang="he" dir="rtl">{selectedName}</span>}
      retryActive={retryVisible}
      successOverlay={
        celebration ? (
          <RoundSuccessOverlay
            celebration={celebration}
            settings={settings}
            scope={game.scope}
            onDismiss={() => setCelebration(null)}
            startNextRound={startNextRound}
          />
        ) : undefined
      }
    >
      <div className="pair-playfield">
        <div className="number-pairs-surface" data-domain={game.domain} role="group" aria-label={prompt}>
          {(['top', 'bottom'] as const).map((row) => {
            const top = row === 'top';
            const values = top ? round.topRow : round.bottomRow;
            return (
              <div
                key={row}
                className={`number-pairs-row number-pairs-row--${row}`}
                data-count={values.length}
                style={rowStyle}
                role="group"
                aria-label={game[row][englishOnly ? 'en' : 'he']}
              >
                {values.map((value, index) => {
                  const tile = game.tile(value);
                  const selected = (top ? state.selectedTopIndex : state.selectedBottomIndex) === index;
                  const matched = (top ? state.matchedTopIndices : state.matchedBottomIndices).includes(index);
                  const wrong = retryVisible && (top ? state.wrongTopIndex : state.wrongBottomIndex) === index;
                  return (
                    <button
                      key={`${row}-${index}-${value}`}
                      {...cardPressFeedback}
                      className={`number-pair-tile ${selected ? 'is-selected' : ''} ${matched ? 'is-matched' : ''} ${wrong ? 'is-wrong is-wiggling' : ''}`}
                      disabled={matched}
                      onClick={() => chooseTile(row, index)}
                      type="button"
                      lang={game.kind === 'letter' ? 'he' : undefined}
                      aria-label={englishOnly && game.kind !== 'letter' ? tile.en : tile.he}
                      aria-pressed={selected || matched}
                    >
                      <span className={tile.glyph === '10' ? 'number-pair-tile__two-digits' : undefined} aria-hidden="true">{tile.glyph}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </GameShell>
  );
}
