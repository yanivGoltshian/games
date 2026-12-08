import { isDrawingId } from '../domain/dotStickers';
import type { AppProgress } from '../domain/types';

export interface TracePoint {
  readonly x: number;
  readonly y: number;
}

export function dotCountForStage(stage: number): number {
  const count = 5 + 2 * (stage - 1);
  if (!Number.isSafeInteger(stage) || stage < 1 || !Number.isSafeInteger(count)) {
    throw new RangeError('A drawing stage must be a positive integer with a representable dot count.');
  }
  return count;
}

/** Points and radius are in the same board-local coordinate system as pointer samples. */
export function createDotLayout(stage: number, dots: readonly TracePoint[], hitRadius: number) {
  if (dots.length !== dotCountForStage(stage)) throw new RangeError('Incorrect dot count for this stage.');
  if (!(hitRadius > 0) || !Number.isFinite(hitRadius)) throw new RangeError('Invalid dot hit radius.');
  if (dots.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) {
    throw new RangeError('Dot coordinates must be finite.');
  }
  return { stage, dots, hitRadius } as const;
}

export interface DotTraceState {
  stage: number;
  phase: 'tracing' | 'complete';
  confirmed: number;
  pointer: { id: number; last: TracePoint } | null;
}

export function createDotTraceState(stage = 1): DotTraceState {
  dotCountForStage(stage);
  return { stage, phase: 'tracing', confirmed: 0, pointer: null };
}

export function nextUncollectedDotStage(profile: AppProgress): number {
  return profile.dotStickers.length + 1;
}

export function recordDotDrawing(
  profile: AppProgress,
  trace: DotTraceState,
  drawingId: string,
  now = Date.now(),
): AppProgress {
  if (!isDrawingId(drawingId)) throw new TypeError('Expected a stable drawing ID.');
  if (trace.phase !== 'complete' || trace.stage !== nextUncollectedDotStage(profile)
    || trace.confirmed !== dotCountForStage(trace.stage) || profile.dotStickers.includes(drawingId)) {
    return profile;
  }
  return {
    ...profile,
    updatedAt: now,
    totalStars: profile.totalStars + 1,
    dotStickers: [...profile.dotStickers, drawingId],
  };
}

type TraceAction =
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
  if (lengthSquared === 0 || outside <= 0) return;
  const projection = -(x * dx + y * dy);
  const discriminant = projection * projection - lengthSquared * outside;
  if (projection < 0 || discriminant < 0) return;
  const entry = (projection - Math.sqrt(discriminant)) / lengthSquared;
  return entry >= 0 && entry <= 1 ? entry : undefined;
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

  if (action.type === 'down') {
    if (!action.isPrimary || state.pointer) return state;
    const anchor = layout.dots[Math.max(0, state.confirmed - 1)]!;
    const distance = Math.hypot(action.at.x - anchor.x, action.at.y - anchor.y);
    if (!(distance <= layout.hitRadius)) return state;
    return { ...state, confirmed: Math.max(1, state.confirmed), pointer: { id: action.pointerId, last: action.at } };
  }

  if (!state.pointer || action.pointerId !== state.pointer.id) return state;
  if (action.type === 'cancel') return { ...state, pointer: null };

  let confirmed = state.confirmed;
  let previousEntry = -1;
  while (confirmed < layout.dots.length) {
    const entry = circleEntry(state.pointer.last, action.at, layout.dots[confirmed]!, layout.hitRadius);
    if (entry === undefined || entry <= previousEntry) break;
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
