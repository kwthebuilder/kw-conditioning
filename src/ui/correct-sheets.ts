/**
 * Changing what was logged (ui_spec_v1_13.md §51): one exercise at a time, a
 * whole session in one go, a session never logged, and a session taken out.
 * All of it goes through the same preview before anything is saved (engine A.28).
 */
import type { AnyLog, CorrectionAction, ReplayStep, SingleLog, SkipReason } from '../engine';
import type { App, Ctx, Draft, FormValues, Sheet } from './app';
import { badge, capsules, glyph, listRow, mainButton, quietButton, sheetShell, toggle } from './components';
import { entryFrom, valuesOf } from './correct';
import { calculator, h, stepper, type Child } from './dom';
import { didText, displayName, estimatedMax, kg, kg1, loadRange, loadStep, outcomeLine, plannedText, prettyDate, rangeText, type RecordRow } from './model';
import { PER_HAND, RIR_OPTIONS, specFromPlan, type Spec } from './spec';

const sub = (t: string, cls = ''): HTMLElement => h('p', { class: `sub ${cls}`.trim() }, t);
const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
export const errorLine = (text: string | undefined): HTMLElement | null => (text ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), text) : null);
/** A correction that changes nothing would mark the entry as changed. */
const SAME = 'Nothing is different yet.';
const q = (text: string): HTMLElement => h('p', { class: 'q' }, text);

/** What a correction sheet is about: the entry, the plan, and where its result goes. */
export interface Target {
  row: RecordRow;
  spec: Spec;
  name: string;
  draft?: Draft;
  /** Put the entry in, as a pending change in Edit or Add, else straight to the preview. */
  put: (log: AnyLog) => void;
  remove?: () => void;
}

export function targetOf(ctx: Ctx, slot: string): Target | undefined {
  const rows = ctx.edit?.rows ?? ctx.shown?.rows;
  const row = rows?.find((r) => r.item.slot === slot);
  const date = ctx.edit?.date ?? ctx.shown?.date;
  if (!row || date === undefined) return undefined;
  const spec = specFromPlan(row.item, date, ctx.config);
  const step = row.step;
  const actions = (entry: AnyLog): CorrectionAction[] => (step ? [{ op: 'replace', target: step.item.origin, entry }] : [{ op: 'insert', entry }]);
  const t: Target = { row, spec, name: displayName(slot, ctx.config), put: (log) => (ctx.edit ? ctx.setDraft({ slot, actions: actions(log), after: log }) : ctx.previewCorrection(date, actions(log))) };
  const draft = ctx.edit?.drafts.find((d) => d.slot === slot);
  if (draft) t.draft = draft;
  if (step) {
    const out: CorrectionAction[] = [{ op: 'remove', target: step.item.origin }];
    t.remove = () => (ctx.edit ? ctx.setDraft({ slot, actions: out, after: null }) : ctx.previewCorrection(date, out));
  }
  return t;
}

// ---------------------------------------------------------------------
// one exercise
// ---------------------------------------------------------------------

