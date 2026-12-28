/**
 * History (design_scheme_v1_0.md §8; ui_spec_v1_13.md §50, §52): Sessions, by
 * programme week; Lifts, each with its latest value and a small line; and one
 * lift's page. Everything here is past, so the only time colour is done.
 * Everything is read from the replayed log; nothing here writes.
 */
import type { LiftId } from '../config/types';
import { planSnapshot, prescribe } from '../engine';
import type { SessionDay } from '../engine';
import type { App, Ctx } from './app';
import { backLink, badge, dotStrip, listRow, moreButton, notice, quietButton } from './components';
import { h, type Child } from './dom';
import { contextFor, countsText, dailyValues, displayName, estimatedMax, historyLines, historyLineText, kg, kg1, liftHistories, liftValueText, outcomeLine, prettyDate, shortDid, trendText, weekLine, type LiftHistory, type RecordRow, type RecordView, type SessionGroup } from './model';

const NS = 'http://www.w3.org/2000/svg';
function svg(tag: string, attrs: Record<string, string | number>, ...children: SVGElement[]): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

/** Points across a box, by date; a flat series sits in the middle. */
function plot(values: { date: string; value: number }[], w: number, hgt: number, pad: number): { x: number; y: number }[] {
  const t = values.map((v) => Date.parse(`${v.date}T00:00:00Z`));
  const [t0, t1] = [Math.min(...t), Math.max(...t)];
  const nums = values.map((v) => v.value);
  const [lo, hi] = [Math.min(...nums), Math.max(...nums)];
  return values.map((v, i) => ({
    x: t1 === t0 ? w - pad : pad + ((t[i]! - t0) / (t1 - t0)) * (w - 2 * pad),
    y: hi === lo ? hgt / 2 : hgt - pad - ((v.value - lo) / (hi - lo)) * (hgt - 2 * pad),
  }));
}
const path = (pts: { x: number; y: number }[]): string => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');

/** The small line on a row. The words beside it carry the meaning, so it is hidden from screen readers. */
function sparkline(lift: LiftHistory): Node {
  const pts = plot(dailyValues(lift), 56, 28, 4);
  const end = pts[pts.length - 1]!;
  return svg('svg', { class: 'spark', width: 56, height: 28, viewBox: '0 0 56 28', 'aria-hidden': 'true' }, svg('path', { d: path(pts) }), svg('circle', { cx: end.x, cy: end.y, r: 3 }));
}

/** One lift over the weeks: a line, its highest and lowest in numbers, its two ends in words, the last point marked. */
function chart(ctx: Ctx, lift: LiftHistory): HTMLElement | null {
  const days = dailyValues(lift);
  if (days.length < 2) return null;
  const [w, hgt] = [300, 120];
  const pts = plot(days, w, hgt, 8);
  const nums = days.map((d) => d.value);
  const [lo, hi] = [Math.min(...nums), Math.max(...nums)];
  const last = pts[pts.length - 1]!;
  const label = `${displayName(lift.slot, ctx.config)}: ${trendText(lift)}. Lowest ${liftValueText(lift.slot, lo)}, highest ${liftValueText(lift.slot, hi)}.`;
  const end = (date: string): HTMLElement => h('span', {}, h('span', {}, `Week ${contextFor(ctx.config, date).week}`), h('span', {}, prettyDate(date)));
  return h(
    'div',
    { class: 'card chart' },
    h('div', { class: 'chart-y' }, h('span', {}, liftValueText(lift.slot, hi)), hi === lo ? null : h('span', {}, liftValueText(lift.slot, lo))),
    svg('svg', { viewBox: `0 0 ${w} ${hgt}`, role: 'img', 'aria-label': label }, svg('path', { d: path(pts) }), svg('circle', { cx: last.x, cy: last.y, r: 5 })) as unknown as HTMLElement,
    h('div', { class: 'chart-x' }, end(days[0]!.date), end(days[days.length - 1]!.date)),
  );
}

// ---------------------------------------------------------------------
// sessions
// ---------------------------------------------------------------------

