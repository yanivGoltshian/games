import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import { CaregiverGate } from './components/CaregiverGate';
import { CaregiverPanel } from './components/CaregiverPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeScreen } from './components/HomeScreen';
import { applyRoundResult, createInitialProgress } from './domain/progression';
import { childGreeting, normalizeChildName } from './domain/childName';
import type { DomainKey, RecordedRound, ToddlerSettings } from './domain/types';
import { clearProgress, loadProgress, saveProgress } from './services/storage';
import { soundService } from './services/sound';
import { speechService } from './services/speech';
import { isRetiredActivityHash, parseHash } from './routes';
import { CountingGame } from './games/CountingGame';
import { ListeningGame } from './games/ListeningGame';
import { MemoryGame } from './games/MemoryGame';
import { LetterPairsGame, NumberPairsGame } from './games/MatchingPairsGame';
import { PuzzleGame } from './games/PuzzleGame';
import { SortingGame } from './games/SortingGame';
import { WordGardenGame } from './games/WordGardenGame';
import { ConnectDotsGame } from './games/ConnectDotsGame';
import { recordDotDrawing } from './games/connectDotsState';
import { gameMeta } from './content/games';

function navigate(path: string) {
  speechService.cancelAll('navigation');
  window.location.hash = path;
}

function replaceHashWithoutMedia(path: string) {
  window.history.replaceState(window.history.state, '', `#${path}`);
}

