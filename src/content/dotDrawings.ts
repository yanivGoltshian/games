// The illustrations are drawn on 160 × 105 paper (the approved 640:420
// composition). The board places targets in percentages of that same paper.
export const DOT_PAPER = { width: 160, height: 105 } as const;
// Absolute SVG line, quadratic or cubic segment. Its endpoint is a child's dot;
// the controls round the colored silhouette without moving any of the targets.
export type Mark = readonly [number, number] | readonly [number, number, number, number]
  | readonly [number, number, number, number, number, number];
export type Pair = readonly [number, number];
type Stroke = { start: Pair; marks: readonly Mark[] };
type OrnamentPlacement = 'scene' | 'body' | 'leftWing' | 'rightWing' | 'door';
type Ornament = Stroke & { fill: string; ink: string; close?: boolean; place?: OrnamentPlacement };
export type DotOrnament = { path: string; fill: string; ink: string; place: OrnamentPlacement };

export function inkMark(mark: Mark) {
  return `${mark.length === 2 ? 'L' : mark.length === 4 ? 'Q' : 'C'}${mark.join(' ')}`;
}
function strokeSegments({ start, marks }: Stroke) {
  return [`M${start.join(' ')}`, ...marks.map(inkMark)];
}
const strokePath = (stroke: Stroke) => strokeSegments(stroke).join(' ');

export function asBoardPoint([x, y]: Pair) {
  return { x: x * 100 / DOT_PAPER.width, y: y * 100 / DOT_PAPER.height };
}

export function endpoint(mark: Mark): Pair {
  return [mark[mark.length - 2]!, mark[mark.length - 1]!];
}

function drawing<const Id extends string>(
  id: Id, nameHe: string, start: readonly [number, number], marks: readonly Mark[],
  returning: readonly Mark[] = [], closed = true,
) {
  const source = { start, marks };
  const points = [start, ...marks.map(endpoint)].map(asBoardPoint);
  const segments = strokeSegments(source);
  const outline = [...segments, ...returning.map(inkMark), ...(closed ? ['Z'] : [])].join(' ');
  const contour = [...marks, ...returning];
  const last = endpoint(contour[contour.length - 1]!);
  if (closed && (last[0] !== start[0] || last[1] !== start[1])) contour.push(start);
  return { id, soundId: id, nameHe, points, closed, outline, segments, starts: [0], start, contour,
    ornaments: [] as DotOrnament[] } as const;
}

