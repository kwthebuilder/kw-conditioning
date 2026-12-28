/**
 * Today (design_scheme_v1_0.md §8; ui_spec_v1_13.md): before starting, the
 * session live, finished, or waiting for one left open.
 */
import type { SessionDay } from '../engine';
import { alternate, badge, capsules, chevron, dotGroups, glyph, listRow, mainButton, moreButton, notice, quietButton, type Dot } from './components';
import { h, type Child } from './dom';
import { exerciseOf, WARMUP } from './draft';
import { openCard, supportLine } from './exercise';
import { doingSlot, openItems, type LiveItem } from './live';
import { clockTime, countsText, displayName, FLARE_PROTOCOL, loadText, midName, noSessionText, prettyDate, weekdayName, type RecordView } from './model';
import { undoSlot } from './undo';
import { FLARE_NOTE, FLARE_TITLE, sessionRows } from './sheets';
import type { App, Ctx } from './app';

function head(app: App, ctx: Ctx, title: string, eyebrow: string, live: boolean): Child[] {
  return [
    live ? h('div', { class: 'wash k-now', 'aria-hidden': 'true' }) : null,
    eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null,
    h('div', { class: 'top' }, h('h1', { class: 'today' }, title), sessionRows(app, ctx).length ? moreButton('Session options', () => ctx.openSheet({ kind: 'session' }), true) : null),
    app.banner ? notice('banner', h('p', { role: 'alert' }, app.banner)) : null,
    app.lost ? notice('lost', h('p', {}, app.lost)) : null,
  ];
}

// ---------------------------------------------------------------------
// the session map
// ---------------------------------------------------------------------

/** One dot per exercise, grouped by the plan's blocks. A tap picks the nearest dot; every exercise also has its own full-size row. */
export function sessionMap(dots: Dot[], minutes: string | null, pick: (slot: string) => void, said: string): HTMLElement {
  const map = h('button', { type: 'button', class: 'map', 'aria-label': said }, ...dotGroups(dots));
  map.addEventListener('click', (e) => {
    const all = [...map.querySelectorAll<HTMLElement>('[data-dot]')];
    // From a keyboard there is no point to measure from, so it goes to the open exercise.
    let best = e.detail === 0 ? (all.find((x) => x.classList.contains('now')) ?? all[0]) : undefined;
    if (!best) {
      let d = Infinity;
      for (const x of all) {
        const r = x.getBoundingClientRect();
        const away = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
        if (away < d) [d, best] = [away, x];
      }
    }
    if (best) pick(best.dataset.dot!);
  });
  return h('div', { class: 'maprow' }, map, minutes !== null ? h('span', { class: 'time map-min' }, minutes) : null);
}

/** The finished exercises as one quiet row. */
function doneRow(ctx: Ctx, done: { slot: string; ok: boolean }[]): HTMLElement | null {
  if (!done.length) return null;
  const ok = done.filter((d) => d.ok).length;
  const skipped = done.length - ok;
  const text = [ok ? `${ok} done` : '', skipped ? `${skipped} skipped` : ''].filter(Boolean).join(' · ');
  // The whole row opens the list, except the undo capsule in it.
  return h('div', { class: 'card done-row', onclick: () => ctx.openSheet({ kind: 'donelist' }) }, h('button', { type: 'button', class: 'open' }, h('span', { class: 'badges' }, ...done.slice(-6).map((d) => badge(d.slot, d.ok ? 'done' : 'none', true))), h('span', { class: 't' }, text)), undoSlot(false), chevron());
}

// ---------------------------------------------------------------------
// what is coming
// ---------------------------------------------------------------------

