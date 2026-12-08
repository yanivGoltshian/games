import { describe, expect, it } from 'vitest';
import { DOT_DRAWINGS, DOT_PAPER } from './dotDrawings';

type Point = { x: number; y: number };
const paper = (p: Point) => ({ x: p.x * DOT_PAPER.width / 100, y: p.y * DOT_PAPER.height / 100 });
const orient = (a: Point, b: Point, c: Point) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);

describe('connect-the-dots content', () => {
  it('keeps the approved subjects in first-play order and every later reward independently addressable', () => {
    expect(DOT_DRAWINGS.slice(0, 13).map(d => d.id)).toEqual([
      'fish','sailboat','duck','teddy','airplane','butterfly','car','tractor','house','elephant','dinosaur','train','spaceship',
    ]);
    expect(DOT_DRAWINGS.map(d => d.points.length)).toEqual(Array.from({ length: 28 }, (_, i) => 5 + 2*i));
    expect(new Set(DOT_DRAWINGS.map(d => d.id)).size).toBe(28);
    expect(new Set(DOT_DRAWINGS.map(d => d.nameHe)).size).toBe(28);
    expect(DOT_DRAWINGS.at(-1)).toMatchObject({ id: 'weather', soundId: 'weather', closed: false });
  });

  it('preserves the approved five landmarks, and leaves the duck’s already drawn breast untraced', () => {
    expect(DOT_DRAWINGS[0].points.map(paper).map(p => [p.x*4,p.y*4].map(Math.round))).toEqual([
      [47,121],[359,322],[556,204],[338,85],[49,289],
    ]);
    expect(DOT_DRAWINGS[2]).toMatchObject({ closed: false, starts: [0] });
  });

  for (const stage of DOT_DRAWINGS) {
    it(`${stage.id}: keeps distinct ordered targets inside the safe area without unwanted line crossings`, () => {
      const { points, starts, closed } = stage;
      const knots = points.map(paper);
      expect(starts[0]).toBe(0);
      expect([...starts]).toEqual([...new Set(starts)].sort((a,b) => a-b));
      for (const [i,start] of starts.entries()) expect((starts[i+1] ?? points.length) - start).toBeGreaterThanOrEqual(3);
      expect(starts.length > 1 && closed).toBe(false);
      let minimum = Infinity;
      for (const [i,p] of points.entries()) {
        expect(Math.min(p.x,p.y)).toBeGreaterThanOrEqual(6);
        expect(Math.max(p.x,p.y)).toBeLessThanOrEqual(94);
        for (const q of knots.slice(i+1)) minimum = Math.min(minimum, Math.hypot(q.x-knots[i]!.x, q.y-knots[i]!.y));
      }
      // On a 320 CSS-pixel-wide whole scene, this leaves at least 12px between
      // centers, not 44px touch targets. The board windows the labels and input.
      expect(2*minimum).toBeGreaterThanOrEqual(12);
      const segments = knots.flatMap((p,i) => {
        if (i===0) return [];
        return starts.some(n => n===i) ? [] : [{ a: knots[i-1]!, b: p, index: i }];
      });
      if (closed) segments.push({ a: knots.at(-1)!, b: knots[0]!, index: knots.length });
      const crossings: [number,number][] = [];
      for (const [i,s] of segments.entries()) for (const t of segments.slice(i+1)) {
        if (orient(s.a,s.b,t.a)*orient(s.a,s.b,t.b)<0 && orient(t.a,t.b,s.a)*orient(t.a,t.b,s.b)<0) {
          crossings.push([s.index,t.index]);
        }
      }
      expect(crossings).toEqual(stage.id === 'fish' ? [[1,4]] : []);
    });
  }

  it('gives advanced variants distinct secondary contours, sound families and retained outer landmarks', () => {
    for (const variant of DOT_DRAWINGS.slice(13,-1)) {
      const base = DOT_DRAWINGS.slice(0,13).find(d => d.id === variant.soundId);
      expect(base).toBeDefined();
      expect(variant.starts.length).toBeGreaterThan(1);
      expect(variant.ornaments.length).toBe(variant.starts.length-1);
      if (base!.id === 'fish') continue; // its new advanced outline replaces the five-dot crossover
      const perimeter = variant.points.slice(0, variant.starts[1]);
      let last = -1;
      for (const p of base!.points) {
        const index = perimeter.findIndex(q => p.x === q.x && p.y === q.y);
        expect(index).toBeGreaterThan(last);
        last = index;
      }
    }
    expect(DOT_DRAWINGS.at(-1)!.starts.length).toBe(5); // two clouds, sun and two drops
  });
});