// Original paint outlines retained by previously earned album stickers.
const originalDrawings = [
  // The crossover at the tail saddle is intentional in the approved five-dot fish.
  drawing('fish', 'דג', [11.75, 30.25], [[89.75, 80.5], [139, 51], [84.5, 21.25], [12.25, 72.25]]),
  drawing('sailboat', 'סירת מפרש', [76, 10], [
    [126, 62], [94, 65], [143, 68], [120, 89], [42, 89], [18, 68],
  ]),
  // The blank is the back and belly; an already inked head and breast join its ends.
  drawing('duck', 'ברווז', [87, 30], [
    [89, 39, 78, 45], [64, 46, 54, 51], [35, 57, 21, 46],
    [14, 53, 26, 64], [31, 74, 46, 78], [57, 83, 69, 82],
    [85, 84, 98, 76], [110, 71, 116, 59],
  ], [], false),
  drawing('teddy', 'דובי', [56, 20], [
    [30, 0, 29, 24, 40, 35], [33, 45, 37, 55], [11, 57, 13, 77, 41, 71],
    [23, 100, 54, 102, 62, 89], [78, 94, 98, 89], [115, 104, 139, 91, 119, 71],
    [150, 78, 147, 53, 120, 55], [125, 44, 118, 34], [136, 14, 116, 2, 101, 20],
    [78, 12, 69, 17],
  ], [[63, 17, 56, 20]]),
  drawing('airplane', 'מטוס', [147, 48], [
    [148, 55, 132, 59], [100, 62], [60, 92], [44, 91], [63, 63],
    [35, 61], [12, 69], [20, 53], [11, 31], [24, 31], [42, 46], [116, 40],
  ], [[137, 39, 147, 48]]),
  drawing('butterfly', 'פרפר', [80, 38], [
    [70, 19, 54, 13], [32, 3, 18, 17], [9, 29, 17, 43], [23, 52, 36, 55],
    [11, 72, 30, 85], [49, 99, 65, 81], [75, 70, 80, 61],
    [86, 74, 97, 82], [117, 98, 133, 83], [144, 71, 125, 55],
    [139, 52, 145, 39], [151, 22, 136, 15], [121, 5, 107, 15], [92, 23, 88, 30],
  ], [[83, 36, 80, 38]]),
  drawing('car', 'מכונית', [15, 58], [
    [17, 46, 32, 44], [45, 42], [58, 18, 77, 22], [94, 22],
    [108, 24, 119, 41], [137, 42, 144, 51], [147, 64], [140, 72],
    [131, 72], [129, 87, 116, 87], [103, 87, 101, 73], [58, 73],
    [56, 87, 42, 87], [29, 86, 27, 73], [15, 72], [12, 66],
  ]),
  drawing('tractor', 'טרקטור', [25, 51], [
    [32, 44], [37, 25], [31, 19], [34, 12], [79, 12], [85, 20],
    [89, 43], [102, 43], [101, 24], [111, 24], [114, 44],
    [139, 45, 142, 56], [145, 69], [146, 85, 132, 89], [113, 96, 106, 77],
    [67, 77], [56, 104, 33, 90], [14, 83, 18, 63],
  ], [[19, 56, 25, 51]]),
  drawing('house', 'בית', [11, 48], [
    [24, 38], [38, 27], [52, 17], [65, 8], [80, 18], [95, 29],
    [96, 15], [109, 15], [110, 40], [124, 49], [143, 60], [128, 62],
    [128, 76], [128, 93], [105, 93], [80, 93], [57, 93], [34, 93],
    [25, 80], [25, 56],
  ]),
  drawing('elephant', 'פיל', [17, 44], [
    [18, 27, 33, 22], [48, 16, 63, 21], [78, 8, 92, 12], [108, 13, 117, 25],
    [126, 37, 125, 46], [124, 58, 125, 65], [125, 76, 134, 73],
    [141, 71, 139, 58], [149, 55], [154, 76, 142, 84], [127, 95, 115, 83],
    [109, 77, 108, 63], [102, 66], [101, 90], [87, 91], [83, 68],
    [60, 70], [55, 91], [38, 90], [38, 72], [28, 68], [22, 83],
  ], [[14, 83, 17, 71], [19, 57, 17, 44]]),
  drawing('dinosaur', 'דינוזאור', [78, 29], [
    [78, 15, 91, 12], [104, 7, 114, 13], [120, 21, 132, 21],
    [145, 21, 147, 32], [146, 43, 136, 46], [122, 49, 113, 47],
    [108, 53, 111, 61], [117, 67, 114, 74], [111, 80, 106, 85],
    [124, 83, 124, 94], [100, 96], [92, 95, 93, 86], [84, 79],
    [72, 84], [64, 92, 71, 97], [51, 96], [44, 92, 48, 82],
    [40, 79], [26, 78, 19, 67], [12, 60, 11, 49], [20, 58, 32, 61],
    [44, 65, 53, 60], [61, 55, 66, 46], [73, 40, 78, 39],
  ], [[79, 35, 78, 29]]),
  drawing('train', 'רכבת', [12, 51], [
    [12, 39], [18, 32], [49, 32], [54, 40], [54, 54], [62, 54],
    [62, 25], [56, 20], [60, 13], [91, 13], [98, 21], [93, 27],
    [93, 40], [113, 40], [113, 23], [126, 23], [125, 40], [137, 44],
    [140, 57], [149, 69], [134, 70], [131, 89, 114, 84], [105, 81, 103, 72],
    [87, 72], [82, 91, 66, 82], [56, 70, 43, 71],
  ], [[40, 89, 19, 88, 17, 72], [10, 70]]),
  drawing('spaceship', 'חללית', [80, 7], [
    [89, 12], [97, 19], [104, 29], [109, 40], [111, 50], [120, 55],
    [128, 62], [134, 71], [137, 81], [135, 91], [123, 84], [113, 78],
    [104, 77], [100, 86], [89, 87], [79, 96], [70, 87], [60, 86],
    [56, 77], [46, 79], [36, 85], [24, 91], [24, 80], [28, 69],
    [36, 59], [49, 50], [53, 36], [61, 23],
  ], [[69, 13, 80, 7]]),
] as const;

