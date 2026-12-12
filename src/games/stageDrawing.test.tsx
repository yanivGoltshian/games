// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOT_DRAWINGS } from '../content/dotDrawings';
import { createDotRun } from '../domain/dotRun';
import { createInitialSettings } from '../domain/progression';
import { ConnectDotsGame } from './ConnectDotsGame';
import { stageDrawing } from './stageDrawing';

describe('saved and shuffled playable boards', () => {
  it('uses the visit position, not subject size, without showing the answer in a saved run', () => {
    const ladder = [5, 7, 9, 11, 13, 15, 17, 19, ...Array<number>(9).fill(20)];
    for (const order of [createDotRun([], undefined, 'real-run').order,
      DOT_DRAWINGS.map(d => d.id).reverse()]) {
      for (const [completed, id] of order.entries()) {
        const html = renderToStaticMarkup(<ConnectDotsGame savedRun={{ id: 'existing', order, completed }}
          stickers={order.slice(0, completed)} settings={createInitialSettings()} onBack={vi.fn()}
          onRunChange={vi.fn()} onComplete={vi.fn()} onHintsChange={vi.fn()} />);
        expect(html).toContain(`data-drawing="${id}" data-count="${ladder[completed]}"`);
        expect(html).not.toContain(DOT_DRAWINGS.find(d => d.id === id)!.outline);
      }
    }
  });

  describe('discovering the drawing', () => {
    let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
    beforeEach(() => {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
      host = document.createElement('div');
      root = createRoot(host);
    });
    afterEach(() => {
      act(() => root.unmount());
      vi.unstubAllGlobals();
    });
    const press = (number: number) => act(() => {
      host.querySelector(`[aria-label="נקודה ${number}"]`)!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    it.each(DOT_DRAWINGS.map(subject => [subject.id, subject] as const))(
      '%s leaves every unearned segment off the paper at all playable sizes', (_, subject) => {
        for (const [i, count] of [5,7,9,11,13,15,17,19,20].entries()) for (const dotHints of [true, false]) {
          const order = DOT_DRAWINGS.map(d => d.id).filter(id => id !== subject.id);
          order.splice(i, 0, subject.id);
          const run = { id: `${i}:${dotHints}`, order, completed: i };
          const drawing = stageDrawing(subject, i + 1);
          act(() => root.render(<ConnectDotsGame key={run.id} savedRun={run} stickers={order.slice(0, i)}
            settings={{ ...createInitialSettings(), quietMode: true, dotHints }} onBack={vi.fn()}
            onRunChange={vi.fn()} onComplete={vi.fn()} onHintsChange={vi.fn()} />));
          const board = host.querySelector('.living-dots__board')!;
          expect(board.querySelector('[data-next="true"]') !== null).toBe(dotHints);
          if (!dotHints) expect(host.querySelector('.living-dots__status')?.textContent).toBe('מחברים את המספרים לפי הסדר');
          const clues = board.querySelector('.dot-clues')!;
          expect(clues.childElementCount).toBeGreaterThan(0);
          const features = clues.innerHTML;
          for (let confirmed = 0; confirmed < count; confirmed++) {
            expect(board.querySelector('path:not(.dot-clues path, .living-dots__dot path, .living-dots__ink)')).toBeNull();
            expect(board.querySelector('.dot-clues')?.innerHTML).toBe(features);
            expect(board.querySelector('.living-dots__ink')?.getAttribute('d')).toBe(drawing.segments.slice(0, confirmed).join(' '));
            expect(host.querySelector('.dot-paint-in, .living-dots__next, .living-dots__victory, .living-dots__departure')).toBeNull();
            press(confirmed + 1);
          }
          expect(board.querySelector('[data-mode="reveal"] .dot-character')).not.toBeNull();
          expect(board.querySelector('.dot-clues, [data-number]')).toBeNull();
          expect(host.querySelector('.living-dots__next')).not.toBeNull();
        }
      });

    it('puts an earned sticker back on blank paper to play again, without awarding it twice', () => {
      const order = DOT_DRAWINGS.map(d => d.id), id = order[0]!, onComplete = vi.fn();
      act(() => root.render(<ConnectDotsGame savedRun={{ id: 'album', order, completed: order.length }}
        stickers={order} settings={{ ...createInitialSettings(), quietMode: true }} onBack={vi.fn()}
        onRunChange={vi.fn()} onComplete={onComplete} onHintsChange={vi.fn()} />));
      const sticker = host.querySelector<SVGGElement>(`.living-dots__album [data-dot-art="${id}"][data-mode="sticker"]`)!;
      act(() => sticker.closest('button')!.click());
      expect(host.querySelector('[data-mode="sticker"], [data-mode="reveal"]')).toBeNull();
      expect(host.querySelector('.dot-clues')).not.toBeNull();
      expect(host.querySelector('.living-dots__ink')?.getAttribute('d')).toBe('');
      expect(host.innerHTML).not.toContain(DOT_DRAWINGS[0].outline);
      for (let n = 1; n <= 5; n++) press(n);
      expect(host.querySelector('[data-mode="reveal"] .dot-character')).not.toBeNull();
      expect(onComplete).not.toHaveBeenCalled();
    });
  });
});
