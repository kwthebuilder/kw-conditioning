/**
 * Everything rare, one decision to a sheet (design_scheme_v1_0.md §7, §8).
 */
import type { AnyLog, SingleLog, SkipReason } from '../engine';
import type { App, Ctx, FormValues, Sheet } from './app';
import { capsules, badge, glyph, listRow, mainButton, quietButton, sheetShell } from './components';
import { calculator, choices, h, stepper, type Child } from './dom';
import { answering, exerciseOf, hasLoad, loadAt, repsAt, tickedCount, totalSets } from './draft';
import { rampText, setsLine } from './exercise';
import type { LiveItem } from './live';
import { clockText, didText, displayName, kg, kg1, estimatedMax, loadRange, loadStep, NO_CHANGE, outcomeLine, plannedText, prettyDate, SKIP_LABEL, type RecordRow, type RecordView } from './model';
import { guidance, PER_HAND, planLine, RIR_OPTIONS, specFromPlan } from './spec';
import { correctedTags, itemForm, loadTag, mathsToggle, replaceActions } from './view';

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
  return ex.sets.length && i.spec ? `${ex.sets.length} of ${totalSets(i.spec, ex)} sets done` : '';
};

// ---------------------------------------------------------------------
// the session
// ---------------------------------------------------------------------

function sessionSheet(app: App, ctx: Ctx): HTMLElement {
  const live = ctx.live!;
  const running = ctx.todayState === 'live' || live.begun;
  const other = live.day === 1 ? 2 : 1;
  const rows: Child[] = [];
  if (app.undo && ctx.canUndo) rows.push(listRow({ title: `Undo: ${app.undo.label}`, lead: glyph('undo', 'lead'), onclick: ctx.undo }));
  if (ctx.todayState === 'live' || ctx.todayState === 'next') rows.push(listRow({ title: 'Out of time', sub: 'Choose what goes and what stays', chev: true, onclick: () => ctx.openSheet({ kind: 'outoftime', drop: [] }) }));
  if (!live.group && ctx.todayState === 'next') rows.push(listRow({ title: `Switch to ${lower(ctx.dayTitle(other))}`, sub: ctx.dayFacts, chev: tickedCount(app.draft) > 0, onclick: () => (tickedCount(app.draft) > 0 ? ctx.openSheet({ kind: 'switch', day: other }) : ctx.setDay(other)) }));
  if (running) rows.push(listRow({ title: 'Close the session', sub: live.group ? 'Finish here, with whatever is left skipped' : 'Nothing is in the log yet, so nothing is kept', chev: live.group !== undefined, onclick: ctx.finish }));
  return sheetShell('Session', ctx.closeSheet, h('div', { class: 'rows' }, ...rows));
}