function nextRow(app: App, ctx: Ctx, i: LiveItem): HTMLElement {
  const s = i.spec;
  const n = s ? (s.type === 'cmj' || s.type === 'phase_test' ? 0 : (s.sets ?? 0)) : 0;
  const done = exerciseOf(app.draft, i.slot).sets.length;
  const weight = s && s.load !== null ? loadText(s.slot, s.load) : '';
  return h(
    'button',
    { type: 'button', class: 'r', 'data-slot': i.slot, onclick: () => ctx.focusSlot(i.slot) },
    badge(i.slot, 'next'),
    h('span', { class: 't' }, h('span', { class: 'name' }, i.name), h('span', { class: 's' }, supportLine(ctx, i, false))),
    weight || n ? h('span', { class: 'side' }, weight ? h('span', { class: 'v' }, weight) : null, n ? h('span', { class: 'pips', 'aria-hidden': 'true' }, ...Array.from({ length: n }, (_, k) => h('i', { class: k < done ? 'on k-done' : '' }))) : null) : null,
  );
}

/** Cards of rows still to do, one card per block, each under a plain label. */
function nextCards(app: App, ctx: Ctx, items: LiveItem[], first: string): HTMLElement[] {
  const groups = new Map<number, LiveItem[]>();
  for (const i of items) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
  return [...groups.values()].map((list, k) => {
    const pair = list.length > 1 && list.every((i) => i.pair);
    return h('section', { class: 'next' }, h('p', { class: 'label' }, `${k ? 'Then' : first}${pair ? ` · ${alternate(list.length)}` : ''}`), h('div', { class: `card k-next${pair ? ' pair' : ''}` }, ...list.map((i) => nextRow(app, ctx, i))));
  });
}

// ---------------------------------------------------------------------
// cards above the session
// ---------------------------------------------------------------------

/** The tendon question. It never blocks logging. */
function checkIn(app: App, ctx: Ctx, date: string): HTMLElement {
  const prompt = ctx.config.tissue_check?.prompt ?? 'Any tendon pain above 3/10 in the last 48 hours?';
  return h('section', { class: 'card ask session-check' }, h('h2', { class: 'ask-q' }, prompt), capsules(prompt, [{ value: false, text: 'No' }, { value: true, text: 'Yes' }], (yes) => (yes ? ctx.openSheet({ kind: 'tendon', date }) : ctx.saveSessionCheck(date, false)), undefined, true));
}

function flareCard(): HTMLElement {
  return h('section', { class: 'card ask protocol' }, notice('', h('h2', { class: 'ask-q' }, FLARE_TITLE)), h('p', {}, FLARE_PROTOCOL), h('p', { class: 'sub' }, FLARE_NOTE));
}
/** Once the session is live it steps back to one row; the full text is one tap away. */
const flareRow = (ctx: Ctx): HTMLElement | null => (ctx.tissueProtocol ? h('div', { class: 'card rows check-row flare-row' }, listRow({ title: 'You reported tendon pain above 3', lead: glyph('warn', 'lead'), chev: true, onclick: () => ctx.openSheet({ kind: 'flare' }) })) : null);

function unfinishedCard(ctx: Ctx, u: NonNullable<Ctx['unfinished']>): HTMLElement {
  const g = u.group;
  const at = g.start?.item.log.kind === 'session_start' ? clockTime(g.start.item.log.at) : undefined;
  return h('section', { class: 'card ask unfinished' },
    h('h2', { class: 'ask-q' }, `${weekdayName(g.date)}'s session was left open`),
    h('p', { class: 'sub' }, `${prettyDate(g.date)}: ${countsText(u.view.counts)}${at ? `, started ${at}` : ''}. Anything you add goes into ${weekdayName(g.date)}'s session. You can add to it until the end of today.`),
    h('div', { class: 'two-btns' }, mainButton('Carry on', ctx.carryOn), quietButton('Close it', ctx.closeIt)));
}

// ---------------------------------------------------------------------
// the states
// ---------------------------------------------------------------------

