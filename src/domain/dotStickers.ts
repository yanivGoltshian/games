export function isDrawingId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export function collectedDotCount(profile: { dotStickers: readonly string[]; dotStickerPoints?: number }): number {
  // Before variable-sized drawings, every earned sticker was the next 5, 7, 9… dots.
  return profile.dotStickerPoints ?? profile.dotStickers.length * (profile.dotStickers.length + 4);
}

export function readDotStickers(raw: unknown): string[] {
  const ids = new Set<string>();
  if (Array.isArray(raw)) {
    // Positions identify stages; never move a later sticker into a corrupt slot.
    for (const id of raw) {
      if (!isDrawingId(id) || ids.has(id)) break;
      ids.add(id);
    }
  }
  return [...ids];
}