export function correctSheet(app: App, ctx: Ctx, t: Target): HTMLElement {
  const { spec: s, name } = t;
  const slot = s.slot;
  if (t.draft) {
    return sheetShell(name, ctx.closeSheet,
      t.row.step ? sub(`You logged: ${didText(t.row.step.item.log, ctx.config)}`) : null,
      h('p', { class: 'did' }, t.draft.after === null ? 'This will be removed.' : `Will read: ${didText(t.draft.after, ctx.config)}`),
      quietButton('Undo this change', () => ctx.dropDraft(slot), true));
  }
  const init = t.row.step?.item.log;
  const key = `correct|${slot}`;
  const v = app.forms.get(key) ?? valuesOf(s, init);
  app.forms.set(key, v);
  const err = app.errors.get(key);
  const range = loadRange(slot, ctx.config);
  const submit = (): void => {
    if (init && JSON.stringify(entryFrom(s, v, init)) === JSON.stringify(entryFrom(s, valuesOf(s, init), init))) {
      app.errors.set(key, SAME);
      return ctx.rerender();
    }
    const b = entryFrom(s, v, init, range, range ? rangeText(range) : '');
    if (!b.ok) {
      app.errors.set(key, b.error);
      return ctx.rerender();
    }
    if ('last_set' in b.log && b.log.last_set?.reps === 0) return ctx.openSheet({ kind: 'zero', slot });
    t.put(b.log);
  };
  const set = (patch: Partial<FormValues>): void => { Object.assign(v, patch); ctx.rerender(); };
  const weight = (): HTMLElement => stepper({ label: 'Weight', unit: PER_HAND.has(slot) ? 'kg per hand' : 'kg', value: v.load ?? null, step: loadStep(slot), start: s.load ?? s.hint ?? range?.[0] ?? 0, ...(range ? { min: range[0], max: range[1] } : {}), onChange: (x) => (v.load = x), invalid: err !== undefined && v.load == null }).el;
  const body: Child[] = [];
  switch (s.type) {
    case 'barbell':
    case 'rdl':
    case 'slot':
      body.push(
        h('div', { class: 'pair' }, weight(), stepper({ label: 'Reps, last set', value: v.reps ?? null, step: 1, start: s.reps ?? s.rep_range?.[0] ?? 1, integer: true, onChange: (x) => (v.reps = x), invalid: err !== undefined && v.reps == null }).el),
        q('How many reps were left?'),
        capsules('How many reps were left?', RIR_OPTIONS, (x) => set({ rir: x }), v.rir ?? undefined),
        s.type === 'barbell' ? toggle('An earlier set fell short', v.missed ?? false, () => set({ missed: !v.missed })) : s.tempo ? toggle('The 3-second lowering sped up on the last set', v.tempo ?? false, () => set({ tempo: !v.tempo })) : null,
      );
      break;
    case 'explosive':
      body.push(
        h('div', { class: 'pair' }, weight(), stepper({ label: 'Sets done', value: v.sets ?? null, step: 1, start: s.sets ?? 3, integer: true, onChange: (x) => (v.sets = x), invalid: err !== undefined && v.sets == null }).el),
        toggle('A set slowed down and got cut short', v.cut ?? false, () => set({ cut: !v.cut })),
      );
      break;
    case 'cmj': {
      const st = stepper({ label: 'Jump height, average of 3', unit: 'cm', value: v.value ?? null, step: 0.5, start: 40, onChange: (x) => (v.value = x), invalid: err !== undefined });
      body.push(st.el, calculator('height', (x) => { v.value = x; st.input.value = String(x); }));
      break;
    }
    case 'phase_test': {
      const r = stepper({ label: 'Best reactive strength index', value: v.rsi ?? null, step: 0.01, start: 1.5, onChange: (x) => (v.rsi = x), invalid: err !== undefined && v.rsi == null });
      const j = stepper({ label: 'Best trap-bar jump height', unit: 'cm', value: v.trapCm ?? null, step: 0.5, start: 35, onChange: (x) => (v.trapCm = x), invalid: err !== undefined && v.trapCm == null });
      body.push(r.el, calculator('rsi', (x) => { v.rsi = x; r.input.value = String(x); }), j.el, calculator('height', (x) => { v.trapCm = x; j.input.value = String(x); }));
      break;
    }
    case 'fixed':
      if (slot === 'depth_jump') {
        const st = stepper({ label: 'Reactive strength, optional', value: v.value ?? null, step: 0.05, start: 1.5, onChange: (x) => (v.value = x) });
        body.push(st.el, calculator('rsi', (x) => { v.value = x; st.input.value = String(x); }));
      }
      break;
  }
  const done = init?.kind === 'fixed' && init.done;
  // A done / not-done entry that already reads done has nothing to save.
  const save = s.type === 'fixed' && slot !== 'depth_jump' && done ? null : mainButton(ctx.edit ? (t.row.step ? 'Keep this change' : 'Add it') : 'Check the change', submit, { wide: true });
  if (s.type === 'fixed' && !done) body.unshift(sub('Did you do it?'));
  const test = s.type === 'cmj' || s.type === 'phase_test';
  return sheetShell(`${t.row.step ? 'Change' : 'Add'} ${name}`, ctx.closeSheet,
    sub(`Plan: ${slot === 'cmj' ? 'average of 3 jumps' : plannedText(t.row.item)}.${init ? ` You logged: ${didText(init, ctx.config)}.` : ''}`),
    ...body,
    errorLine(err),
    save,
    h('div', { class: 'rows' },
      t.row.single ? listRow({ title: 'Change the test single', sub: singleText(ctx, t.row.single), chev: true, onclick: () => ctx.openSheet({ kind: 'single', slot }) }) : null,
      test ? null : listRow({ title: 'Do something else', sub: 'You did another exercise in its place', chev: true, onclick: () => ctx.openSheet({ kind: 'swap', slot }) }),
      listRow({ title: 'Skip it', chev: true, onclick: () => ctx.openSheet({ kind: 'skip', slot }) }),
      t.remove ? listRow({ title: 'Remove what was logged', chev: true, onclick: t.remove }) : null));
}