function running(app: App, ctx: Ctx): Child[] {
  const live = ctx.live!;
  const items = ctx.items;
  const open = openItems(items, app.focus, live.key, app.draft);
  const doing = doingSlot(open, app.draft);
  const isOpen = new Set(open.map((i) => i.slot));
  const dots = items.map((i): Dot => ({ slot: i.slot, group: i.group, state: i.state === 'done' || i.state === 'swapped' ? 'done' : i.state === 'skipped' || i.passed ? 'none' : i.slot === doing || (isOpen.has(i.slot) && open.length === 1) ? 'now' : 'next' }));
  const pick = (slot: string): void => {
    const i = items.find((x) => x.slot === slot)!;
    if (i.step) ctx.openSheet({ kind: 'item', slot });
    else if (i.slot === WARMUP && (i.state === 'done' || i.passed)) ctx.openSheet({ kind: 'donelist' });
    else ctx.focusSlot(slot);
  };
  const doneItems = items.filter((i) => i.state !== 'todo');
  const now = items.find((i) => i.slot === doing);
  const at = live.startedAt ? clockTime(live.startedAt) : undefined;
  const out: Child[] = [];
  out.push(sessionMap(dots, live.stale ? null : live.startedAt ? '' : null, pick, `${doneItems.length} of ${items.length} finished${now ? `. Now: ${now.name}` : ''}. Go to an exercise`));
  if (live.stale) out.push(h('section', { class: 'card ask left-open' }, h('h2', { class: 'ask-q' }, `This has been open since ${at} on ${weekdayName(live.date)}`), h('p', { class: 'sub' }, "If you're done, close it. You can still fill in what's missing."), quietButton('Close the session', ctx.finish, true)));
  out.push(doneRow(ctx, doneItems.filter((i) => !(open.length > 1 && isOpen.has(i.slot))).map((i) => ({ slot: i.slot, ok: i.state !== 'skipped' }))));
  if (app.unsaved) out.push(h('div', { class: 'card unsaved' }, notice('', h('p', {}, 'Your latest ticks and changes are not saved on this phone yet.')), quietButton('Try again', ctx.retryDraft)));
  out.push(flareRow(ctx));
  // Live, the unanswered question steps back to one row, so the set being done leads.
  if (ctx.sessionCheck !== undefined) out.push(h('div', { class: 'card rows check-row' }, listRow({ title: 'Tendon check not answered', chev: true, onclick: () => ctx.openSheet({ kind: 'check', date: ctx.sessionCheck! }) })));
  if (open.length) out.push(openCard(app, ctx, open, doing));
  const lastOpen = Math.max(...open.map((i) => items.indexOf(i)), -1);
  const waiting = items.filter((i) => i.state === 'todo' && !i.passed && !isOpen.has(i.slot));
  out.push(...nextCards(app, ctx, waiting.filter((i) => items.indexOf(i) > lastOpen), 'Next'));
  const earlier = waiting.filter((i) => items.indexOf(i) < lastOpen);
  if (earlier.length) out.push(h('div', { class: 'earlier' }, ...nextCards(app, ctx, earlier, 'Still to do')));
  return out;
}

function before(app: App, ctx: Ctx): Child[] {
  const live = ctx.live!;
  const s = live.session;
  if (s.kind !== 'session') return [];
  const n = ctx.changes?.count ?? 0;
  const line = `About ${s.target_min} min, ${s.audit_trims ? ctx.config.budget_min.audit : ctx.config.budget_min.normal} at most`;
  const out: Child[] = [
    n ? h('button', { type: 'button', class: 'about', onclick: () => ctx.openSheet({ kind: 'differences' }) }, `${line} · ${n} ${n === 1 ? 'change' : 'changes'} from last time`, chevron()) : h('p', { class: 'about' }, line),
    h('div', { class: 'backup-line' }, notice('', h('p', {}, h('span', { class: 'backup-status' }, app.backup.status)))),
  ];
  if (ctx.sessionCheck !== undefined) out.push(checkIn(app, ctx, ctx.sessionCheck));
  out.push(mainButton('Start', ctx.start, { wide: true }));
  const open = openItems(ctx.items, app.focus && 'open' in app.focus ? app.focus : { key: live.key, open: null }, live.key, app.draft);
  if (open.length) out.push(openCard(app, ctx, open, doingSlot(open, app.draft)));
  const shown = new Set(open.map((i) => i.slot));
  out.push(...nextCards(app, ctx, ctx.items.filter((i) => i.state === 'todo' && !i.passed && !shown.has(i.slot)), open.length ? 'Then' : 'First'));
  return out;
}

