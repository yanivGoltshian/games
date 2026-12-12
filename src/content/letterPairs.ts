import { stripNiqqud } from './hebrewPronunciation';

// The ordinal is the stable tile ID; the glyph is never used as a speech key.
export const HEBREW_LETTERS = ([
  ['א', 'אָלֶף', 'Alef'],
  ['ב', 'בֵּית', 'Bet'],
  ['ג', 'גִּימֶל', 'Gimel'],
  ['ד', 'דָּלֶת', 'Dalet'],
  ['ה', 'הֵא', 'He', 'Hay'],
  ['ו', 'וָו', 'Vav'],
  ['ז', 'זַיִן', 'Zayin'],
  ['ח', 'חֵית', 'Het'],
  ['ט', 'טֵית', 'Tet'],
  ['י', 'יוֹד', 'Yod'],
  ['כ', 'כַּף', 'Kaf'],
  ['ל', 'לָמֶד', 'Lamed'],
  ['מ', 'מֵם', 'Mem'],
  ['נ', 'נוּן', 'Nun', 'Noon'],
  ['ס', 'סָמֶךְ', 'Samekh'],
  ['ע', 'עַיִן', 'Ayin'],
  ['פ', 'פֵּא', 'Pe', 'Pay'],
  ['צ', 'צָדִי', 'Tsadi'],
  ['ק', 'קוֹף', 'Qof'],
  ['ר', 'רֵישׁ', 'Resh'],
  ['ש', 'שִׁין', 'Shin'],
  ['ת', 'תָו', 'Tav'],
] as const).map(([glyph, pointed, en, spokenEn]) => ({
  glyph,
  he: `האות ${stripNiqqud(pointed)}`,
  spokenHe: `הָאוֹת ${pointed}`,
  en,
  ...(spokenEn ? { spokenEn } : {}),
}));

export const MORE_LETTERS_SPEECH = {
  he: 'עכשיו יותר אותיות',
  spokenHe: 'עַכְשָׁיו יוֹתֵר אוֹתִיּוֹת',
  en: 'Now more letters',
};
