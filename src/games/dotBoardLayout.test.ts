import { describe, expect, it } from 'vitest';
import { DOT_DRAWINGS } from '../content/dotDrawings';
import { createDotTraceState, reduceDotTrace } from './connectDotsState';
import { placeDotBoard, visibleDotLabels } from './dotBoardLayout';

describe('physical drawing boards', () => {
  it.each([[320, 420], [568, 210], [1280, 674]])('keeps each live label and 48px current target readable and reachable on %i × %i', (width, height) => {
    expect(DOT_DRAWINGS).toHaveLength(28);
    for (const [i, drawing] of DOT_DRAWINGS.entries()) {
      const { layout, artWidth, artHeight } = placeDotBoard(i + 1, drawing.points, drawing.starts, width, height);
      expect(artWidth / artHeight).toBeCloseTo(640 / 420);
      const { dots, hitRadius } = layout;
      expect(hitRadius).toBeGreaterThanOrEqual(24);
      if (width === 320 && drawing.id === 'weather') expect(visibleDotLabels(dots, 20).size).toBeLessThanOrEqual(5);
      for (let next = 0; next < dots.length; next++) {
        const independent = [...visibleDotLabels(dots, next, false)];
        expect(independent).toContain(next);
        if (next < dots.length - 1) {
          expect(independent.some(i => i > next), `${drawing.id}: alternative to ${next + 1}`).toBe(true);
        }
        const visible = [...visibleDotLabels(dots, next)];
        expect(visible).toContain(next);
        if (next && !layout.starts.includes(next)) expect(visible).toContain(next - 1);
        const target = dots[next]!;
        expect(Math.min(target.x, target.y, width - target.x, height - target.y)).toBeGreaterThanOrEqual(hitRadius);
        for (const [index, a] of visible.entries()) {
          expect(visible.slice(index + 1).every(b => Math.hypot(dots[a]!.x - dots[b]!.x, dots[a]!.y - dots[b]!.y) >= 48)).toBe(true);
        }
      }
      if (i === 0) expect(visibleDotLabels(dots, 0).size).toBe(5);
      let trace = createDotTraceState(i + 1);
      for (const [j, at] of dots.entries()) {
        trace = reduceDotTrace(trace, layout.starts.includes(j) ? { type: 'down', at, pointerId: 1, isPrimary: true } :
          { type: 'move', at, pointerId: 1 }, layout);
        expect(trace.confirmed, `${drawing.id}, dot ${j + 1}`).toBe(j + 1);
      }
      expect(trace.phase).toBe('complete');
    }
  });

  it('can deliberately cross adjacent targets on the real unspread weather contour without free stationary credit', () => {
    const weather = DOT_DRAWINGS.at(-1)!;
    expect(weather.id).toBe('weather');
    const { anchors, layout } = placeDotBoard(28, weather.points, weather.starts, 320, 420);
    const close = anchors.findIndex((a, i) => i > 0 && !layout.starts.includes(i) &&
      Math.hypot(a.x - anchors[i - 1]!.x, a.y - anchors[i - 1]!.y) < layout.hitRadius);
    expect(close).toBeGreaterThan(0);
    const previous = anchors[close - 1]!;
    const trace = { ...createDotTraceState(28), confirmed: close, pointer: { id: 1, last: previous } };
    const unspread = { ...layout, dots: anchors };
    expect(reduceDotTrace(trace, { type: 'move', pointerId: 1, at: previous }, unspread).confirmed).toBe(close);
    expect(reduceDotTrace(trace, { type: 'move', pointerId: 1, at: anchors[close]! }, unspread).confirmed).toBeGreaterThan(close);
  });
});