/** What the day's main lift was, without its name when the day is named after it. */
function mainText(ctx: Ctx, v: RecordView): string {
  const mains = v.rows.filter((r) => r.item.slot === 'front_squat' || r.item.slot === 'deadlift');
  return mains.map((r) => {
    const name = displayName(r.item.slot, ctx.config);
    const own = ctx.titleOf(v) === `${name} day` ? '' : `${name} `;
    if (!r.step) return `${name.toLowerCase()} not logged`;
    if (r.status === 'skipped') return `${name.toLowerCase()} skipped`;
    return r.step.item.log.kind === 'swap' ? `${r.step.item.log.to} instead` : `${own}${shortDid(r.step.item.log, ctx.config)}`;
  }).join(' · ');
}

export const rowDots = (rows: RecordRow[]): { group: number; state: 'done' | 'none'; slot: string }[] => rows.map((r) => ({ group: r.item.block, state: r.status === 'done' ? 'done' : 'none', slot: r.item.slot }));

/** What the dots cannot say: left open, not logged, logged twice. */
function sessionWords(ctx: Ctx, g: SessionGroup, v: RecordView): string {
  return [ctx.leftOpen(g), v.counts.notRecorded ? `${v.counts.notRecorded} not logged` : '', v.rows.some((r) => r.twice) ? 'logged twice' : ''].filter(Boolean).join(' · ');
}

function sessionRow(ctx: Ctx, g: SessionGroup): HTMLElement {
  const v = ctx.recordOf(g);
  const words = sessionWords(ctx, g, v);
  return h(
    'button',
    { type: 'button', class: 'lrow session-row', onclick: () => ctx.openRecord(g.id) },
    h('span', { class: 'txt' },
      h('span', { class: 't' }, ctx.titleOf(v)),
      h('span', { class: 's' }, [prettyDate(g.date), mainText(ctx, v)].filter(Boolean).join(' · ')),
      v.rows.length ? dotStrip(rowDots(v.rows)) : null,
      h('span', { class: 'vh counts' }, v.plan ? countsText(v.counts) : ''),
      words ? h('span', { class: 's words' }, words) : null),
    v.minutes !== undefined ? h('span', { class: 'v' }, `${v.minutes} min`) : null,
  );
}

function sessionList(app: App, ctx: Ctx): Child[] {
  const out: Child[] = [];
  const { lines, more } = historyLines(ctx.sessions, ctx.config, app.today, app.showEarlier ? undefined : 4);
  if (!lines.length) out.push(h('p', { class: 'sub empty' }, 'Nothing here yet. Your sessions show up once you log them.'));
  for (const line of lines) {
    const t = historyLineText(line);
    if (line.kind === 'empty') out.push(h('p', { class: 'label hist-empty' }, t.left));
    else out.push(h('section', { class: 'hist-week' }, h('h2', { class: 'label week-head' }, h('span', {}, t.left), h('span', {}, t.right)), h('div', { class: 'card rows' }, ...line.sessions.map((g) => sessionRow(ctx, g)))));
  }
  if (more && !app.showEarlier) out.push(h('div', { class: 'after' }, quietButton('Show earlier weeks', ctx.showEarlier, true)));
  return out;
}

// ---------------------------------------------------------------------
// lifts
// ---------------------------------------------------------------------

const isMain = (slot: string): slot is LiftId => slot === 'front_squat' || slot === 'deadlift';

/** The change in words, or that the weight is held on purpose. Both are facts of the log or the config. */
const liftWords = (ctx: Ctx, l: LiftHistory): string => (ctx.held(l.slot) ? 'Held on purpose' : trendText(l));

function liftRow(ctx: Ctx, lift: LiftHistory): HTMLElement {
  const now = lift.points[lift.points.length - 1]!.value;
  return listRow({
    title: displayName(lift.slot, ctx.config),
    sub: `${isMain(lift.slot) ? 'Estimated max. ' : ''}${liftWords(ctx, lift)}`,
    lead: badge(lift.slot, 'done'),
    end: h('span', { class: 'side' }, h('span', { class: 'v now' }, liftValueText(lift.slot, now)), sparkline(lift)),
    attrs: { class: 'lrow lift-row', 'data-lift': lift.slot },
    onclick: () => ctx.openLift(lift.slot),
  });
}

/** Slots in the plan on either day this week. */
function currentSlots(app: App, ctx: Ctx): string[] {
  const out: string[] = [];
  for (const day of [1, 2] as SessionDay[]) {
    const s = prescribe(app.state, ctx.config, app.today, day);
    if (s.kind !== 'session') continue;
    for (const i of planSnapshot(s, ctx.config).items) if (!out.includes(i.slot)) out.push(i.slot);
  }
  return out;
}

