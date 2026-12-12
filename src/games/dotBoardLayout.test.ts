import { describe, expect, it } from 'vitest';
import { DOT_DRAWINGS, DOT_PAPER } from '../content/dotDrawings';
import { createDotTraceState, reduceDotTrace } from './connectDotsState';
import { placeDotBoard, visibleDotLabels } from './dotBoardLayout';
import { stageDrawing } from './stageDrawing';

// Old saved orders can put any subject in any slot. Include both extremes.
const boards = DOT_DRAWINGS.flatMap(subject => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(level => stageDrawing(subject, level)));

describe('physical drawing boards', () => {
  it.each([[320, 420], [568, 210], [768, 864]])('follows each actual curved guide, not just straight badge-to-badge swipes (%i × %i)', (w, h) => {
    for (const drawing of boards) {
      const { x, y, artWidth, artHeight, anchors, layout } = placeDotBoard(1, drawing.points, [0], w, h);
      let trace = reduceDotTrace(createDotTraceState(), { type: 'down', isPrimary: true, pointerId: 1, at: anchors[0]! }, layout);
      for (let i = 1; i < drawing.segments.length; i++) {
        let from = anchors[i - 1]!;
        for (const command of drawing.segments[i]!.match(/[LQC][^LQC]+/g)!) {
          const values = command.slice(1).trim().split(/[ ,]+/).map(Number);
          const curve = [from];
          for (let j = 0; j < values.length; j += 2) curve.push({
            x: x + values[j]! * artWidth / DOT_PAPER.width, y: y + values[j + 1]! * artHeight / DOT_PAPER.height,
          });
          for (let step = 1; step <= 12; step++) {
            let levels = curve;
            while (levels.length > 1) levels = levels.slice(1).map((b, j) => ({
              x: levels[j]!.x + (b.x - levels[j]!.x) * step / 12, y: levels[j]!.y + (b.y - levels[j]!.y) * step / 12,
            }));
            trace = reduceDotTrace(trace, { type: 'move', pointerId: 1, at: levels[0]! }, layout);
          }
          from = curve.at(-1)!;
        }
        expect(trace.confirmed, `${drawing.id}/${drawing.points.length} contour ${i + 1}`).toBe(i + 1);
      }
    }
  });
  it.each([[320, 420], [568, 210], [1280, 674]])('keeps each live label and 48px current target readable and reachable on %i × %i', (width, height) => {
    for (const [i, drawing] of boards.entries()) {
      const { layout, artWidth, artHeight, anchors } = placeDotBoard(i + 1, drawing.points, drawing.starts, width, height);
      expect(artWidth / artHeight).toBeCloseTo(640 / 420);
      const { dots, hitRadius } = layout;
      expect(hitRadius).toBeGreaterThanOrEqual(24);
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
      for (const path of [dots, anchors]) {
        let trace = createDotTraceState(i + 1);
        for (const [j, at] of path.entries()) {
          trace = reduceDotTrace(trace, j === 0 ? { type: 'down', at, pointerId: 1, isPrimary: true } :
            { type: 'move', at, pointerId: 1 }, layout);
          expect(trace.confirmed, `${drawing.id}, ${path === anchors ? 'paper' : 'badge'} dot ${j + 1}`).toBe(j + 1);
        }
        expect(trace.phase).toBe('complete');
      }
    }
  });

  it('allows a lift and resume directly on crowded paper marks even when their badges move', () => {
    const points = [10, 15, 20, 25, 30].map(x => ({ x, y: 50 }));
    const { anchors, layout } = placeDotBoard(1, points, [0], 320, 420);
    const at = anchors[1]!;
    let trace = { ...createDotTraceState(), confirmed: 2 };
    trace = reduceDotTrace(trace, { type: 'down', pointerId: 1, isPrimary: true, at }, layout);
    expect(trace.pointer).not.toBeNull();
    expect(reduceDotTrace(trace, { type: 'move', pointerId: 1, at }, layout).confirmed).toBe(2);
    expect(reduceDotTrace(trace, { type: 'move', pointerId: 1, at: anchors[2]! }, layout).confirmed).toBe(3);
  });
});
