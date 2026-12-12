import { asBoardPoint, endpoint, inkMark, type DotDrawing, type Mark, type Pair } from '../content/dotDrawings';
import { dotCountForStage } from '../domain/dotRun';

const mix = (a: Pair, b: Pair, t: number): Pair => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const distance = (a: Pair, b: Pair) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Exact Bézier subdivision: more checkpoints must never straighten the artwork.
function split(a: Pair, mark: Mark, t: number): [Mark, Mark] {
  const b: Pair = [mark[0], mark[1]], ab = mix(a, b, t);
  if (mark.length === 2) return [ab, b];
  const c: Pair = [mark[2], mark[3]], bc = mix(b, c, t), abc = mix(ab, bc, t);
  if (mark.length === 4) return [[...ab, ...abc], [...bc, ...c]];
  const d: Pair = [mark[4], mark[5]], cd = mix(c, d, t), bcd = mix(bc, cd, t);
  return [[...ab, ...abc, ...mix(abc, bcd, t)], [...bcd, ...cd, ...d]];
}

function span(start: Pair, mark: Mark) {
  let length = 0, from = start;
  for (let i = 0; i < mark.length; i += 2) {
    const to: Pair = [mark[i]!, mark[i + 1]!];
    length += distance(from, to);
    from = to;
  }
  return { start, length, ink: inkMark(mark) };
}

export function stageDrawing(drawing: DotDrawing, stage: number) {
  const count = dotCountForStage(stage);
  if (count === drawing.points.length) return drawing;
  const marks = drawing.contour;
  const startOf = (i: number) => i ? endpoint(marks[i - 1]!) : drawing.start;
  const lengths = marks.map((m, i) => span(startOf(i), m).length);
  const portions = marks.map(() => 1);
  for (let n = marks.length; n < count; n++) {
    const spacing = lengths.map((length, i) => length / portions[i]!);
    const i = spacing.indexOf(Math.max(...spacing));
    portions[i] = portions[i]! + 1;
  }
  const spans = marks.flatMap((m, i) => {
    let start = startOf(i), rest = m;
    const pieces = [];
    for (let left = portions[i]!; left > 1; left--) {
      const [piece, remaining] = split(start, rest, 1 / left);
      pieces.push(span(start, piece));
      start = endpoint(piece);
      rest = remaining;
    }
    return [...pieces, span(start, rest)];
  });
  while (spans.length > count) {
    // Share a checkpoint across short neighboring features; retain every ink command.
    const costs = spans.slice(1).map((b, i) => spans[i]!.length + b.length);
    const i = costs.indexOf(Math.min(...costs)), a = spans[i]!, b = spans[i + 1]!;
    spans.splice(i, 2, { start: a.start, length: a.length + b.length, ink: `${a.ink} ${b.ink}` });
  }
  return { ...drawing, points: spans.map(s => asBoardPoint(s.start)),
    segments: [drawing.segments[0]!, ...spans.slice(0, -1).map(s => s.ink)] };
}
