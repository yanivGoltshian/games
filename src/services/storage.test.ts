import { describe, expect, it, vi } from 'vitest';
import { applyProgressionChoice, applyRoundResult, createInitialProgress, RECENT_RESULT_LIMIT } from '../domain/progression';
import { clearProgress, loadProgress, saveProgress, STORAGE_KEY } from './storage';
import {
  createDotLayout, createDotTraceState, dotCountForStage, nextUncollectedDotStage, recordDotDrawing, reduceDotTrace,
} from '../games/connectDotsState';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function finishDrawing(stage: number) {
  const dots = Array.from({ length: dotCountForStage(stage) }, (_, index) => ({ x: index * 64, y: 0 }));
  const layout = createDotLayout(stage, dots, 24);
  const started = reduceDotTrace(createDotTraceState(stage), {
    type: 'down', isPrimary: true, pointerId: 1, at: dots[0]!,
  }, layout);
  return reduceDotTrace(started, { type: 'up', at: dots.at(-1)!, pointerId: 1 }, layout);
}

describe('progress storage', () => {
  it('adds one sticker and star on first completion, not on restart, replay, duplicate callback or skipped stage', () => {
    const storage = new MemoryStorage();
    const older = applyRoundResult(createInitialProgress(), 'counting', { attempts: 1, concepts: ['apple'] }).progress;
    const legacy = JSON.parse(JSON.stringify(older));
    delete legacy.dotStickers;
    storage.setItem(STORAGE_KEY, JSON.stringify(legacy));
    const profile = loadProgress(false, storage);
    expect(profile.dotStickers).toEqual([]);
    expect(profile.domains.counting).toEqual(older.domains.counting);
    expect(recordDotDrawing(profile, createDotTraceState(), 'fish')).toBe(profile);
    const later = finishDrawing(2);
    expect(recordDotDrawing(profile, later, 'sailboat')).toBe(profile);

    const fish = finishDrawing(1);
    const earned = recordDotDrawing(profile, fish, 'fish');
    expect(recordDotDrawing(earned, fish, 'fish')).toBe(earned);
    expect(earned.dotStickers).toEqual(['fish']);
    expect(earned.totalStars).toBe(2);
    saveProgress(earned, storage);

    const reentered = loadProgress(false, storage);
    expect(nextUncollectedDotStage(reentered)).toBe(2);
    expect(recordDotDrawing(reentered, finishDrawing(1), 'fish')).toBe(reentered);
    expect(recordDotDrawing(reentered, finishDrawing(1), 'other-drawing')).toBe(reentered);
    expect(recordDotDrawing(reentered, later, 'fish')).toBe(reentered);
    saveProgress(recordDotDrawing(reentered, later, 'sailboat'), storage);
    const restored = loadProgress(false, storage);
    expect(restored.dotStickers).toEqual(['fish', 'sailboat']);
    expect(restored.totalStars).toBe(3);
    expect(restored.domains).toEqual(profile.domains);
    expect(restored.settings).toEqual(profile.settings);
  });

  it('keeps stickers after an older tab rewrites the profile but never resurrects them after reset', () => {
    const storage = new MemoryStorage();
    const earned = recordDotDrawing(createInitialProgress(), finishDrawing(1), 'fish');
    saveProgress(earned, storage);
    const puzzleWin = { attempts: 1, concepts: ['dog'] };
    const afterPuzzle = applyRoundResult(loadProgress(false, storage), 'puzzle', puzzleWin).progress;
    expect(afterPuzzle.dotStickers).toEqual(['fish']);
    const legacy = JSON.parse(JSON.stringify(afterPuzzle));
    delete legacy.dotStickers;
    storage.setItem(STORAGE_KEY, JSON.stringify(legacy));
    expect(loadProgress(false, storage)).toMatchObject({
      dotStickers: ['fish'], totalStars: 2, domains: { puzzle: { stars: 1 } },
    });

    // A previous-version reset cannot remove the new sidecar; its new puzzle star is not a drawing star.
    const oldReset = JSON.parse(JSON.stringify(applyRoundResult(createInitialProgress(), 'puzzle', puzzleWin).progress));
    delete oldReset.dotStickers;
    storage.setItem(STORAGE_KEY, JSON.stringify(oldReset));
    expect(loadProgress(false, storage)).toMatchObject({ dotStickers: [], totalStars: 1 });
    clearProgress(storage);
    expect(storage.length).toBe(0);
    expect(loadProgress(false, storage)).toMatchObject({ dotStickers: [], totalStars: 0 });
  });

  it('lets the app start with default progress when browser policy blocks access to local storage', () => {
    vi.stubGlobal('window', {
      get localStorage() { throw new DOMException('Denied by browser policy', 'SecurityError'); },
    });
    try {
      expect(loadProgress(true)).toMatchObject({
        settings: { reducedMotion: true },
        domains: { wordGarden: { completedRounds: 0 } },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('retains the extended stages through a v29 read-and-save without restoring reset progress', () => {
    const storage = new MemoryStorage();
    const win = { attempts: 8, requiredActions: 3, concepts: ['test'] };
    let progress = applyRoundResult(createInitialProgress(), 'memory', win).progress;
    for (let index = 0; index < RECENT_RESULT_LIMIT; index += 1) {
      progress = applyRoundResult(progress, 'memory', { ...win, success: false }).progress;
      progress = applyRoundResult(progress, 'numberPairs', win).progress;
    }
    saveProgress(progress, storage);
    const legacy = JSON.parse(storage.getItem(STORAGE_KEY)!);
    expect(legacy.domains.numberPairs.level).toBe(3);
    expect(legacy.domains.numberPairs.highestLevel).toBe(3);
    delete legacy.domains.memory.memoryStageWins;
    legacy.domains.numberPairs.recentResults.forEach((result: { level: number }) => {
      if (result.level > 3) result.level = 1;
    });
    storage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const restored = loadProgress(false, storage);
    expect(restored.domains.numberPairs.level).toBe(6);
    expect(restored.domains.numberPairs.highestLevel).toBe(6);
    expect(applyRoundResult(restored, 'memory', win).summary.level).toBe(2);
    expect(applyRoundResult(restored, 'numberPairs', win).summary.level).toBe(7);

    // Both the old reset path (base only) and the new reset path must stay reset.
    storage.removeItem(STORAGE_KEY);
    storage.setItem(STORAGE_KEY, JSON.stringify(createInitialProgress()));
    expect(loadProgress(false, storage).domains.numberPairs.level).toBe(1);
    expect(loadProgress(false, storage).domains.memory.memoryStageWins).toBe(0);
    clearProgress(storage);
    expect(storage.length).toBe(0);
  });

  it('persists adaptive progress and resumes the selected level', () => {
    const storage = new MemoryStorage();
    let progress = createInitialProgress(false, 1000);
    for (let index = 0; index < 3; index += 1) {
      progress = applyRoundResult(
        progress,
        'puzzle',
        { attempts: 2, requiredActions: 2, concepts: ['dog'] },
        1001 + index,
      ).progress;
    }
    progress = applyProgressionChoice(progress, 'puzzle', 'next', 1010).progress;
    progress.settings.childName = '李 小龙';

    saveProgress(progress, storage);
    const reloaded = loadProgress(false, storage);

    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(reloaded.domains.puzzle.level).toBe(2);
    expect(reloaded.domains.puzzle.completedRounds).toBe(3);
    expect(reloaded.domains.puzzle.firstAttemptSuccesses).toBe(3);
    expect(reloaded.domains.puzzle.totalAttempts).toBe(6);
    expect(reloaded.settings.childName).toBe('李 小龙');
  });
});
