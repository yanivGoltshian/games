import {
  COUNTING_QUANTITY_FORMS,
  SUPPORTED_COUNTING_CONCEPT_IDS,
  SUPPORTED_COUNTING_COUNTS,
  getCountAloudWord,
  getCountingQuestion,
} from './countingQuantity';
import { learningConcepts, puzzleScenes, sortingItems } from './concepts';
import { DOT_ENCOURAGEMENT, DOT_NUMBER_SPEECH } from './dotSpeech';
import { buildPuzzleMissModelLine, buildSortingMissModelLine } from './feedbackSpeech';
import {
  MILESTONE_PRAISE_EN,
  MILESTONE_PRAISE_HE,
  PRAISE_EN,
  PRAISE_HE,
} from './praise';
import {
  RETRY_EN_MEMORY_REPEATED,
  RETRY_EN_MEMORY_STANDARD,
  RETRY_EN_NUMBER_PAIRS_REPEATED,
  RETRY_EN_NUMBER_PAIRS_STANDARD,
  RETRY_EN_REPEATED,
  RETRY_EN_STANDARD,
  RETRY_HE_MEMORY_REPEATED,
  RETRY_HE_MEMORY_STANDARD,
  RETRY_HE_NUMBER_PAIRS_REPEATED,
  RETRY_HE_NUMBER_PAIRS_STANDARD,
  RETRY_HE_REPEATED,
  RETRY_HE_STANDARD,
} from './retry';
import { LEVEL_UP_SPEECH, MORE_NUMBERS_SPEECH } from './levelUpSpeech';
import { LEGACY_LETTER_RECORDINGS, MORE_LETTERS_SPEECH } from './letterPairs';
import { buildCountingMissModel } from '../domain/countingFeedback';
import {
  SORTING_COLOR_LABELS,
  SORTING_SHAPE_LABELS,
} from '../domain/rounds';
import { getHebrewPronunciation } from './hebrewPronunciation';
import { MEMORY_GARDEN_CONCEPTS } from './memoryGarden';
import { GARDEN_SENTENCE_SPEECH_LINES } from './gardenSentences';
import type { SpeechLocale } from '../domain/types';
import { GARDEN_ASK, GARDEN_BANANA_SENTENCE, GARDEN_BANANA_WORDS, GARDEN_CHILDREN, GARDEN_CONNECTORS, GARDEN_EFFORT, GARDEN_FRUITS, GARDEN_INVITATION, GARDEN_PERSIMMON_WORD, GARDEN_STAGES, gardenChildPhrase, gardenPhrase } from './wordGarden';

export interface RecordedSpeechCatalogEntry {
  locale: SpeechLocale;
  /**
   * Unpointed source text. This is the runtime lookup key and the manifest key,
   * independent of whether an activity displays a pointed caption.
   */
  text: string;
  /**
   * Pointed pronunciation used only when synthesizing the recorded clip with
   * Azure neural speech. Present for Hebrew entries so vowelization is unambiguous. Stripping
   * its niqqud yields `text` exactly. Absent for locales that need no pointing.
   */
  spokenText?: string;
}

