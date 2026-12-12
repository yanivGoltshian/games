import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DOT_ARCHIVED_STICKERS, DOT_DRAWINGS } from '../content/dotDrawings';
import { DotDrawingArt } from './DotDrawingArt';

describe('dot drawing art', () => {
  it('renders actual ink clues, articulated colored subjects and static stickers for the entire catalog', () => {
    for (const { id, soundId, outline } of DOT_DRAWINGS) {
      const render = (mode: 'hint' | 'reveal' | 'sticker') =>
        renderToStaticMarkup(<svg><DotDrawingArt id={id} mode={mode} /></svg>).slice(5,-6);
      const hint = render('hint'), reveal = render('reveal'), sticker = render('sticker');
      expect(hint).toContain('dot-clues');
      expect(hint).toContain(`class="dot-art__pencil" d="${outline}"`);
      expect(hint.split('dot-clues')[1]).toMatch(/<(path|ellipse|circle)/);
      expect(hint).toContain('data-motion="off"');
      expect(hint).not.toContain('dot-paint-in');
      expect(reveal).toContain(`data-subject="${soundId}"`);
      expect(reveal).toContain('data-part=');
      expect(reveal).toContain('data-motion="on"');
      expect(sticker).toContain('data-motion="off"');
      expect(sticker).not.toMatch(/<svg|<image|<text|<animate/);
      expect(sticker).toContain(`d="${outline}"`);
    }
  });

  it('preserves a full-color reveal with no motion when requested', () => {
    const render = (reducedMotion: boolean) => renderToStaticMarkup(<svg><DotDrawingArt id="dinosaur" mode="reveal" reducedMotion={reducedMotion} /></svg>);
    expect(render(true)).toBe(render(false).replace('data-motion="on"','data-motion="off"'));
  });

  it('still paints original collected scenes, but never shows a companion in their playable subject', () => {
    for (const { id, ornaments } of DOT_ARCHIVED_STICKERS) {
      const sticker = renderToStaticMarkup(<svg><DotDrawingArt id={id} mode="sticker" /></svg>);
      expect(sticker).toContain('data-motion="off"');
      for (const ornament of ornaments) expect(sticker).toContain(`d="${ornament.path}"`);
      if (id === 'weather') expect(sticker).toContain('passing-rain-cloud');
    }
    const plane = renderToStaticMarkup(<svg><DotDrawingArt id="airplane" mode="reveal" /></svg>);
    const cloud = DOT_ARCHIVED_STICKERS.find(s => s.id === 'airplane-cloud')!.ornaments[0]!;
    expect(plane).not.toContain(`d="${cloud.path}"`);
  });

  it('gives each new subject its own identifying reveal rather than a recolored stock figure', () => {
    for (const [id,part] of [['lion','whiskered-muzzle'],['snail','spiral-shell'],['turtle','plated-shell'],['balloon','woven-basket']] as const) {
      const xml = renderToStaticMarkup(<svg><DotDrawingArt id={id} mode="reveal" reducedMotion /></svg>);
      expect(xml).toContain(`data-part="${part}"`);
      expect(xml).toContain('data-motion="off"');
    }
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
