import { describe, expect, it } from 'vitest';
import { createDotLayout, createDotTraceState, dotCountForStage, reduceDotTrace } from './connectDotsState';

const point = (x: number, y = 0) => ({ x, y });
const line = (count: number) => Array.from({ length: count }, (_, i) => point(50 * i));
const board = createDotLayout(1, line(5), 24);
const empty = createDotTraceState();
const down = (x: number, id = 1, primary = true) => (
  { type: 'down', pointerId: id, isPrimary: primary, at: point(x) } as const
);
const move = (x: number, y = 0, id = 1) => ({ type: 'move', pointerId: id, at: point(x, y) } as const);

describe('connect-the-dots rules', () => {
  it('accepts a wide first target and every ordered crossing in a sparse swipe', () => {
    expect(reduceDotTrace(empty, down(25), board)).toBe(empty);
    expect(reduceDotTrace(empty, down(50), board)).toBe(empty);
    const start = reduceDotTrace(empty, down(-24), board);
    expect(start.confirmed).toBe(1);
    const middle = reduceDotTrace(start, move(130), board);
    expect(middle.confirmed).toBe(4);
    const finish = reduceDotTrace(middle, move(225), board);
    expect(finish).toMatchObject({ phase: 'complete', confirmed: 5, pointer: null });
  });

  it('never credits a skipped dot retroactively when the same swipe reaches the expected dot later', () => {
    const folded = createDotLayout(1, [0, 100, 50, 150, 200].map(x => point(x)), 20);
    const start = reduceDotTrace(empty, down(0), folded);
    const pastBoth = reduceDotTrace(start, move(160), folded);
    expect(pastBoth.confirmed).toBe(2);
    expect(reduceDotTrace(pastBoth, move(40), folded).confirmed).toBe(3);
  });

  it('credits a tangential crossing but not a parallel near miss', () => {
    const start = reduceDotTrace(empty, down(0), board);
    for (const [offset, confirmed] of [[24, 2], [25, 1]] as const) {
      const elevated = reduceDotTrace(start, move(0, offset), board);
      expect(reduceDotTrace(elevated, move(75, offset), board).confirmed).toBe(confirmed);
    }
  });

  it('accepts a deliberate approach in overlapping 48px targets but never a stationary sample or a retreat', () => {
    const dense = createDotLayout(1, [0, 15, 30, 45, 60].map(x => point(x)), 24);
    const start = reduceDotTrace(empty, down(0), dense);
    const still = reduceDotTrace(start, move(0), dense);
    expect(still.confirmed).toBe(1);
    const away = reduceDotTrace(still, move(-2), dense);
    expect(away.confirmed).toBe(1);
    expect(reduceDotTrace(away, move(15), dense).confirmed).toBe(2);
  });

  it('breaks a continuous swipe at a new stroke and requires a fresh press on its starting dot', () => {
    const split = createDotLayout(1, line(5), 24, [0, 2]);
    const first = reduceDotTrace(reduceDotTrace(empty, down(0), split), move(225), split);
    expect(first).toMatchObject({ confirmed: 2, pointer: null });
    expect(reduceDotTrace(first, move(100), split)).toBe(first);
    expect(reduceDotTrace(first, down(50), split)).toBe(first);
    const third = reduceDotTrace(first, down(100), split);
    expect(third.confirmed).toBe(3);
    expect(reduceDotTrace(third, move(225), split)).toMatchObject({ phase: 'complete', confirmed: 5 });
  });

  it('applies the same strict order to keyboard and assistive activation', () => {
    expect(reduceDotTrace(empty, { type: 'activate', number: 2 }, board)).toBe(empty);
    const touching = reduceDotTrace(empty, down(0), board);
    expect(reduceDotTrace(touching, { type: 'activate', number: 2 }, board)).toBe(touching);
    const finished = [1, 2, 3, 4, 5].reduce((state, number) => reduceDotTrace(state, { type: 'activate', number }, board), empty);
    expect(finished).toMatchObject({ phase: 'complete', confirmed: 5, pointer: null });
  });

  it('does not shortcut an off-axis target on a diagonal swipe to the final dot', () => {
    const path = createDotLayout(1, [point(0), point(60, 85), point(110, 110), point(160, 160), point(210, 210)], 12);
    const start = reduceDotTrace(empty, down(0), path);
    const shortcut = reduceDotTrace(start, move(220, 220), path);
    expect(shortcut).toMatchObject({ confirmed: 1, phase: 'tracing' });
    const corrected = reduceDotTrace(shortcut, move(60, 85), path);
    expect(corrected.confirmed).toBe(2);
    const third = reduceDotTrace(corrected, move(110, 110), path);
    expect(reduceDotTrace(third, move(220, 220), path)).toMatchObject({ confirmed: 5, phase: 'complete' });
  });

  it('ignores a secondary finger, including its movement, release and cancellation', () => {
    expect(reduceDotTrace(empty, down(0, 2, false), board)).toBe(empty);
    const start = reduceDotTrace(empty, down(0), board);
    expect(reduceDotTrace(start, down(0, 2), board)).toBe(start);
    expect(reduceDotTrace(start, move(225, 0, 2), board)).toBe(start);
    expect(reduceDotTrace(start, { type: 'up', at: point(225), pointerId: 2 }, board)).toBe(start);
    expect(reduceDotTrace(start, { type: 'cancel', pointerId: 2 }, board)).toBe(start);
  });

  it.each(['up', 'cancel'] as const)('preserves accepted dots on %s and resumes only from the last dot', type => {
    const start = reduceDotTrace(empty, down(0), board);
    const middle = reduceDotTrace(start, move(55), board);
    const stopped = reduceDotTrace(middle, type === 'up'
      ? { type, pointerId: 1, at: point(55) }
      : { type, pointerId: 1 }, board);
    expect(stopped).toMatchObject({ confirmed: 2, pointer: null });
    expect(reduceDotTrace(stopped, move(225), board)).toBe(stopped);
    expect(reduceDotTrace(stopped, down(100), board)).toBe(stopped);
    expect(reduceDotTrace(stopped, down(0), board)).toBe(stopped);
    const resumed = reduceDotTrace(stopped, down(55, 3), board);
    expect(resumed.confirmed).toBe(2);
    expect(reduceDotTrace(resumed, move(100, 0, 3), board).confirmed).toBe(3);
  });

  it('uses the final lift position, awards completion once, and ignores stale advance callbacks', () => {
    const next = { type: 'advance', completedStage: 1 } as const;
    const start = reduceDotTrace(empty, down(0), board);
    expect(reduceDotTrace(start, next, board)).toBe(start);
    const lifted = { type: 'up', pointerId: 1, at: point(225) } as const;
    const won = reduceDotTrace(start, lifted, board);
    expect(won.phase).toBe('complete');
    expect(reduceDotTrace(won, lifted, board)).toBe(won);
    const stageTwo = reduceDotTrace(won, next, board);
    expect(stageTwo).toEqual({ stage: 2, confirmed: 0, phase: 'tracing', pointer: null });
    expect(reduceDotTrace(stageTwo, next, board)).toBe(stageTwo);
    const boardTwo = createDotLayout(2, line(7), 24);
    const wonTwo = reduceDotTrace(reduceDotTrace(stageTwo, down(0), boardTwo), move(325), boardTwo);
    expect(wonTwo).toMatchObject({ phase: 'complete', confirmed: 7 });
    expect(reduceDotTrace(wonTwo, next, boardTwo)).toBe(wonTwo);
    expect(reduceDotTrace(wonTwo, { type: 'advance', completedStage: 2 }, boardTwo).stage).toBe(3);
  });

  it('requires 5, 7, 9 and two more dots per subsequent stage without capping later drawings', () => {
    expect([1, 2, 3, 4, 5, 6, 12, 13].map(dotCountForStage)).toEqual([5, 7, 9, 11, 13, 15, 27, 29]);
    const late = createDotLayout(13, line(29), 24);
    const start = reduceDotTrace(createDotTraceState(13), down(0), late);
    const notYet = reduceDotTrace(start, move(650), late);
    expect(notYet).toMatchObject({ confirmed: 14, phase: 'tracing' });
    expect(reduceDotTrace(notYet, move(1425), late)).toMatchObject({ confirmed: 29, phase: 'complete' });
  });

  it('rejects invalid stages, incomplete layouts and unusable hit geometry', () => {
    for (const stage of [0, 1.5, NaN, Number.MAX_SAFE_INTEGER]) expect(() => dotCountForStage(stage)).toThrow(RangeError);
    expect(() => createDotLayout(6, line(13), 24)).toThrow(/count/);
    expect(() => createDotLayout(1, line(5), 0)).toThrow(/radius/);
    expect(() => createDotLayout(1, [...line(4), point(Infinity)], 24)).toThrow(/finite/);
    for (const starts of [[], [1], [0, 3, 2], [0, 5], [0, 2.5]]) {
      expect(() => createDotLayout(1, line(5), 24, starts)).toThrow(/stroke starts/i);
    }
  });
});
