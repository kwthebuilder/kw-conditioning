/**
 * Everything rare, one decision to a sheet (design_scheme_v1_0.md §7, §8).
 */
import type { AnyLog, SkipReason } from '../engine';
import type { App, Ctx, FormValues, Sheet } from './app';
import { badge, capsules, glyph, listRow, mainButton, quietButton, sheetShell, tagRow } from './components';
import { correctSheet, itemSheet, previewSheet, singleSheet, skipEntry, targetOf } from './correct-sheets';
import { entryFrom, valuesOf } from './correct';
import { calculator, h, stepper, type Child } from './dom';
import { answering, exerciseOf, hasLoad, loadAt, pendingWork, repsAt, tickedCount, totalSets, WARMUP } from './draft';
import { rampText, setsLine } from './exercise';
import type { LiveItem } from './live';
import { clockText, didText, displayName, FLARE_PROTOCOL, loadRange, loadStep, midName, NO_CHANGE, outcomeLine, prettyDate, SKIP_LABEL, type RecordRow, type RecordView } from './model';
import { everythingSheet, saveCopySheet, setupSheet, tmSheet } from './more';
import { guidance, PER_HAND, planLine, RIR_OPTIONS, type Spec } from './spec';

const REASONS: (SkipReason | undefined)[] = ['time', 'tissue', 'equipment', 'fatigue', 'other', undefined];
const sub = (t: string): HTMLElement => h('p', { class: 'sub' }, t);
const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** The programme's own running-long and short-session lines for this day, as written. A block may carry its own. */
export function shortLines(ctx: Ctx): { short?: string; long?: string } {
  const s = ctx.live?.session;
  if (!s || s.kind !== 'session') return {};
  const text = ctx.config.text ?? {};
  const own = (key: string): string | undefined => text[`${key}_${s.mesocycle}`] ?? text[key];
  const long = own(`session_note_day${s.day}`) ?? text.session_note;
  const short = s.mesocycle === 'TAPER' ? undefined : own(`short_day${s.day}`);
  return { ...(short ? { short } : {}), ...(long ? { long } : {}) };
}

/** "1 of 3 sets done", when some are. */
const partly = (app: App, i: LiveItem): string => {
  const ex = exerciseOf(app.draft, i.slot);
  if (!ex.sets.length || !i.spec) return '';
  const n = totalSets(i.spec, ex);
  return n === 1 ? 'Ticked, not logged yet' : `${ex.sets.length} of ${n} sets done`;
};

// ---------------------------------------------------------------------
// the session
// ---------------------------------------------------------------------

/** What the session's "..." holds now; with nothing in it the button is not shown. */
export function sessionRows(app: App, ctx: Ctx): Child[] {
  const live = ctx.live;
  if (!live || ctx.todayState === 'blocked' || live.session.kind !== 'session') return [];
  const running = ctx.todayState === 'live' || live.begun;
  const other = live.day === 1 ? 2 : 1;
  const work = pendingWork(app.draft);
  const loses = work.ticked.length + work.changed.length > 0;
  const rows: Child[] = [];
  const undo = undoRow(app, ctx);
  if (undo) rows.push(undo);
  if (ctx.todayState === 'live' || ctx.todayState === 'next') rows.push(listRow({ title: 'Out of time', sub: 'Choose what goes and what stays', chev: true, onclick: () => ctx.openSheet({ kind: 'outoftime', drop: [] }) }));
  if (!live.group && ctx.todayState === 'next') rows.push(listRow({ title: `Switch to ${lower(ctx.dayTitle(other))}`, sub: ctx.dayFacts, chev: loses, onclick: () => (loses ? ctx.openSheet({ kind: 'switch', day: other }) : ctx.setDay(other)) }));
  if (running) rows.push(listRow({ title: 'Close the session', sub: live.group ? 'Finish here, with whatever is left skipped' : 'Nothing is in the log yet, so nothing is kept', chev: live.group !== undefined, onclick: ctx.finish }));
  return rows;
}
const sessionSheet = (app: App, ctx: Ctx): HTMLElement => sheetShell('Session', ctx.closeSheet, h('div', { class: 'rows' }, ...sessionRows(app, ctx)));