function variation<const Id extends string>(
  id: Id, nameHe: string, base: typeof originalDrawings[number], ornaments: readonly Ornament[],
) {
  return { id, nameHe, soundId: base.id, replayId: base.id, outline: base.outline,
    ornaments: ornaments.map((s): DotOrnament => ({ path: strokePath(s) + (s.close ? ' Z' : ''),
      fill: s.fill, ink: s.ink, place: s.place ?? 'scene' })) };
}

const [fish, boat, duck, teddy, plane, butterfly, car, tractor, house, elephant, dino, train, rocket] = originalDrawings;
const shell = { start: [16, 86], marks: [[10, 72, 22, 75], [26, 63, 34, 73], [48, 69, 46, 81], [38, 89], [26, 94]],
  fill: '#f5ae99', ink: '#994d59', close: true } satisfies Ornament;
const variants = [
  variation('fish-shell', 'דג וצדף', fish, [shell]),
  variation('sailboat-waves', 'סירה על גלים', boat, [{ start: [12, 91], marks: [[22, 82, 32, 92], [48, 98, 61, 94], [71, 87, 84, 95], [100, 99, 113, 95], [131, 87, 147, 92]], fill: 'none', ink: '#318b9c' }]),
  variation('duck-lilypad', 'ברווז ושושנת מים', duck, [{ start: [13, 87], marks: [[15, 80, 29, 82], [40, 76, 52, 86], [37, 88], [48, 94], [25, 101, 14, 94]], fill: '#83c696', ink: '#387e70', close: true }]),
  variation('teddy-scarf', 'דובי עם צעיף', teddy, [{ start: [48, 51], marks: [[65, 60, 82, 57], [101, 56, 111, 49], [99, 65], [95, 78], [83, 73], [88, 63], [66, 72, 48, 59]], fill: '#e66965', ink: '#9e444d', close: true, place: 'body' }]),
  variation('airplane-cloud', 'מטוס בעננים', plane, [{ start: [46, 28], marks: [[40, 22, 51, 17], [54, 6, 66, 13], [78, 4, 84, 17], [98, 15, 97, 26], [90, 33, 75, 29], [61, 33, 55, 30]], fill: '#d9f1ef', ink: '#568995', close: true }]),
  variation('butterfly-eyespots', 'פרפר מנוקד', butterfly, [
    { start: [28, 29], marks: [[27, 16, 40, 19], [55, 22, 64, 42], [46, 43, 35, 38]], fill: '#ffe6a3', ink: '#943d66', close: true, place: 'leftWing' },
    { start: [130, 29], marks: [[130, 17, 119, 20], [105, 23, 96, 42], [116, 44, 125, 38]], fill: '#ffe6a3', ink: '#943d66', close: true, place: 'rightWing' },
  ]),
  variation('car-rally', 'מכונית מרוץ', car, [{ start: [28, 62], marks: [[56, 53], [77, 54], [96, 46], [85, 59], [63, 65], [46, 62]], fill: '#fff2a4', ink: '#a66340', close: true, place: 'body' }]),
  variation('tractor-furrows', 'טרקטור בשדה', tractor, [{ start: [11, 95], marks: [[23, 87, 40, 96], [56, 101, 72, 91], [88, 84, 105, 92], [120, 100, 147, 94]], fill: 'none', ink: '#99734b' }]),
  variation('house-doorway', 'בית עם דלת מקושתת', house, [{ start: [63, 87], marks: [[63, 70], [62, 57, 78, 55], [94, 55, 95, 69], [95, 86]], fill: '#51899c', ink: '#275c72', close: true, place: 'door' }]),
  variation('elephant-water', 'פיל במקלחת', elephant, [{ start: [141, 48], marks: [[149, 36, 144, 24], [142, 13, 133, 9], [135, 23], [127, 18], [135, 35], [133, 45]], fill: '#a0e1e2', ink: '#4e9aab', close: true }]),
  variation('dinosaur-egg', 'דינוזאור וביצה', dino, [{ start: [24, 38], marks: [[23, 24, 33, 16], [41, 8, 48, 20], [59, 38, 48, 44], [35, 50, 27, 44]], fill: '#ffd89d', ink: '#97754f', close: true }]),
  variation('train-hills', 'רכבת בהרים', train, [{ start: [10, 24], marks: [[20, 10], [29, 18], [36, 7], [46, 23]], fill: '#acdbcc', ink: '#507e78', close: true }]),
  variation('spaceship-moon', 'חללית וירח', rocket, [{ start: [20, 14], marks: [[31, 6, 38, 9], [27, 16, 31, 25], [35, 35, 43, 34], [32, 48, 20, 38], [12, 29, 16, 22]], fill: '#ffd785', ink: '#a37646', close: true },
    { start: [80, 35], marks: [[93, 35, 93, 48], [93, 61, 80, 61], [67, 61, 67, 48], [67, 39, 73, 37]], fill: 'none', ink: '#aa8276', close: true, place: 'body' }]),
  variation('dinosaur-volcano', 'דינוזאור ליד הר געש', dino, [
    { start: [12, 39], marks: [[25, 27], [33, 15], [44, 17], [52, 29], [62, 39]], fill: '#c99589', ink: '#8a5b65', close: true },
    { start: [27, 77], marks: [[35, 85], [36, 93], [25, 92], [17, 84]], fill: '#f2ce90', ink: '#af784d', close: true },
  ]),
] as const;

