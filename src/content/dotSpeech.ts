import { getCountAloudSpokenWord, getCountAloudWord, SUPPORTED_COUNTING_COUNTS } from './countingQuantity';
import { stripNiqqud } from './hebrewPronunciation';

function dotLine(pointed: string) {
  const spokenHe = pointed.normalize('NFC');
  return { he: stripNiqqud(spokenHe), spokenHe };
}

// Standalone counting takes the feminine forms. Compound teens use the
// construct form of the unit (e.g. shlosh-esre, not shalosh-esre).
export const DOT_NUMBER_SPEECH = [
  ...SUPPORTED_COUNTING_COUNTS.map(n => ({ he: getCountAloudWord('he', n), spokenHe: getCountAloudSpokenWord(n) })),
  ...[
    'אַחַת עֶשְׂרֵה', 'שְׁתֵּים עֶשְׂרֵה', 'שְׁלוֹשׁ עֶשְׂרֵה',
    'אַרְבַּע עֶשְׂרֵה', 'חֲמֵשׁ עֶשְׂרֵה', 'שֵׁשׁ עֶשְׂרֵה',
    'שְׁבַע עֶשְׂרֵה', 'שְׁמוֹנֶה עֶשְׂרֵה', 'תְּשַׁע עֶשְׂרֵה',
    'עֶשְׂרִים', 'עֶשְׂרִים וְאַחַת', 'עֶשְׂרִים וּשְׁתַּיִים',
    'עֶשְׂרִים וְשָׁלוֹשׁ', 'עֶשְׂרִים וְאַרְבַּע', 'עֶשְׂרִים וְחָמֵשׁ',
    'עֶשְׂרִים וְשֵׁשׁ', 'עֶשְׂרִים וְשֶׁבַע', 'עֶשְׂרִים וּשְׁמוֹנֶה', 'עֶשְׂרִים וְתֵשַׁע',
  ].map(dotLine),
] as const;

export function getDotNumberSpeech(n: number) {
  const line = DOT_NUMBER_SPEECH[n - 1];
  if (!line) throw new RangeError(`No dot narration for number ${n}.`);
  return line;
}

export const DOT_ENCOURAGEMENT = {
  praise: dotLine('כָּל הַכָּבוֹד!'),
  excellent: dotLine('מְצוּיָּן!'),
  oneLeft: dotLine('עוֹד נְקוּדָּה אַחַת!'),
} as const;
