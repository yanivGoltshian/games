import { DOMAIN_KEYS } from '../domain/types';

export const GAME_KEYS = [...DOMAIN_KEYS, 'connectDots'] as const;
export type GameKey = (typeof GAME_KEYS)[number];

export interface GameMeta {
  title: string;
  /** Used for aria-label/caregiver context only; never shown as a child-facing instructional paragraph. */
  subtitle: string;
  accentClass: string;
  colorToken: string;
}

export const gameMeta: Record<GameKey, GameMeta> = {
  listening: {
    title: 'שומעים ובוחרים',
    subtitle: 'מקשיבים למילה ולוחצים על התמונה הנכונה',
    accentClass: 'accent-listening',
    colorToken: 'coral',
  },
  counting: {
    title: 'כמה יש?',
    subtitle: 'סופרים בכיף בקצב שמתאים לשון',
    accentClass: 'accent-counting',
    colorToken: 'honey',
  },
  sorting: {
    title: 'ממיינים צבעים וצורות',
    subtitle: 'גוררים בעדינות למקום הנכון',
    accentClass: 'accent-sorting',
    colorToken: 'ocean',
  },
  puzzle: {
    title: 'פאזל קטן',
    subtitle: 'מחברים חתיכות גדולות עם סנאפ סלחני',
    accentClass: 'accent-puzzle',
    colorToken: 'plum',
  },
  memory: {
    title: 'זוגות זיכרון',
    subtitle: 'פותחים קלפים ומחפשים זוגות מוכרים',
    accentClass: 'accent-memory',
    colorToken: 'leaf',
  },
  numberPairs: {
    title: 'זוגות מספרים',
    subtitle: 'מתאימים מספרים זהים בשתי שורות',
    accentClass: 'accent-number-pairs',
    colorToken: 'aqua',
  },
  sillyAlien: {
    title: 'החייזר המבולבל',
    subtitle: 'עוזרים לחייזר שבלע את ההברה הראשונה — אומרים את המילה בקול',
    accentClass: 'accent-silly-alien',
    colorToken: 'alien',
  },
  wordGarden: {
    title: 'גן המילים',
    subtitle: 'בוחרים פירות אמיתיים ושומעים משפט גדל',
    accentClass: 'accent-word-garden',
    colorToken: 'leaf',
  },
  connectDots: {
    title: 'מחברים נקודות לחיים',
    subtitle: 'מחברים מספרים לפי הסדר ומגלים איזה ציור מתעורר לחיים',
    accentClass: 'accent-connect-dots',
    colorToken: 'aqua',
  },
};