const highCloud: Ornament = { start: [11, 40], marks: [[7, 31, 16, 27], [19, 15, 33, 19],
  [40, 6, 54, 11], [63, 13, 66, 22], [78, 16, 81, 31], [88, 40, 77, 43], [48, 43], [28, 48, 19, 44]],
fill: '#b5e3dd', ink: '#387886', close: true };
const sun: Ornament = { start: [90, 38], marks: [[85, 24, 95, 14], [105, 3, 117, 12],
  [135, 9, 138, 23], [152, 32, 144, 46], [142, 58, 130, 61], [121, 65, 113, 60]],
fill: '#ffcb65', ink: '#ad7040', close: true };
const rainCloud: Ornament = { start: [21, 73], marks: [[10, 66, 22, 58], [30, 49, 44, 57],
  [54, 44, 68, 51], [81, 46, 86, 59], [95, 49, 102, 58], [112, 64, 108, 72],
  [105, 82, 92, 80], [75, 80], [58, 80], [34, 80]],
fill: '#7abdd2', ink: '#346980', close: true };
const drops: Stroke[] = [
  { start: [45, 85], marks: [[53, 95, 45, 98], [37, 97, 39, 91]] },
  { start: [98, 85], marks: [[106, 95, 98, 98], [90, 97, 92, 91]] },
];
const weather = {
  id: 'weather', soundId: 'weather', nameHe: 'שמש, עננים וגשם', replayId: null, outline: '', ornaments: [],
} as const;

