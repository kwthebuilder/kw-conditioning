/**
 * A past session (design_scheme_v1_0.md §8; ui_spec_v1_13.md §51): Today's
 * finished layout, read only. Each exercise is a row that opens what was
 * logged; everything that changes something sits behind "...".
 */
import type { App, Ctx } from './app';
import { backLink, badge, listRow, moreButton, notice } from './components';
import { h, type Child } from './dom';
import { rowDots } from './history';
import { countsText, didText, displayName, outcomeLine, plannedText, prettyDate, RELEASE_1, shortDid, weekTypeOf, contextFor, lastSessionOfDay, type RecordRow } from './model';
import { sessionMap } from './today';
import { slotOfLog } from '../engine';

function rowSub(ctx: Ctx, r: RecordRow): string {
  if (!r.step) return `Not logged. Plan: ${r.item.slot === 'cmj' ? 'average of 3 jumps' : plannedText(r.item)}`;
  const changed = r.step.item.corrections.at(-1)?.date ?? r.step.item.inserted?.date;
  return [shortDid(r.step.item.log, ctx.config), changed ? `${r.step.item.corrections.length ? 'changed' : 'added'} ${prettyDate(changed)}` : ''].filter(Boolean).join(' · ');
}

export function recordScreen(app: App, ctx: Ctx): Child[] {
  const { group, view, from } = ctx.record!;
  const back = app.screen.kind === 'record' ? app.screen.back : undefined;
  const ok = ctx.history.ok;
  const open = ctx.leftOpen(group);
  const week = contextFor(ctx.config, group.date).week;
  const body: Child[] = [
    backLink(back?.kind === 'lift' ? `‹ ${displayName(back.slot, ctx.config)}` : from === 'today' ? '‹ Today' : '‹ History', ctx.back),
    h('p', { class: 'eyebrow' }, `${prettyDate(group.date, true)}${week >= 1 ? ` · Week ${week} of ${contextFor(ctx.config, group.date).total}` : ''}`),
    h('div', { class: 'top' }, h('h1', { class: 'rec-title' }, ctx.titleOf(view)), ok ? moreButton('Record options', () => ctx.openSheet({ kind: 'recordoptions' }), true) : null),
    app.banner ? notice('banner', h('p', { role: 'alert' }, app.banner)) : null,
    ok ? null : notice('banner', h('p', {}, "The app can't rebuild your history, so you can't change past sessions, and this shows the notes saved at the time. Ask your coach.")),
  ];
  const open1 = (slot: string): void => ctx.openSheet({ kind: 'item', slot });
  if (view.rows.length) body.push(sessionMap(rowDots(view.rows), null, open1, `${countsText(view.counts)}. See what you did`));
  const twice = view.rows.filter((r) => r.twice).map((r) => displayName(r.item.slot, ctx.config));
  const facts = [weekTypeOf(view.plan), view.minutes !== undefined ? `${view.minutes} minutes` : ''].filter(Boolean).join(' · ');
  body.push(
    h('section', { class: 'card closing summary' },
      h('h2', {}, view.plan ? `${countsText(view.counts)}.` : 'What was logged'),
      facts ? h('p', { class: 'facts' }, facts) : null,
      open ? h('p', { class: 'sub left-open-line' }, open === 'Still open' ? 'Still open. You can add to it until the end of today.' : 'Left open. It was never closed, so there is no length for it.') : null,
      twice.length ? h('p', { class: 'sub' }, `Logged twice: ${twice.join(', ')}.`) : null,
      view.rows.some((r) => !r.step) && group.date < RELEASE_1 ? h('p', { class: 'sub' }, "This was before the app could record a skip. Adding or skipping what is missing is safe: your weights don't change for a skip.") : null,
      view.plan ? h('p', { class: 'sub plan-source' }, view.source === 'snapshot' ? 'The plan is the one you saw on the day.' : 'The plan was worked out again from your log.') : null),
  );
  const blocks = [...new Set(view.rows.map((r) => r.item.block))].sort((a, b) => a - b);
  for (const b of blocks) {
    body.push(h('div', { class: 'card rows after' }, ...view.rows.filter((r) => r.item.block === b).map((r) => listRow({ title: displayName(r.item.slot, ctx.config), sub: rowSub(ctx, r), lead: badge(r.item.slot, r.status === 'done' ? 'done' : 'none'), chev: true, attrs: { 'data-row': r.item.slot }, onclick: () => open1(r.item.slot) }))));
  }
  if (view.extras.length) {
    body.push(h('section', { class: 'also' }, h('h2', { class: 'label' }, 'Also logged'), h('div', { class: 'card rows' }, ...view.extras.map((s) => {
      const slot = slotOfLog(s.item.log);
      const title = s.item.log.kind === 'tm_override' && slot ? `${displayName(slot, ctx.config)} estimated max` : slot ? displayName(slot, ctx.config) : s.item.log.kind === 'tissue_check' ? 'Tendon check' : didText(s.item.log, ctx.config);
      return listRow({ title, sub: outcomeLine(s, ctx.config) || didText(s.item.log, ctx.config) });
    }))));
  }
  // The same day one time earlier, to compare without going back to the list.
  const before = view.day !== undefined ? lastSessionOfDay(ctx.sessions, view.day, group.date) : undefined;
  if (before) body.push(h('div', { class: 'card rows after' }, listRow({ title: `The ${lowerFirst(ctx.titleOf(ctx.recordOf(before)))} before this`, sub: prettyDate(before.date), chev: true, onclick: () => ctx.openRecord(before.id) })));
  return body;
}
const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