function liftList(app: App, ctx: Ctx): Child[] {
  const all = liftHistories(ctx.history);
  if (!all.size) return [h('p', { class: 'sub empty' }, 'Nothing here yet. Each exercise shows up once you log a weight for it.')];
  const current = currentSlots(app, ctx);
  const pick = (slots: string[]): LiftHistory[] => slots.map((s) => all.get(s)).filter((x): x is LiftHistory => x !== undefined);
  const mains = ['front_squat', 'deadlift', 'cmj'];
  const now = pick([...mains, ...current.filter((s) => !mains.includes(s))]);
  const shown = new Set(now.map((l) => l.slot));
  const past = [...all.values()].filter((l) => !shown.has(l.slot));
  const group = (title: string, lifts: LiftHistory[]): HTMLElement | null => (lifts.length ? h('section', { class: 'lift-group' }, h('h2', { class: 'label' }, title), h('div', { class: 'card rows' }, ...lifts.map((l) => liftRow(ctx, l)))) : null);
  return [group('In your programme now', now), group('From earlier blocks', past)];
}

/** One lift: the latest number, its line over the weeks, and every time it was done, newest first. */
export function liftScreen(app: App, ctx: Ctx, slot: string, backText: string): Child[] {
  const lift = liftHistories(ctx.history).get(slot);
  const main = isMain(slot);
  const name = displayName(slot, ctx.config);
  // A main lift has a max from the first day, before anything is logged.
  const value = lift ? liftValueText(slot, lift.points[lift.points.length - 1]!.value) : main ? `${kg1(estimatedMax(app.state.lifts[slot].tm))} kg` : '';
  return [
    backLink(backText, ctx.back),
    h('div', { class: 'lift-head' }, badge(slot, 'done'), h('h1', { class: 'rec-title' }, name)),
    value ? h('p', { class: 'lift-now' }, h('span', { class: 'big' }, value), main ? h('span', { class: 'unit' }, 'estimated max') : slot === 'cmj' ? h('span', { class: 'unit' }, 'average of 3') : null) : null,
    h('p', { class: 'sub lift-words' }, lift ? liftWords(ctx, lift) : 'Nothing logged yet.'),
    lift && ctx.held(slot) ? h('p', { class: 'sub' }, `${app.state.explosive?.[slot] ? `The programme keeps it at ${kg(app.state.explosive[slot]!.load)} kg` : 'The programme keeps its weight where it is'}. No more goes on.`) : null,
    lift ? chart(ctx, lift) : null,
    main ? h('div', { class: 'card rows after' }, listRow({ title: 'What this max means, and changing it', chev: true, onclick: () => ctx.openTm(slot) })) : null,
    lift
      ? h('section', {}, h('h2', { class: 'label' }, 'Every time'), h('div', { class: 'card rows every-time' }, ...[...lift.points].reverse().map((p, i) => {
          // What an old set said about "next time" is stale; the main lifts say what it did to the max.
          const line = i === 0 || main ? outcomeLine(p.step, ctx.config) : '';
          const g = ctx.sessions.find((x) => x.steps.includes(p.step));
          return listRow({ title: shortDid(p.step.item.log, ctx.config), sub: [prettyDate(p.date), line].filter(Boolean).join('. '), ...(g ? { chev: true, onclick: () => ctx.openRecord(g.id) } : {}) });
        })))
      : null,
  ];
}

export function historyScreen(app: App, ctx: Ctx): Child[] {
  const tab = (v: 'sessions' | 'lifts', text: string): HTMLElement => h('button', { type: 'button', class: app.historyView === v ? 'on' : '', 'aria-pressed': String(app.historyView === v), onclick: () => ctx.setHistoryView(v) }, text);
  return [
    h('p', { class: 'eyebrow dateline' }, weekLine(ctx.config, app.today)),
    h('div', { class: 'top' }, h('h1', { class: 'page-title' }, 'History'), moreButton('History options', () => ctx.openSheet({ kind: 'history' }), true)),
    app.banner ? notice('banner', h('p', { role: 'alert' }, app.banner)) : null,
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' }, tab('sessions', 'Sessions'), tab('lifts', 'Lifts')),
    ...(app.historyView === 'lifts' ? liftList(app, ctx) : sessionList(app, ctx)),
  ];
}
