import { describe, expect, it } from 'vitest';
import { DOT_ARCHIVED_STICKERS, DOT_DRAWINGS, DOT_PAPER } from './dotDrawings';

type Point = { x: number; y: number };
const paper = (p: Point) => ({ x: p.x * DOT_PAPER.width / 100, y: p.y * DOT_PAPER.height / 100 });
const orient = (a: Point, b: Point, c: Point) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);

describe('connect-the-dots content', () => {
  it('offers several easy single subjects, including the requested new drawings', () => {
    const ids = DOT_DRAWINGS.map(d => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(DOT_DRAWINGS.map(d => d.nameHe)).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['airplane','house','duck','train','dinosaur','lion','snail','turtle','balloon']));
    expect(DOT_DRAWINGS.filter(d => d.points.length >= 5 && d.points.length <= 7).length).toBeGreaterThanOrEqual(3);
  });

  it('keeps every retired sticker addressable without scheduling its compound scene', () => {
    const legacy = ['fish-shell','sailboat-waves','duck-lilypad','teddy-scarf','airplane-cloud','butterfly-eyespots',
      'car-rally','tractor-furrows','house-doorway','elephant-water','dinosaur-egg','train-hills','spaceship-moon',
      'dinosaur-volcano','weather'];
    expect(DOT_ARCHIVED_STICKERS.map(d => d.id).sort()).toEqual(legacy.sort());
    const active = DOT_DRAWINGS.map(d => String(d.id));
    for (const sticker of DOT_ARCHIVED_STICKERS) {
      expect(active).not.toContain(sticker.id);
      if (sticker.id === 'weather') expect(sticker.replayId).toBeNull();
      else expect(active).toContain(sticker.replayId);
      expect(sticker).not.toHaveProperty('points');
    }
  });

  for (const stage of DOT_DRAWINGS) {
    it(`${stage.id}: one continuous, uncrossed silhouette registered to all 5–20 paper targets`, () => {
      const { points, starts, closed, segments, outline } = stage;
      expect(starts).toEqual([0]);
      expect(points.length).toBeGreaterThanOrEqual(5);
      expect(points.length).toBeLessThanOrEqual(20);
      expect(segments).toHaveLength(points.length);
      expect(outline.startsWith(segments.join(' '))).toBe(true);
      expect(outline.match(/[Mm]/g)).toHaveLength(1);
      if (closed) expect(outline.trimEnd().endsWith('Z')).toBe(true);
      const knots = points.map(paper);
      for (const [i,p] of points.entries()) {
        expect(Math.min(p.x,p.y)).toBeGreaterThanOrEqual(6);
        expect(Math.max(p.x,p.y)).toBeLessThanOrEqual(94);
        const segment = segments[i]!;
        expect(segment).toMatch(i === 0 ? /^M/ : /^[LQC]/);
        const [x,y] = segment.slice(1).trim().split(/\s+/).slice(-2).map(Number);
        expect(x).toBeCloseTo(knots[i]!.x, 5);
        expect(y).toBeCloseTo(knots[i]!.y, 5);
        for (const q of knots.slice(i+1)) {
          expect(Math.hypot(q.x-knots[i]!.x, q.y-knots[i]!.y)).toBeGreaterThanOrEqual(6);
        }
      }
      const edges = knots.slice(1).map((b,i) => ({ a: knots[i]!, b }));
      if (closed) edges.push({ a: knots.at(-1)!, b: knots[0]! });
      for (const [i,{a,b}] of edges.entries()) for (const {a:c,b:d} of edges.slice(i+1)) {
        expect(orient(a,b,c)*orient(a,b,d)<0 && orient(c,d,a)*orient(c,d,b)<0).toBe(false);
      }
    });
  }
});
