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
  ].map(dotLine),
  ...['עֶשְׂרִים', 'שְׁלוֹשִׁים', 'אַרְבָּעִים', 'חֲמִישִּׁים'].flatMap(tens =>
    ['', 'וְאַחַת', 'וּשְׁתַּיִים', 'וְשָׁלוֹשׁ', 'וְאַרְבַּע', 'וְחָמֵשׁ',
      'וְשֵׁשׁ', 'וְשֶׁבַע', 'וּשְׁמוֹנֶה', 'וְתֵשַׁע'].map(unit => dotLine(unit ? `${tens} ${unit}` : tens))),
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