function switchSheet(app: App, ctx: Ctx, day: 1 | 2): HTMLElement {
  const n = tickedCount(app.draft);
  const names = pendingWork(app.draft).changed.map((k) => midName(displayName(k, ctx.config)));
  const changed = names.length ? `You've changed ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}. Switching puts ${names.length > 1 ? 'them' : 'it'} back to the plan.` : '';
  const ticked = n ? `You've ticked ${n} ${n === 1 ? 'set' : 'sets'} that ${n === 1 ? "isn't" : "aren't"} in the log yet. Switching clears ${n === 1 ? 'it' : 'them'}.` : '';
  return sheetShell(`Switch to ${lower(ctx.dayTitle(day))}?`, ctx.closeSheet, sub([ticked, changed].filter(Boolean).join(' ')), mainButton('Switch', () => ctx.setDay(day), { wide: true }), quietButton('Stay here', ctx.closeSheet, true));
}

function outOfTime(app: App, ctx: Ctx, sheet: Extract<Sheet, { kind: 'outoftime' }>): HTMLElement {
  const { short, long } = shortLines(ctx);
  const left = ctx.items.filter((i) => i.spec && i.state === 'todo');
  const drop = sheet.drop.filter((s) => left.some((i) => i.slot === s));
  const flip = (slot: string): void => ctx.openSheet({ kind: 'outoftime', drop: drop.includes(slot) ? drop.filter((x) => x !== slot) : [...drop, slot] });
  return sheetShell('Out of time', ctx.closeSheet,
    short ? h('p', { class: 'said short-day' }, short) : null,
    long ? h('p', { class: 'said session-note' }, long) : null,
    h('div', { class: 'rows' }, ...left.map((i) => {
      const off = drop.includes(i.slot);
      return h('button', { type: 'button', class: `lrow keep${off ? ' off' : ''}`, 'aria-pressed': String(!off), 'aria-label': `${i.name}: ${off ? 'drop' : 'keep'}`, onclick: () => flip(i.slot) }, badge(i.slot, off ? 'none' : 'next', true), h('span', { class: 'txt' }, h('span', { class: 't' }, i.name), h('span', { class: 's' }, partly(app, i) || setsLine(i.spec!))), h('span', { class: 'pillword' }, off ? 'Drop' : 'Keep'));
    })),
    mainButton(drop.length ? `Drop ${drop.length}, keep ${left.length - drop.length}` : 'Nothing dropped yet', () => ctx.dropForTime(drop), { wide: true, disabled: drop.length === 0 }),
    quietButton('Drop everything left', () => ctx.dropForTime(left.map((i) => i.slot)), true),
    sub(NO_CHANGE));
}

/** "1 Romanian deadlift set was ticked but never logged. Closing drops it." */
function droppedText(ticked: { name: string; sets: number }[]): string {
  const said = ticked.map((t) => `${t.sets} ${midName(t.name)}${t.name.endsWith('test single') ? '' : t.sets === 1 ? ' set' : ' sets'}`);
  const one = ticked.length === 1 && ticked[0]!.sets === 1;
  return `${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]} ${one ? 'was' : 'were'} ticked but never logged. Closing drops ${one ? 'it' : 'them'}.`;
}

function closeSession(app: App, ctx: Ctx): HTMLElement {
  const f = ctx.finishView!;
  const n = f.unrecorded.length;
  return sheetShell(`${n} not logged yet`, ctx.closeSheet,
    f.ticked.length ? h('div', { class: 'short attention' }, h('p', { class: 'dropped' }, droppedText(f.ticked)), ...f.ticked.map((t) => quietButton(`Log ${t.name} first`, () => ctx.backToSession(t.slot), true))) : null,
    h('div', { class: 'rows' }, ...f.unrecorded.map((u) => {
      const it = ctx.items.find((i) => i.slot === u.slot);
      return listRow({ title: u.name, sub: (it && partly(app, it)) || u.plan, end: h('button', { type: 'button', class: 'btn quiet', 'aria-label': `${u.quick ? 'Done' : 'Log'}: ${u.name}`, onclick: () => (u.quick ? ctx.doneFromSheet(u.slot) : ctx.backToSession(u.slot)) }, u.quick ? 'Done' : 'Log') });
    })),
    h('p', { class: 'q' }, `Skipping the rest? Say why if you like. ${NO_CHANGE}`),
    capsules('Why skip the rest', REASONS.slice(0, 5).map((r) => ({ value: r, text: SKIP_LABEL[r!] })), (r) => { app.restReason = app.restReason === r ? undefined : r; ctx.rerender(); }, app.restReason, true),
    mainButton('Skip the rest and finish', () => ctx.skipRest(f.unrecorded.map((u) => u.slot), app.restReason), { wide: true }),
    quietButton('Back to the session', ctx.closeSheet, true));
}

