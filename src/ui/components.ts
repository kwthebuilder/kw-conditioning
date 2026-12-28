/**
 * The shared pieces of design_scheme_v1_0.md §7: badges, capsules, icon
 * buttons, list rows, sheets and the tab bar. No state, no logic.
 */
import { h, type Child } from './dom';
import { GLYPHS, kindOf } from './glyphs';

export type When = 'done' | 'now' | 'next' | 'none';

const NS = 'http://www.w3.org/2000/svg';
export function glyph(name: string, cls = ''): SVGElement {
  const [size, d, filled] = GLYPHS[name]!;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `g${filled ? ' f' : ''}${cls ? ` ${cls}` : ''}`);
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
}

export const chevron = (): SVGElement => glyph('chev', 'chev');

/** The kind of exercise as a glyph, its time as the tile's colour. */
export function badge(slot: string, when: When, small = false): HTMLElement {
  return h('span', { class: `badge k-${when}${small ? ' sm' : ''}`, 'aria-hidden': 'true' }, glyph(when === 'none' ? 'dash' : kindOf(slot)) as unknown as Node);
}

export function moreButton(label: string, onclick: () => void, large = false): HTMLElement {
  return h('button', { type: 'button', class: `icon-btn${large ? ' lg' : ''}`, 'aria-label': label, 'aria-haspopup': 'dialog', onclick }, h('span', { class: 'disc' }, glyph('dots')));
}

export function mainButton(text: string, onclick: () => void, opts: { tick?: boolean; label?: string; disabled?: boolean; wide?: boolean } = {}): HTMLElement {
  return h('button', { type: 'button', class: `btn main${opts.wide ? ' wide' : ''}`, 'aria-label': opts.label, disabled: opts.disabled, onclick }, opts.tick ? glyph('tick') : null, text);
}
export function quietButton(text: string, onclick: () => void, wide = false): HTMLElement {
  return h('button', { type: 'button', class: `btn quiet${wide ? ' wide' : ''}`, onclick }, text);
}

/** Equal capsules, one answer. Nothing is chosen until the athlete chooses. */
export function capsules<T>(label: string, options: { value: T; text: string }[], onPick: (v: T) => void, value?: T, wide = false): HTMLElement {
  return h('div', { class: `capsules${wide ? ' two' : ''}`, role: 'group', 'aria-label': label }, ...options.map((o) => h('button', { type: 'button', 'aria-pressed': String(value !== undefined && value === o.value), class: value !== undefined && value === o.value ? 'on' : '', onclick: () => onPick(o.value) }, o.text)));
}

/** One row of a card or a sheet. With `onclick` the whole row is the button. */
export function listRow(o: { title: string; sub?: string | undefined; value?: string; lead?: Child; end?: Child; chev?: boolean; onclick?: () => void; attrs?: Record<string, unknown> }): HTMLElement {
  const inner: Child[] = [o.lead, h('span', { class: 'txt' }, h('span', { class: 't' }, o.title), o.sub ? h('span', { class: 's' }, o.sub) : null), o.value ? h('span', { class: 'v' }, o.value) : null, o.end, o.chev ? chevron() : null];
  return o.onclick ? h('button', { type: 'button', class: 'lrow', ...o.attrs, onclick: o.onclick }, ...inner) : h('div', { class: 'lrow', ...o.attrs }, ...inner);
}

export function sheetShell(title: string, onClose: () => void, ...body: Child[]): HTMLElement {
  return h(
    'div',
    { class: 'sheet-wrap', onclick: (e: Event) => { if (e.target === e.currentTarget) onClose(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, h('span', { class: 'grab', 'aria-hidden': 'true' }), h('h2', { class: 'sheet-title' }, title), ...body),
  );
}

/** A plain notice with a warning glyph: words and a shape, never a colour. */
export function notice(cls: string, ...body: Child[]): HTMLElement {
  return h('div', { class: `notice ${cls}` }, glyph('warn'), h('div', { class: 'grow' }, ...body));
}

export function tabBar<T extends string>(tabs: [T, string, string][], current: T, go: (t: T) => void): HTMLElement {
  return h(
    'nav',
    { class: 'tabs', 'aria-label': 'Main' },
    ...tabs.map(([id, text, g]) => h('button', { type: 'button', class: id === current ? 'on' : '', ...(id === current ? { 'aria-current': 'page' } : {}), onclick: () => go(id) }, glyph(g), text)),
  );
}
