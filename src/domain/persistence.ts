import {
  createInitialProgress,
  createInitialSettings,
  getDomainMaxLevel,
  getMemoryStageWins,
  RECENT_RESULT_LIMIT,
  STORAGE_SCHEMA_VERSION,
} from './progression';
import { normalizeChildName } from './childName';
import { readDotStickers } from './dotStickers';
import { readDotRun } from './dotRun';
import { DEFAULT_ENGLISH_VOICE_LOCALE } from './narrationVoice';
import type {
  AppProgress,
  ConceptStat,
  DomainProgress,
  RecentRoundResult,
  ToddlerSettings,
} from './types';
import { DOMAIN_KEYS } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizeTotalStars(value: unknown, domainStars: number): number {
  return Math.max(domainStars, 0, Math.ceil(asNumber(value, domainStars)));
}

export function retiredAlienStars(domains: unknown): number {
  const alien = isRecord(domains) ? domains.sillyAlien : undefined;
  return isRecord(alien) ? Math.max(0, Math.round(asNumber(alien.stars, 0))) : 0;
}

function clampLevel(
  value: unknown,
  maxLevel: DomainProgress['level'],
): DomainProgress['level'] {
  if (
    typeof value === 'number'
    && Number.isInteger(value)
    && value >= 1
    && value <= maxLevel
  ) {
    return value as DomainProgress['level'];
  }
  return 1;
}

function sanitizeConceptStat(value: unknown): ConceptStat {
  const fallback: ConceptStat = {
    attempts: 0,
    successes: 0,
    streak: 0,
    mastery: 0,
  };

  if (!isRecord(value)) {
    return fallback;
  }

  const attempts = Math.max(0, Math.round(asNumber(value.attempts, 0)));
  const successes = Math.max(0, Math.min(attempts, Math.round(asNumber(value.successes, 0))));
  const streak = Math.max(0, Math.round(asNumber(value.streak, 0)));
  const mastery = Math.min(1, Math.max(0, asNumber(value.mastery, successes === 0 ? 0 : successes / Math.max(1, attempts))));

  return { attempts, successes, streak, mastery };
}

function sanitizeSettings(input: unknown, prefersReducedMotion: boolean): ToddlerSettings {
  const defaults = createInitialSettings(prefersReducedMotion);
  if (!isRecord(input)) {
    return defaults;
  }

  const languageMode = input.languageMode === 'en' || input.languageMode === 'bilingual' ? input.languageMode : 'he';
  const englishVoiceLocale = input.englishVoiceLocale === 'en-GB'
    ? 'en-GB'
    : DEFAULT_ENGLISH_VOICE_LOCALE;
  const soundLevel = Math.min(1, Math.max(0, asNumber(input.soundLevel, defaults.soundLevel)));
  const reducedMotion = typeof input.reducedMotion === 'boolean' ? input.reducedMotion : defaults.reducedMotion;
  const quietMode = typeof input.quietMode === 'boolean' ? input.quietMode : defaults.quietMode;

  return {
    childName: normalizeChildName(input.childName),
    languageMode,
    englishVoiceLocale,
    soundLevel,
    reducedMotion,
    quietMode,
    ...(input.dotHints === false ? { dotHints: false } : {}),
    ...(typeof input.gardenAvatarPhotoId === 'string' && input.gardenAvatarPhotoId.length > 0 && input.gardenAvatarPhotoId.length <= 120
      ? { gardenAvatarPhotoId: input.gardenAvatarPhotoId } : {}),
  };
}

function sanitizeRecentResult(
  value: unknown,
  maxLevel: DomainProgress['level'],
): RecentRoundResult | null {
  if (!isRecord(value)) {
    return null;
  }

  const success = value.success === true;
  return {
    completedAt: Math.max(0, Math.round(asNumber(value.completedAt, 0))),
    level: clampLevel(value.level, maxLevel),
    success,
    firstAttempt: success && value.firstAttempt === true,
    attempts: Math.max(1, Math.round(asNumber(value.attempts, 1))),
  };
}