export default function App() {
  const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [progress, setProgress] = useState(() => loadProgress(prefersReducedMotion));
  const [requestedHash, setRequestedHash] = useState(() => (
    typeof window !== 'undefined' ? window.location.hash || '#/' : '#/'
  ));
  const [mediaReady, setMediaReady] = useState(false);
  const [caregiverUnlocked, setCaregiverUnlocked] = useState(false);
  const [speechStatus, setSpeechStatus] = useState(() => speechService.getStatus());
  const route = useMemo(() => parseHash(requestedHash), [requestedHash]);

  useEffect(() => {
    if (!window.location.hash) {
      navigate('/');
    }
    const handleHashChange = () => setRequestedHash(window.location.hash || '#/');
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (route.kind !== 'home' || !isRetiredActivityHash(requestedHash)) return;
    replaceHashWithoutMedia('/');
    setRequestedHash('#/');
  }, [requestedHash, route.kind]);

  useEffect(() => {
    try {
      saveProgress(progress);
    } catch (error) {
      if (!(error instanceof DOMException) || !['SecurityError', 'QuotaExceededError'].includes(error.name)) throw error;
      console.warn('Progress could not be saved in this browser.');
    }
  }, [progress]);

  useEffect(() => speechService.subscribe(setSpeechStatus), []);

  useEffect(() => {
    const englishChildRoute = route.kind === 'game' && route.domain !== 'connectDots' && progress.settings.languageMode === 'en';
    document.documentElement.lang = englishChildRoute ? 'en' : 'he';
    document.documentElement.dir = englishChildRoute ? 'ltr' : 'rtl';
    document.body.dataset.reducedMotion = progress.settings.reducedMotion ? 'true' : 'false';
  }, [progress.settings.languageMode, progress.settings.reducedMotion, route]);

  useEffect(() => {
    document.title = route.kind === 'game' && route.domain === 'connectDots'
      ? gameMeta.connectDots.title : childGreeting(progress.settings.childName, progress.settings.languageMode);
  }, [progress.settings.childName, progress.settings.languageMode, route]);

  const unlockMedia = useCallback((event: SyntheticEvent) => {
    if (route.kind !== 'game' || route.domain !== 'connectDots') {
      const letters = route.kind === 'game' ? route.domain === 'letterPairs'
        : event.target instanceof Element && !!event.target.closest('.portal-grid__item[data-domain="letterPairs"]');
      speechService.unlock(progress.settings, letters);
    }
    soundService.unlock();
    setMediaReady(true);
  }, [progress.settings, route]);

  const updateSettings = (patch: Partial<ToddlerSettings>) => {
    const normalizedPatch = patch.childName === undefined
      ? patch
      : { ...patch, childName: normalizeChildName(patch.childName) };
    setProgress((current) => ({
      ...current,
      updatedAt: Date.now(),
      settings: {
        ...current.settings,
        ...normalizedPatch,
      },
    }));
  };

  const completeRound = (domain: DomainKey) => (round: RecordedRound) => {
    const result = applyRoundResult(progress, domain, round, Date.now());
    setProgress(result.progress);
    return result.summary;
  };

  const resetAll = () => {
    const next = createInitialProgress(prefersReducedMotion, Date.now());
    clearProgress();
    setProgress(next);
  };

  const sharedProps = {
    mediaReady,
    overallStars: progress.totalStars,
    settings: progress.settings,
    speechStatus,
  };

  let content;
  if (route.kind === 'caregiver') {
    content = caregiverUnlocked ? (
      <CaregiverPanel
        onBack={() => navigate('/')}
        onReset={resetAll}
        onUpdateSettings={updateSettings}
        progress={progress}
      />
    ) : (
      <main className="page lock-page">
        <section className="lock-card">
          <h1>האזור הזה נפתח רק בלחיצה ארוכה למבוגרים</h1>
          <p>חוזרים לדף הבית ולוחצים לחיצה ארוכה על גלגל השיניים למשך בערך 3 שניות.</p>
          <button className="primary-button" onClick={() => navigate('/')} type="button">
            חזרה לדף הבית
          </button>
        </section>
      </main>
    );
  } else if (route.kind === 'game' && route.domain === 'connectDots') {
    content = <ConnectDotsGame settings={progress.settings} stickers={progress.dotStickers} savedRun={progress.dotRun}
      onRunChange={dotRun => setProgress(current => ({ ...current, dotRun }))}
      onHintsChange={dotHints => updateSettings({ dotHints })}
      onBack={() => navigate('/')}
      onComplete={(trace, drawingId, runId) => setProgress(current => recordDotDrawing(current, trace, drawingId, runId))} />;
  } else if (route.kind === 'game' && route.domain !== 'connectDots') {
    const domainProgress = progress.domains[route.domain];
    const gameProps = {
      ...sharedProps,
      domainProgress,
      onBack: () => navigate('/'),
      onCompleteRound: completeRound(route.domain),
    };

    content = {
      listening: <ListeningGame {...gameProps} />,
      counting: <CountingGame {...gameProps} />,
      sorting: <SortingGame {...gameProps} />,
      puzzle: <PuzzleGame {...gameProps} />,
      memory: <MemoryGame {...gameProps} />,
      numberPairs: <NumberPairsGame {...gameProps} />,
      letterPairs: <LetterPairsGame {...gameProps} />,
      wordGarden: <WordGardenGame {...gameProps} />,
    }[route.domain];
  } else {
    content = (
      <HomeScreen
        onOpenGame={(domain) => navigate(`/games/${domain}`)}
        settings={progress.settings}
      />
    );
  }

  const routeKey = route.kind === 'game' ? `game:${route.domain}` : route.kind;

  return (
    <div
      className="app-shell"
      onClickCapture={unlockMedia}
      onKeyDownCapture={unlockMedia}
      onPointerDownCapture={unlockMedia}
    >
      <div className="background-orb background-orb--one" aria-hidden="true" />
      <div className="background-orb background-orb--two" aria-hidden="true" />
      <div className="background-orb background-orb--three" aria-hidden="true" />
      <ErrorBoundary resetKey={routeKey} onReset={() => navigate('/')}>
        {content}
      </ErrorBoundary>
      {route.kind === 'home' ? <CaregiverGate onUnlock={() => {
        setCaregiverUnlocked(true);
        navigate('/caregiver');
      }} /> : null}
    </div>
  );
}
