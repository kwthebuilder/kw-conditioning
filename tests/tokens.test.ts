/**
 * The colours and sizes in index.html against design_scheme_v1_0.md §3 and §4:
 * nothing outside the scheme, and every pairing the screens use readable.
 */
import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';

const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const dark = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'));
const token = (src: string, name: string): string => new RegExp(`--${name}: ([^;]+);`).exec(src)![1]!;

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const over = (a: Rgb, b: Rgb, p: number): Rgb => a.map((x, i) => x * p + b[i]! * (1 - p)) as Rgb;
const lum = (c: Rgb): number => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: Rgb, b: Rgb): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

const SCHEME = {
  light: { bg: '#F7F3EC', card: '#FFFFFF', text: '#1C2033', 'text-2': '#666B7A', 'done-tint': '#D5F2EC', 'doing-tint': '#DDE7FF', 'next-tint': '#FFF0C2', 'done-glyph': '#0E7A6E', 'doing-glyph': '#2550C8', 'next-glyph': '#9A6A00' },
  dark: { bg: '#111219', card: '#1C1E29', text: '#F3F1EC', 'text-2': '#A4A8B6', 'done-glyph': '#5FD3C3', 'doing-glyph': '#8FB0FF', 'next-glyph': '#F2C94C' },
};
const DEEP = { done: '#0E7A6E', doing: '#2550C8', next: '#9A6A00' };

describe('tokens', () => {
  it('are the scheme\'s values, light and dark', () => {
    for (const [k, v] of Object.entries(SCHEME.light)) expect(token(css, k), k).toBe(v);
    for (const [k, v] of Object.entries(SCHEME.dark)) expect(token(dark, k), k).toBe(v);
    for (const [k, v] of Object.entries(DEEP)) expect(token(css, k), k).toBe(v);
  });

  it('dark tints are the deep shade mixed into the card: 30%, and 18% for doing (design_scheme_v1_1.md)', () => {
    for (const [k, v] of Object.entries(DEEP)) {
      const want = over(rgb(v), rgb(SCHEME.dark.card), k === 'doing' ? 0.18 : 0.3);
      rgb(token(dark, `${k}-tint`)).forEach((x, i) => expect(Math.abs(x - want[i]!), k).toBeLessThanOrEqual(1));
    }
    const lighter = over(rgb(SCHEME.dark['doing-glyph']), rgb(DEEP.doing), 0.3);
    rgb(token(dark, 'doing')).forEach((x, i) => expect(Math.abs(x - lighter[i]!)).toBeLessThanOrEqual(1));
  });

  it('the Done button stands out from its box, light and dark', () => {
    expect(ratio(rgb(token(css, 'doing')), rgb(token(css, 'doing-tint')))).toBeGreaterThanOrEqual(3);
    expect(ratio(rgb(token(dark, 'doing')), rgb(token(dark, 'doing-tint')))).toBeGreaterThanOrEqual(3);
  });

  it('no colour is written anywhere but in the tokens', () => {
    const rules = css.slice(css.indexOf('.k-done {'));
    expect(rules.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g)).toBeNull();
    // Only the six type sizes of §4 and the small label.
    const sizes = new Set([...css.matchAll(/font(?:-size)?:[^;]*?(\d+)px/g)].map((m) => Number(m[1])));
    expect([...sizes].sort((a, b) => a - b)).toEqual([11, 13, 15, 17, 20, 28]);
  });
});

for (const mode of ['light', 'dark'] as const) {
  describe(`contrast, ${mode}`, () => {
    const src = mode === 'light' ? css : dark;
    const c = (n: string): Rgb => rgb(token(new RegExp(`--${n}: `).test(src) ? src : css, n));
    const fill = (n: 'fill' | 'fill-2', on: string): Rgb => over(c('text'), c(on), Number(/\/ ([\d.]+)\)/.exec(token(src, n))![1]));
    it('text is 4.5 to 1 or better', () => {
      const pairs: [string, Rgb, Rgb][] = [
        ...['bg', 'card', 'done-tint', 'doing-tint', 'next-tint'].map((b): [string, Rgb, Rgb] => [`text on ${b}`, c('text'), c(b)]),
        ['text on fill', c('text'), fill('fill', 'card')],
        ['text-2 on card', c('text-2'), c('card')],
        ['text-2 on bg', c('text-2'), c('bg')],
        ['text-2 on fill', c('text-2'), fill('fill', 'card')],
        ['doing text on card', c('doing-glyph'), c('card')],
        ...['done', 'doing', 'next'].map((k): [string, Rgb, Rgb] => [`white on ${k}`, [255, 255, 255], c(k)]),
      ];
      for (const [n, a, b] of pairs) expect(ratio(a, b), n).toBeGreaterThanOrEqual(4.5);
    });
    it('glyphs, dots and rings are 3 to 1 or better', () => {
      for (const k of ['done', 'doing', 'next']) for (const b of [`${k}-tint`, 'card', 'bg']) expect(ratio(c(`${k}-glyph`), c(b)), `${k} on ${b}`).toBeGreaterThanOrEqual(3);
      expect(ratio(c('text-2'), fill('fill-2', 'bg')), 'dots of the session button').toBeGreaterThanOrEqual(3);
      expect(ratio(c('text-2'), fill('fill', 'card')), 'next-up ring').toBeGreaterThanOrEqual(3);
    });
  });
}