function closing(app: App, ctx: Ctx, view: RecordView): Child[] {
  const f = ctx.finishView!;
  const done = view.rows.filter((r) => r.step);
  const skipped = view.rows.filter((r) => r.status === 'skipped');
  const m = view.minutes;
  const dots = view.rows.filter((r) => r.step).map((r): Dot => ({ slot: r.item.slot, group: r.item.block, state: r.status === 'done' ? 'done' : 'none' }));
  const names = skipped.map((r, k) => { const n = displayName(r.item.slot, ctx.config); return k ? midName(n) : n; }).join(', ');
  const out: Child[] = [
    dots.length ? sessionMap(dots, null, (slot) => ctx.openSheet({ kind: 'item', slot }), `${countsText(view.counts)}. See what you did`) : null,
    h('section', { class: 'card closing' },
      h('h2', {}, `That's the session.${m !== undefined ? ` ${m} ${m === 1 ? 'minute' : 'minutes'}.` : ''}`),
      h('p', { class: 'counts' }, `${countsText(view.counts)}.`),
      skipped.length ? h('p', { class: 'sub' }, `Skipped: ${names}.`) : null,
      h('p', { class: 'sub backup-status' }, app.backup.status),
      mainButton('Back up now', ctx.backUp, { wide: true })),
    doneRow(ctx, done.map((r) => ({ slot: r.item.slot, ok: r.status === 'done' }))),
    flareRow(ctx),
    h('div', { class: 'card rows after' },
      listRow({ title: 'What changed', sub: f.moved.length ? f.moved[0]! : 'No weights changed today', chev: true, onclick: () => ctx.openSheet({ kind: 'changed' }) }),
      listRow({ title: 'How long were you there?', ...(f.length !== undefined ? { value: `${f.length} min` } : {}), chev: true, onclick: () => ctx.openSheet({ kind: 'length' }) })),
  ];
  if (ctx.nextPlan) out.push(h('section', { class: 'next' }, h('p', { class: 'label' }, 'Next session'), h('div', { class: 'card rows k-next' }, listRow({ title: ctx.nextPlan.title, sub: ctx.nextPlan.line, lead: badge(ctx.nextPlan.slot, 'next'), chev: true, onclick: () => ctx.openSheet({ kind: 'next' }) }))));
  return out;
}

export function todayScreen(app: App, ctx: Ctx): Child[] {
  const live = ctx.live;
  const today = ctx.eyebrow(app.today);
  if (ctx.finished) {
    const v = ctx.finished.view;
    return [...head(app, ctx, v.day !== undefined ? ctx.titleOf(v) : 'Session', ctx.eyebrow(v.date), false), ...closing(app, ctx, v)];
  }
  if (!live) return head(app, ctx, 'Today', today, false);
  const none = noSessionText(ctx.config, live.date);
  const title = none?.title ?? ctx.dayTitle(live.day as SessionDay, live.date);
  if (ctx.todayState === 'blocked') {
    return [...head(app, ctx, title, today, false), none ? null : h('p', { class: 'about' }, `Ready once ${weekdayName(ctx.unfinished!.group.date)}'s session is finished.`), unfinishedCard(ctx, ctx.unfinished!)];
  }
  if (live.session.kind !== 'session') return [...head(app, ctx, none?.title ?? 'Today', '', false), h('p', { class: 'about none' }, none?.line ?? 'No gym session is planned in the app for today. Ask your coach.')];
  if (ctx.running) {
    const eyebrow = live.date !== app.today ? `${prettyDate(live.date)}'s session, carried on` : today;
    return [...head(app, ctx, title, eyebrow, true), ...running(app, ctx)];
  }
  return [...head(app, ctx, title, today, false), ctx.tissueProtocol ? flareCard() : null, ...before(app, ctx)];
}

