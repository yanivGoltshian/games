import { describe, expect, it } from 'vitest';
import { REALISTIC_CONCEPT_IDS } from '../art/conceptAssets';
import { ORIGINAL_PUZZLE_SCENE_IDS, sceneImageHref } from '../art/puzzleScenes';
import {
  conceptPuzzleScenes,
  learningConcepts,
  originalPuzzleScenes,
} from '../content/concepts';
import { getCountingQuestion, type CountingConceptId } from '../content/countingQuantity';
import { getMemoryConcept } from '../content/memoryGarden';
import { applyRoundResult, createInitialDomainProgress, createInitialProgress } from './progression';
import {
  NUMBER_PAIRS_GENERATION_ATTEMPTS,
  generateCountingRound,
  generateListeningRound,
  generateMemoryRound,
  generateLetterPairsRound,
  generateNumberPairsRound,
  generatePuzzleRound,
  generateSortingRound,
  getCountingRoundSignature,
  getListeningRoundSignature,
  getMemoryRoundSignature,
  memoryPairCountForLevel,
  getNumberPairsRoundSignature,
  getPuzzleRoundSignature,
} from './rounds';

const NEW_CONCEPT_IDS = [
  'duck',
  'rabbit',
  'elephant',
  'strawberry',
  'orange',
  'carrot',
  'cup',
  'spoon',
  'chair',
  'bus',
  'train',
  'airplane',
  'flower',
  'tree',
] as const;

function permutations(values: readonly number[]): number[][] {
  if (values.length === 0) {
    return [[]];
  }
  return values.flatMap((value, index) => permutations([
    ...values.slice(0, index),
    ...values.slice(index + 1),
  ]).map((tail) => [value, ...tail]));
}

