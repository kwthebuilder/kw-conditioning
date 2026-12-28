/**
 * History (ui_spec_v1_12.md §39): two lists. Sessions answers "what did I do
 * last time?", by programme week, each row led by the day's main lift. Lifts
 * answers "is it moving?": every exercise logged with a weight, its current
 * number, a small line and the change in words. A lift opens to every time it
 * was done. Everything is read from the replayed log; nothing here writes.
 */
import type { LiftId } from '../config/types';
import { planSnapshot, prescribe } from '../engine';
import type { SessionDay } from '../engine';
import { h, type Child } from './dom';
import {
  countsText,
  dailyValues,
  displayName,
  historyLines,
  historyLineText,
  liftHistories,
  liftValueText,
  mainLiftLine,
  outcomeLine,
  prettyDate,
  shortDid,
  trendText,
  type LiftHistory,
  type SessionGroup,
} from './model';
import type { App, Ctx } from './app';
import { chevron } from './components';
import { ROW_KINDS } from './live';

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
function sparkline(lift: LiftHistory): SVGElement {
  const pts = plot(dailyValues(lift), 72, 32, 4);
  const end = pts[pts.length - 1]!;
  return svg('svg', { class: 'spark', width: 72, height: 32, viewBox: '0 0 72 32', 'aria-hidden': 'true' }, svg('path', { d: path(pts) }), svg('circle', { cx: end.x, cy: end.y, r: 3 }));
}

/** One lift over time: a line with its highest and lowest marked in numbers and its two dates. The list under it is the same data in words. */
function chart(lift: LiftHistory): HTMLElement | null {
  const days = dailyValues(lift);
  if (days.length < 2) return null;
  const [w, hgt] = [320, 120];
  const pts = plot(days, w, hgt, 8);
  const nums = days.map((d) => d.value);
  const [lo, hi] = [Math.min(...nums), Math.max(...nums)];
  const dots = pts.map((p, i) => svg('circle', { cx: p.x, cy: p.y, r: i === pts.length - 1 ? 5 : 3, class: i === pts.length - 1 ? 'last-dot' : '' }));
  const label = `${displayNameOf(lift)}: ${trendText(lift)}. Lowest ${liftValueText(lift.slot, lo)}, highest ${liftValueText(lift.slot, hi)}.`;
  return h(
    'div',
    { class: 'chart' },
    h('div', { class: 'chart-y' }, h('span', {}, liftValueText(lift.slot, hi)), hi === lo ? null : h('span', {}, liftValueText(lift.slot, lo))),
    svg('svg', { viewBox: `0 0 ${w} ${hgt}`, role: 'img', 'aria-label': label }, svg('path', { d: path(pts) }), ...dots) as unknown as HTMLElement,
    h('div', { class: 'chart-x' }, h('span', {}, prettyDate(days[0]!.date)), h('span', {}, prettyDate(days[days.length - 1]!.date))),
  );
}
let nameOf: (slot: string) => string = (s) => s;
const displayNameOf = (l: LiftHistory): string => nameOf(l.slot);

// ---------------------------------------------------------------------
// sessions
// ---------------------------------------------------------------------

function sessionTags(ctx: Ctx, g: SessionGroup): HTMLElement[] {
  const v = ctx.recordOf(g);
  const tags: HTMLElement[] = [];
  if (ctx.isOpen(g)) tags.push(h('span', { class: 'tag warn' }, 'Not finished'));
  if (v.rows.some((r) => r.twice)) tags.push(h('span', { class: 'tag' }, 'Logged twice'));
  return tags;
}

/** §11, ui §39: one row per session: when, which day, the main lift, how much of it got done. Tapping opens its record. */
export function sessionRow(ctx: Ctx, g: SessionGroup): HTMLElement {
  const v = ctx.recordOf(g);
  const tags = sessionTags(ctx, g);
  const main = mainLiftLine(v, ctx.config);
  const counts = v.plan ? countsText(v.counts) : `${g.steps.filter((s) => ROW_KINDS.has(s.item.log.kind)).length} logged`;
  return h(
    'button',
    { type: 'button', class: 'session-row', onclick: () => ctx.openRecord(g.id) },
    h(
      'span',
      { class: 'txt' },
      h('span', { class: 'when' }, h('span', { class: 'd' }, prettyDate(g.date)), v.day !== undefined ? h('span', { class: 'day' }, `Day ${v.day}`) : null, ...tags),
      main ? h('span', { class: 'main-lift' }, main) : null,
      h('span', { class: 'counts' }, [counts, v.minutes !== undefined ? `${v.minutes} min` : ''].filter(Boolean).join(' · ')),
    ),
    chevron(),
  );
}