export const DOT_ARCHIVED_STICKERS = [...variants, weather] as const;
export const DOT_WEATHER_PATHS = {
  cloud: `${strokePath(highCloud)} Z`, sun: `${strokePath(sun)} Z`, rain: `${strokePath(rainCloud)} Z`,
  drops: drops.map(s => `${strokePath(s)} Z`),
};
export const DOT_DRAWINGS = [
  drawing('house', 'בית', [29, 49], [[80, 10], [131, 49], [131, 92], [29, 92]]),
  drawing('fish', 'דג', [16, 30], [
    [35, 34, 47, 42], [67, 20, 88, 22], [119, 22, 144, 51],
    [122, 80, 88, 81], [63, 82, 47, 63], [31, 74, 16, 76],
  ], [[21, 52, 16, 30]]),
  drawing('sailboat', 'סירת מפרש', [76, 10], [
    [126, 68], [143, 68], [120, 89], [42, 89], [18, 68],
  ]),
  drawing('balloon', 'כדור פורח', [80, 9], [
    [102, 8, 115, 23], [129, 40, 115, 57], [103, 70, 93, 73],
    [90, 91], [70, 91], [67, 73], [53, 65, 45, 54], [34, 37, 45, 23],
  ], [[56, 8, 80, 9]]),
  drawing('duck', 'ברווז', [20, 47], [
    [42, 61, 61, 48], [86, 43, 87, 30], [80, 9, 102, 10], [116, 10, 120, 24],
    [130, 30, 138, 27], [140, 37, 118, 38], [111, 39, 116, 57],
    [112, 78, 83, 83], [51, 90, 30, 70],
  ], [[19, 60, 20, 47]]),
  teddy,
  drawing('spaceship', 'חללית', [80, 8], [
    [104, 22, 111, 50], [138, 63, 136, 90], [111, 75, 104, 77],
    [100, 86], [88, 87], [79, 96], [70, 87], [60, 86], [56, 77],
    [45, 78, 24, 90], [23, 67, 49, 50],
  ], [[54, 22, 80, 8]]),
  drawing('snail', 'חילזון', [14, 77], [
    [30, 77, 40, 65], [32, 46, 45, 30], [58, 13, 78, 18], [101, 20, 104, 46],
    [105, 57, 100, 64], [111, 70, 116, 53], [119, 39, 132, 42],
    [147, 43, 146, 56], [144, 67, 132, 68], [128, 84, 106, 85],
    [75, 89, 49, 86],
  ], [[24, 87, 14, 77]]),
  drawing('turtle', 'צב', [15, 57], [
    [29, 59], [31, 40, 47, 29], [64, 17, 83, 23], [106, 28, 114, 52],
    [123, 38, 136, 43], [150, 47, 146, 59], [143, 69, 123, 67],
    [115, 73], [119, 85, 109, 86], [101, 86, 99, 74], [66, 80, 52, 74],
    [48, 88, 38, 84], [33, 81, 39, 70],
  ], [[22, 69, 15, 57]]),
  drawing('airplane', 'מטוס', [147, 48], [
    [149, 57, 132, 59], [100, 62], [60, 92], [44, 91], [63, 63], [35, 61],
    [12, 69], [20, 53], [11, 31], [24, 31], [42, 46], [79, 44],
    [55, 17], [66, 15], [117, 41],
  ], [[137, 39, 147, 48]]),
  butterfly,
  drawing('lion', 'אריה', [80, 10], [
    [90, 5, 99, 17], [114, 9, 120, 25], [138, 23, 136, 41],
    [151, 51, 136, 61], [143, 76, 123, 80], [121, 97, 102, 89],
    [92, 102, 80, 92], [67, 102, 58, 89], [39, 97, 37, 80],
    [17, 76, 24, 61], [9, 50, 24, 41], [21, 24, 40, 25],
    [48, 9, 61, 17],
  ], [[69, 5, 80, 10]]),
  car,
  drawing('train', 'רכבת', [22, 19], [
    [69, 19], [69, 43], [100, 43], [98, 23], [119, 23], [117, 43],
    [131, 43, 135, 54], [148, 70], [133, 70], [131, 94, 107, 83],
    [101, 79, 101, 71], [62, 71], [60, 92, 39, 85], [31, 82, 31, 71],
    [20, 71],
  ]),
  drawing('elephant', 'פיל', [17, 44], [
    [17, 17, 53, 21], [79, 4, 97, 14], [123, 20, 125, 44], [123, 57, 125, 68],
    [126, 82, 137, 71], [140, 66, 139, 58], [149, 55], [154, 82, 134, 87],
    [113, 94, 108, 63], [102, 66], [101, 90], [87, 91], [83, 68],
    [60, 70], [55, 91], [38, 90], [38, 72], [24, 64],
  ], [[16, 66, 17, 44]]),
  drawing('dinosaur', 'דינוזאור', [79, 32], [
    [77, 11, 98, 12], [110, 9, 118, 20], [145, 18, 147, 32], [145, 51, 115, 46],
    [106, 50, 112, 61], [122, 73, 106, 85], [122, 82, 124, 94], [99, 95],
    [93, 95, 92, 86], [83, 77, 72, 84], [62, 89, 70, 96], [51, 96],
    [44, 92, 48, 81], [19, 78, 11, 49], [32, 68, 52, 60], [65, 54, 70, 42],
  ], [[79, 39, 79, 32]]),
  tractor,
] as const;

export type DotDrawing = typeof DOT_DRAWINGS[number];
export type DotDrawingId = DotDrawing['id'];
export type DotStickerId = DotDrawingId | typeof DOT_ARCHIVED_STICKERS[number]['id'];
export type DotSoundId = DotDrawing['soundId'] | typeof weather['soundId'];
