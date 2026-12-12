import { DOT_DRAWINGS } from '../content/dotDrawings';
import { createSeededRandom } from './rng';
import type { DotRun } from './types';

const catalogIds = new Set<string>(DOT_DRAWINGS.map(drawing => drawing.id));

export function dotCountForStage(stage: number): number {
  if (!Number.isSafeInteger(stage) || stage < 1) throw new RangeError('Expected a positive drawing stage.');
  return Math.min(20, 5 + (stage - 1) * 2);
}

export function readDotRun(value: unknown): DotRun | undefined {
  if (!value || typeof value !== 'object' || !('id' in value) || typeof value.id !== 'string' || !value.id
    || !('order' in value) || !Array.isArray(value.order) || value.order.length !== catalogIds.size
    || !value.order.every(id => typeof id === 'string' && catalogIds.has(id)) || new Set(value.order).size !== catalogIds.size
    || !('completed' in value) || typeof value.completed !== 'number' || !Number.isInteger(value.completed)
    || value.completed < 0 || value.completed > value.order.length) return undefined;
  return { id: value.id, order: value.order, completed: value.completed };
}

export function createDotRun(legacyStickers: readonly string[], previousFirst?: string,
  id: string = globalThis.crypto?.randomUUID?.() ?? `dots-${Date.now()}-${Math.random()}`): DotRun {
  const random = createSeededRandom(id);
  const collected = legacyStickers.filter(sticker => catalogIds.has(sticker));
  const remaining = DOT_DRAWINGS.filter(drawing => !collected.includes(drawing.id));
  const tier = (n: number) => n <= 7 ? 0 : n <= 12 ? 1 : 2;
  const order = [0, 1, 2].flatMap(level => {
    const ids = random.shuffle(remaining.filter(d => tier(d.points.length) === level).map(d => d.id));
    if (level === 0 && ids.length > 1 && ids[0] === previousFirst) [ids[0], ids[1]] = [ids[1]!, ids[0]!];
    return ids;
  });
  return { id, order: [...collected, ...order], completed: collected.length };
}
