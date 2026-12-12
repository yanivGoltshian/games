import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { HomeIconArt, RestartIconArt, SpeakerIconArt, StarIconArt } from '../art/controls';
import { DotDrawingArt } from '../art/DotDrawingArt';
import { useMeasuredSize } from '../components/useMeasuredSize';
import { DOT_ARCHIVED_STICKERS, DOT_DRAWINGS, DOT_PAPER } from '../content/dotDrawings';
import { DOT_ENCOURAGEMENT, getDotNumberSpeech } from '../content/dotSpeech';
import { createDotRun } from '../domain/dotRun';
import type { DotRun, ToddlerSettings } from '../domain/types';
import { useAppLifecycle } from '../platform/useAppLifecycle';
import { createDotTraceState, reduceDotTrace, type DotTraceState } from './connectDotsState';
import { placeDotBoard, visibleDotLabels } from './dotBoardLayout';
import { useDotAudio } from './useDotAudio';
import { nextFeedbackKey, shortFeedback } from '../content/shortFeedback';
import { stageDrawing } from './stageDrawing';
import './connectDots.css';

type Props = {
  settings: ToddlerSettings;
  stickers: readonly string[];
  savedRun: DotRun | undefined;
  onRunChange: (run: DotRun) => void;
  onComplete: (trace: DotTraceState, id: string, runId: string) => void;
  onBack: () => void;
  onHintsChange: (enabled: boolean) => void;
};
type Drawing = (typeof DOT_DRAWINGS)[number];
const revealMs = 4200;

type StickerEntry = Drawing | (typeof DOT_ARCHIVED_STICKERS)[number];
const albumEntries: readonly StickerEntry[] = [...DOT_DRAWINGS, ...DOT_ARCHIVED_STICKERS];
function Sticker({ drawing }: { drawing: StickerEntry }) {
  return <svg viewBox="0 0 640 420" aria-hidden="true">
    <g transform="scale(6.4 4.2)"><DotDrawingArt id={drawing.id} mode="sticker" reducedMotion /></g>
  </svg>;
}

export function ConnectDotsGame({ settings, stickers, savedRun, onRunChange, onComplete, onBack, onHintsChange }: Props) {
  const [initial] = useState(() => savedRun ?? createDotRun(stickers));
  const run = savedRun ?? initial;
  useEffect(() => { if (!savedRun) onRunChange(initial); }, [savedRun, initial, onRunChange]);
  const [visit, setVisit] = useState(() => ({ stage: Math.min(run.completed + 1, run.order.length), key: 0, replay: false }));
  const [album, setAlbum] = useState(run.completed === run.order.length);
  const subject = DOT_DRAWINGS.find(d => d.id === run.order[visit.stage - 1])!;
  const drawing = useMemo(() => stageDrawing(subject, visit.stage), [subject, visit.stage]);
  const [gain, setGain] = useState(1);
  const volume = settings.quietMode ? 0 : settings.soundLevel * gain;
  const guided = settings.dotHints !== false;
  const open = (stage: number, replay: boolean) => {
    setVisit(previous => ({ stage, key: previous.key + 1, replay }));
    setAlbum(false);
  };
  const advance = () => {
    if (visit.replay || visit.stage === run.order.length) setAlbum(true);
    else open(visit.stage + 1, false);
  };
  return <main className="page living-dots" dir="rtl" lang="he" aria-label="מחברים נקודות לחיים"
    data-motion={settings.reducedMotion ? 'reduced' : 'full'}>
    <header className="living-dots__rail">
      <div className="living-dots__tools">
        <button type="button" className="living-dots__round-button" onClick={onBack} aria-label="חזרה לבית"><HomeIconArt /></button>
        <button type="button" className="living-dots__small" onClick={() => {
          if (!window.confirm('להתחיל סבב ציורים חדש? הכוכבים והמדבקות יישארו באוסף.')) return;
          onRunChange(createDotRun([], run.order[0]));
          open(1, false);
        }}>סבב חדש</button>
      </div>
      <h1>{album ? 'אוסף הציורים שלי' : `שלב ${visit.stage}`}</h1>
      <div className="living-dots__tools">
      {!album && <button type="button" className="living-dots__round-button" aria-label="רמזים למספר הבא"
        aria-pressed={guided} title={guided ? 'כיבוי רמזים' : 'הפעלת רמזים'} onClick={() => onHintsChange(!guided)}>
        <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 22c0-4-4-5-4-10a8 8 0 0 1 16 0c0 5-4 6-4 10z" fill={guided ? '#ffe09c' : 'none'} />
          <path d="M13 25h6m-5 3h4" />{!guided && <path d="m4 28 24-24" />}
        </svg>
      </button>}
      <button type="button" className="living-dots__round-button" data-muted={!volume}
        disabled={settings.quietMode || settings.soundLevel === 0}
        aria-label={!volume ? 'הפעלת הצליל' : gain === 1 ? 'הנמכת הצליל' : 'השתקה'}
        onClick={() => setGain(value => value === 1 ? 0.4 : value ? 0 : 1)}>
        <SpeakerIconArt />{!volume && <i aria-hidden="true" />}
      </button></div>
    </header>
    <DrawingRound key={`${run.id}:${visit.key}`} stage={visit.stage} drawing={drawing}
      paused={album} volume={volume} guided={guided} settings={settings}
      reducedMotion={settings.reducedMotion} onComplete={(trace, id) => { if (!visit.replay) onComplete(trace, id, run.id); }} onAdvance={advance}
      onRestart={() => open(visit.stage, visit.replay)} onAlbum={() => setAlbum(true)}
      collected={stickers.length} nextIsAlbum={visit.replay || visit.stage === run.order.length} />
    {album && <section className="living-dots__album" aria-label="אוסף המדבקות">
      <p>{!stickers.length ? 'הציור הראשון שלך מחכה להתעורר!' : `${stickers.length} ציורים התעוררו לחיים`}</p>
      <ul>{albumEntries.filter(d => stickers.includes(d.id)).map(d => {
        const replayId = 'replayId' in d ? d.replayId : d.id;
        const sticker = <><Sticker drawing={d} /><span>{d.nameHe}</span></>;
        return <li key={d.id}>{replayId ? <button type="button" onClick={() => open(run.order.indexOf(replayId) + 1, true)}
          aria-label={`לשחק שוב: ${d.nameHe}`}>{sticker}</button> : <div>{sticker}</div>}</li>;
      })}</ul>
      {run.completed < run.order.length && <button className="living-dots__next" type="button" onClick={() => {
        if (visit.stage === run.completed + 1 && !visit.replay) setAlbum(false);
        else open(run.completed + 1, false);
      }}>ממשיכים לצייר</button>}
    </section>}
  </main>;
}