describe('round generation', () => {
  it('introduces Alef and Bet first and draws distinct matching pairs from the full alphabet on later boards', () => {
    expect(generateLetterPairsRound(2, 1).selectedValues).toEqual([1, 2]);
    expect(generateLetterPairsRound(3, 1).selectedValues).toEqual([1, 2, 3]);
    const seen = new Set<number>();
    for (let size = 4; size <= 10; size++) {
      for (let seed = 0; seed < 10; seed++) {
        const { topRow, bottomRow, selectedValues } = generateLetterPairsRound(size, seed);
        expect(new Set(topRow).size).toBe(size);
        expect(new Set(bottomRow)).toEqual(new Set(topRow));
        expect(bottomRow).not.toEqual(topRow);
        selectedValues.forEach((value) => seen.add(value));
      }
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
  });

  it('limits every generated vocabulary concept to a licensed realistic asset', () => {
    const assetIds = new Set<string>(REALISTIC_CONCEPT_IDS);
    const levels = [1, 2, 3] as const;
    expect(learningConcepts.every((concept) => assetIds.has(concept.id))).toBe(true);

    for (let index = 0; index < 50; index += 1) {
      const domain = createInitialDomainProgress();
      domain.level = levels[index % levels.length]!;
      const listening = generateListeningRound(domain, `art-listening-${index}`);
      const counting = generateCountingRound(domain, `art-counting-${index}`);
      const memory = generateMemoryRound(domain, `art-memory-${index}`);
      const puzzle = generatePuzzleRound(domain, `art-puzzle-${index}`);
      expect([listening.targetId, ...listening.optionIds, counting.countingConceptId]
        .every((conceptId) => assetIds.has(conceptId))).toBe(true);
      expect(memory.pairConceptIds.every((conceptId) => getMemoryConcept(conceptId) !== undefined)).toBe(true);
      expect(sceneImageHref(puzzle.scene)).not.toBe('');
    }
    expect(ORIGINAL_PUZZLE_SCENE_IDS).toEqual([
      'blue-forest-party',
      'rescue-planes',
      'giant-carrot-garden',
    ]);
  });

  it('is deterministic for the same listening seed', () => {
    const domain = createInitialDomainProgress();
    const first = generateListeningRound(domain, 'same-seed');
    const second = generateListeningRound(domain, 'same-seed');

    expect(first).toEqual(second);
  });

  it('prioritizes same-category listening choices before deterministic fallback choices', () => {
    const domain = createInitialDomainProgress();
    domain.level = 3;
    for (let index = 0; index < 80; index += 1) {
      const round = generateListeningRound(domain, `semantic-group-${index}`);
      const target = learningConcepts.find((concept) => concept.id === round.targetId)!;
      const availableSameCategory = learningConcepts.filter(
        (concept) => concept.id !== target.id && concept.category === target.category,
      ).length;
      const selectedSameCategory = round.optionIds.filter(
        (conceptId) => conceptId !== target.id
          && learningConcepts.find((concept) => concept.id === conceptId)?.category === target.category,
      ).length;

      expect(selectedSameCategory).toBe(Math.min(round.optionIds.length - 1, availableSameCategory));
    }
  });

  it('respects counting difficulty bands', () => {
    const domain = createInitialDomainProgress();
    domain.level = 3;

    const round = generateCountingRound(domain, 'counting');

    expect(round.targetCount).toBeLessThanOrEqual(10);
    expect(round.targetCount).toBeGreaterThanOrEqual(1);
    expect(round.options).toContain(round.targetCount);
  });

  it('uses the selected concept question for every counting round', () => {
    const domain = createInitialDomainProgress();
    domain.level = 3;
    const seenConcepts = new Set<string>();

    for (let index = 0; index < 500; index += 1) {
      const round = generateCountingRound(domain, `counting-question-${index}`);
      const conceptId = round.countingConceptId as CountingConceptId;
      seenConcepts.add(conceptId);
      expect(round.promptHe).toBe(getCountingQuestion('he', conceptId));
      expect(round.promptEn).toBe(getCountingQuestion('en', conceptId));
      expect(round.promptHe).not.toBe('כמה יש כאן?');
      expect(round.promptEn).not.toBe('How many do you see?');
    }

    expect([...seenConcepts].sort()).toEqual([
      'airplane',
      'apple',
      'ball',
      'banana',
      'bus',
      'carrot',
      'chair',
      'cup',
      'duck',
      'elephant',
      'flower',
      'orange',
      'rabbit',
      'spoon',
      'strawberry',
      'train',
      'tree',
    ]);
  });

  it('builds sorting bins that match the requested rule', () => {
    const domain = createInitialDomainProgress();
    domain.level = 2;

    const round = generateSortingRound(domain, 'sorting');

    expect(round.items.length).toBeGreaterThanOrEqual(5);
    expect(round.bins.every((bin) => bin.rule === round.rule)).toBe(true);
  });

  it.each([
    [1, 1, 2, 2],
    [2, 2, 2, 4],
    [3, 3, 3, 9],
  ] as const)('creates the level %i puzzle as %ix%i with %i pieces', (level, rows, cols, count) => {
    const domain = createInitialDomainProgress();
    domain.level = level;

    const round = generatePuzzleRound(domain, `puzzle-level-${level}`);

    expect(round.rows).toBe(rows);
    expect(round.cols).toBe(cols);
    expect(round.pieces).toHaveLength(count);
    expect(round.pieces).toHaveLength(round.rows * round.cols);
  });

  it('uses only the original narrative scenes for default puzzles', () => {
    const domain = createInitialDomainProgress();
    domain.level = 3;
    const originalIds = new Set(originalPuzzleScenes.map((scene) => scene.id));
    const generatedIds = new Set(
      Array.from({ length: 80 }, (_, index) => generatePuzzleRound(domain, `narrative-puzzle-${index}`).scene.id),
    );

    expect([...generatedIds].every((sceneId) => originalIds.has(sceneId))).toBe(true);
    expect(generatedIds).toEqual(originalIds);
  });

  it('creates matching memory pairs', () => {
    const domain = createInitialDomainProgress();
    const round = generateMemoryRound(domain, 'memory');
    const counts = new Map<string, number>();

    round.cards.forEach((card) => {
      counts.set(card.pairId, (counts.get(card.pairId) ?? 0) + 1);
    });

    expect([...counts.values()]).toEqual(Array(round.pairConceptIds.length).fill(2));
  });

  it('rotates complete single-topic boards from two pairs through repeated wins at eight', () => {
    let progress = createInitialProgress(false, 0);
    const history: string[] = [];
    const garden = ['flower', 'tree', 'watering-can', 'carrot', 'strawberry', 'apple', 'orange', 'persimmon', 'dates'];
    for (const [level, topic] of [
      [1, 'emotion'], [2, 'fruit'], [3, 'transport'], [4, 'animal'], [5, 'emotion'],
      [6, 'garden'], [7, 'shape'], [7, 'garden'], [7, 'shape'], [7, 'garden'],
    ] as const) {
      const domain = { ...progress.domains.memory, level };
      const round = generateMemoryRound(domain, `visit-${history.length}`, history.slice(-8));
      expect(new Set(round.pairConceptIds).size).toBe(level + 1);
      expect(round.cards).toHaveLength(2 * (level + 1));
      for (const id of round.pairConceptIds) {
        const concept = getMemoryConcept(id)!;
        expect(concept.introducedAtLevel).toBeLessThanOrEqual(level);
        if (topic === 'garden') expect(garden).toContain(id);
        else expect(concept.category).toBe(topic);
        expect(round.cards.filter((card) => card.conceptId === id && card.pairId === id)).toHaveLength(2);
      }
      history.push(getMemoryRoundSignature(round));
      progress = applyRoundResult(progress, 'memory', {
        attempts: round.pairConceptIds.length + 2,
        requiredActions: round.pairConceptIds.length,
        concepts: round.pairConceptIds,
      }).progress;
    }
  });

  it.each([
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 8],
  ] as const)('uses level %i to create %i memory pairs', (level, pairCount) => {
    const domain = createInitialDomainProgress();
    domain.level = level;
    const round = generateMemoryRound(domain, `memory-pairs-${level}`);

    expect(memoryPairCountForLevel(level)).toBe(pairCount);
    expect(round.pairConceptIds).toHaveLength(pairCount);
    expect(round.cards).toHaveLength(pairCount * 2);
  });

  it('restarts every size with a different, stage-appropriate topic without growing the board', () => {
    for (const level of [1, 2, 3, 4, 5, 6, 7] as const) {
      const domain = { ...createInitialDomainProgress(), level };
      const first = generateMemoryRound(domain, 'restart');
      const second = generateMemoryRound(domain, 'restart', [getMemoryRoundSignature(first)]);
      expect(new Set(second.pairConceptIds).size).toBe(level + 1);
      expect(second.pairConceptIds.every((id) => !first.pairConceptIds.includes(id)
        && getMemoryConcept(id)!.introducedAtLevel <= level)).toBe(true);
    }
  });

  it('keeps memory shuffles and signatures stable for identical inputs', () => {
    const domain = createInitialDomainProgress();
    domain.level = 7;
    const history = ['emotion-happy,emotion-sad'];
    const first = generateMemoryRound(domain, 'stable-memory-layout', history);
    const second = generateMemoryRound(domain, 'stable-memory-layout', history);

    expect(second.cards).toEqual(first.cards);
    expect(second.pairConceptIds).toEqual(first.pairConceptIds);
    expect(getMemoryRoundSignature(second)).toBe(getMemoryRoundSignature(first));
    expect(new Set(first.cards.map((card) => card.id)).size).toBe(16);
  });

  describe('level 1 early constraints', () => {
    it('offers at most two listening choices', () => {
      const domain = createInitialDomainProgress();
      const round = generateListeningRound(domain, 'listening-level-1');

      expect(round.optionIds).toHaveLength(2);
      expect(round.optionIds).toContain(round.targetId);
    });

    it('offers at most two counting choices', () => {
      const domain = createInitialDomainProgress();
      const round = generateCountingRound(domain, 'counting-level-1');

      expect(round.options.length).toBeLessThanOrEqual(2);
      expect(round.options).toContain(round.targetCount);
    });

    it('keeps level-one counting on the original three countable concepts', () => {
      const domain = createInitialDomainProgress();
      const seen = new Set<string>();

      for (let index = 0; index < 100; index += 1) {
        seen.add(generateCountingRound(domain, `counting-level-1-${index}`).countingConceptId);
      }

      expect([...seen].sort()).toEqual(['apple', 'ball', 'banana']);
    });

    it('sorts exactly two objects across exactly two bins', () => {
      const domain = createInitialDomainProgress();
      const round = generateSortingRound(domain, 'sorting-level-1');

      expect(round.items).toHaveLength(2);
      expect(round.bins).toHaveLength(2);
    });

    it('builds a two-piece puzzle', () => {
      const domain = createInitialDomainProgress();
      const round = generatePuzzleRound(domain, 'puzzle-level-1');

      expect(round.pieces).toHaveLength(2);
    });

    it('keeps level-one puzzles on the three original scenes', () => {
      const domain = createInitialDomainProgress();

      for (let index = 0; index < 100; index += 1) {
        expect(generatePuzzleRound(domain, `puzzle-level-1-${index}`).scene.image.kind).toBe('original');
      }
    });

    it('builds a two-pair memory round', () => {
      const domain = createInitialDomainProgress();
      const round = generateMemoryRound(domain, 'memory-level-1');

      expect(round.pairConceptIds).toHaveLength(2);
      expect(round.cards).toHaveLength(4);
    });
  });

  describe('expanded concept coverage and anti-repetition', () => {
    it('covers all 14 approved concepts in listening, counting, and concept puzzles', () => {
      const domain = createInitialDomainProgress();
      domain.level = 3;
      const listening = new Set<string>();
      const counting = new Set<string>();

      for (let index = 0; index < 1_200; index += 1) {
        const listeningRound = generateListeningRound(domain, `coverage-listening-${index}`);
        listening.add(listeningRound.targetId);
        counting.add(generateCountingRound(domain, `coverage-counting-${index}`).countingConceptId);
      }

      for (const conceptId of NEW_CONCEPT_IDS) {
        expect(listening).toContain(conceptId);
        expect(counting).toContain(conceptId);
      }
      expect(conceptPuzzleScenes).toHaveLength(NEW_CONCEPT_IDS.length);
      expect(conceptPuzzleScenes.map((scene) => (
        scene.image.kind === 'concept' ? scene.image.conceptId : null
      ))).toEqual(NEW_CONCEPT_IDS);
    });

    it('is deterministic for identical seeds and recent-round histories', () => {
      const domain = createInitialDomainProgress();
      domain.level = 3;
      const history = ['unrelated-signature'];

      expect(generateListeningRound(domain, 'stable', history)).toEqual(
        generateListeningRound(domain, 'stable', history),
      );
      expect(generateCountingRound(domain, 'stable', history)).toEqual(
        generateCountingRound(domain, 'stable', history),
      );
      expect(generateMemoryRound(domain, 'stable', history)).toEqual(
        generateMemoryRound(domain, 'stable', history),
      );
      expect(generatePuzzleRound(domain, 'stable', history)).toEqual(
        generatePuzzleRound(domain, 'stable', history),
      );
    });

    it('avoids immediate concept reuse while keeping every generator bounded', () => {
      const domain = createInitialDomainProgress();
      domain.level = 3;
      let listeningHistory: string[] = [];
      let countingHistory: string[] = [];
      let memoryHistory: string[] = [];
      let puzzleHistory: string[] = [];
      let previousListening = new Set<string>();
      let previousCountingConcept = '';
      let previousMemory = new Set<string>();
      let previousPuzzle = '';

      for (let index = 0; index < 24; index += 1) {
        const listeningRound = generateListeningRound(domain, 'recent-safe', listeningHistory);
        const listeningIds = new Set(listeningRound.optionIds);
        if (previousListening.size > 0) {
          expect([...listeningIds].some((id) => previousListening.has(id))).toBe(false);
        }
        previousListening = listeningIds;
        listeningHistory = [...listeningHistory, getListeningRoundSignature(listeningRound)].slice(-8);

        const countingRound = generateCountingRound(domain, 'recent-safe', countingHistory);
        if (previousCountingConcept) {
          expect(countingRound.countingConceptId).not.toBe(previousCountingConcept);
        }
        previousCountingConcept = countingRound.countingConceptId;
        countingHistory = [...countingHistory, getCountingRoundSignature(countingRound)].slice(-8);

        const memoryRound = generateMemoryRound(domain, 'recent-safe', memoryHistory);
        const memoryIds = new Set(memoryRound.pairConceptIds);
        if (previousMemory.size > 0) {
          expect([...memoryIds].some((id) => previousMemory.has(id))).toBe(false);
        }
        previousMemory = memoryIds;
        memoryHistory = [...memoryHistory, getMemoryRoundSignature(memoryRound)].slice(-8);

        const puzzleRound = generatePuzzleRound(domain, 'recent-safe', puzzleHistory);
        if (previousPuzzle) {
          expect(puzzleRound.scene.id).not.toBe(previousPuzzle);
        }
        previousPuzzle = puzzleRound.scene.id;
        puzzleHistory = [...puzzleHistory, getPuzzleRoundSignature(puzzleRound)].slice(-8);
      }
    });
  });

  describe('number pairs', () => {
    it.each([
      [2, 2], [3, 3], [4, 6], [5, 10], [6, 10], [7, 10], [8, 10], [9, 10], [10, 10],
    ] as const)('uses exactly %i different values within 1..%i in both rows', (count, max) => {
      for (let index = 0; index < 40; index += 1) {
        const round = generateNumberPairsRound(count, `number-pairs-${count}-${index}`);
        const sortedSelection = [...round.selectedValues].sort((left, right) => left - right);

        expect(round.selectedValues).toHaveLength(count);
        expect(new Set(round.selectedValues).size).toBe(count);
        expect(round.selectedValues.every((value) => value >= 1 && value <= max)).toBe(true);
        expect([...round.topRow].sort((left, right) => left - right)).toEqual(sortedSelection);
        expect([...round.bottomRow].sort((left, right) => left - right)).toEqual(sortedSelection);
        expect(round.topRow).not.toEqual(round.bottomRow);
        expect(round.signature).toBe(getNumberPairsRoundSignature(round));
        expect(round.promptHe).not.toBe('');
        expect(round.promptEn).not.toBe('');
      }
    });

    it('always offers one and two first, then introduces three', () => {
      for (let index = 0; index < 20; index += 1) {
        expect(generateNumberPairsRound(2, index).selectedValues).toEqual([1, 2]);
        expect(generateNumberPairsRound(3, index).selectedValues).toEqual([1, 2, 3]);
      }
    });

    it('is deterministic for the same seed and signature history', () => {
      const history = ['unrelated-signature'];

      expect(generateNumberPairsRound(5, 'stable-board', history)).toEqual(
        generateNumberPairsRound(5, 'stable-board', history),
      );
    });

    it('uses stable signatures that distinguish row arrangements', () => {
      const first = getNumberPairsRoundSignature({
        selectedValues: [3, 1, 2],
        topRow: [1, 2, 3],
        bottomRow: [2, 3, 1],
      });
      const sameBoard = getNumberPairsRoundSignature({
        selectedValues: [1, 2, 3],
        topRow: [1, 2, 3],
        bottomRow: [2, 3, 1],
      });
      const differentBoard = getNumberPairsRoundSignature({
        selectedValues: [1, 2, 3],
        topRow: [3, 2, 1],
        bottomRow: [2, 3, 1],
      });

      expect(first).toBe(sameBoard);
      expect(first).not.toBe(differentBoard);
    });

    it('avoids immediate and local board repeats deterministically', () => {
      const signatures: string[] = [];

      for (let index = 0; index < 20; index += 1) {
        const round = generateNumberPairsRound(4, 'repeat-safe-board', signatures);
        expect(signatures).not.toContain(round.signature);
        signatures.push(round.signature);
      }

      expect(new Set(signatures).size).toBe(signatures.length);
      expect(generateNumberPairsRound(4, 'repeat-safe-board', signatures)).toEqual(
        generateNumberPairsRound(4, 'repeat-safe-board', signatures),
      );
    });

    it('terminates with a deterministic fallback when every two-pair board is in history', () => {
      const rows = permutations([1, 2]);
      const exhaustiveHistory = rows.flatMap((topRow) => rows
        .filter((bottomRow) => bottomRow.some((value, index) => value !== topRow[index]))
        .map((bottomRow) => getNumberPairsRoundSignature({
          selectedValues: [1, 2],
          topRow,
          bottomRow,
        })));

      expect(NUMBER_PAIRS_GENERATION_ATTEMPTS).toBeGreaterThan(0);
      const first = generateNumberPairsRound(2, 'bounded-fallback', exhaustiveHistory);
      const second = generateNumberPairsRound(2, 'bounded-fallback', exhaustiveHistory);

      expect(first).toEqual(second);
      expect(exhaustiveHistory).toContain(first.signature);
      expect(first.topRow).not.toEqual(first.bottomRow);
    });
  });
});
