import { describe, expect, it, vi } from 'vitest';
import { applyProgressionChoice, applyRoundResult, createInitialProgress, RECENT_RESULT_LIMIT } from '../domain/progression';
import { clearProgress, loadProgress, saveProgress, STORAGE_KEY } from './storage';
import {
  createDotLayout, createDotTraceState, recordDotDrawing, reduceDotTrace,
} from '../games/connectDotsState';
import { createDotRun } from '../domain/dotRun';
import { DOT_DRAWINGS } from '../content/dotDrawings';
import { stageDrawing } from '../games/stageDrawing';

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

function finishDrawing(stage: number, id: string) {
  const dots = stageDrawing(DOT_DRAWINGS.find(d => d.id === id)!, stage).points.map((_, index) => ({ x: index * 64, y: 0 }));
  const layout = createDotLayout(stage, dots, 24);
  const started = reduceDotTrace(createDotTraceState(stage), {
    type: 'down', isPrimary: true, pointerId: 1, at: dots[0]!,
  }, layout);
  return reduceDotTrace(started, { type: 'up', at: dots.at(-1)!, pointerId: 1 }, layout);
}

describe('progress storage', () => {
  it.each([undefined, 10])('retires Alien without transferring its milestones or losing previous awards (total=%s)', (totalStars) => {
    const storage = new MemoryStorage();
    const stickers = ['fish', 'airplane-cloud'];
    storage.setItem(STORAGE_KEY, JSON.stringify({
      version: 6, totalStars, settings: { languageMode: 'bilingual' },
      domains: {
        sillyAlien: { stars: 4, completedRounds: 4, level: 2 },
        numberPairs: { stars: 3, attempts: 3, successes: 3, level: 3 },
        sorting: { stars: 1, level: 2 },
      },
      ...(totalStars === undefined ? { dotStickers: stickers } : {}),
    }));
    storage.setItem(`${STORAGE_KEY}:dot-stickers:v1`, JSON.stringify({ surplus: 2, ids: stickers }));
    const loaded = loadProgress(false, storage);
    expect(loaded.totalStars).toBe(10);
    expect(loaded.dotStickers).toEqual(stickers);
    expect(loaded.domains).not.toHaveProperty('sillyAlien');
    expect(loaded.domains.letterPairs).toEqual(createInitialProgress().domains.letterPairs);
    const run = createDotRun(loaded.dotStickers);
    expect(run.completed).toBe(1);
    const next = run.order[run.completed]!;
    let updated = recordDotDrawing({ ...loaded, dotRun: run }, finishDrawing(2, next), next, run.id);
    expect(updated.dotStickerPoints).toBe(12 + 7);
    for (let win = 0; win < 9; win++) {
      updated = applyRoundResult(updated, 'letterPairs', { attempts: 2, concepts: ['letter-א', 'letter-ב'] }).progress;
    }
    saveProgress(updated, storage);
    const restored = loadProgress(false, storage);
    expect(restored).toMatchObject({
      totalStars: 20, settings: loaded.settings, dotStickers: [...stickers, next],
      dotRun: { ...run, completed: 2 }, dotStickerPoints: updated.dotStickerPoints,
      domains: { numberPairs: loaded.domains.numberPairs, sorting: loaded.domains.sorting,
        letterPairs: { stars: 9, level: 8, highestLevel: 8, completedRounds: 9 } },
    });
  });

  it('adds one sticker and star on first completion, not on restart, replay, duplicate callback or skipped stage', () => {
    const storage = new MemoryStorage();
    const older = applyRoundResult(createInitialProgress(), 'counting', { attempts: 1, concepts: ['apple'] }).progress;
    const legacy = JSON.parse(JSON.stringify(older));
    delete legacy.dotStickers;
    storage.setItem(STORAGE_KEY, JSON.stringify(legacy));
    const profile = loadProgress(false, storage);
    profile.dotRun = createDotRun([]);
    const run = profile.dotRun;
    const [first, second] = [run.order[0]!, run.order[1]!];
    expect(profile.dotStickers).toEqual([]);
    expect(profile.domains.counting).toEqual(older.domains.counting);
    expect(recordDotDrawing(profile, createDotTraceState(), first, run.id)).toBe(profile);
    const later = finishDrawing(2, second);
    expect(recordDotDrawing(profile, later, second, run.id)).toBe(profile);

    const win = finishDrawing(1, first);
    expect(recordDotDrawing(profile, { ...win, confirmed: 7 }, first, run.id)).toBe(profile);
    const earned = recordDotDrawing(profile, win, first, run.id);
    expect(recordDotDrawing(earned, win, first, run.id)).toBe(earned);
    expect(earned.dotStickers).toEqual([first]);
    expect(earned.totalStars).toBe(2);
    saveProgress(earned, storage);

    const reentered = loadProgress(false, storage);
    expect(reentered.dotRun).toEqual({ ...run, completed: 1 });
    expect(recordDotDrawing(reentered, win, first, run.id)).toBe(reentered);
    expect(recordDotDrawing(reentered, later, 'other-drawing', run.id)).toBe(reentered);
    expect(recordDotDrawing(reentered, later, first, run.id)).toBe(reentered);
    saveProgress(recordDotDrawing(reentered, later, second, run.id), storage);
    const restored = loadProgress(false, storage);
    expect(restored.dotStickers).toEqual([first, second]);
    expect(restored.totalStars).toBe(3);
    expect(restored.domains).toEqual(profile.domains);
    expect(restored.settings).toEqual(profile.settings);
    const restarted = { ...restored, dotRun: { ...run, completed: 0, id: 'new-run' } };
    expect(recordDotDrawing(restarted, win, first, run.id)).toBe(restarted);
    const again = recordDotDrawing(restarted, win, first, restarted.dotRun.id);
    expect(again).toEqual({ ...restarted, updatedAt: again.updatedAt, dotRun: { ...restarted.dotRun, completed: 1 } });
  });

  it('keeps stickers after an older tab rewrites the profile but never resurrects them after reset', () => {
    const storage = new MemoryStorage();
    const initial = { ...createInitialProgress(), dotRun: { ...createDotRun(['fish']), completed: 0 } };
    const earned = recordDotDrawing(initial, finishDrawing(1, 'fish'), 'fish', initial.dotRun.id);
    saveProgress(earned, storage);
    const puzzleWin = { attempts: 1, concepts: ['dog'] };
    const afterPuzzle = applyRoundResult(loadProgress(false, storage), 'puzzle', puzzleWin).progress;
    expect(afterPuzzle.dotStickers).toEqual(['fish']);
    const legacy = JSON.parse(JSON.stringify(afterPuzzle));
    delete legacy.dotStickers;
    delete legacy.dotRun;
    delete legacy.dotStickerPoints;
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