function switchSheet(app: App, ctx: Ctx, day: 1 | 2): HTMLElement {
  const n = tickedCount(app.draft);
  return sheetShell(`Switch to ${lower(ctx.dayTitle(day))}?`, ctx.closeSheet, sub(`You've ticked ${n} ${n === 1 ? 'set' : 'sets'} that ${n === 1 ? "isn't" : "aren't"} in the log yet. Switching clears ${n === 1 ? 'it' : 'them'}.`), mainButton('Switch', () => ctx.setDay(day), { wide: true }), quietButton('Stay here', ctx.closeSheet, true));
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

function closeSession(app: App, ctx: Ctx): HTMLElement {
  const f = ctx.finishView!;
  const n = f.unrecorded.length;
  return sheetShell(`${n} not logged yet`, ctx.closeSheet,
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
  const v: FormValues = app.forms.get(fk) ?? { load: done ? done.load : (loadAt(s, ex, i) ?? s.hint ?? null), reps: done ? (i === ex.sets.length - 1 && answering(s, ex) ? (ex.answer.reps ?? null) : done.reps) : repsAt(s, ex, i) };
  app.forms.set(fk, v);
  const range = loadRange(it.slot, ctx.config);
  const err = app.errors.get(fk);
  const last = ex.sets.length === i + 1 || i === totalSets(s, ex) - 1;
  const note = done && !last ? 'This changes that set only.' : i < totalSets(s, ex) - 1 ? 'The weight holds for the sets after it too.' : '';
  return sheetShell(`${it.name}, set ${i + 1}`, ctx.closeSheet,
    h('div', { class: 'fields' },
      stepper({ label: 'Weight', unit: PER_HAND.has(it.slot) ? 'kg per hand' : 'kg', value: v.load ?? null, step: loadStep(it.slot), start: s.load ?? s.hint ?? range?.[0] ?? 0, ...(range ? { min: range[0], max: range[1] } : {}), onChange: (x) => (v.load = x), invalid: err !== undefined }).el,
      s.type === 'explosive' ? null : stepper({ label: 'Reps', value: v.reps ?? null, step: 1, start: s.reps ?? s.rep_range?.[0] ?? 1, integer: true, onChange: (x) => (v.reps = x) }).el),
    err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null,
    sub([note, s.type === 'explosive' ? 'The log keeps the weight of your last set.' : 'The log keeps the weight and reps of your last set.'].filter(Boolean).join(' ')),
    mainButton(sheet.tick ? 'Done' : 'Save', () => ctx.changeSet(it.slot, i, v, sheet.tick === true), { wide: true, tick: sheet.tick === true }));
}

function skipSheet(app: App, ctx: Ctx, it: LiveItem): HTMLElement {
  const ex = exerciseOf(app.draft, it.slot);
  const n = ex.sets.length;
  return sheetShell(`Skip ${lower(it.name)}`, ctx.closeSheet,
    n ? h('div', { class: 'short' }, h('p', {}, `You've ticked ${n} ${n === 1 ? 'set' : 'sets'}. Skipping keeps none of it.`), it.spec!.type === 'fixed' ? null : quietButton('That was my last set', () => ctx.endEarly(it.slot))) : null,
    h('p', { class: 'q' }, `Why? ${NO_CHANGE}`),
    capsules('Why skip it', REASONS.map((r) => ({ value: r ?? 'none', text: r ? SKIP_LABEL[r] : 'No reason' })), (r) => ctx.skip(it.slot, r === 'none' ? undefined : (r as SkipReason)), undefined, true));
}

const SOMETHING_ELSE = 'Something else';

function swapSheet(app: App, ctx: Ctx, it: LiveItem, sheet: Extract<Sheet, { kind: 'swap' }>): HTMLElement {
  const s = it.spec!;
  const slot = it.slot;
  const fk = `swap|${slot}`;
  const v = app.forms.get(fk) ?? {};
  app.forms.set(fk, v);
  if (sheet.to === undefined) {
    const n = exerciseOf(app.draft, slot).sets.length;
    return sheetShell('What did you do instead?', ctx.closeSheet, sub(`In place of ${lower(it.name)}. ${NO_CHANGE}${n ? ` The ${n === 1 ? 'set' : 'sets'} you ticked will be cleared.` : ''}`),
      h('div', { class: 'rows' }, ...[...(ctx.config.slots[slot]?.swaps ?? []), SOMETHING_ELSE].map((o) => listRow({ title: o, chev: true, onclick: () => ctx.openSheet({ kind: 'swap', slot, to: o }) }))));
  }
  const typed = sheet.to === SOMETHING_ELSE;
  const name = h('input', { type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Sled push', 'aria-label': 'Name of the exercise' });
  name.value = v.other ?? '';
  name.addEventListener('input', () => (v.other = name.value));
  const err = app.errors.get(fk);
  const fail = (m: string): void => { app.errors.set(fk, m); ctx.rerender(); };
  return sheetShell(typed ? 'What did you do instead?' : sheet.to, ctx.closeSheet,
    sub(`In place of ${lower(it.name)}. The numbers are optional. ${NO_CHANGE}`),
    typed ? h('label', { class: 'f' }, 'Name of the exercise', name) : null,
    h('div', { class: 'fields' },
      h('div', { class: 'pair' },
        stepper({ label: 'Weight, optional', unit: 'kg', value: v.load ?? null, step: loadStep(slot), start: s.load ?? 0, onChange: (x) => (v.load = x) }).el,
        stepper({ label: 'Sets, optional', value: v.sets ?? null, step: 1, start: s.sets ?? 3, integer: true, onChange: (x) => (v.sets = x) }).el),
      stepper({ label: 'Reps, last set, optional', value: v.reps ?? null, step: 1, start: s.reps ?? s.rep_range?.[0] ?? 1, integer: true, onChange: (x) => (v.reps = x) }).el,
      choices({ label: 'Reps left, last set, optional', options: RIR_OPTIONS, value: v.rir ?? null, onChange: (x) => (v.rir = x) })),
    err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null,
    mainButton('Log it', () => {
      const to = typed ? (v.other ?? '').trim() : sheet.to!;
      if (!to) return fail('Type what you did.');
      if ((v.reps == null) !== (v.rir == null)) return fail('Give both the reps and how many you had left, or neither.');
      const log: AnyLog = { kind: 'swap', slot, date: s.date, to };
      if (v.load != null) log.load = v.load;
      if (v.sets != null) log.sets_done = v.sets;
      if (v.reps != null && v.rir != null) log.last_set = { reps: v.reps, rir: v.rir };
      ctx.swap(log);
    }, { wide: true }));
}

function readingSheet(app: App, ctx: Ctx, it: LiveItem): HTMLElement {
  let value = exerciseOf(app.draft, it.slot).answer.value ?? null;
  const st = stepper({ label: 'Reactive strength', value, step: 0.05, start: 1.5, onChange: (x) => (value = x) });
  return sheetShell('Add a reading', ctx.closeSheet, sub('It goes in the log when you tap Done.'), st.el, calculator('rsi', (x) => { value = x; st.input.value = String(x); }), mainButton('Save', () => { ctx.setAnswer(it.slot, { value }, false); ctx.closeSheet(); }, { wide: true }));
}

function buzzSheet(ctx: Ctx, it: LiveItem): HTMLElement {
  const cur = ctx.buzz(it.slot);
  return sheetShell('Buzz after a rest', ctx.closeSheet, sub(`Your own reminder for ${lower(it.name)}, on phones that can vibrate from a web page.`), capsules('Buzz after a rest', [0, 90, 120, 180].map((x) => ({ value: x, text: x ? clockText(x * 1000) : 'Off' })), (x) => ctx.setBuzz(it.slot, x), cur));
}

function zeroSheet(ctx: Ctx, it: LiveItem): HTMLElement {
  return sheetShell('0 reps?', ctx.closeSheet, sub("0 reps counts as a failed set and brings the weight down. Didn't do it? Skip it instead."), mainButton('Skip instead', () => ctx.openSheet({ kind: 'skip', slot: it.slot }), { wide: true }), quietButton('Log 0 reps', () => ctx.logIt(it.slot, {}, true), true));
}

function singleSheet(app: App, ctx: Ctx, it: LiveItem): HTMLElement {
  const step = it.single!;
  const log = step.item.log as SingleLog;
  const fk = `single|${it.slot}`;
  const v = app.forms.get(fk) ?? { single: log.load, rir: log.rir };
  app.forms.set(fk, v);
  const tm = step.explanation.steps.map((x) => x.numbers?.['tm_after']).find((x): x is number => typeof x === 'number');
  const err = app.errors.get(fk);
  return sheetShell('Test single', ctx.closeSheet,
    sub(`${kg(log.load)} kg with ${log.rir} left.${tm !== undefined ? ` Estimated max ${kg1(estimatedMax(tm))} kg.` : ''} Today's sets are worked out from it, so changing it works them out again.`),
    stepper({ label: 'Single', unit: 'kg', value: v.single ?? null, step: 2.5, start: log.load, onChange: (x) => (v.single = x) }).el,
    choices({ label: 'Reps left after the single', options: [0, 1, 2, 3].map((x) => ({ value: x, text: String(x) })), value: v.rir ?? null, onChange: (x) => (v.rir = x) }),
    err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null,
    mainButton('Check the change', () => {
      if (v.single == null || v.rir == null) {
        app.errors.set(fk, v.single == null ? 'Enter the weight of the single.' : 'Choose how many reps you had left.');
        return ctx.rerender();
      }
      ctx.previewCorrection(log.date, [{ op: 'replace', target: step.item.origin, entry: { kind: 'single', lift: log.lift, date: log.date, load: v.single, rir: v.rir } }]);
    }, { wide: true }),
    quietButton('Remove the single', () => ctx.previewCorrection(log.date, [{ op: 'remove', target: step.item.origin }]), true));
}

// ---------------------------------------------------------------------
// what is done
// ---------------------------------------------------------------------

export const rowState = (r: RecordRow): 'done' | 'none' => (r.status === 'done' ? 'done' : 'none');

/** What a logged line says it changed: only where a number moved or may move next time. */
const rowOutcome = (r: RecordRow, ctx: Ctx): string => (r.step && ['barbell', 'rdl', 'slot', 'explosive'].includes(r.step.item.log.kind) ? outcomeLine(r.step, ctx.config) : '');

function doneSheet(app: App, ctx: Ctx, view: RecordView): HTMLElement {
  const rows = view.rows.filter((r) => r.step);
  return sheetShell('So far', ctx.closeSheet, h('div', { class: 'rows' },
    app.draft?.warmup && ctx.running ? listRow({ title: 'Warm-up', sub: 'Ticked for today. The log does not keep it.', lead: badge('*warmup', 'done', true) }) : null,
    ...rows.map((r) => listRow({ title: displayName(r.item.slot, ctx.config), sub: [didText(r.step!.item.log, ctx.config), rowOutcome(r, ctx)].filter(Boolean).join('. ').replace('..', '.'), lead: badge(r.item.slot, rowState(r), true), chev: true, attrs: { 'data-done': r.item.slot }, onclick: () => ctx.openSheet({ kind: 'item', slot: r.item.slot }) }))));
}

function itemSheet(app: App, ctx: Ctx, r: RecordRow): HTMLElement {
  const step = r.step!;
  const log = step.item.log;
  const line = outcomeLine(step, ctx.config);
  const it = ctx.items.find((i) => i.slot === r.item.slot);
  return sheetShell(displayName(r.item.slot, ctx.config), ctx.closeSheet,
    h('p', { class: 'did' }, didText(log, ctx.config)),
    sub(`Plan: ${r.item.slot === 'cmj' ? 'average of 3 jumps' : plannedText(r.item)}`),
    line ? h('p', { class: 'outcome' }, line) : null,
    h('div', { class: 'tags' }, loadTag(log), ...correctedTags(step)),
    r.single ? h('p', { class: 'outcome' }, didText(r.single.item.log, ctx.config)) : null,
    ...mathsToggle(app, ctx, `maths|${r.item.slot}`, step),
    r.single && it?.single ? quietButton('Change the test single', () => ctx.openSheet({ kind: 'single', slot: r.item.slot }), true) : null,
    ctx.history.ok ? quietButton('Change', () => ctx.openSheet({ kind: 'edititem', slot: r.item.slot }), true) : null);
}

function editItemSheet(app: App, ctx: Ctx, view: RecordView, r: RecordRow): HTMLElement {
  const step = r.step!;
  const slot = r.item.slot;
  const date = view.date;
  const live = ctx.items.find((i) => i.slot === slot)?.spec;
  const spec = specFromPlan(r.item, date, ctx.config);
  if (live?.box !== undefined) spec.box = live.box;
  const preview = ctx.previewCorrection;
  return sheetShell(`Change ${lower(displayName(slot, ctx.config))}`, ctx.closeSheet, sub('What you logged first stays in the log, marked as changed.'),
    ...itemForm(app, ctx, spec, {
      key: `change|${date}|${slot}`,
      initial: step.item.log,
      submitLabel: 'Check the change',
      onSubmit: (logs) => preview(date, replaceActions(step, logs)),
      ...(spec.type === 'cmj' ? {} : {
        onSkip: (reason?: SkipReason) => preview(date, [{ op: 'replace', target: step.item.origin, entry: { kind: 'skip', slot, date, ...(reason ? { reason } : {}) } }]),
        onSwap: (log: AnyLog) => preview(date, [{ op: 'replace', target: step.item.origin, entry: log }]),
      }),
      onRemove: () => preview(date, [{ op: 'remove', target: step.item.origin }]),
    }));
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

/** The sheet for the current choice, or null when what it was about is gone. */
export function liveSheet(app: App, ctx: Ctx, sheet: Sheet): HTMLElement | null {
  const it = 'slot' in sheet ? ctx.items.find((i) => i.slot === sheet.slot) : undefined;
  const open = it?.spec && it.state === 'todo' ? it : undefined;
  const view = ctx.shown;
  const row = 'slot' in sheet ? view?.rows.find((r) => r.item.slot === sheet.slot && r.step) : undefined;
  switch (sheet.kind) {
    case 'session': return ctx.live ? sessionSheet(app, ctx) : null;
    case 'switch': return switchSheet(app, ctx, sheet.day);
    case 'outoftime': return outOfTime(app, ctx, sheet);
    case 'close': return ctx.finishView ? closeSession(app, ctx) : null;
    case 'differences': return differencesSheet(ctx);
    case 'next': return ctx.nextPlan ? nextSheet(ctx) : null;
    case 'tendon': return tendonSheet(app, ctx, sheet.date);
    case 'exercise': return open ? exerciseSheet(app, ctx, open) : null;
    case 'howto': return open ? howSheet(ctx, open) : null;
    case 'change': return open ? changeSheet(app, ctx, open, sheet) : null;
    case 'skip': return open ? skipSheet(app, ctx, open) : null;
    case 'swap': return open ? swapSheet(app, ctx, open, sheet) : null;
    case 'reading': return open ? readingSheet(app, ctx, open) : null;
    case 'buzz': return open ? buzzSheet(ctx, open) : null;
    case 'zero': return open ? zeroSheet(ctx, open) : null;
    case 'single': return it?.single ? singleSheet(app, ctx, it) : null;
    case 'donelist': return view ? doneSheet(app, ctx, view) : null;
    case 'item': return row ? itemSheet(app, ctx, row) : null;
    case 'edititem': return row && view ? editItemSheet(app, ctx, view, row) : null;
    case 'changed': return ctx.finishView ? changedSheet(ctx) : null;
    case 'length': return ctx.finishView ? lengthSheet(app, ctx) : null;
    default: return null;
  }
}
