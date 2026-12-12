import { describe, expect, it } from 'vitest';
import { DOT_DRAWINGS } from '../content/dotDrawings';
import { createDotRun, readDotRun } from './dotRun';

describe('drawing runs', () => {
  it('starts on different easy subjects, reaches each drawing once and stays inside its difficulty tiers', () => {
    const first = new Set<string>();
    let previous: string | undefined;
    for (let seed = 0; seed < 24; seed++) {
      const run = createDotRun([], previous, `dots-${seed}`);
      expect(run.completed).toBe(0);
      expect(run.order[0]).not.toBe(previous);
      expect(new Set(run.order)).toEqual(new Set(DOT_DRAWINGS.map(d => d.id)));
      expect(run.order).toHaveLength(DOT_DRAWINGS.length);
      const tiers = run.order.map(id => DOT_DRAWINGS.find(d => d.id === id)!.points.length).map(n => n <= 7 ? 0 : n <= 12 ? 1 : 2);
      expect(tiers).toEqual([...tiers].sort());
      expect(tiers[0]).toBe(0);
      previous = run.order[0]!;
      first.add(previous);
    }
    expect(first.size).toBeGreaterThan(1);
  });

  it('resumes legacy earned playable subjects, never indexes retired or corrupt entries into a live board', () => {
    const run = createDotRun(['fish', 'weather', 'house']);
    expect(run.order.slice(0, run.completed)).toEqual(['fish', 'house']);
    expect(readDotRun(JSON.parse(JSON.stringify(run)))).toEqual(run);
    expect(readDotRun({ ...run, order: run.order.map(() => 'fish') })).toBeUndefined();
    expect(readDotRun({ ...run, completed: run.order.length + 1 })).toBeUndefined();
  });
});