const singleText = (ctx: Ctx, step: ReplayStep): string => {
  const d = ctx.edit?.drafts.find((x) => x.slot === `single|${(step.item.log as SingleLog).lift}`);
  if (d) return d.after === null ? 'Will be removed' : `Will read: ${didText(d.after, ctx.config)}`;
  return didText(step.item.log, ctx.config);
};

/** The test single, from Today, a record or Edit. Everything after it is worked out again. */
export function singleSheet(app: App, ctx: Ctx, step: ReplayStep): HTMLElement {
  const log = step.item.log as SingleLog;
  const fk = `single|${log.lift}`;
  if (ctx.edit?.drafts.some((d) => d.slot === fk)) {
    return sheetShell('Test single', ctx.closeSheet, h('p', { class: 'did' }, singleText(ctx, step)), quietButton('Undo this change', () => ctx.dropDraft(fk), true));
  }
  const v = app.forms.get(fk) ?? { single: log.load, rir: log.rir };
  app.forms.set(fk, v);
  const tm = step.explanation.steps.map((x) => x.numbers?.['tm_after']).find((x): x is number => typeof x === 'number');
  const send = (a: CorrectionAction, after: AnyLog | null): void => (ctx.edit ? ctx.setDraft({ slot: fk, actions: [a], after }) : ctx.previewCorrection(log.date, [a]));
  return sheetShell('Test single', ctx.closeSheet,
    sub(`${kg(log.load)} kg with ${log.rir} left.${tm !== undefined ? ` Estimated max ${kg1(estimatedMax(tm))} kg.` : ''} The day's sets are worked out from it, so changing it works them out again.`),
    stepper({ label: 'Single', unit: 'kg', value: v.single ?? null, step: 2.5, start: log.load, onChange: (x) => (v.single = x), invalid: app.errors.has(fk) && v.single == null }).el,
    q('How many reps were left?'),
    capsules('Reps left after the single', [0, 1, 2, 3].map((x) => ({ value: x, text: String(x) })), (x) => { v.rir = x; ctx.rerender(); }, v.rir ?? undefined),
    errorLine(app.errors.get(fk)),
    mainButton(ctx.edit ? 'Keep this change' : 'Check the change', () => {
      if (v.single == null || v.rir == null) {
        app.errors.set(fk, v.single == null ? 'Enter the weight of the single.' : 'Choose how many reps you had left.');
        return ctx.rerender();
      }
      if (v.single === log.load && v.rir === log.rir) {
        app.errors.set(fk, SAME);
        return ctx.rerender();
      }
      const entry: AnyLog = { kind: 'single', lift: log.lift, date: log.date, load: v.single, rir: v.rir };
      send({ op: 'replace', target: step.item.origin, entry }, entry);
    }, { wide: true }),
    quietButton('Remove the single', () => send({ op: 'remove', target: step.item.origin }, null), true));
}