function DrawingRound({ stage, drawing, paused, volume, guided, settings, reducedMotion, onComplete, onAdvance, onRestart, onAlbum, collected, nextIsAlbum }: {
  stage: number; drawing: Drawing; paused: boolean; volume: number; guided: boolean; reducedMotion: boolean; collected: number; nextIsAlbum: boolean;
  settings: ToddlerSettings;
  onComplete: (trace: DotTraceState, id: string) => void; onAdvance: () => void; onRestart: () => void; onAlbum: () => void;
}) {
  const [trace, setTrace] = useState(() => createDotTraceState(stage));
  const [praise, setPraise] = useState('');
  const current = useRef(trace);
  const area = useRef<HTMLDivElement>(null);
  const size = useMeasuredSize(area, !paused);
  const board = useMemo(() => placeDotBoard(stage, drawing.points, drawing.starts, Math.max(1, size.width), Math.max(1, size.height)),
    [stage, drawing, size.width, size.height]);
  const { layout, anchors } = board;
  const labels = useMemo(() => visibleDotLabels(layout.dots, trace.confirmed, guided), [layout, trace.confirmed, guided]);
  const audio = useDotAudio(volume, guided, drawing.soundId);
  const cancelAudio = audio.cancel;
  const lifecycle = useAppLifecycle();
  const active = !paused && lifecycle === 'foreground';
  const [guide, setGuide] = useState(false);
  const next = layout.dots[trace.confirmed];
  const complete = trace.phase === 'complete';
  const [departing, setDeparting] = useState(false);
  const [advanceRequested, requestAdvance] = useState(false);
  const departureStarted = useRef(false);
  const commit = (state: DotTraceState) => { current.current = state; setTrace(state); };
  const cancelFinger = useCallback(() => {
    if (current.current.pointer) { current.current = { ...current.current, pointer: null }; setTrace(current.current); }
  }, []);
  useLayoutEffect(cancelFinger, [board, cancelFinger]);
  useEffect(() => {
    if (!active) { cancelFinger(); cancelAudio(); }
  }, [active, cancelAudio, cancelFinger]);

  const act = (action: Parameters<typeof reduceDotTrace>[1]) => {
    if (!active) return;
    const before = current.current;
    const after = reduceDotTrace(before, action, layout);
    if (before === after) return;
    commit(after);
    if (after.phase === 'complete' && before.phase !== 'complete') {
      const key = nextFeedbackKey(!nextIsAlbum);
      const acknowledgement = shortFeedback(key, settings);
      setPraise(acknowledgement.text);
      audio.celebrate({ text: getDotNumberSpeech(after.confirmed).he,
        after: { text: key, locale: acknowledgement.locale, praise: true, deadline: performance.now() + revealMs } });
      onComplete(after, drawing.id);
    } else if (after.confirmed > before.confirmed) {
      setGuide(false);
      audio.start();
      void audio.say({ text: getDotNumberSpeech(after.confirmed).he,
        ...(guided && after.confirmed === layout.dots.length - 1 ? { after: { text: DOT_ENCOURAGEMENT.oneLeft.he, hint: true } } : {}) });
    }
  };
  const advance = () => {
    if (!active) return;
    const after = reduceDotTrace(current.current, { type: 'advance', completedStage: stage }, layout);
    if (after === current.current) return;
    current.current = after;
    audio.cancel();
    onAdvance();
  };
  const latest = useRef({ advance, audio });
  useLayoutEffect(() => { latest.current = { advance, audio }; });
  useEffect(() => {
    if (!complete || !active) return;
    const timer = setTimeout(() => requestAdvance(true), revealMs);
    return () => clearTimeout(timer);
  }, [active, complete]);
  useEffect(() => {
    if (!active || !advanceRequested) return;
    if (departureStarted.current) { latest.current.advance(); return; }
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const start = () => {
      if (disposed) return;
      departureStarted.current = true;
      const duration = latest.current.audio.playDeparture();
      setDeparting(true);
      timer = setTimeout(() => latest.current.advance(), Math.max(reducedMotion ? 0 : 750, duration * 1000 + (duration ? 80 : 0)));
    };
    // Let admitted words finish, but never strand the board on a suspended
    // audio clock or delayed network request. Manual and automatic use one exit.
    const grace = new Promise<void>(resolve => { timer = setTimeout(resolve, 2100); });
    void Promise.race([latest.current.audio.beforeDeparture(), grace]).then(() => {
      if (disposed) return;
      clearTimeout(timer);
      timer = setTimeout(start, Math.min(1800, latest.current.audio.remainingWordMs()));
    });
    return () => { disposed = true; clearTimeout(timer); setDeparting(false); };
  }, [active, advanceRequested, reducedMotion]);

  const sample = (event: { clientX: number; clientY: number }, rect: DOMRect) =>
    ({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (current.current.pointer?.id !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const point of [...samples, event]) {
      if (current.current.pointer?.id !== event.pointerId) break;
      const before = current.current.confirmed;
      const at = sample(point, rect);
      act({ type: 'move', pointerId: event.pointerId, at });
      if (before === current.current.confirmed && layout.dots.some((dot, i) => i > before && Math.hypot(dot.x - at.x, dot.y - at.y) < 20)) {
        setGuide(true);
      }
    }
  };
  const paperTransform = `translate(${board.x},${board.y}) scale(${board.artWidth / DOT_PAPER.width},${board.artHeight / DOT_PAPER.height})`;
  const ink = complete ? drawing.outline : drawing.segments.slice(0, trace.confirmed).join(' ');
  const activateNumber = (number: number) => {
    act({ type: 'activate', number });
    if (current.current.confirmed !== number) return;
    requestAnimationFrame(() => {
      const round = area.current?.parentElement;
      const target = round?.querySelector<SVGElement | HTMLButtonElement>('.living-dots__next, [data-next="true"]');
      if (target) target.focus();
      else if (!round?.contains(document.activeElement)) area.current?.focus();
    });
  };
  const last = anchors[trace.confirmed - 1];
  return <section className="living-dots__round" hidden={paused} data-stage={stage} data-drawing={drawing.id}
    data-count={drawing.points.length} data-confirmed={trace.confirmed} data-phase={trace.phase} aria-label={`ציור ${stage}`}>
    <div ref={area} className="living-dots__surface" tabIndex={-1}>
      <svg className="living-dots__board" width="100%" height="100%" aria-label="לוח חיבור הנקודות"
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary || complete) return;
          const at = sample(event, event.currentTarget.getBoundingClientRect());
          act({ type: 'down', pointerId: event.pointerId, isPrimary: true, at });
          if (current.current.pointer?.id === event.pointerId) event.currentTarget.setPointerCapture(event.pointerId);
          else if (!current.current.pointer) setGuide(true);
        }}
        onPointerMove={move}
        onPointerUp={event => act({ type: 'up', pointerId: event.pointerId, at: sample(event, event.currentTarget.getBoundingClientRect()) })}
        onPointerCancel={event => act({ type: 'cancel', pointerId: event.pointerId })}
        onLostPointerCapture={event => act({ type: 'cancel', pointerId: event.pointerId })}>
        <g transform={`translate(${board.x},${board.y}) scale(${board.artWidth / 100},${board.artHeight / 100})`}>
          <g className={departing ? 'living-dots__departure' : undefined}>
            <DotDrawingArt id={drawing.id} mode={complete ? 'reveal' : 'hint'} reducedMotion={reducedMotion} />
          </g>
        </g>
        <g className={complete ? 'living-dots__finished-ink' : undefined} aria-hidden="true">
          <path d={ink} transform={paperTransform} vectorEffect="non-scaling-stroke" className="living-dots__ink" />
          {last && trace.pointer && !layout.starts.includes(trace.confirmed) &&
            <path d={`M${last.x},${last.y}L${trace.pointer.last.x},${trace.pointer.last.y}`} className="living-dots__tether" />}
        </g>
        {!complete && layout.dots.map((point, index) => {
          const isNext = index === trace.confirmed, anchor = anchors[index]!;
          const isResume = !trace.pointer && index === trace.confirmed - 1 && !layout.starts.includes(trace.confirmed);
          if (!labels.has(index)) return <circle key={index} cx={anchor.x} cy={anchor.y} r="3.5"
            fill={index < trace.confirmed ? '#0c6375' : '#659994'} aria-hidden="true" />;
          const selectable = guided ? isNext : index >= trace.confirmed;
          return <g key={index} className="living-dots__dot" data-number={index + 1} data-next={guided && isNext}
            data-done={index < trace.confirmed} data-resume={isResume} role="button" tabIndex={selectable ? 0 : -1}
            aria-label={`נקודה ${index + 1}`} aria-disabled={!selectable}
            onClick={event => {
              if (event.detail === 0 && isNext) activateNumber(index + 1);
            }}
            onKeyDown={event => {
              if ((event.key === 'Enter' || event.key === ' ') && isNext && !event.repeat) {
                event.preventDefault();
                activateNumber(index + 1);
              }
            }}>
            {Math.hypot(anchor.x - point.x, anchor.y - point.y) > 0.1 &&
              <path d={`M${anchor.x},${anchor.y}L${point.x},${point.y}`} stroke="#6b9692" strokeWidth="2" />}
            <circle className="living-dots__hit" cx={point.x} cy={point.y} r={layout.hitRadius} fill="transparent" />
            {(guided && isNext || isResume) && <circle className="living-dots__halo" cx={point.x} cy={point.y} r="23" />}
            <circle className="living-dots__badge" cx={point.x} cy={point.y} r={stage <= 3 ? 19 : 17} />
            <text x={point.x} y={point.y} dominantBaseline="central" textAnchor="middle">{index + 1}</text>
          </g>;
        })}
      </svg>
      {complete && <div className="living-dots__victory" role="status"><StarIconArt /><strong>{praise}</strong><StarIconArt /></div>}
    </div>
    <footer className="living-dots__footer">
      <button type="button" className="living-dots__small" onClick={onAlbum} aria-label={`אוסף המדבקות, ${collected} ציורים`}>
        <StarIconArt /><span>{collected}</span>
      </button>
      <div className="living-dots__status" aria-live="polite">
        {complete ? <><b>{drawing.nameHe}</b><span>חיברת {trace.confirmed} נקודות!</span></>
          : !guided ? <b>מחברים את המספרים לפי הסדר</b>
          : <><b>{!trace.confirmed ? 'מתחילים בנקודה 1' : guide ? `נחפש את ${trace.confirmed + 1}` : `נמשיך למספר ${trace.confirmed + 1}`}</b>
          {!trace.pointer && trace.confirmed > 0 && next && !layout.starts.includes(trace.confirmed) &&
            <span>ממשיכים מנקודה {trace.confirmed}</span>}</>}
      </div>
      {complete ? <button type="button" className="living-dots__next" onClick={() => requestAdvance(true)}>{nextIsAlbum ? 'לאוסף שלי' : 'לציור הבא'}</button>
        : <button type="button" className="living-dots__small" onClick={onRestart} aria-label="התחלה מחדש"><RestartIconArt /></button>}
    </footer>
  </section>;
}
