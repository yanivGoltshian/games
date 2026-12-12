import { migrateStoredProgress, retiredAlienStars, serializeProgress } from '../domain/persistence';
import { getDomainMaxLevel, getMemoryStageWins, STANDARD_MAX_LEVEL } from '../domain/progression';
import { readDotStickers } from '../domain/dotStickers';
import type { AppProgress } from '../domain/types';

export const STORAGE_KEY = 'sean-learning-adventure-progress';
const PAIR_STAGES_KEY = `${STORAGE_KEY}:pair-stages:v1`;
const DOT_STICKERS_KEY = `${STORAGE_KEY}:dot-stickers:v1`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function nonDomainStars(progress: AppProgress): number {
  return progress.totalStars - Object.values(progress.domains).reduce((sum, domain) => sum + domain.stars, 0);
}

// Older clients keep the aggregate stars but strip unknown fields. A reset
// removes that surplus; do not restore the old collection into a fresh profile.
function restoreDotStickers(progress: AppProgress, storage: Storage, surplus: number): void {
  if (surplus <= 0) return;
  try {
    const raw = storage.getItem(DOT_STICKERS_KEY);
    if (!raw) return;
    const checkpoint: unknown = JSON.parse(raw);
    if (!isRecord(checkpoint) || checkpoint.surplus !== surplus) return;
    const ids = readDotStickers(checkpoint.ids);
    if (ids.length <= surplus) {
      progress.dotStickers = ids;
      if (typeof checkpoint.points === 'number' && Number.isSafeInteger(checkpoint.points) && checkpoint.points >= 0) {
        progress.dotStickerPoints = checkpoint.points;
      }
    }
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof DOMException)) throw error;
    console.warn('Drawing sticker checkpoint could not be restored.');
  }
}

function restorePairStages(progress: AppProgress, stored: unknown): void {
  if (!isRecord(stored)) return;
  const { memory, numberPairs } = progress.domains;
  const savedMemory = stored.memory;
  if (isRecord(savedMemory) && savedMemory.level === memory.level && memory.attempts > 0
    && typeof savedMemory.attempts === 'number' && memory.attempts >= savedMemory.attempts
    && (savedMemory.wins === 0 || savedMemory.wins === 1)) {
    memory.memoryStageWins = savedMemory.wins === 1 || getMemoryStageWins(memory) === 1 ? 1 : 0;
  }
  const savedNumbers = stored.numberPairs;
  if (isRecord(savedNumbers) && numberPairs.attempts > 0
    && typeof savedNumbers.attempts === 'number' && numberPairs.attempts >= savedNumbers.attempts) {
    const level = savedNumbers.level;
    if (typeof level === 'number' && Number.isInteger(level) && level > numberPairs.level
      && level <= getDomainMaxLevel('numberPairs')) {
      numberPairs.level = level as typeof numberPairs.level;
      numberPairs.highestLevel = Math.max(numberPairs.highestLevel, level) as typeof numberPairs.highestLevel;
    }
  }
}

export function loadProgress(prefersReducedMotion = false, storage?: Storage | null): AppProgress {
  try {
    if (storage === undefined && typeof window !== 'undefined') storage = window.localStorage;
    if (!storage) return migrateStoredProgress(null, { prefersReducedMotion });
    const raw = storage.getItem(STORAGE_KEY);
    const stored: unknown = raw ? JSON.parse(raw) : null;
    const progress = migrateStoredProgress(stored, { prefersReducedMotion });
    if (isRecord(stored) && stored.version === progress.version && !('dotStickers' in stored)) {
      // The old checkpoint counted Alien stars as domain stars, not surplus.
      restoreDotStickers(progress, storage, nonDomainStars(progress) - retiredAlienStars(stored.domains));
    }
    try {
      const pairStages = storage.getItem(PAIR_STAGES_KEY);
      if (pairStages) restorePairStages(progress, JSON.parse(pairStages));
    } catch {
      // The independent checkpoint is optional; the base record remains usable.
    }
    return progress;
  } catch {
    return migrateStoredProgress(null, { prefersReducedMotion });
  }
}

export function saveProgress(progress: AppProgress, storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null): void {
  if (!storage) {
    return;
  }

  const { memory, numberPairs } = progress.domains;
  // Keep the new stages outside the shared record so a v29 tab can't discard
  // them when it reads and immediately rewrites the older schema.
  storage.setItem(PAIR_STAGES_KEY, JSON.stringify({
    memory: { level: memory.level, attempts: memory.attempts, wins: getMemoryStageWins(memory) },
    numberPairs: { level: numberPairs.level, attempts: numberPairs.attempts },
  }));
  const compatible: AppProgress = numberPairs.level > STANDARD_MAX_LEVEL
    ? {
        ...progress,
        domains: {
          ...progress.domains,
          numberPairs: { ...numberPairs, level: STANDARD_MAX_LEVEL, highestLevel: STANDARD_MAX_LEVEL },
        },
      }
    : progress;
  storage.setItem(STORAGE_KEY, serializeProgress(compatible));
  if (progress.dotStickers.length > 0) {
    storage.setItem(DOT_STICKERS_KEY, JSON.stringify({ surplus: nonDomainStars(progress), ids: progress.dotStickers, points: progress.dotStickerPoints }));
  }
}

export function clearProgress(storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null): void {
  storage?.removeItem(STORAGE_KEY);
  storage?.removeItem(PAIR_STAGES_KEY);
  storage?.removeItem(DOT_STICKERS_KEY);
}