function sanitizeDomain(
  value: unknown,
  fallback: DomainProgress,
  domainKey: (typeof DOMAIN_KEYS)[number],
): DomainProgress {
  if (!isRecord(value)) {
    return fallback;
  }

  const conceptsSource = isRecord(value.concepts) ? value.concepts : {};
  const concepts = Object.fromEntries(
    Object.entries(conceptsSource).map(([conceptId, stat]) => [conceptId, sanitizeConceptStat(stat)]),
  );
  const attempts = Math.max(0, Math.round(asNumber(value.attempts, fallback.attempts)));
  const successes = Math.max(0, Math.min(attempts, Math.round(asNumber(value.successes, fallback.successes))));
  const maxLevel = getDomainMaxLevel(domainKey);
  const level = clampLevel(value.level, maxLevel);
  const recentSource = Array.isArray(value.recentResults) ? value.recentResults : [];
  const recentResults = recentSource
    .filter((result) => domainKey !== 'memory' || (isRecord(result) && result.level === clampLevel(result.level, maxLevel)))
    .map((result) => sanitizeRecentResult(result, maxLevel))
    .filter((result): result is RecentRoundResult => result !== null)
    .slice(-RECENT_RESULT_LIMIT);
  const completedRounds = Math.max(
    successes,
    Math.round(asNumber(value.completedRounds, successes)),
  );
  const firstAttemptSuccesses = Math.max(
    0,
    Math.min(completedRounds, Math.round(asNumber(value.firstAttemptSuccesses, 0))),
  );

  return {
    attempts,
    successes,
    streak: Math.max(0, Math.round(asNumber(value.streak, fallback.streak))),
    level,
    highestLevel: Math.max(
      level,
      clampLevel(value.highestLevel, maxLevel),
    ) as DomainProgress['highestLevel'],
    completedRounds,
    firstAttemptSuccesses,
    totalAttempts: Math.max(attempts, Math.round(asNumber(value.totalAttempts, attempts))),
    mastery: Math.min(1, Math.max(0, asNumber(value.mastery, fallback.mastery))),
    stars: Math.max(0, Math.round(asNumber(value.stars, fallback.stars))),
    lastPracticedAt: Math.max(0, Math.round(asNumber(value.lastPracticedAt, fallback.lastPracticedAt))),
    lastProgressionChoice: value.lastProgressionChoice === 'next' || value.lastProgressionChoice === 'replay'
      ? value.lastProgressionChoice
      : null,
    recentResults,
    ...(domainKey === 'memory' ? {
      memoryStageWins: getMemoryStageWins({
        level,
        recentResults,
        ...(value.memoryStageWins === 0 || value.memoryStageWins === 1
          ? { memoryStageWins: value.memoryStageWins }
          : {}),
      }),
    } : {}),
    concepts,
  };
}

function readLegacySettings(raw: Record<string, unknown>, prefersReducedMotion: boolean): ToddlerSettings {
  const preferences = isRecord(raw.preferences) ? raw.preferences : {};
  return sanitizeSettings(
    {
      languageMode: preferences.language ?? preferences.languageMode,
      englishVoiceLocale: preferences.englishVoice ?? preferences.englishVoiceLocale,
      soundLevel: preferences.sound ?? preferences.soundLevel,
      reducedMotion: preferences.motionReduced ?? preferences.reducedMotion,
      quietMode: preferences.quiet ?? preferences.quietMode,
      childName: preferences.childName,
    },
    prefersReducedMotion,
  );
}

function sanitizeDomains(source: unknown, template: AppProgress['domains']): AppProgress['domains'] {
  const output = { ...template };
  if (!isRecord(source)) {
    return output;
  }

  for (const domain of DOMAIN_KEYS) {
    output[domain] = sanitizeDomain(source[domain], template[domain], domain);
  }

  return output;
}

export function migrateStoredProgress(
  raw: unknown,
  options: { prefersReducedMotion?: boolean; now?: number } = {},
): AppProgress {
  const prefersReducedMotion = options.prefersReducedMotion ?? false;
  const now = options.now ?? Date.now();
  const base = createInitialProgress(prefersReducedMotion, now);

  if (!isRecord(raw)) {
    return base;
  }

  if (
    raw.version === STORAGE_SCHEMA_VERSION
    || raw.version === 5
    || raw.version === 4
    || raw.version === 3
    || raw.version === 2
  ) {
    const settings = sanitizeSettings(raw.settings, prefersReducedMotion);
    const domains = sanitizeDomains(raw.domains, base.domains);
    const domainStars = Object.values(domains).reduce((sum, domain) => sum + domain.stars, 0);
    const dotStickers = readDotStickers(raw.dotStickers);
    const dotRun = readDotRun(raw.dotRun);

    return {
      version: STORAGE_SCHEMA_VERSION,
      updatedAt: Math.max(0, Math.round(asNumber(raw.updatedAt, now))),
      totalStars: sanitizeTotalStars(raw.totalStars, domainStars + dotStickers.length + retiredAlienStars(raw.domains)),
      dotStickers,
      ...(dotRun && { dotRun }),
      ...(typeof raw.dotStickerPoints === 'number' && Number.isSafeInteger(raw.dotStickerPoints)
        && raw.dotStickerPoints >= 0 && { dotStickerPoints: raw.dotStickerPoints }),
      settings,
      domains,
    };
  }

  const settings = readLegacySettings(raw, prefersReducedMotion);
  const legacyDomainSource = raw.domains ?? raw.stats;
  const domains = sanitizeDomains(legacyDomainSource, base.domains);
  const domainStars = Object.values(domains).reduce((sum, domain) => sum + domain.stars, 0);

  return {
    version: STORAGE_SCHEMA_VERSION,
    updatedAt: Math.max(0, Math.round(asNumber(raw.updatedAt, now))),
    totalStars: sanitizeTotalStars(raw.totalStars, domainStars + retiredAlienStars(legacyDomainSource)),
    dotStickers: [],
    settings,
    domains,
  };
}

export function serializeProgress(progress: AppProgress): string {
  return JSON.stringify(progress);
}
