import { createDotLayout, type TracePoint } from './connectDotsState';

const RADIUS = 25;
const CLEARANCE = RADIUS * 2 + 3;
const clamp = (n: number, size: number) => Math.max(RADIUS + 3, Math.min(size - RADIUS - 3, n));

export function placeDotBoard(stage: number, points: readonly TracePoint[], starts: readonly number[], width: number, height: number) {
  const artWidth = Math.min(width, height * 640 / 420, 1050);
  const artHeight = artWidth * 420 / 640;
  const x = (width - artWidth) / 2;
  const y = (height - artHeight) / 2;
  const anchors = points.map(p => ({ x: x + p.x / 100 * artWidth, y: y + p.y / 100 * artHeight }));
  const dots = anchors.map(p => ({ x: clamp(p.x, width), y: clamp(p.y, height) }));

  // Keep the illustration fixed. Only colliding nearby number badges move;
  // distant-in-sequence badges can share space, but never at the same time.
  for (let pass = 0; pass < 100; pass++) {
    let largest = 0;
    for (let i = 1; i < dots.length; i++) {
      const a = dots[i - 1]!, b = dots[i]!;
      const dx = b.x - a.x, dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const overlap = CLEARANCE - distance;
      if (overlap <= 0.02) continue;
      largest = Math.max(largest, overlap);
      const ox = (distance ? dx / distance : 1) * overlap / 2;
      const oy = (distance ? dy / distance : 0) * overlap / 2;
      a.x = clamp(a.x - ox, width); a.y = clamp(a.y - oy, height);
      b.x = clamp(b.x + ox, width); b.y = clamp(b.y + oy, height);
    }
    if (!largest) break;
  }
  return { x, y, artWidth, artHeight, anchors, layout: createDotLayout(stage, dots, RADIUS, starts) };
}

export function visibleDotLabels(dots: readonly TracePoint[], next: number): Set<number> {
  const visible = new Set<number>();
  const crowded = dots.some((a, i) => dots.slice(i + 1).some(b => Math.hypot(a.x - b.x, a.y - b.y) < RADIUS * 2));
  const order = crowded ? [next, next - 1, next + 1, next + 2, next + 3] : dots.map((_, i) => i);
  for (const index of order) {
    const dot = dots[index];
    if (dot && [...visible].every(other => Math.hypot(dot.x - dots[other]!.x, dot.y - dots[other]!.y) >= RADIUS * 2)) {
      visible.add(index);
    }
  }
  return visible;
}
