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

  // Stagger a dense straight edge inward before separating labels. Pushing
  // collinear labels along a wall can reverse their order on the pencil line.
  for (let i = 1; i < anchors.length - 1; i += 2) {
    const a = anchors[i - 1]!, b = anchors[i]!, c = anchors[i + 1]!;
    const ab = Math.hypot(b.x - a.x, b.y - a.y), bc = Math.hypot(c.x - b.x, c.y - b.y);
    const gap = Math.min(ab, bc), length = Math.hypot(c.x - a.x, c.y - a.y);
    if (!length || gap >= CLEARANCE || length < .99 * (ab + bc)) continue;
    const nx = (c.y - a.y) / length, ny = (a.x - c.x) / length;
    const inward = nx * (width / 2 - b.x) + ny * (height / 2 - b.y) >= 0 ? 1 : -1;
    const offset = inward * Math.sqrt(CLEARANCE ** 2 - gap ** 2);
    dots[i] = { x: clamp(b.x + nx * offset, width), y: clamp(b.y + ny * offset, height) };
  }
  // Keep the illustration fixed. Only colliding nearby number badges move;
  // distant-in-sequence badges can share space, but never at the same time.
  for (let pass = 0; pass < 100; pass++) {
    let largest = 0;
    // Reserve room for the resume point, target and at least one future
    // choice together, including on the small loops of advanced drawings.
    for (let i = 1; i < dots.length; i++) for (let gap = 1; gap <= Math.min(i, 2); gap++) {
      const a = dots[i - gap]!, b = dots[i]!;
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
  return { x, y, artWidth, artHeight, anchors, layout: createDotLayout(stage, dots, RADIUS, starts, anchors) };
}

export function visibleDotLabels(dots: readonly TracePoint[], next: number, guided = true): Set<number> {
  const visible = new Set<number>();
  const crowded = dots.some((a, i) => dots.slice(i + 1).some(b => Math.hypot(a.x - b.x, a.y - b.y) < RADIUS * 2));
  const order = crowded ? [next, next - 1, next + 1, next + 2, next + 3] : dots.map((_, i) => i);
  // Fill free spaces with other playable numbers, not just the guided window.
  if (crowded && !guided) order.push(...dots.map((_, i) => (next + i) % dots.length));
  for (const index of order) {
    const dot = dots[index];
    if (dot && [...visible].every(other => Math.hypot(dot.x - dots[other]!.x, dot.y - dots[other]!.y) >= RADIUS * 2)) {
      visible.add(index);
    }
  }
  return visible;
}