function differencesSheet(ctx: Ctx): HTMLElement {
  return sheetShell('Different from last time', ctx.closeSheet, ctx.changes ? sub(`Compared with ${prettyDate(ctx.changes.date)}.`) : null, h('ul', { class: 'plain different' }, ...(ctx.changes?.lines ?? []).map((l) => h('li', {}, l))));
}

function nextSheet(ctx: Ctx): HTMLElement {
  const n = ctx.nextPlan!;
  return sheetShell(n.title, ctx.closeSheet,
    sub(`${n.line}. The weights assume your maxes stay where they are.`),
    h('div', { class: 'rows' }, ...n.items.map((i) => listRow({ title: i.slot === 'cmj' ? 'Jump test' : displayName(i.slot, ctx.config), sub: i.slot === 'cmj' ? (ctx.config.text?.cmj_when ?? 'Before the warm-up') : planLine(i, ctx.boxCm), lead: badge(i.slot, 'next', true) }))),
    quietButton('Start it today', ctx.startToday, true));
}

// ---------------------------------------------------------------------
// the tendon question
// ---------------------------------------------------------------------

function tendonSheet(app: App, ctx: Ctx, forDate: string): HTMLElement {
  const fk = `scheck-form|${forDate}`;
  const v = app.forms.get(fk) ?? { patellar: 0, gluteal: 0, shoulder: 0 };
  app.forms.set(fk, v);
  const field = (label: string, k: 'patellar' | 'gluteal' | 'shoulder') => stepper({ label, unit: 'out of 10', value: v[k] ?? 0, step: 1, start: 0, integer: true, onChange: (x) => (v[k] = x) }).el;
  const err = app.errors.get(fk);
  return sheetShell('Where, and how bad?', ctx.closeSheet, sub('0 is nothing at all.'), h('div', { class: 'fields' }, field('Patellar tendon', 'patellar'), field('Gluteal tendon', 'gluteal'), field('Left shoulder', 'shoulder')), err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null,
    mainButton('Save', () => {
      const vals = [v.patellar, v.gluteal, v.shoulder];
      if (vals.some((x) => x == null || x < 0 || x > 10 || !Number.isInteger(x))) {
        app.errors.set(fk, 'Each score is a whole number from 0 to 10.');
        return ctx.rerender();
      }
      app.errors.delete(fk);
      app.forms.delete(fk);
      ctx.saveSessionCheck(forDate, true, { patellar: v.patellar!, gluteal: v.gluteal!, shoulder: v.shoulder! });
    }, { wide: true }));
}

// ---------------------------------------------------------------------
// one exercise
// ---------------------------------------------------------------------

