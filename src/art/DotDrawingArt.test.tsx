import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DOT_DRAWINGS } from '../content/dotDrawings';
import { DotDrawingArt } from './DotDrawingArt';

describe('dot drawing art', () => {
  it('renders actual ink clues, articulated colored subjects and static stickers for the entire catalog', () => {
    for (const { id, soundId, ornaments } of DOT_DRAWINGS) {
      const render = (mode: 'hint' | 'reveal' | 'sticker') =>
        renderToStaticMarkup(<svg><DotDrawingArt id={id} mode={mode} /></svg>).slice(5,-6);
      const hint = render('hint'), reveal = render('reveal'), sticker = render('sticker');
      expect(hint).toContain('dot-clues');
      expect(hint).toContain('<path');
      expect(hint).not.toContain('dot-paint-in');
      expect(reveal).toContain(`data-subject="${soundId}"`);
      expect(reveal).toContain('data-part=');
      expect(reveal).toContain('data-motion="on"');
      expect(sticker).toContain('data-motion="off"');
      expect(sticker).not.toMatch(/<svg|<image|<text|<animate/);
      for (const o of ornaments) expect(sticker).toContain(`d="${o.path}"`);
    }
  });

  it('preserves a full-color reveal with no motion when requested', () => {
    const render = (reducedMotion: boolean) => renderToStaticMarkup(<svg><DotDrawingArt id="dinosaur" mode="reveal" reducedMotion={reducedMotion} /></svg>);
    expect(render(true)).toBe(render(false).replace('data-motion="on"','data-motion="off"'));
  });

  it('does not cross-wire paint definitions across two simultaneous instances of a reward', () => {
    const out = renderToStaticMarkup(<svg><DotDrawingArt id="elephant" mode="reveal" /><DotDrawingArt id="elephant" mode="sticker" /></svg>);
    const defs = Array.from(out.matchAll(/ id="([^"]+)"/g), m => m[1]!);
    const refs = Array.from(out.matchAll(/url\(#([^)]+)\)/g), m => m[1]!);
    expect(new Set(defs).size).toBe(defs.length);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(defs).toContain(ref);
  });
});
