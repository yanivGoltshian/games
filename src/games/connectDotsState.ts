import { DOT_DRAWINGS } from '../content/dotDrawings';
import { collectedDotCount } from '../domain/dotStickers';
import type { AppProgress } from '../domain/types';

export interface TracePoint {
  readonly x: number;
  readonly y: number;
}

function validateStage(stage: number) {
  if (!Number.isSafeInteger(stage) || stage < 1) throw new RangeError('Expected a positive stage number.');
}

/** Points and radius are in the same board-local coordinate system as pointer samples. */
export function createDotLayout(stage: number, dots: readonly TracePoint[], hitRadius: number, starts: readonly number[] = [0], marks = dots) {
  validateStage(stage);
  if (dots.length < 2 || dots.length > 20) throw new RangeError('Drawing dot count must be between 2 and 20.');
  if (!(hitRadius > 0) || !Number.isFinite(hitRadius)) throw new RangeError('Invalid dot hit radius.');
  if (dots.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) {
    throw new RangeError('Dot coordinates must be finite.');
  }
  if (starts[0] !== 0 || starts.length !== 1) throw new RangeError('A drawing must have one continuous stroke.');
  return { stage, dots, hitRadius, starts, marks } as const;
}

export interface DotTraceState {
  stage: number;
  phase: 'tracing' | 'complete';
  confirmed: number;
  pointer: { id: number; last: TracePoint } | null;
}

export function createDotTraceState(stage = 1): DotTraceState {
  validateStage(stage);
  return { stage, phase: 'tracing', confirmed: 0, pointer: null };
}

export function recordDotDrawing(
  profile: AppProgress,
  trace: DotTraceState,
  drawingId: string,
  runId: string,
  now = Date.now(),
): AppProgress {
  const run = profile.dotRun;
  if (!run || run.id !== runId || run.completed + 1 !== trace.stage || run.order[run.completed] !== drawingId
    || trace.phase !== 'complete' || trace.confirmed !== DOT_DRAWINGS.find(d => d.id === drawingId)?.points.length) return profile;
  const earned = !profile.dotStickers.includes(drawingId);
  return {
    ...profile,
    updatedAt: now,
    dotRun: { ...run, completed: run.completed + 1 },
    totalStars: profile.totalStars + Number(earned),
    dotStickers: earned ? [...profile.dotStickers, drawingId] : profile.dotStickers,
    dotStickerPoints: collectedDotCount(profile) + (earned ? trace.confirmed : 0),
  };
}

type TraceAction =
  | { type: 'activate'; number: number }
  | { type: 'down'; pointerId: number; isPrimary: boolean; at: TracePoint }
  | { type: 'move' | 'up'; pointerId: number; at: TracePoint }
  | { type: 'cancel'; pointerId: number }
  | { type: 'advance'; completedStage: number };

// First entry into the hit circle, as a fraction of this pointer segment.
// Starting inside is not a new entry (e.g. lingering on an out-of-order dot).
function circleEntry(from: TracePoint, to: TracePoint, dot: TracePoint, radius: number): number | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const x = from.x - dot.x;
  const y = from.y - dot.y;
  const lengthSquared = dx * dx + dy * dy;
  const outside = x * x + y * y - radius * radius;
  if (lengthSquared === 0 || outside < -1e-8) return;
  const projection = -(x * dx + y * dy);
  if (Math.abs(outside) <= 1e-8) return projection > 0 ? 0 : undefined;
  const discriminant = projection * projection - lengthSquared * outside;
  if (projection < 0 || discriminant < 0) return;
  const entry = (projection - Math.sqrt(discriminant)) / lengthSquared;
  return entry >= 0 && entry <= 1 + 1e-10 ? Math.min(entry, 1) : undefined;
}

export function reduceDotTrace(
  state: DotTraceState,
  action: TraceAction,
  layout: ReturnType<typeof createDotLayout>,
): DotTraceState {
  if (layout.stage !== state.stage) return state;
  if (action.type === 'advance') {
    return state.phase === 'complete' && action.completedStage === state.stage
      ? createDotTraceState(state.stage + 1)
      : state;
  }
  if (state.phase === 'complete') return state;

  if (action.type === 'activate') {
    if (state.pointer || action.number !== state.confirmed + 1) return state;
    return { ...state, confirmed: action.number, phase: action.number === layout.dots.length ? 'complete' : 'tracing' };
  }
  if (action.type === 'down') {
    if (!action.isPrimary || state.pointer) return state;
    const index = Math.max(0, state.confirmed - 1);
    if (![layout.dots[index]!, layout.marks[index]!].some(p => Math.hypot(action.at.x - p.x, action.at.y - p.y) <= layout.hitRadius)) return state;
    return { ...state, confirmed: Math.max(1, state.confirmed), pointer: { id: action.pointerId, last: action.at } };
  }

  if (!state.pointer || action.pointerId !== state.pointer.id) return state;
  if (action.type === 'cancel') return { ...state, pointer: null };

  let confirmed = state.confirmed;
  let previousEntry = -1;
  while (confirmed < layout.dots.length) {
    const previousMark = layout.marks[confirmed - 1]!, previousBadge = layout.dots[confirmed - 1]!;
    const targets = [layout.marks[confirmed]!, layout.dots[confirmed]!];
    const distanceToEnd = (p: TracePoint) => Math.hypot(action.at.x - p.x, action.at.y - p.y);
    const lastDistance = Math.min(distanceToEnd(previousMark), distanceToEnd(previousBadge));
    // A child's finger can rest on either the previous number or its paper
    // landmark. Crossing a displaced neighbor on that approach isn't a new step.
    if (previousEntry >= 0 && lastDistance < layout.hitRadius / 2 && lastDistance < Math.min(...targets.map(distanceToEnd))) break;
    let entry = Infinity;
    for (const next of targets) {
      // Honor the paper landmark as well as a displaced number. Nearby
      // landmarks have smaller cores so resting on one cannot earn its neighbor.
      const spacing = Math.min(Math.hypot(next.x - previousMark.x, next.y - previousMark.y), Math.hypot(next.x - previousBadge.x, next.y - previousBadge.y));
      const radius = Math.min(layout.hitRadius, spacing / 2);
      const t = circleEntry(state.pointer.last, action.at, next, radius);
      if (t !== undefined && t > previousEntry) entry = Math.min(entry, t);
    }
    if (!Number.isFinite(entry)) break;
    previousEntry = entry;
    confirmed++;
  }
  const complete = confirmed === layout.dots.length;
  return {
    ...state,
    phase: complete ? 'complete' : 'tracing',
    confirmed,
    pointer: complete || action.type === 'up' ? null : { id: action.pointerId, last: action.at },
  };
}
