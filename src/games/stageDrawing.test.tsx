// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DOT_DRAWINGS } from '../content/dotDrawings';
import { createDotRun } from '../domain/dotRun';
import { createInitialSettings } from '../domain/progression';
import { ConnectDotsGame } from './ConnectDotsGame';

describe('saved and shuffled playable boards', () => {
  it('uses the visit position, not subject size, without replacing the real painted contour', () => {
    const ladder = [5, 7, 9, 11, 13, 15, 17, 19, ...Array<number>(9).fill(20)];
    for (const order of [createDotRun([], undefined, 'real-run').order,
      DOT_DRAWINGS.map(d => d.id).reverse()]) {
      for (const [completed, id] of order.entries()) {
        const html = renderToStaticMarkup(<ConnectDotsGame savedRun={{ id: 'existing', order, completed }}
          stickers={order.slice(0, completed)} settings={createInitialSettings()} onBack={vi.fn()}
          onRunChange={vi.fn()} onComplete={vi.fn()} onHintsChange={vi.fn()} />);
        expect(html).toContain(`data-drawing="${id}" data-count="${ladder[completed]}"`);
        expect(html).toContain(`class="dot-art__pencil" d="${DOT_DRAWINGS.find(d => d.id === id)!.outline}"`);
      }
    }
  });
});