function exerciseSheet(app: App, ctx: Ctx, it: LiveItem): HTMLElement {
  const s = it.spec!;
  const slot = it.slot;
  const ex = exerciseOf(app.draft, slot);
  const n = totalSets(s, ex);
  const go = (sheet: Sheet) => () => ctx.openSheet(sheet);
  const test = s.type === 'cmj' || s.type === 'phase_test';
  const rows: Child[] = [];
  const g = s.refer ? { rule: '', how: '' } : guidance(s, ctx.config);
  if (g.how || s.note || g.rule) rows.push(listRow({ title: 'How to do it', chev: true, onclick: go({ kind: 'howto', slot }) }));
  if (s.ramp?.length) rows.push(listRow({ title: 'Warm-up sets', sub: rampText(s) }));
  if (!s.refer) {
    if (it.singlePending) rows.push(listRow({ title: 'Skip the test single', sub: "Today's weights stay as they are shown", onclick: () => ctx.skipSingle(slot) }));
    if (hasLoad(s)) rows.push(listRow({ title: 'Change weight or reps', chev: true, onclick: go({ kind: 'change', slot, index: Math.min(ex.sets.length, n - 1) }) }));
    if (slot === 'depth_jump') rows.push(listRow({ title: 'Add a reading', sub: ex.answer.value != null ? `Reactive strength ${ex.answer.value}` : 'Reactive strength, optional', chev: true, onclick: go({ kind: 'reading', slot }) }));
    if (n > 1 && ex.sets.length < n) rows.push(listRow({ title: 'Done, all sets', onclick: () => ctx.tickTo(slot, n - 1) }));
    if (n > 1 && ex.sets.length > 0 && ex.sets.length < n) rows.push(listRow({ title: 'That was my last set', sub: `Stop at ${ex.sets.length} of ${n}`, onclick: () => ctx.endEarly(slot) }));
  }
  if (!test) rows.push(listRow({ title: 'Do something else', chev: true, onclick: go({ kind: 'swap', slot }) }));
  if (!test && !s.refer) {
    const b = ctx.buzz(slot);
    rows.push(listRow({ title: 'Buzz after a rest', value: b ? clockText(b * 1000) : 'Off', chev: true, onclick: go({ kind: 'buzz', slot }) }));
  }
  rows.push(listRow({ title: 'Skip it', chev: true, onclick: go({ kind: 'skip', slot }) }));
  return sheetShell(it.name, ctx.closeSheet, h('div', { class: 'rows' }, ...rows));
}

function howSheet(ctx: Ctx, it: LiveItem): HTMLElement {
  const g = guidance(it.spec!, ctx.config);
  return sheetShell(it.name, ctx.closeSheet, ...[g.how, it.spec!.note, g.rule].filter(Boolean).map((t) => h('p', { class: 'said' }, t!)));
}

function changeSheet(app: App, ctx: Ctx, it: LiveItem, sheet: Extract<Sheet, { kind: 'change' }>): HTMLElement {
  const s = it.spec!;
  const ex = exerciseOf(app.draft, it.slot);
  const i = sheet.index;
  const done = ex.sets[i];
  const fk = `change|${it.slot}|${i}`;
  const shown = { load: done ? done.load : loadAt(s, ex, i), reps: done ? (i === ex.sets.length - 1 && answering(s, ex) ? (ex.answer.reps ?? null) : done.reps) : repsAt(s, ex, i) };
  const v: FormValues = app.forms.get(fk) ?? { load: shown.load ?? s.hint ?? null, reps: shown.reps, shown };
  const noReps = v.reps == null && v.shown?.reps != null;
  app.forms.set(fk, v);
  const range = loadRange(it.slot, ctx.config);
  const err = app.errors.get(fk);
  const last = ex.sets.length === i + 1 || i === totalSets(s, ex) - 1;
  const note = done && !last ? 'This changes that set only.' : i < totalSets(s, ex) - 1 ? 'The weight holds for the sets after it too.' : '';
  return sheetShell(`${it.name}, set ${i + 1}`, ctx.closeSheet,
    h('div', { class: 'fields' },
      stepper({ label: 'Weight', unit: PER_HAND.has(it.slot) ? 'kg per hand' : 'kg', value: v.load ?? null, step: loadStep(it.slot), start: s.load ?? s.hint ?? range?.[0] ?? 0, ...(range ? { min: range[0], max: range[1] } : {}), onChange: (x) => (v.load = x), invalid: err !== undefined && !noReps }).el,
      s.type === 'explosive' ? null : stepper({ label: 'Reps', value: v.reps ?? null, step: 1, start: s.reps ?? s.rep_range?.[0] ?? 1, integer: true, onChange: (x) => (v.reps = x), invalid: err !== undefined && noReps }).el),
    err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null,
    sub([note, s.type === 'explosive' ? 'The log keeps the weight of your last set.' : 'The log keeps the weight and reps of your last set.'].filter(Boolean).join(' ')),
    mainButton(sheet.tick ? 'Done' : 'Save', () => ctx.changeSet(it.slot, i, v, sheet.tick === true), { wide: true, tick: sheet.tick === true }));
}