export function collectRecordedSpeechCatalog(): RecordedSpeechCatalogEntry[] {
  const entries = new Map<string, RecordedSpeechCatalogEntry>();
  const add = (locale: SpeechLocale, text: string, spokenText?: string): void => {
    const entry: RecordedSpeechCatalogEntry = { locale, text };
    if (locale === 'he-IL') {
      entry.spokenText = spokenText ?? getHebrewPronunciation(text);
    }
    entries.set(`${locale}\u0000${text}`, entry);
  };
  const addPair = (he: string, en: string): void => {
    add('he-IL', he);
    add('en-US', en);
    add('en-GB', en);
  };

  learningConcepts.forEach((concept) => addPair(concept.he, concept.en));
  sortingItems.forEach((item) => addPair(item.he, item.en));
  puzzleScenes.forEach((scene) => {
    addPair(scene.titleHe, scene.titleEn);
    addPair(scene.promptHe, scene.promptEn);
  });

  learningConcepts.forEach((concept) => {
    const englishArticle = concept.category === 'emotion' ? '' : 'the ';
    addPair(`איפה ${concept.he}?`, `Where is ${englishArticle}${concept.en}?`);
  });

  SUPPORTED_COUNTING_CONCEPT_IDS.forEach((conceptId) => {
    addPair(
      getCountingQuestion('he', conceptId),
      getCountingQuestion('en', conceptId),
    );
    SUPPORTED_COUNTING_COUNTS.forEach((count) => {
      const quantity = COUNTING_QUANTITY_FORMS[conceptId][count];
      addPair(quantity.he, quantity.en);
      for (const missCount of [1, 2]) {
        buildCountingMissModel(conceptId, count, missCount).lines.forEach((line) => {
          addPair(line.he, line.en);
        });
      }
    });
  });
  SUPPORTED_COUNTING_COUNTS.forEach((count) => {
    addPair(getCountAloudWord('he', count), getCountAloudWord('en', count));
  });
  [...DOT_NUMBER_SPEECH, ...Object.values(DOT_ENCOURAGEMENT)].forEach(({ he, spokenHe }) => {
    add('he-IL', he, spokenHe);
  });

  addPair('בוא נמיין לפי צבע', 'Let’s sort by color');
  addPair('בוא נמיין לפי צורה', 'Let’s sort by shape');
  Object.entries(SORTING_COLOR_LABELS).forEach(([id, label]) => {
    const line = buildSortingMissModelLine('color', label.he, label.en, `sort-zone:${id}`);
    addPair(line.he, line.en);
  });
  Object.entries(SORTING_SHAPE_LABELS).forEach(([id, label]) => {
    const line = buildSortingMissModelLine('shape', label.he, label.en, `sort-zone:${id}`);
    addPair(line.he, line.en);
  });

  const firstPuzzleMiss = buildPuzzleMissModelLine(1, 'puzzle-slot:any');
  const repeatedPuzzleMiss = buildPuzzleMissModelLine(2, 'puzzle-slot:any');
  addPair(firstPuzzleMiss.he, firstPuzzleMiss.en);
  addPair(repeatedPuzzleMiss.he, repeatedPuzzleMiss.en);
  addPair('פותחים שני קלפים ומחפשים זוג', 'Open two cards and find a pair');
  addPair('זוגות מספרים', 'Number pairs');
  addPair('מתאימים מספרים זהים בשתי שורות', 'Match identical numbers in two rows');
  addPair('לחץ על הזוגות', 'Press the pairs');
  LEVEL_UP_SPEECH.forEach((line) => addPair(line.he, line.en));
  addPair(MORE_NUMBERS_SPEECH.he, MORE_NUMBERS_SPEECH.en);
  for (const { he, spokenHe, en } of [...LEGACY_LETTER_RECORDINGS, MORE_LETTERS_SPEECH]) {
    add('he-IL', he, spokenHe);
    add('en-US', en);
    add('en-GB', en);
  }

  const addGardenLine = (line: { he: string; spokenHe: string; en: string }): void => {
    add('he-IL', line.he, line.spokenHe);
    add('en-US', line.en);
    add('en-GB', line.en);
  };
  addGardenLine(GARDEN_INVITATION);
  addGardenLine(GARDEN_EFFORT);
  addGardenLine(GARDEN_ASK);
  addGardenLine(GARDEN_PERSIMMON_WORD);
  GARDEN_BANANA_WORDS.forEach(addGardenLine);
  GARDEN_SENTENCE_SPEECH_LINES.forEach(addGardenLine);
  addGardenLine(GARDEN_BANANA_SENTENCE);
  MEMORY_GARDEN_CONCEPTS.forEach((concept) => addGardenLine(concept));
  GARDEN_STAGES.forEach((stage) => {
    addGardenLine(stage.line);
    addGardenLine(stage.expanded);
  });
  GARDEN_FRUITS.forEach((first) => {
    addGardenLine(gardenPhrase(first));
    GARDEN_CHILDREN.forEach((child) => addGardenLine(gardenChildPhrase(child, first)));
    GARDEN_FRUITS.filter((second) => second.id !== first.id).forEach((second) => {
      GARDEN_CONNECTORS.forEach((connector) => addGardenLine(gardenPhrase(first, second, connector)));
      GARDEN_CHILDREN.forEach((child) => addGardenLine(gardenChildPhrase(child, first, second)));
    });
  });

  [
    ...PRAISE_HE,
    ...MILESTONE_PRAISE_HE,
    ...RETRY_HE_STANDARD,
    ...RETRY_HE_REPEATED,
    ...RETRY_HE_MEMORY_STANDARD,
    ...RETRY_HE_MEMORY_REPEATED,
    ...RETRY_HE_NUMBER_PAIRS_STANDARD,
    ...RETRY_HE_NUMBER_PAIRS_REPEATED,
  ].forEach((line) => add('he-IL', line.text));
  [
    ...PRAISE_EN,
    ...MILESTONE_PRAISE_EN,
    ...RETRY_EN_STANDARD,
    ...RETRY_EN_REPEATED,
    ...RETRY_EN_MEMORY_STANDARD,
    ...RETRY_EN_MEMORY_REPEATED,
    ...RETRY_EN_NUMBER_PAIRS_STANDARD,
    ...RETRY_EN_NUMBER_PAIRS_REPEATED,
  ].forEach((line) => {
    add('en-US', line.text);
    add('en-GB', line.text);
  });
  return [...entries.values()].sort((left, right) => (
    left.locale.localeCompare(right.locale)
    || left.text.localeCompare(right.text)
  ));
}
