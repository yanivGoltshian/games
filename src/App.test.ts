import { describe, expect, it } from 'vitest';
import { PORTAL_ART } from './art/portalRegistry';
import { GAME_KEYS, gameMeta } from './content/games';
import { isRetiredActivityHash, parseHash } from './routes';

const RETIRED_ROUTES = [
  '#/communication',
  '#/communication/peek-and-discover',
  '#/communication/word-train',
  '#/communication/toy-phone',
  '#/communication/story-that-waits',
  '#/games/syllableTrain',
  '#/games/word-stretch',
  '#/games/sillyAlien',
] as const;

describe('child navigation', () => {
  it('exposes nine direct game destinations with art and metadata', () => {
    expect(GAME_KEYS).toEqual([
      'listening',
      'counting',
      'sorting',
      'puzzle',
      'memory',
      'numberPairs',
      'letterPairs',
      'wordGarden',
      'connectDots',
    ]);
    expect(Object.keys(gameMeta)).toEqual(GAME_KEYS);
    for (const domain of GAME_KEYS) {
      expect(gameMeta[domain].title).toBeTruthy();
      expect(PORTAL_ART[domain]).toBeTypeOf('function');
      expect(parseHash(`#/games/${domain}`)).toEqual({ kind: 'game', domain });
    }
  });

  it('fails every retired activity route closed to home', () => {
    for (const route of RETIRED_ROUTES) {
      expect(parseHash(route), route).toEqual({ kind: 'home' });
      expect(isRetiredActivityHash(route), route).toBe(true);
    }
  });

  it('recognizes retired communication subpaths and query strings for normalization', () => {
    expect(isRetiredActivityHash('#/communication/unknown?mode=child')).toBe(true);
    expect(isRetiredActivityHash('#/communication/toy-phone/')).toBe(true);
    expect(isRetiredActivityHash('#/communications')).toBe(false);
  });

  it('falls back safely for other unknown or malformed routes', () => {
    expect(parseHash('#/games/unknown')).toEqual({ kind: 'home' });
    expect(parseHash('#/games/first-sound-factory')).toEqual({ kind: 'home' });
    expect(parseHash('')).toEqual({ kind: 'home' });
  });
});