/** Skipping, live or as a correction. */
function skipSheet(ctx: Ctx, name: string, ticked: number, total: number, stop: (() => void) | null, go: (r?: SkipReason) => void): HTMLElement {
  return sheetShell(`Skip ${name}`, ctx.closeSheet,
    ticked ? h('div', { class: 'short' }, h('p', {}, total === 1 ? "You've ticked it as done. Skipping keeps none of it." : `You've ticked ${ticked} ${ticked === 1 ? 'set' : 'sets'}. Skipping keeps none of it.`), stop && ticked < total ? quietButton('That was my last set', stop) : null) : null,
    h('p', { class: 'q' }, `Why? ${NO_CHANGE}`),
    capsules('Why skip it', REASONS.map((r) => ({ value: r ?? 'none', text: r ? SKIP_LABEL[r] : 'No reason' })), (r) => go(r === 'none' ? undefined : (r as SkipReason)), undefined, true));
}

const SOMETHING_ELSE = 'Something else';

/** Something done in its place, live or as a correction. */
function swapSheet(app: App, ctx: Ctx, it: { name: string; spec: Spec }, sheet: Extract<Sheet, { kind: 'swap' }>, go: (log: AnyLog) => void): HTMLElement {
  const s = it.spec;
  const slot = s.slot;
  const fk = `swap|${slot}`;
  const v = app.forms.get(fk) ?? {};
  app.forms.set(fk, v);
  if (sheet.to === undefined) {
    const n = ctx.edit || !ctx.running ? 0 : exerciseOf(app.draft, slot).sets.length;
    return sheetShell('What did you do instead?', ctx.closeSheet, sub(`In place of ${midName(it.name)}. ${NO_CHANGE}${n ? ` The ${n === 1 ? 'set' : 'sets'} you ticked will be cleared.` : ''}`),
      h('div', { class: 'rows' }, ...[...(ctx.config.slots[slot]?.swaps ?? []), SOMETHING_ELSE].map((o) => listRow({ title: o, chev: true, onclick: () => ctx.openSheet({ kind: 'swap', slot, to: o }) }))));
  }
  const typed = sheet.to === SOMETHING_ELSE;
  const name = h('input', { type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Sled push', 'aria-label': 'Name of the exercise' });
  name.value = v.other ?? '';
  name.addEventListener('input', () => (v.other = name.value));
  const err = app.errors.get(fk);
  const fail = (m: string): void => { app.errors.set(fk, m); ctx.rerender(); };
  return sheetShell(typed ? 'What did you do instead?' : sheet.to, ctx.closeSheet,
    sub(`In place of ${midName(it.name)}. The numbers are optional. ${NO_CHANGE}`),
    typed ? h('label', { class: 'f' }, 'Name of the exercise', name) : null,
    h('div', { class: 'fields' },
      h('div', { class: 'pair' },
        stepper({ label: 'Weight, optional', unit: 'kg', value: v.load ?? null, step: loadStep(slot), start: s.load ?? 0, onChange: (x) => (v.load = x) }).el,
        stepper({ label: 'Sets, optional', value: v.sets ?? null, step: 1, start: s.sets ?? 3, integer: true, onChange: (x) => (v.sets = x) }).el),
      stepper({ label: 'Reps, last set, optional', value: v.reps ?? null, step: 1, start: s.reps ?? s.rep_range?.[0] ?? 1, integer: true, onChange: (x) => (v.reps = x) }).el,
      h('p', { class: 'lab' }, 'Reps left, last set, optional'),
      capsules('Reps left, last set, optional', RIR_OPTIONS, (x) => { v.rir = x; ctx.rerender(); }, v.rir ?? undefined)),
    err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null,
    mainButton('Log it', () => {
      const to = typed ? (v.other ?? '').trim() : sheet.to!;
      if (!to) return fail('Type what you did.');
      if ((v.reps == null) !== (v.rir == null)) return fail('Give both the reps and how many you had left, or neither.');
      const log: AnyLog = { kind: 'swap', slot, date: s.date, to };
      if (v.load != null) log.load = v.load;
      if (v.sets != null) log.sets_done = v.sets;
      if (v.reps != null && v.rir != null) log.last_set = { reps: v.reps, rir: v.rir };
      go(log);
    }, { wide: true }));
}

function readingSheet(app: App, ctx: Ctx, it: LiveItem): HTMLElement {
  let value = exerciseOf(app.draft, it.slot).answer.value ?? null;
  const st = stepper({ label: 'Reactive strength', value, step: 0.05, start: 1.5, onChange: (x) => (value = x) });
  return sheetShell('Add a reading', ctx.closeSheet, sub('It goes in the log when you tap Done.'), st.el, calculator('rsi', (x) => { value = x; st.input.value = String(x); }), mainButton('Save', () => { ctx.setAnswer(it.slot, { value }, false); ctx.closeSheet(); }, { wide: true }));
}

function buzzSheet(ctx: Ctx, it: LiveItem): HTMLElement {
  const cur = ctx.buzz(it.slot);
  return sheetShell('Buzz after a rest', ctx.closeSheet, sub(`Your own reminder for ${midName(it.name)}, on phones that can vibrate from a web page.`), capsules('Buzz after a rest', [0, 90, 120, 180].map((x) => ({ value: x, text: x ? clockText(x * 1000) : 'Off' })), (x) => ctx.setBuzz(it.slot, x), cur));
}

function zeroSheet(ctx: Ctx, slot: string, anyway: () => void): HTMLElement {
  return sheetShell('0 reps?', ctx.closeSheet, sub("0 reps counts as a failed set and brings the weight down. Didn't do it? Skip it instead."), mainButton('Skip instead', () => ctx.openSheet({ kind: 'skip', slot }), { wide: true }), quietButton('Log 0 reps', anyway, true));
}

// ---------------------------------------------------------------------
// what is done
// ---------------------------------------------------------------------

export const rowState = (r: RecordRow): 'done' | 'none' => (r.status === 'done' ? 'done' : 'none');

/** What a logged line says it changed: only where a number moved or may move next time. */
const rowOutcome = (r: RecordRow, ctx: Ctx): string => (r.step && ['barbell', 'rdl', 'slot', 'explosive'].includes(r.step.item.log.kind) ? outcomeLine(r.step, ctx.config) : '');

function doneSheet(app: App, ctx: Ctx, view: RecordView | undefined): HTMLElement {
  const rows = view?.rows.filter((r) => r.step) ?? [];
  const passed = ctx.running && ctx.items.some((i) => i.slot === WARMUP && i.passed);
  return sheetShell('So far', ctx.closeSheet, h('div', { class: 'rows' },
    app.draft?.warmup && ctx.running ? listRow({ title: 'Warm-up', sub: 'Ticked for today. The log does not keep it.', lead: badge(WARMUP, 'done', true) }) : passed ? listRow({ title: 'Warm-up', sub: 'Not ticked today.', lead: badge(WARMUP, 'none', true) }) : null,
    ...rows.map((r) => listRow({ title: displayName(r.item.slot, ctx.config), sub: [didText(r.step!.item.log, ctx.config), rowOutcome(r, ctx)].filter(Boolean).join('. ').replace('..', '.'), lead: badge(r.item.slot, rowState(r), true), chev: true, attrs: { 'data-done': r.item.slot }, onclick: () => ctx.openSheet({ kind: 'item', slot: r.item.slot }) }))));
}

// ---------------------------------------------------------------------
// History's and a record's "..."
// ---------------------------------------------------------------------

const undoRow = (app: App, ctx: Ctx): Child => (app.undo && ctx.canUndo ? listRow({ title: `Undo: ${app.undo.label}`, lead: glyph('undo', 'lead'), onclick: ctx.undo }) : null);

function historyOptions(app: App, ctx: Ctx): HTMLElement {
  return sheetShell('History', ctx.closeSheet, h('div', { class: 'rows' }, undoRow(app, ctx), listRow({ title: 'Add a missed session', sub: "A day you trained but didn't log", chev: true, onclick: ctx.openAdd })));
}

function recordOptions(app: App, ctx: Ctx): HTMLElement {
  return sheetShell('This session', ctx.closeSheet, h('div', { class: 'rows' }, undoRow(app, ctx),
    listRow({ title: 'Edit the session', sub: 'Change, add or skip several things at once', chev: true, onclick: ctx.startEdit }),
    listRow({ title: 'Remove the session', sub: 'You see what that changes first', chev: true, onclick: ctx.removeSession })));
}

// ---------------------------------------------------------------------
// after the session
// ---------------------------------------------------------------------

function changedSheet(ctx: Ctx): HTMLElement {
  const f = ctx.finishView!;
  return sheetShell('What changed', ctx.closeSheet, f.moved.length ? h('ul', { class: 'plain' }, ...f.moved.map((m) => h('li', {}, m))) : sub('No weights changed today.'), h('h3', {}, 'Next time'), h('ul', { class: 'plain' }, ...f.next.map((m) => h('li', {}, m))));
}

/** ui §24: the length door to door, as the athlete gives it. The clock is only a guess, and only when it looks like a session. */
function lengthSheet(app: App, ctx: Ctx): HTMLElement {
  const f = ctx.finishView!;
  let value: number | null = f.length ?? (f.minutes !== undefined && f.minutes >= 20 && f.minutes <= 150 ? f.minutes : null);
  const err = app.errors.get('length');
  return sheetShell('How long were you there?', ctx.closeSheet, sub('Door to door. The app only knows the time since you tapped Start.'),
    stepper({ label: 'Minutes', value, step: 5, start: 70, min: 1, max: 600, integer: true, onChange: (x) => (value = x) }).el,
    err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null,
    mainButton('Save', () => {
      if (value === null || !Number.isInteger(value) || value < 1) {
        app.errors.set('length', 'Enter the minutes first.');
        return ctx.rerender();
      }
      app.errors.delete('length');
      ctx.saveLength(value);
    }, { wide: true }));
}

export const FLARE_TITLE = 'Above 3/10 today: your flare protocol';
export const FLARE_NOTE = "The app doesn't change any weights for this. You decide what to do today.";

/** The phone refused to keep a change. Nothing moved, so the same step can be taken again. */
function unsavedSheet(app: App, ctx: Ctx, retry: () => void, draft: boolean): HTMLElement {
  return sheetShell('Not saved', ctx.closeSheet,
    h('div', { class: 'notice' }, glyph('warn'), h('p', {}, `Your phone would not save this, most likely because its storage is full. ${draft ? 'It is still on the screen, but closing or reloading the app now would lose it.' : 'Nothing was logged or changed, and what was there before is safe.'}`)),
    sub(draft ? 'Free some space on the phone, then try again. If it keeps happening, export a copy: it holds everything in your log, but not sets that are only ticked.' : 'Free some space on the phone, then try again. If it keeps happening, export a copy so your log is safe somewhere else.'),
    app.lastExport ? h('p', { class: 'said' }, app.lastExport) : null,
    mainButton('Try again', retry, { wide: true }),
    quietButton('Export a copy', ctx.exportNow, true));
}

const askSheet = (ctx: Ctx, s: Extract<Sheet, { kind: 'ask' }>): HTMLElement => sheetShell(s.title, ctx.closeSheet, sub(s.text), mainButton(s.yes, () => s.answer(true), { wide: true }), quietButton(s.no, () => s.answer(false), true));

/** The tendon question, once the session is live. */
function checkSheet(ctx: Ctx, date: string): HTMLElement {
  const prompt = ctx.config.tissue_check?.prompt ?? 'Any tendon pain above 3/10 in the last 48 hours?';
  return sheetShell(prompt, ctx.closeSheet, capsules(prompt, [{ value: false, text: 'No' }, { value: true, text: 'Yes' }], (yes) => (yes ? ctx.openSheet({ kind: 'tendon', date }) : ctx.saveSessionCheck(date, false)), undefined, true));
}

/** The sheet for the current choice, or null when what it was about is gone. */
export function anySheet(app: App, ctx: Ctx, sheet: Sheet): HTMLElement | null {
  switch (sheet.kind) {
    case 'preview': return previewSheet(ctx, sheet);
    case 'ask': return askSheet(ctx, sheet);
    case 'said': return sheetShell(sheet.title, ctx.closeSheet, h('p', { class: 'said' }, sheet.text), quietButton('Close', ctx.closeSheet, true));
    case 'tm': return tmSheet(app, ctx, sheet.lift);
    case 'history': return historyOptions(app, ctx);
    case 'recordoptions': return ctx.record ? recordOptions(app, ctx) : null;
    case 'savecopy': return saveCopySheet(app, ctx);
    case 'setupbackup': return setupSheet(app, ctx);
    case 'everything': return everythingSheet(app, ctx);
    case 'check': return ctx.sessionCheck !== undefined ? checkSheet(ctx, sheet.date) : null;
    case 'session': return sessionRows(app, ctx).length ? sessionSheet(app, ctx) : null;
    case 'switch': return switchSheet(app, ctx, sheet.day);
    case 'outoftime': return outOfTime(app, ctx, sheet);
    case 'close': return ctx.finishView ? closeSession(app, ctx) : null;
    case 'differences': return differencesSheet(ctx);
    case 'next': return ctx.nextPlan ? nextSheet(ctx) : null;
    case 'tendon': return tendonSheet(app, ctx, sheet.date);
    case 'donelist': return ctx.shown || ctx.running ? doneSheet(app, ctx, ctx.shown) : null;
    case 'flare': return sheetShell(FLARE_TITLE, ctx.closeSheet, h('p', { class: 'said' }, FLARE_PROTOCOL), sub(FLARE_NOTE));
    case 'unsaved': return unsavedSheet(app, ctx, sheet.retry, sheet.draft === true);
    case 'changed': return ctx.finishView ? changedSheet(ctx) : null;
    case 'length': return ctx.finishView ? lengthSheet(app, ctx) : null;
    default: return exerciseSheets(app, ctx, sheet);
  }
}

/** Sheets about one exercise: still to do on Today, else a correction of an entry. */
function exerciseSheets(app: App, ctx: Ctx, sheet: Extract<Sheet, { slot: string }>): HTMLElement | null {
  const slot = sheet.slot;
  const it = ctx.edit ? undefined : ctx.items.find((i) => i.slot === slot && i.spec && i.state === 'todo');
  if (it) {
    const ex = exerciseOf(app.draft, slot);
    switch (sheet.kind) {
      case 'exercise': return exerciseSheet(app, ctx, it);
      case 'howto': return howSheet(ctx, it);
      case 'change': return changeSheet(app, ctx, it, sheet);
      case 'skip': return skipSheet(ctx, it.name, ex.sets.length, totalSets(it.spec!, ex), it.spec!.type === 'fixed' ? null : () => ctx.endEarly(slot), (r) => ctx.skip(slot, r));
      case 'swap': return swapSheet(app, ctx, { name: it.name, spec: it.spec! }, sheet, ctx.swap);
      case 'reading': return readingSheet(app, ctx, it);
      case 'buzz': return buzzSheet(ctx, it);
      case 'zero': return zeroSheet(ctx, slot, () => ctx.logIt(slot, {}, true));
      case 'single': return it.single ? singleSheet(app, ctx, it.single) : null;
      default: return null;
    }
  }
  const t = targetOf(ctx, slot);
  if (!t) return null;
  switch (sheet.kind) {
    case 'item': return itemSheet(app, ctx, t, t.row.step ? [tagRow(t.row), maths(app, ctx, t.row)] : []);
    case 'correct': return correctSheet(app, ctx, t);
    case 'skip': return skipSheet(ctx, t.name, 0, 0, null, (r) => t.put(skipEntry(t, r)));
    case 'swap': return swapSheet(app, ctx, t, sheet, t.put);
    case 'single': return t.row.single ? singleSheet(app, ctx, t.row.single) : null;
    case 'zero': return zeroSheet(ctx, slot, () => {
      const init = t.row.step?.item.log;
      const b = entryFrom(t.spec, app.forms.get(`correct|${slot}`) ?? valuesOf(t.spec, init), init);
      if (b.ok) t.put(b.log);
    });
    default: return null;
  }
}

/** How the engine worked it out, in its own words. */
function maths(app: App, ctx: Ctx, r: RecordRow): Child {
  const step = r.step!;
  if (step.item.log.kind === 'fixed' || step.item.log.kind === 'skip') return null;
  const lines = step.explanation.steps.map((s) => s.text).filter(Boolean);
  if (!lines.length) return null;
  const key = `maths|${r.item.slot}`;
  const open = app.open.has(key);
  return h('div', { class: 'maths' }, quietButton(open ? 'Hide the maths' : 'Show the maths', () => { if (open) app.open.delete(key); else app.open.add(key); ctx.rerender(); }, true), open ? h('ul', { class: 'plain steps' }, ...lines.map((x) => h('li', {}, x))) : null);
}
