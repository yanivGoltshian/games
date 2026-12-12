import { stripNiqqud } from './hebrewPronunciation';

const names = [
  ['א', 'אָלֶף', 'Alef'],
  ['ב', 'בֵּית', 'Bet'],
  ['ג', 'גִּימֶל', 'Gimel'],
  ['ד', 'דָּלֶת', 'Dalet'],
  ['ה', 'הֵא', 'He'],
  ['ו', 'וָו', 'Vav'],
  ['ז', 'זַיִן', 'Zayin'],
  ['ח', 'חֵית', 'Het'],
  ['ט', 'טֵית', 'Tet'],
  ['י', 'יוּד', 'Yud'],
  ['כ', 'כַּף', 'Kaf'],
  ['ל', 'לָמֶד', 'Lamed'],
  ['מ', 'מֵם', 'Mem'],
  ['נ', 'נוּן', 'Nun'],
  ['ס', 'סָמֶךְ', 'Samekh'],
  ['ע', 'עַיִן', 'Ayin'],
  ['פ', 'פֵּא', 'Pe'],
  ['צ', 'צָדִי', 'Tsadi'],
  ['ק', 'קוּף', 'Kuf'],
  ['ר', 'רֵישׁ', 'Resh'],
  ['ש', 'שִׁין', 'Shin'],
  ['ת', 'תָּו', 'Tav'],
] as const;

export type LetterGlyph = (typeof names)[number][0];
export const HEBREW_LETTERS = names.map(([glyph, he, en]) => ({ glyph, he, en, letterGlyph: glyph }));

// Keep the immutable v1 catalog reproducible for previously installed tabs.
// Current boards never use its prefixed Hebrew or transliterated English clips.
export const LEGACY_LETTER_RECORDINGS = names.map(([glyph, he, en]) => {
  const pointed = glyph === 'י' ? 'יוֹד' : glyph === 'ק' ? 'קוֹף' : glyph === 'ת' ? 'תָו' : he;
  return { he: `האות ${stripNiqqud(pointed)}`, spokenHe: `הָאוֹת ${pointed}`,
    en: glyph === 'י' ? 'Yod' : glyph === 'ק' ? 'Qof' : en };
});

export const MORE_LETTERS_SPEECH = {
  he: 'עכשיו יותר אותיות',
  spokenHe: 'עַכְשָׁיו יוֹתֵר אוֹתִיּוֹת',
  en: 'Now more letters',
};