function sessionList(app: App, ctx: Ctx): Child[] {
  const out: Child[] = [];
  const { lines, more } = historyLines(ctx.sessions, ctx.config, app.today, app.showEarlier ? undefined : 4);
  if (!lines.length) out.push(h('p', { class: 'sub empty' }, 'Nothing here yet. Your sessions show up once you log them.'));
  for (const line of lines) {
    const t = historyLineText(line);
    if (line.kind === 'empty') {
      out.push(h('p', { class: 'hist-empty' }, t.left));
      continue;
    }
    out.push(h('section', { class: 'hist-week' }, h('h2', { class: 'week-head' }, h('span', {}, t.left), h('span', { class: 'muted' }, t.right)), h('div', { class: 'card' }, ...line.sessions.map((g) => sessionRow(ctx, g)))));
  }
  if (more && !app.showEarlier) out.push(h('button', { type: 'button', class: 'wide', onclick: ctx.showEarlier }, 'Show earlier weeks'));
  return out;
}

// ---------------------------------------------------------------------
// lifts
// ---------------------------------------------------------------------

function liftRow(ctx: Ctx, lift: LiftHistory): HTMLElement {
  const now = lift.points[lift.points.length - 1]!.value;
  const main = lift.slot === 'front_squat' || lift.slot === 'deadlift';
  return h(
    'button',
    { type: 'button', class: 'lift-row', onclick: () => ctx.openLift(lift.slot) },
    h('span', { class: 'txt' }, h('span', { class: 'nm' }, displayName(lift.slot, ctx.config)), h('span', { class: 'trend' }, `${main ? 'Estimated max. ' : ''}${trendText(lift)}`)),
    sparkline(lift) as unknown as HTMLElement,
    h('span', { class: 'now' }, liftValueText(lift.slot, now)),
  );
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
  const group = (title: string, lifts: LiftHistory[]): HTMLElement | null => (lifts.length ? h('section', { class: 'lift-group' }, h('h2', { class: 'week-head' }, title), h('div', { class: 'card' }, ...lifts.map((l) => liftRow(ctx, l)))) : null);
  return [group('In your programme now', now), group('From earlier blocks', past)];
}

/** ui §39: every time one exercise was done, newest first. */
export function liftScreen(ctx: Ctx, slot: string, backText: string): Child[] {
  nameOf = (s) => displayName(s, ctx.config);
  const lift = liftHistories(ctx.history).get(slot);
  const main = slot === 'front_squat' || slot === 'deadlift';
  const head: Child[] = [h('button', { type: 'button', class: 'back', onclick: ctx.back }, backText), h('h1', { class: 'rec-title' }, displayName(slot, ctx.config))];
  if (!lift) return [...head, h('p', { class: 'sub' }, 'Nothing logged yet.')];
  const now = lift.points[lift.points.length - 1]!.value;
  return [
    ...head,
    h('p', { class: 'lift-now' }, h('span', { class: 'big' }, liftValueText(slot, now)), main ? h('span', { class: 'unit' }, 'estimated max') : null),
    h('p', { class: 'status-line' }, trendText(lift)),
    chart(lift),
    main ? h('button', { type: 'button', class: 'wide', onclick: () => ctx.openTm(slot as LiftId) }, 'What this max means, and changing it') : null,
    h('h2', { class: 'week-head' }, 'Every time'),
    h(
      'ul',
      { class: 'card every-time' },
      ...[...lift.points].reverse().map((p, i) => {
        // What an old set said about "next time" is stale; the main lifts say what it did to the max.
        const line = i === 0 || main ? outcomeLine(p.step, ctx.config) : '';
        return h('li', {}, h('span', { class: 'd' }, prettyDate(p.date)), h('span', { class: 'did' }, shortDid(p.step.item.log, ctx.config)), line ? h('span', { class: 'oc' }, line) : null);
      }),
    ),
  ];
}

export function historyBody(app: App, ctx: Ctx): Child[] {
  nameOf = (s) => displayName(s, ctx.config);
  const tab = (v: 'sessions' | 'lifts', text: string): HTMLElement => h('button', { type: 'button', class: app.historyView === v ? 'on' : '', 'aria-pressed': String(app.historyView === v), onclick: () => ctx.setHistoryView(v) }, text);
  return [
    h('div', { class: 'seg wide-seg', role: 'group', 'aria-label': 'Show' }, tab('sessions', 'Sessions'), tab('lifts', 'Lifts')),
    ...(app.historyView === 'lifts' ? liftList(app, ctx) : [...sessionList(app, ctx), h('button', { type: 'button', class: 'wide', onclick: ctx.openAdd }, 'Add a missed session')]),
  ];
}
