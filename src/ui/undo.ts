/**
 * Undo as part of the page (design_scheme_v1_1.md): a quiet capsule in a row
 * that is there anyway, so it can cover nothing and moves nothing as it comes
 * and goes. A tick's sits beside the rest clock, anything else's beside
 * "5 done"; with neither on the screen it is a row of its own at the top.
 */
import type { App, Ctx } from './app';
import { glyph, listRow } from './components';
import { h, type Child } from './dom';

/** Room for the capsule. The rest row's is always as wide as the capsule, so the clock beside it never shifts. */
export const undoSlot = (reserve: boolean): HTMLElement => h('span', { class: 'undo-slot' }, reserve ? h('span', { class: 'undo-cap gone', 'aria-hidden': 'true' }, glyph('undo'), 'Undo') : null);

function capsule(app: App, ctx: Ctx, full: boolean): HTMLElement {
  const u = app.undo!;
  return h('button', { type: 'button', class: `undo-cap${ctx.now() - u.at < 300 ? ' enter' : ''}`, 'data-undo': '', 'aria-label': `Undo: ${u.label}`, onclick: (e: Event) => { e.stopPropagation(); ctx.undo(); } }, glyph('undo'), h('span', {}, 'Undo', full ? h('span', { class: 'what' }, `: ${u.label}`) : null));
}

export function placeUndo(app: App, ctx: Ctx, body: Child[]): Child[] {
  const u = app.undo;
  if (!u || !ctx.canUndo || (u.faded && !u.own)) return body;
  const els = body.filter((x): x is HTMLElement => x instanceof HTMLElement);
  const slot = (row: string): HTMLElement | undefined => els.map((e) => e.querySelector<HTMLElement>(`.${row} > .undo-slot`) ?? (e.matches(`.${row}`) ? e.querySelector<HTMLElement>(':scope > .undo-slot') : null)).find((e) => e !== null) ?? undefined;
  const [rest, done] = [slot('restrow'), slot('done-row')];
  const at = u.own ? undefined : u.about === 'set' ? (rest ?? done) : (done ?? rest);
  if (at) {
    at.replaceChildren(capsule(app, ctx, at === done));
    return body;
  }
  u.own = true;
  const top = ['.maprow', '.seg', '.lift-head', '.top', 'h1'].map((s) => els.find((e) => e.matches(s))).find((e) => e !== undefined);
  const row = h('div', { class: 'card rows undo-row' }, listRow({ title: `Undo: ${u.label}`, lead: glyph('undo', 'lead'), attrs: { 'data-undo': '' }, onclick: ctx.undo }));
  const i = top ? body.indexOf(top) + 1 : 0;
  return [...body.slice(0, i), row, ...body.slice(i)];
}

/** What it undoes is named where the row has room for it on one line; measured, because fonts differ. */
export function fitUndo(): void {
  const row = document.querySelector<HTMLElement>('.done-row');
  const cap = row?.querySelector<HTMLElement>('.undo-cap');
  if (!row || !cap) return;
  cap.classList.remove('brief');
  const words = row.querySelector<HTMLElement>('.t')!;
  const over = row.lastElementChild!.getBoundingClientRect().right > row.getBoundingClientRect().right - 12;
  if (over || words.offsetHeight > 24 || cap.offsetHeight > 46) cap.classList.add('brief');
}