/** Skipping from a correction: the entry it writes. */
export const skipEntry = (t: Target, reason?: SkipReason): AnyLog => ({ kind: 'skip', slot: t.spec.slot, date: t.spec.date, ...(reason ? { reason } : {}) });

// ---------------------------------------------------------------------
// a whole session: Edit, and Add a missed session
// ---------------------------------------------------------------------

function pendingRow(ctx: Ctx, r: RecordRow): HTMLElement {
  const slot = r.item.slot;
  const t = targetOf(ctx, slot)!;
  const single = r.single ? ctx.edit!.drafts.find((d) => d.slot === `single|${slot}`) : undefined;
  const plan = slot === 'cmj' ? 'average of 3 jumps' : plannedText(r.item);
  const text = t.draft ? (t.draft.after === null ? 'Will be removed' : `Will read: ${didText(t.draft.after, ctx.config)}`) : r.step ? didText(r.step.item.log, ctx.config) : `Not logged. Plan: ${plan}`;
  const words = [text, single && r.single ? `Test single: ${lower(singleText(ctx, r.single))}` : ''].filter(Boolean).join('. ');
  const state = t.draft ? (t.draft.after === null || t.draft.after.kind === 'skip' ? 'none' : 'done') : r.status === 'done' ? 'done' : 'none';
  const quick = !r.step && !t.draft && t.spec.type === 'fixed';
  return h('div', { class: 'lrow edit-row', 'data-row': slot },
    h('button', { type: 'button', class: 'open-row', 'aria-label': `${r.step ? 'Change' : 'Add'}: ${t.name}`, onclick: () => ctx.openSheet({ kind: 'correct', slot }) }, badge(slot, state, true), h('span', { class: 'txt' }, h('span', { class: 't' }, t.name), h('span', { class: t.draft || single ? 's pending' : 's' }, words))),
    quick ? h('button', { type: 'button', class: 'btn quiet', 'aria-label': `Done: ${t.name}`, onclick: () => t.put({ kind: 'fixed', slot, date: t.spec.date, done: true }) }, 'Done') : null);
}

export function editSheet(app: App, ctx: Ctx): HTMLElement {
  const e = ctx.edit!;
  const n = e.drafts.length;
  const left = e.rows.filter((r) => !r.step && !e.drafts.some((d) => d.slot === r.item.slot)).length;
  const adding = app.edit!.kind === 'add';
  return sheetShell(adding ? `Add ${lower(e.title)}` : `Edit ${lower(e.title)}`, ctx.closeSheet,
    sub(`${prettyDate(e.date)}. Nothing is saved until you check the changes.`, 'mode'),
    e.rows.length ? h('div', { class: 'rows' }, ...e.rows.map((r) => pendingRow(ctx, r))) : sub("There's no session in the programme for that date."),
    left ? quietButton(left === 1 ? 'Skip the one left' : `Skip the ${left} left`, ctx.skipLeftInEdit, true) : null,
    mainButton(n ? `Check changes (${n})` : 'No changes yet', adding ? ctx.reviewAdd : ctx.reviewEdit, { wide: true, disabled: n === 0 }),
    quietButton(adding ? 'Back' : 'Cancel', adding ? ctx.addBack : ctx.closeSheet, true));
}

