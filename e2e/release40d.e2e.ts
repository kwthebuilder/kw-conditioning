/**
 * Release 4.0 with other text: phones draw other fonts, and text can be set
 * larger, so no layout may depend on the words being exactly as wide as here.
 * Every state of Today again, with the text wider, larger, or in another font.
 */
import { expect, test, type Page } from '@playwright/test';
import { open, THREE_BLOCKS, walk } from './helpers';

const faults = (page: Page, where: string): Promise<string[]> =>
  page.evaluate((at) => {
    const out: string[] = [];
    const name = (e: Element): string => `${e.className && typeof e.className === 'string' ? `.${e.className}` : e.tagName} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 50)}"`;
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push(`${at}: wider than the screen`);
    const top = document.querySelector('.sheet') ?? document.querySelector('main')!;
    const shown = (e: Element): boolean => e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible';
    // Text stays inside its row or button, and inside the screen.
    for (const box of top.querySelectorAll('.set, .restrow, .done-row, .lrow, .r, .chip, .card, button, .err, .answer')) {
      if (!shown(box)) continue;
      const b = box.getBoundingClientRect();
      const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        if (!n.textContent!.trim() || !shown(n.parentElement!) || n.parentElement!.closest('.vh')) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          if (r.left < Math.max(b.left, 0) - 1 || r.right > Math.min(b.right, innerWidth) + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1) out.push(`${at}: "${n.textContent}" leaves ${name(box)}`);
        }
      }
    }
    // Undo is one line: its arrow beside its word, whether it names what it undoes or not.
    for (const u of [...top.querySelectorAll('.undo-cap')].filter(shown)) {
      const [icon, word] = [...u.children].map((x) => x.getBoundingClientRect());
      if (word!.left < icon!.right || Math.abs((word!.top + word!.bottom - icon!.top - icon!.bottom) / 2) > 3) out.push(`${at}: undo is not on one line`);
    }
    // Words side by side do not run into each other.
    const words = [...top.querySelectorAll('.set .w, .set .note, .set .btn, .restpill, .undo-cap, .done-row .t, .lrow > *, .r > *, .hd > *, .ans-head > *')].filter(shown);
    const controls = [...top.querySelectorAll('button, input, label.lrow')].filter(shown);
    for (const list of [words, controls]) {
      list.forEach((a, i) => list.slice(i + 1).forEach((c) => {
        // The tab bar floats over the page on purpose.
        if (!a.closest('.tabs') !== !c.closest('.tabs')) return;
        if (a.contains(c) || c.contains(a) || a.closest('label.lrow') === c.closest('label.lrow') && a.closest('label.lrow')) return;
        const [p, q] = [a.getBoundingClientRect(), c.getBoundingClientRect()];
        if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push(`${at}: ${name(a)} overlaps ${name(c)}`);
      }));
    }
    return out;
  }, where);

const TEXT = {
  '12% wider': '* { letter-spacing: 0.06em !important; }',
  '12% larger': 'main { zoom: 1.12; }',
  'in a wide font': '* { font-family: "DejaVu Sans", Verdana, sans-serif !important; }',
};
for (const [how, css] of Object.entries(TEXT)) {
  for (const [w, h] of [[390, 844], [360, 640]] as const) {
    test(`with text ${how}, nothing overflows, is cut off or overlaps (${w} x ${h})`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page, '2026-12-28T18:00:00+08:00', THREE_BLOCKS);
      await page.addStyleTag({ content: css });
      const bad: string[] = [];
      await walk(page, async (where) => { bad.push(...(await faults(page, where))); });
      expect([...new Set(bad)]).toEqual([]);
    });
  }
}
