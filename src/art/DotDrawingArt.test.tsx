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

  it('registers the advanced sail-climb and keel centers to their painted edges', () => {
    const boat = DOT_DRAWINGS.find(s => s.id === 'sailboat-waves')!;
    const xml = renderToStaticMarkup(<svg><DotDrawingArt id={boat.id} mode="sticker" /></svg>);
    const perimeter = boat.points.slice(0,boat.starts[1]).map(p=>({x:p.x*1.6,y:p.y*1.05}));
    for (const [part, offset, targets] of [
      ['foresail', 0, perimeter.filter(p=>p.x<70 && p.y<60)],
      ['hull', 2, perimeter.filter(p=>Math.abs(p.y-89)<.01)],
    ] as const) {
      const points = new RegExp(`data-part="${part}" points="([^"]+)"`).exec(xml)![1]!.split(' ').map(v=>v.split(',').map(Number));
      const [a,b] = points.slice(offset,offset+2);
      const dx = b![0]!-a![0]!, dy = b![1]!-a![1]!;
      expect(targets.length).toBeGreaterThan(1);
      for (const p of targets) {
        expect(Math.abs(dx*(p.y-a![1]!)-dy*(p.x-a![0]!))/Math.hypot(dx,dy)).toBeLessThan(1);
      }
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