/** Add, step 1: when, and which session. */
export function addSheet(app: App, ctx: Ctx): HTMLElement {
  const s = app.edit!;
  if (s.kind !== 'add') return editSheet(app, ctx);
  const add = ctx.add!;
  const input = h('input', { type: 'date', min: add.firstDate, max: app.today, class: 'date-native', 'aria-label': 'When did you train?' });
  input.value = s.date;
  input.addEventListener('change', () => ctx.addDate(input.value));
  input.addEventListener('click', () => {
    try {
      (input as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      /* the tap itself opens the picker on phones */
    }
  });
  const existing = add.existing;
  const days = existing.map((g) => lower(ctx.titleOf(ctx.recordOf(g)))).join(' and ');
  const clash = existing.length > 0 && !s.separate;
  return sheetShell('Add a missed session', ctx.closeSheet,
    sub("For a day you trained but didn't log it."),
    q('When did you train?'),
    h('label', { class: 'date-btn' }, h('span', { class: 'date-face' }, prettyDate(s.date, true)), h('span', { class: 'sub' }, 'Change'), input),
    sub(`Any day from ${prettyDate(add.firstDate)} up to today.`),
    errorLine(s.error),
    q('Which session?'),
    h('div', { class: 'rows', role: 'radiogroup', 'aria-label': 'Which session?' }, ...([1, 2] as const).map((d) => listRow({ title: add.dayTitles[d], sub: add.dayLines[d], lead: h('span', { class: 'tick-box round' }, s.day === d ? glyph('tick') : null), attrs: { role: 'radio', 'aria-checked': String(s.day === d), class: `lrow${s.day === d ? ' on' : ''}` }, onclick: () => ctx.addDay(d) }))),
    clash
      ? h('div', { class: 'short attention' }, h('p', {}, `${prettyDate(s.date)} already has ${days}. Add what you did to that one, or make it a separate session.`), mainButton('Add to that session', () => ctx.addToExisting(existing[existing.length - 1]!.id), { wide: true }), quietButton('Add a separate session', ctx.addSeparate, true))
      : mainButton('Next: enter what you did', ctx.addNext, { wide: true }),
    sub("This can change your weights and which day comes next. You'll see every change before anything is saved."));
}

export function previewSheet(ctx: Ctx, sheet: Extract<Sheet, { kind: 'preview' }>): HTMLElement {
  const title = sheet.removing ? 'Remove this session?' : 'Check the change';
  if (sheet.error) return sheetShell(title, ctx.closeSheet, errorLine(sheet.error), quietButton('Close', ctx.closeSheet, true));
  const note = h('input', { type: 'text', placeholder: sheet.removing ? 'Logged by mistake' : 'Miscounted reps', 'aria-label': 'Note, optional' });
  const list = (lines: string[]): HTMLElement => h('ul', { class: 'plain' }, ...lines.map((c) => h('li', {}, c)));
  return sheetShell(title, ctx.closeSheet,
    q(sheet.removing ? 'What goes' : "What you're changing"), list(sheet.changes),
    q('What that does'), sheet.effects.length ? list(sheet.effects) : sub('Nothing else changes.'),
    h('label', { class: 'f' }, 'Note, optional', note),
    sub(sheet.removing ? 'It stays in the export as a removed session.' : 'What you logged first stays in your log, marked as changed.'),
    mainButton(sheet.removing ? 'Remove it' : 'Save changes', () => ctx.saveCorrection(note.value.trim()), { wide: true }),
    quietButton(sheet.removing ? 'Keep it' : 'Cancel', ctx.closeSheet, true));
}

/** What one exercise's entry holds: what was done, the plan, what it changed, and the way to change it. */
export function itemSheet(app: App, ctx: Ctx, t: Target, extras: Child[]): HTMLElement {
  const { row: r, name } = t;
  const step = r.step;
  const line = step ? outcomeLine(step, ctx.config) : '';
  const changeable = ctx.history.ok;
  return sheetShell(name, ctx.closeSheet,
    h('p', { class: 'did' }, step ? didText(step.item.log, ctx.config) : 'Not logged'),
    sub(`Plan: ${r.item.slot === 'cmj' ? 'average of 3 jumps' : plannedText(r.item)}`),
    line && r.status !== 'not_logged' ? h('p', { class: 'outcome' }, line) : null,
    r.single ? h('p', { class: 'outcome' }, `${didText(r.single.item.log, ctx.config)}. ${outcomeLine(r.single, ctx.config)}`) : null,
    ...extras,
    r.single && changeable ? quietButton('Change the test single', () => ctx.openSheet({ kind: 'single', slot: r.item.slot }), true) : null,
    changeable ? quietButton(step ? 'Change' : 'Add it', () => ctx.openSheet({ kind: 'correct', slot: r.item.slot }), true) : null);
}
