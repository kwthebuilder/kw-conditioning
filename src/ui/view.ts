/**
 * The frame round every screen, and the screens that look back: a record, Edit,
 * Add a missed session, More, and the backup page. Today is today.ts, History
 * is history.ts. design_scheme_v1_0.md governs the look; these screens take its
 * colours now and its layout in phase 2.
 *
 * Builds DOM only. Every change goes back through ctx: live logging
 * through update(), corrections through amend() (engine A.23, A.28).
 */
import type { IsoDate, LiftId, Position } from '../config/types';
import { DOUBLES_PCT, mesocycleOn, roundLoad, slotOfLog } from '../engine';
import type { AnyLog, CorrectionAction, PlanItem, ReplayStep, SessionDay, SingleLog, SkipReason } from '../engine';
import { WHOLE_SESSION, type App, type Ctx, type Draft, type FormValues, type Screen, type Sheet, type Tab } from './app';
import { DEFAULT_OWNER, DEFAULT_REPO } from './backup';
import { chevron, glyph, notice, tabBar } from './components';
import { calculator, checkbox, choices, h, stepper, type Child } from './dom';
import { historyBody, liftScreen } from './history';
import { logState } from './live';
import {
  BLOCK_LABEL, blockWeekText, countsText, didText, displayName, estimatedMax, kg, kg1, lastSessionOfDay, loadRange, loadStep, NO_CHANGE,
  outcomeLine, plannedText, planLiftText, POSITION_LABEL, prettyDate, rangeText, RELEASE_1, SKIP_LABEL, weekLine, weekTypeOf,
  type RecordRow, type RecordView, type SessionGroup,
} from './model';
import { liveSheet } from './sheets';
import { PER_HAND, RIR_OPTIONS, specFromPlan, type Spec } from './spec';
import { todayScreen } from './today';

// ---------------------------------------------------------------------
// the form for one item: live logging, a change, or an edit-mode draft
// ---------------------------------------------------------------------

interface FormOpts {
  key: string;
  initial?: AnyLog;
  submitLabel: string;
  onSubmit: (logs: AnyLog[]) => void;
  onSkip?: (reason?: SkipReason) => void;
  /** §18 (v1.4): log the item as swapped to one of its swaps. */
  onSwap?: (log: AnyLog) => void;
  onRemove?: () => void;
  onCancel?: () => void;
}

function valuesFor(app: App, key: string, spec: Spec, initial?: AnyLog): FormValues {
  const existing = app.forms.get(key);
  if (existing) return existing;
  const v: FormValues = {};
  switch (spec.type) {
    case 'barbell':
      if (initial?.kind === 'barbell') Object.assign(v, { load: initial.last_set.load, reps: initial.last_set.reps, rir: initial.last_set.rir, missed: initial.missed });
      else Object.assign(v, { load: spec.load, reps: spec.amrap ? null : (spec.reps ?? null), rir: null, missed: false });
      break;
    case 'rdl':
    case 'slot':
      if (initial && (initial.kind === 'rdl' || initial.kind === 'slot')) Object.assign(v, { load: initial.load, reps: initial.last_set.reps, rir: initial.last_set.rir, tempo: initial.last_set.tempo_break ?? false });
      else Object.assign(v, { load: spec.load ?? spec.hint ?? null, reps: null, rir: null, tempo: false });
      break;
    case 'explosive':
      if (initial?.kind === 'explosive') Object.assign(v, { load: initial.load, sets: initial.sets_done, cut: initial.cut });
      else Object.assign(v, { load: spec.load, sets: spec.sets ?? 3, cut: false });
      break;
    case 'fixed':
      v.value = initial?.kind === 'fixed' ? (initial.value ?? null) : null;
      break;
    case 'cmj':
      v.value = initial?.kind === 'cmj' ? initial.value : null;
      break;
    case 'phase_test':
      v.rsi = initial?.kind === 'phase_test' ? (initial.rsi ?? null) : null;
      v.trapCm = initial?.kind === 'phase_test' ? (initial.trap_bar_cm ?? null) : null;
      break;
  }
  app.forms.set(key, v);
  return v;
}

function skipRow(app: App, ctx: Ctx, key: string, onSkip: (reason?: SkipReason) => void): HTMLElement | null {
  if (app.skipOpen !== key) return null;
  const reasons: (SkipReason | undefined)[] = ['time', 'tissue', 'equipment', 'fatigue', 'other', undefined];
  return h(
    'div',
    { class: 'skip-reasons' },
    h('p', { class: 'ask' }, h('strong', {}, 'Why?'), ` ${NO_CHANGE}`),
    h('div', { class: 'choices' }, ...reasons.map((r) => h('button', { type: 'button', onclick: () => { app.skipOpen = null; onSkip(r); } }, r ? SKIP_LABEL[r] : 'No reason'))),
    h('button', { type: 'button', class: 'subtle', onclick: () => { app.skipOpen = null; ctx.rerender(); } }, 'Cancel'),
  );
}

/** The swap choice that takes a typed name (ui §40). */
const SOMETHING_ELSE = 'Something else';

/**
 * §18 (v1.4), ui §40: Swap. One tap picks the exercise from the slot's swaps,
 * or Something else takes a typed name; weight, sets, reps and reps left are
 * optional. A swap changes no weight (engine A.32).
 */
function swapRow(app: App, ctx: Ctx, key: string, spec: Spec, onSwap: (log: AnyLog) => void): HTMLElement | null {
  const open = app.swapOpen;
  if (!open || open.key !== key) return null;
  const options = [...(ctx.config.slots[spec.slot]?.swaps ?? []), SOMETHING_ELSE];
  const fk = `swap|${key}`;
  const v = app.forms.get(fk) ?? {};
  app.forms.set(fk, v);
  const close = () => { app.swapOpen = null; app.forms.delete(fk); app.errors.delete(fk); ctx.rerender(); };
  const box = h('div', { class: 'swap-row' }, h('p', { class: 'ask' }, h('strong', {}, 'What did you do instead?'), ` ${NO_CHANGE}`));
  box.append(h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'What did you do instead?' }, ...options.map((o) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(open.to === o), class: open.to === o ? 'on' : '', onclick: () => { app.swapOpen = { key, to: o }; app.errors.delete(fk); ctx.rerender(); } }, o))));
  if (open.to) {
    if (open.to === SOMETHING_ELSE) {
      const name = h('input', { type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Sled push', 'aria-label': 'Name of the exercise' });
      name.value = v.other ?? '';
      name.addEventListener('input', () => (v.other = name.value));
      box.append(h('label', { class: 'f' }, 'Name of the exercise', name));
    }
    box.append(
      h('div', { class: 'fields' },
        h('div', { class: 'pair' },
          stepper({ label: 'Weight, optional', unit: 'kg', value: v.load ?? null, step: loadStep(spec.slot), start: spec.load ?? 0, onChange: (x) => (v.load = x) }).el,
          stepper({ label: 'Sets, optional', value: v.sets ?? null, step: 1, start: spec.sets ?? 3, integer: true, onChange: (x) => (v.sets = x) }).el,
        ),
        stepper({ label: 'Reps, last set, optional', value: v.reps ?? null, step: 1, start: spec.reps ?? spec.rep_range?.[0] ?? 1, integer: true, onChange: (x) => (v.reps = x) }).el,
        choices({ label: 'Reps left, last set, optional', options: RIR_OPTIONS, value: v.rir ?? null, onChange: (x) => (v.rir = x) }),
      ),
    );
    const err = app.errors.get(fk);
    if (err) box.append(h('p', { class: 'err', role: 'alert' }, err));
    box.append(
      h('div', { class: 'row actions' },
        h('button', { type: 'button', class: 'primary', onclick: () => {
          const to = open.to === SOMETHING_ELSE ? (v.other ?? '').trim() : open.to!;
          if (!to) {
            app.errors.set(fk, 'Type what you did.');
            return ctx.rerender();
          }
          if ((v.reps == null) !== (v.rir == null)) {
            app.errors.set(fk, 'Give both the reps and how many you had left, or neither.');
            return ctx.rerender();
          }
          app.errors.delete(fk);
          const log: AnyLog = { kind: 'swap', slot: spec.slot, date: spec.date, to };
          if (v.load != null) log.load = v.load;
          if (v.sets != null) log.sets_done = v.sets;
          if (v.reps != null && v.rir != null) log.last_set = { reps: v.reps, rir: v.rir };
          app.swapOpen = null;
          app.forms.delete(fk);
          onSwap(log);
        } }, 'Log swap'),
        h('button', { type: 'button', class: 'subtle', onclick: close }, 'Cancel'),
      ),
    );
  } else {
    box.append(h('button', { type: 'button', class: 'subtle', onclick: close }, 'Cancel'));
  }
  return box;
}

export function itemForm(app: App, ctx: Ctx, spec: Spec, opts: FormOpts): HTMLElement[] {
  const key = opts.key;
  const v = valuesFor(app, key, spec, opts.initial);
  const err = app.errors.get(key);
  const out: HTMLElement[] = [];
  const fields = h('div', { class: 'fields' });
  const fail = (msg: string) => {
    app.errors.set(key, msg);
    ctx.rerender();
  };
  const done = (logs: AnyLog[]) => {
    app.errors.delete(key);
    app.forms.delete(key);
    app.zeroAsk = null;
    opts.onSubmit(logs);
  };
  // §5.1: dumbbell loads stay on the rack.
  const range = loadRange(spec.slot, ctx.config);
  const outOfRange = (x: number | null | undefined): boolean => range !== undefined && x != null && (x < range[0] || x > range[1]);
  const loadLimits = range ? { min: range[0], max: range[1] } : {};

  let submit: () => void = () => undefined;

  switch (spec.type) {
    case 'barbell': {
      const lift = spec.slot as LiftId;
      const build = (): AnyLog | null => {
        if (v.load == null || v.reps == null || v.rir == null) return null;
        const init = opts.initial?.kind === 'barbell' ? opts.initial : undefined;
        const planned = init ? (init.override?.from ?? init.prescribed.load) : (spec.load ?? v.load);
        const sets = init?.prescribed.sets ?? spec.sets ?? 3;
        const log: AnyLog = {
          kind: 'barbell',
          lift,
          date: spec.date,
          mode: init?.mode ?? spec.mode ?? 'wave',
          prescribed: { load: v.load, reps: init?.prescribed.reps ?? spec.reps ?? v.reps, sets },
          last_set: { load: v.load, reps: v.reps, rir: v.rir },
          missed: v.missed ?? false,
        };
        const pos = init?.position ?? spec.position;
        if (pos !== undefined) log.position = pos;
        if (init?.single) log.single = init.single;
        if (v.load !== planned) log.override = { from: planned };
        return log;
      };
      fields.append(
        h('div', { class: 'pair' }, stepper({ label: 'Weight', unit: 'kg', value: v.load ?? null, step: 2.5, start: spec.load ?? 0, onChange: (x) => (v.load = x), invalid: err !== undefined && v.load == null }).el,
        stepper({ label: 'Reps, last set', value: v.reps ?? null, step: 1, start: spec.reps ?? 1, integer: true, onChange: (x) => (v.reps = x), invalid: err !== undefined && v.reps == null }).el),
        choices({ label: 'Reps left in the tank', options: RIR_OPTIONS, value: v.rir ?? null, onChange: (x) => (v.rir = x), invalid: err !== undefined && v.rir == null }),
      );
      fields.append(checkbox(spec.mode === 'band_87_90' || spec.mode === 'heavy_doubles' ? 'An earlier double fell short' : 'An earlier set fell short', v.missed ?? false, (x) => (v.missed = x)));
      submit = () => {
        if (v.load == null) return fail('Enter the weight.');
        if (v.reps == null) return fail('Enter the reps.');
        if (v.rir == null) return fail('Choose reps left.');
        if (v.reps === 0 && app.zeroAsk !== key) {
          app.zeroAsk = key;
          return ctx.rerender();
        }
        const log = build();
        if (log) done([log]);
      };
      break;
    }
    case 'rdl':
    case 'slot': {
      fields.append(
        h('div', { class: 'pair' }, stepper({ label: 'Weight', unit: PER_HAND.has(spec.slot) ? 'kg per hand' : 'kg', value: v.load ?? null, step: loadStep(spec.slot), start: spec.load ?? spec.hint ?? range?.[0] ?? 0, ...loadLimits, onChange: (x) => (v.load = x), invalid: err !== undefined && (v.load == null || outOfRange(v.load)) }).el,
        stepper({ label: 'Reps, last set', value: v.reps ?? null, step: 1, start: spec.reps ?? spec.rep_range?.[0] ?? 1, integer: true, onChange: (x) => (v.reps = x), invalid: err !== undefined && v.reps == null }).el),
        choices({ label: 'Reps left in the tank', options: RIR_OPTIONS, value: v.rir ?? null, onChange: (x) => (v.rir = x), invalid: err !== undefined && v.rir == null }),
      );
      if (spec.tempo) fields.append(checkbox('The 3-second lowering sped up on the last set', v.tempo ?? false, (x) => (v.tempo = x)));
      submit = () => {
        if (v.load == null) return fail('Enter the weight.');
        if (range && outOfRange(v.load)) return fail(rangeText(range));
        if (v.reps == null) return fail('Enter the reps.');
        if (v.rir == null) return fail('Choose reps left.');
        if (v.reps === 0 && app.zeroAsk !== key) {
          app.zeroAsk = key;
          return ctx.rerender();
        }
        const init = opts.initial && (opts.initial.kind === 'rdl' || opts.initial.kind === 'slot') ? opts.initial : undefined;
        const planned = init ? (init.override?.from ?? init.load) : spec.load;
        const last = { reps: v.reps, rir: v.rir, ...(v.tempo ? { tempo_break: true } : {}) };
        const sets = init?.sets_done ?? spec.sets ?? 3;
        const override = planned !== null && v.load !== planned ? { override: { from: planned } } : {};
        const initTarget = init?.kind === 'slot' ? init.target_reps : undefined;
        const target = init ? initTarget : spec.targetReps;
        const log: AnyLog =
          spec.type === 'rdl'
            ? { kind: 'rdl', slot: 'rdl', date: spec.date, load: v.load, sets_done: sets, last_set: last, ...override }
            : { kind: 'slot', slot: spec.slot, date: spec.date, load: v.load, sets_done: sets, last_set: last, ...override, ...(target !== undefined ? { target_reps: target } : {}) };
        done([log]);
      };
      break;
    }
    case 'explosive': {
      fields.append(
        h('div', { class: 'pair' }, stepper({ label: 'Weight', unit: spec.slot === 'db_pp_explosive' ? 'kg per hand' : 'kg', value: v.load ?? null, step: loadStep(spec.slot), start: spec.load ?? range?.[0] ?? 0, ...loadLimits, onChange: (x) => (v.load = x), invalid: err !== undefined && (v.load == null || outOfRange(v.load)) }).el,
        stepper({ label: 'Sets done', value: v.sets ?? null, step: 1, start: spec.sets ?? 3, integer: true, onChange: (x) => (v.sets = x), invalid: err !== undefined && v.sets == null }).el),
        checkbox('A rep slowed and I cut a set short', v.cut ?? false, (x) => (v.cut = x)),
      );
      submit = () => {
        if (v.load == null) return fail('Enter the weight.');
        if (range && outOfRange(v.load)) return fail(rangeText(range));
        if (v.sets == null) return fail('Enter the sets done.');
        done([{ kind: 'explosive', slot: spec.slot, date: spec.date, load: v.load, sets_done: v.sets, cut: v.cut ?? false }]);
      };
      break;
    }
    case 'cmj': {
      const s = stepper({ label: 'Jump height, average of 3', unit: 'cm', value: v.value ?? null, step: 0.5, start: 40, onChange: (x) => (v.value = x), invalid: err !== undefined && v.value == null });
      fields.append(s.el, calculator('height', (x) => { v.value = x; s.input.value = String(x); }));
      submit = () => {
        if (v.value == null) return fail('Enter the jump height.');
        done([{ kind: 'cmj', date: spec.date, value: v.value }]);
      };
      break;
    }
    case 'phase_test': {
      const r = stepper({ label: 'Best reactive strength index', value: v.rsi ?? null, step: 0.01, start: 1.5, onChange: (x) => (v.rsi = x) });
      const t = stepper({ label: 'Best trap-bar jump height', unit: 'cm', value: v.trapCm ?? null, step: 0.5, start: 35, onChange: (x) => (v.trapCm = x) });
      // ui §31 (v1.7): each number can come from the frame calculator, as on the drop jump and trap-bar jump cards.
      fields.append(
        r.el, calculator('rsi', (x) => { v.rsi = x; r.input.value = String(x); }),
        t.el, calculator('height', (x) => { v.trapCm = x; t.input.value = String(x); }),
      );
      submit = () => {
        if (v.rsi == null && v.trapCm == null) return fail('Enter at least one number, or skip it.');
        const log: AnyLog = { kind: 'phase_test', date: spec.date };
        if (v.rsi != null) log.rsi = Math.round(v.rsi * 100) / 100;
        if (v.trapCm != null) log.trap_bar_cm = v.trapCm;
        done([log]);
      };
      break;
    }
    case 'fixed': {
      if (spec.slot === 'depth_jump') {
        const s = stepper({ label: 'Reactive strength, optional', value: v.value ?? null, step: 0.05, start: 1.5, onChange: (x) => (v.value = x) });
        fields.append(s.el, calculator('rsi', (x) => { v.value = x; s.input.value = String(x); }));
        submit = () => done([{ kind: 'fixed', slot: spec.slot, date: spec.date, done: true, ...(v.value != null ? { value: v.value } : {}) }]);
      } else {
        submit = () => done([{ kind: 'fixed', slot: spec.slot, date: spec.date, done: true }]);
      }
      break;
    }
  }

  out.push(fields);
  if (err) out.push(h('p', { class: 'err', role: 'alert' }, err));
  if (app.zeroAsk === key) {
    out.push(
      h(
        'div',
        { class: 'callout warn' },
        h('div', {}, h('strong', {}, '0 reps counts as a failed set and brings the weight down.'), " Didn't do it? Skip it instead."),
        h(
          'div',
          { class: 'row' },
          opts.onSkip ? h('button', { type: 'button', onclick: () => { app.zeroAsk = null; app.skipOpen = key; ctx.rerender(); } }, 'Skip instead') : null,
          h('button', { type: 'button', class: 'danger', onclick: () => submit() }, 'Log 0 reps'),
        ),
      ),
    );
  }
  // ui §40: one big button for what happens most; the rest are quiet, under it.
  out.push(h('button', { type: 'button', class: 'primary go', onclick: () => submit() }, opts.submitLabel));
  const others = h('div', { class: 'row others' });
  if (opts.onSkip) others.append(h('button', { type: 'button', class: 'quiet', 'aria-expanded': String(app.skipOpen === key), onclick: () => { app.skipOpen = app.skipOpen === key ? null : key; app.swapOpen = null; ctx.rerender(); } }, 'Skip'));
  if (opts.onSwap && spec.type !== 'phase_test') others.append(h('button', { type: 'button', class: 'quiet', 'aria-expanded': String(app.swapOpen?.key === key), onclick: () => { app.swapOpen = app.swapOpen?.key === key ? null : { key }; app.skipOpen = null; ctx.rerender(); } }, 'Swap'));
  if (opts.onRemove) others.append(h('button', { type: 'button', class: 'quiet danger-text', onclick: opts.onRemove }, 'Remove'));
  if (opts.onCancel) others.append(h('button', { type: 'button', class: 'quiet', onclick: () => { app.forms.delete(key); app.errors.delete(key); opts.onCancel!(); } }, 'Cancel'));
  if (others.childElementCount) out.push(others);
  if (opts.onSkip) {
    const sr = skipRow(app, ctx, key, opts.onSkip);
    if (sr) out.push(sr);
  }
  if (opts.onSwap) {
    const sw = swapRow(app, ctx, key, spec, opts.onSwap);
    if (sw) out.push(sw);
  }
  return out;
}

// ---------------------------------------------------------------------
// pieces
// ---------------------------------------------------------------------

/** An exercise's heading. With `onClose` the name is also the way to fold it. */
function itemHead(name: string, right?: Child, onClose?: () => void): HTMLElement {
  return h('div', { class: 'title' }, h('h2', {}, onClose ? h('button', { type: 'button', class: 'opener', 'aria-expanded': 'true', onclick: onClose }, name) : name), right ? h('span', { class: 'meta' }, right) : null);
}


export function mathsToggle(app: App, ctx: Ctx, key: string, step: ReplayStep): HTMLElement[] {
  const open = app.open.has(key);
  const lines = step.explanation.steps.map((s) => s.text).filter(Boolean);
  if (!lines.length) return [];
  const out: HTMLElement[] = [h('button', { type: 'button', class: 'quiet', onclick: () => { if (open) app.open.delete(key); else app.open.add(key); ctx.rerender(); } }, open ? 'Hide the maths' : 'Show the maths')];
  if (open) out.push(h('ul', { class: 'steps' }, ...lines.map((t) => h('li', {}, t))));
  return out;
}

export function correctedTags(step: ReplayStep): HTMLElement[] {
  const tags: HTMLElement[] = [];
  const c = step.item.corrections;
  if (c.length) tags.push(h('span', { class: 'tag' }, `Changed ${prettyDate(c[c.length - 1]!.date)}`));
  if (step.item.inserted) tags.push(h('span', { class: 'tag' }, `Added ${prettyDate(step.item.inserted.date)}`));
  return tags;
}

export function loadTag(log: AnyLog): HTMLElement | null {
  const ov = log.kind === 'barbell' || log.kind === 'rdl' || log.kind === 'slot' ? log.override : undefined;
  if (!ov) return null;
  const did = log.kind === 'barbell' ? log.last_set.load : (log as { load: number }).load;
  const d = did - ov.from;
  if (Math.abs(d) < 1e-9) return null;
  return h('span', { class: 'tag warn' }, `${kg(Math.abs(d))} kg ${d > 0 ? 'heavier' : 'lighter'} than planned`);
}

/** What happened to an exercise, as a shape at the start of its line. The words beside it say the same. */
function mark(state: ReturnType<typeof logState>): HTMLElement {
  return h('span', { class: `mark ${state} k-${state === 'skipped' ? 'none' : 'done'}`, 'aria-hidden': 'true' }, glyph(state === 'skipped' ? 'dash' : 'tick'));
}







/** Actions to replace an existing item with new logs (the first replaces, the rest are added). */
export function replaceActions(step: ReplayStep, logs: AnyLog[]): CorrectionAction[] {
  const [first, ...rest] = logs;
  const out: CorrectionAction[] = [{ op: 'replace', target: step.item.origin, entry: first! }];
  for (const l of rest) out.push({ op: 'insert', entry: l });
  return out;
}

// ---------------------------------------------------------------------
// a test single, in Edit
// ---------------------------------------------------------------------

/** v1.8 §32 (engine A.44): reps left on a test single; 4 or more is not a test. */
const SINGLE_RIR_OPTIONS = [0, 1, 2, 3].map((v) => ({ value: v, text: String(v) }));

/** v1.8 §32: the load and reps-left fields of a test single, shared by logging and changing it. */
function singleFields(v: FormValues, start: number, err: boolean): HTMLElement {
  return h(
    'div',
    { class: 'fields' },
    stepper({ label: 'Single', unit: 'kg', value: v.single ?? null, step: 2.5, start, onChange: (x) => (v.single = x) }).el,
    choices({ label: 'Reps left after the single', options: SINGLE_RIR_OPTIONS, value: v.rir ?? null, onChange: (x) => (v.rir = x), invalid: err && v.rir == null }),
  );
}


/**
 * v1.8 §32: a logged test single, with a Change control. Changing it goes
 * through a correction (engine A.28), so everything after it is rebuilt.
 * `step` is the single's own entry; `onDone` reopens the view after a cancel.
 */
function singleRecord(app: App, ctx: Ctx, step: ReplayStep, date: IsoDate, key: string, opts: { onDraft?: (actions: CorrectionAction[]) => void } = {}): HTMLElement {
  const log = step.item.log as SingleLog;
  const name = displayName(log.lift, ctx.config);
  const openKey = `single-change|${key}`;
  const tm = step.explanation.steps.map((x) => x.numbers?.['tm_after']).find((x): x is number => typeof x === 'number');
  const est = tm !== undefined ? ` Estimated max ${kg1(estimatedMax(tm))} kg.` : '';
  const when = date === app.today ? "Today's sets are worked out from it." : "That day's sets were worked out from it.";
  if (!app.open.has(openKey)) {
    return h(
      'div',
      { class: 'callout info single-record' },
      h('div', {}, h('strong', {}, 'Test single: '), `${kg(log.load)} kg with ${log.rir} left.${est} ${when}`),
      h('div', { class: 'row tight' }, h('button', { type: 'button', class: 'quiet', onclick: () => {
        app.forms.set(openKey, { single: log.load, rir: log.rir });
        app.open.add(openKey);
        ctx.rerender();
      } }, 'Change single')),
    );
  }
  const v = app.forms.get(openKey) ?? { single: log.load, rir: log.rir };
  app.forms.set(openKey, v);
  const err = app.errors.get(openKey);
  const close = (): void => {
    app.open.delete(openKey);
    app.forms.delete(openKey);
    app.errors.delete(openKey);
  };
  const send = (actions: CorrectionAction[]): void => {
    close();
    if (opts.onDraft) opts.onDraft(actions);
    else ctx.previewCorrection(date, actions);
  };
  return h(
    'div',
    { class: 'callout warn single-record' },
    h('div', {}, h('strong', {}, `Change the ${name.toLowerCase()} test single`), '. Everything after it is worked out again.'),
    singleFields(v, log.load, err !== undefined),
    h(
      'div',
      { class: 'row actions' },
      h('button', { type: 'button', class: 'primary', onclick: () => {
        if (v.single == null || v.rir == null) {
          app.errors.set(openKey, v.single == null ? 'Enter the weight of the single.' : 'Choose how many reps you had left.');
          return ctx.rerender();
        }
        send([{ op: 'replace', target: step.item.origin, entry: { kind: 'single', lift: log.lift, date: log.date, load: v.single, rir: v.rir } }]);
      } }, 'Check the change'),
      h('button', { type: 'button', onclick: () => send([{ op: 'remove', target: step.item.origin }]) }, 'Remove single'),
      h('button', { type: 'button', class: 'quiet', onclick: () => {
        close();
        ctx.rerender();
      } }, 'Cancel'),
    ),
    err ? h('p', { class: 'err' }, err) : null,
  );
}

/** v1.8 §32: the test single in Edit: a pending draft with Undo, or the record with a Change control. */
function singleEdit(app: App, ctx: Ctx, date: IsoDate, single: ReplayStep, drafts: Draft[]): HTMLElement {
  const lift = (single.item.log as SingleLog).lift;
  const slot = `single|${lift}`;
  const draft = drafts.find((d) => d.slot === slot);
  if (draft) {
    return h(
      'div',
      { class: 'callout info single-record' },
      h('p', { class: 'pending-text' }, draft.after === null ? 'The test single will be removed.' : `The test single will read: ${didText(draft.after, ctx.config)}`),
      h('div', { class: 'row tight' }, h('button', { type: 'button', class: 'quiet', onclick: () => ctx.dropDraft(slot) }, 'Undo this change')),
    );
  }
  return singleRecord(app, ctx, single, date, `edit|${date}|${lift}`, {
    onDraft: (actions) => {
      const a = actions[0]!;
      ctx.setDraft({ slot, actions, after: a.op === 'remove' ? null : (a as { entry: AnyLog }).entry });
    },
  });
}


























/** The title of History and More, with the week under it. */
function pageTop(app: App, ctx: Ctx, title: string): Child[] {
  return [
    h('p', { class: 'eyebrow dateline' }, weekLine(ctx.config, app.today)),
    h('h1', { class: 'page-title' }, title),
    app.banner ? h('div', { class: 'banner', role: 'alert' }, app.banner) : null,
  ];
}

// ---------------------------------------------------------------------
// More: the maxes, the blocks and the log (what Plan held before v1.13)
// ---------------------------------------------------------------------

function moreScreen(app: App, ctx: Ctx, appVersion: string): Child[] {
  const cfg = ctx.config;
  const current = mesocycleOn(cfg, app.today);
  // ui §23 (v1.5): each lift's next session in its block's own terms, not the Block 1 wave position.
  const row = (lift: LiftId): HTMLElement =>
    h(
      'button',
      { type: 'button', class: 'lift-row', onclick: () => ctx.openTm(lift) },
      h('span', { class: 'txt' }, h('span', { class: 'nm' }, `${displayName(lift, cfg)} estimated max`), h('span', { class: 'trend' }, `Next time: ${planLiftText(app.state, lift, cfg, app.today)}`)),
      h('span', { class: 'now' }, `${kg1(estimatedMax(app.state.lifts[lift].tm))} kg`),
      chevron(),
    );
  return [
    ...pageTop(app, ctx, 'More'),
    h('section', { class: 'card plan-now' }, row('front_squat'), row('deadlift')),
    h(
      'section',
      { class: 'card plan' },
      h('p', { class: 'kicker' }, 'The blocks'),
      h(
        'ul',
        { class: 'blocks' },
        ...cfg.mesocycles.map((m) => {
          const [name, what] = BLOCK_LABEL[m.id].split(': ');
          const now = current?.id === m.id;
          return h('li', { class: now ? 'now' : m.end < app.today ? 'past' : '' }, h('span', { class: 'nm' }, name!, now ? h('span', { class: 'now-tag' }, `Now, ${blockWeekText(cfg, app.today).split(' · ')[1]}`) : null), what ? h('span', { class: 'what' }, what.charAt(0).toUpperCase() + what.slice(1)) : null, h('span', { class: 'd' }, `${prettyDate(m.start)} to ${prettyDate(m.end)}`));
        }),
      ),
    ),
    h('section', { class: 'card' }, h('p', { class: 'kicker' }, 'Your log'), h('p', { class: 'sub backup-status' }, app.backup.status), h('button', { type: 'button', onclick: ctx.openExport }, 'Backup and export')),
    h('p', { class: 'foot' }, `Acro Base S&C · v${appVersion}`),
  ];
}

// ---------------------------------------------------------------------
// a record (§4.2) and Edit (§4.3)
// ---------------------------------------------------------------------

function statusChip(row: RecordRow, draft?: Draft): HTMLElement {
  if (draft) return h('span', { class: 'status pending' }, draft.after === null ? 'Will be removed' : 'Change pending');
  if (row.status === 'done') return h('span', { class: 'status ok' }, row.swapped ? 'Swapped' : 'Done');
  if (row.status === 'skipped') return h('span', { class: 'status skip' }, 'Skipped');
  return h('span', { class: 'status none' }, 'Not logged');
}

function rowTags(row: RecordRow): (HTMLElement | null)[] {
  if (!row.step) return [];
  return [
    loadTag(row.step.item.log),
    ...correctedTags(row.step),
    row.twice ? h('span', { class: 'tag' }, 'Logged twice') : null,
    row.viaLadder ? h('span', { class: 'tag' }, 'Logged as the drop jump ladder') : null,
  ];
}

/** A done or skipped item in a record: what was done, the plan where it says something different, and what it changed. */
function recordItem(app: App, ctx: Ctx, view: RecordView, row: RecordRow): HTMLElement {
  const name = displayName(row.item.slot, ctx.config);
  const key = `rec|${view.date}|${row.item.slot}`;
  const log = row.step!.item.log;
  const line = outcomeLine(row.step!, ctx.config);
  const maths = mathsToggle(app, ctx, `maths|${key}`, row.step!);
  return h(
    'div',
    { class: `item rec st-${row.status} ${logState(log)}` },
    mark(logState(log)),
    h(
      'div',
      { class: 'txt' },
      h('h2', {}, name),
      h('p', { class: 'did' }, didText(log, ctx.config)),
      h('p', { class: 'dt' }, `Plan: ${row.item.slot === 'cmj' ? 'average of 3 jumps' : plannedText(row.item)}`),
      row.single ? h('p', { class: 'outcome' }, `${didText(row.single.item.log, ctx.config)}. ${outcomeLine(row.single, ctx.config)}`) : null,
      line && row.status === 'done' ? h('p', { class: 'outcome' }, line) : null,
      h('div', { class: 'tags' }, ...rowTags(row)),
      ...(log.kind === 'fixed' || log.kind === 'skip' ? [] : maths),
    ),
  );
}

/** An item in Edit or in Add a missed session, with its controls. */
function editRow(app: App, ctx: Ctx, date: IsoDate, row: RecordRow, drafts: Draft[], locked: boolean): HTMLElement {
  const name = displayName(row.item.slot, ctx.config);
  const draft = drafts.find((d) => d.slot === row.item.slot);
  const box = h('div', { class: `item rec st-${row.status}` }, itemHead(name, statusChip(row, draft)));
  const planned = h('div', {}, h('span', { class: 'lab' }, 'Plan'), h('span', {}, row.item.slot === 'cmj' ? 'Average of 3 jumps' : plannedText(row.item)));
  if (row.step) {
    const did = h('div', {}, h('span', { class: 'lab' }, 'You did'), h('span', {}, didText(row.step.item.log, ctx.config)));
    box.append(h('div', { class: 'pvd' }, planned, did), h('div', { class: 'tags' }, ...rowTags(row)));
  } else {
    box.append(h('div', { class: 'pvd' }, planned));
  }
  // v1.8 §32: the day's test single can be changed or removed here too, as its own draft.
  if (row.single && !locked) box.append(singleEdit(app, ctx, date, row.single, drafts));
  else if (row.single) box.append(h('p', { class: 'outcome' }, didText(row.single.item.log, ctx.config)));
  if (locked) return box;
  if (draft) {
    box.append(h('p', { class: 'pending-text' }, draft.after === null ? 'This will be removed.' : `Will read: ${didText(draft.after, ctx.config)}`));
    box.append(h('div', { class: 'row tight' }, h('button', { type: 'button', class: 'quiet', onclick: () => ctx.dropDraft(row.item.slot) }, 'Undo this change')));
    return box;
  }
  const formKey = `edit|${date}|${row.item.slot}`;
  const spec = specFromPlan(row.item, date, ctx.config);
  const step = row.step;
  const skipTo = (reason?: SkipReason) => {
    app.open.delete(formKey);
    const entry: AnyLog = { kind: 'skip', slot: row.item.slot, date, ...(reason ? { reason } : {}) };
    ctx.setDraft({ slot: row.item.slot, actions: step ? [{ op: 'replace', target: step.item.origin, entry }] : [{ op: 'insert', entry }], after: entry });
  };
  if (app.open.has(formKey)) {
    box.classList.add('editing');
    box.append(
      ...itemForm(app, ctx, spec, {
        key: formKey,
        ...(step ? { initial: step.item.log } : {}),
        submitLabel: 'Apply',
        onSubmit: (logs) => {
          app.open.delete(formKey);
          ctx.setDraft({ slot: row.item.slot, actions: step ? replaceActions(step, logs) : logs.map((l) => ({ op: 'insert' as const, entry: l })), after: logs[0]! });
        },
        onSkip: skipTo,
        onSwap: (log) => {
          app.open.delete(formKey);
          ctx.setDraft({ slot: row.item.slot, actions: step ? [{ op: 'replace', target: step.item.origin, entry: log }] : [{ op: 'insert', entry: log }], after: log });
        },
        onCancel: () => {
          app.open.delete(formKey);
          ctx.rerender();
        },
      }),
    );
    return box;
  }
  const buttons = h('div', { class: 'row tight' });
  if (step) {
    buttons.append(
      h('button', { type: 'button', onclick: () => { app.open.add(formKey); ctx.rerender(); } }, 'Change'),
      h('button', { type: 'button', class: 'subtle danger-text', onclick: () => ctx.setDraft({ slot: row.item.slot, actions: [{ op: 'remove', target: step.item.origin }], after: null }) }, 'Remove'),
    );
  } else {
    const skipKey = `editskip|${date}|${row.item.slot}`;
    buttons.append(
      spec.type === 'fixed'
        ? h('button', { type: 'button', 'aria-label': `Done: ${name}`, onclick: () => { const entry: AnyLog = { kind: 'fixed', slot: row.item.slot, date, done: true }; ctx.setDraft({ slot: row.item.slot, actions: [{ op: 'insert', entry }], after: entry }); } }, 'Done')
        : h('button', { type: 'button', onclick: () => { app.open.add(formKey); ctx.rerender(); } }, 'Add'),
      h('button', { type: 'button', onclick: () => { app.skipOpen = app.skipOpen === skipKey ? null : skipKey; ctx.rerender(); } }, 'Skip'),
    );
    box.append(buttons);
    const sr = skipRow(app, ctx, skipKey, skipTo);
    if (sr) box.append(sr);
    return box;
  }
  box.append(buttons);
  return box;
}

function recordHeader(ctx: Ctx, group: SessionGroup, view: RecordView, open: boolean, from: Tab | null): Child[] {
  const what = [view.day !== undefined ? `Day ${view.day}` : 'Session', weekTypeOf(view.plan) ?? '', view.plan ? countsText(view.counts) : '', view.minutes !== undefined ? `${view.minutes} min` : ''].filter(Boolean).join(' · ');
  return [
    from ? h('button', { type: 'button', class: 'back', onclick: ctx.back }, from === 'today' ? '‹ Today' : '‹ History') : null,
    h('h1', { class: 'rec-title' }, prettyDate(group.date, true)),
    h('p', { class: 'status-line' }, what),
    h('p', { class: 'muted rec-week' }, weekLine(ctx.config, group.date)),
    open ? h('div', { class: 'tags' }, h('span', { class: 'tag warn' }, 'Not finished')) : null,
  ];
}

function alsoLogged(ctx: Ctx, view: RecordView): HTMLElement | null {
  if (!view.extras.length) return null;
  return h(
    'section',
    { class: 'card' },
    h('div', { class: 'head' }, h('span', { class: 'kicker' }, 'Also logged')),
    ...view.extras.map((s) => {
      const line = outcomeLine(s, ctx.config);
      const slot = slotOfLog(s.item.log);
      const title = s.item.log.kind === 'tm_override' && slot ? `${displayName(slot, ctx.config)} estimated max` : slot ? displayName(slot, ctx.config) : s.item.log.kind === 'tissue_check' ? 'Tendon check' : didText(s.item.log, ctx.config);
      return h('div', { class: 'item compact' }, itemHead(title), h('p', { class: line ? 'outcome' : 'did' }, line || didText(s.item.log, ctx.config)), h('div', { class: 'tags' }, ...correctedTags(s)));
    }),
  );
}

function recordScreen(app: App, ctx: Ctx): Child[] {
  const r = ctx.record!;
  const { group, view } = r;
  const body: Child[] = [...recordHeader(ctx, group, view, r.open, r.from)];
  if (!ctx.history.ok) body.push(h('div', { class: 'mode warn' }, "The app can't rebuild your history, so you can't change past sessions, and this shows the notes saved at the time. Ask your coach."));
  if (app.banner) body.push(h('div', { class: 'banner', role: 'alert' }, app.banner));
  const recorded = view.rows.filter((x) => x.status !== 'not_logged');
  const groups = [...new Set(recorded.map((x) => x.item.block))].sort((a, b) => a - b);
  if (recorded.length) body.push(h('div', { class: 'run-sheet' }, ...groups.map((n) => h('section', { class: 'group' }, ...recorded.filter((x) => x.item.block === n).map((row) => recordItem(app, ctx, view, row))))));
  const missing = view.rows.filter((x) => x.status === 'not_logged');
  if (missing.length) {
    body.push(
      h(
        'section',
        { class: 'card not-recorded' },
        h('h2', {}, `Not logged (${missing.length})`),
        group.date < RELEASE_1 ? h('p', { class: 'sub' }, `This was before the app could record a skip. Use Edit to add or skip them. Skipping is safe: your weights don't change.`) : null,
        ...missing.map((row) => h('div', { class: 'line' }, h('span', { class: 'nm' }, displayName(row.item.slot, ctx.config)), h('span', { class: 'dt' }, row.item.slot === 'cmj' ? 'Average of 3 jumps' : plannedText(row.item)))),
      ),
    );
  }
  const also = alsoLogged(ctx, view);
  if (also) body.push(also);
  if (view.plan) body.push(h('p', { class: 'sub plan-source' }, view.source === 'snapshot' ? 'The plan is the one you saw on the day.' : 'The plan was worked out again from your log.'));
  if (ctx.history.ok) body.push(h('button', { type: 'button', class: 'wide', onclick: ctx.startEdit }, 'Edit session'));
  // ui §39: the same day one time earlier, to compare without going back to the list.
  const before = view.day !== undefined ? lastSessionOfDay(ctx.sessions, view.day, group.date) : undefined;
  if (before) body.push(h('button', { type: 'button', class: 'wide quiet', onclick: () => ctx.openRecord(before.id) }, `The Day ${view.day} before this: ${prettyDate(before.date)}`));
  return body;
}

function editScreen(app: App, ctx: Ctx, drafts: Draft[]): { body: Child[]; bar: HTMLElement | null } {
  const r = ctx.record!;
  const { group, view } = r;
  const removing = drafts.some((d) => d.slot === WHOLE_SESSION);
  const body: Child[] = [...recordHeader(ctx, group, view, r.open, null)];
  body.push(h('div', { class: 'mode edit' }, `Editing ${prettyDate(group.date)}. Nothing is saved until you check the changes.`));
  if (app.banner) body.push(h('div', { class: 'banner', role: 'alert' }, app.banner));
  if (removing) body.push(h('div', { class: 'callout warn' }, h('strong', {}, 'This session will be removed'), ' when you save. Everything logged in it comes out, and your numbers are worked out again without it.', h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => ctx.dropDraft(WHOLE_SESSION) }, 'Undo this change'))));
  const byBlock = new Map<number, RecordRow[]>();
  for (const row of view.rows) byBlock.set(row.item.block, [...(byBlock.get(row.item.block) ?? []), row]);
  for (const [, rows] of [...byBlock.entries()].sort((a, b) => a[0] - b[0])) body.push(h('section', { class: 'card' }, ...rows.map((row) => editRow(app, ctx, group.date, row, drafts, removing))));
  const also = alsoLogged(ctx, view);
  if (also) body.push(also);
  if (!removing) body.push(skipLeftButton(ctx, view.rows.filter((x) => x.status === 'not_logged' && !drafts.some((d) => d.slot === x.item.slot)).length));
  if (!removing) body.push(h('button', { type: 'button', class: 'quiet danger-text wide', onclick: ctx.removeSession }, 'Remove this session'));
  const n = drafts.length;
  const bar = h('div', { class: 'end two' }, h('button', { type: 'button', class: 'primary', onclick: ctx.reviewEdit }, n ? `Check changes (${n})` : 'Check changes'), h('button', { type: 'button', onclick: ctx.cancelEdit }, 'Cancel'));
  return { body, bar };
}

// ---------------------------------------------------------------------
// Add a missed session (§11A)
// ---------------------------------------------------------------------

/** ui §40: one tap for everything still blank when catching up later. */
function skipLeftButton(ctx: Ctx, n: number): HTMLElement | null {
  return n > 0 ? h('button', { type: 'button', class: 'wide', onclick: ctx.skipLeftInEdit }, n === 1 ? 'Skip the one left' : `Skip the ${n} left`) : null;
}

/** §5.8: a button showing the date written out; the phone's own picker opens on tap. */
function dateButton(value: IsoDate, min: IsoDate, max: IsoDate, onPick: (date: string) => void): HTMLElement {
  const input = h('input', { type: 'date', min, max, class: 'date-native', 'aria-label': 'When did you train?' });
  input.value = value;
  input.addEventListener('change', () => onPick(input.value));
  input.addEventListener('click', () => {
    try {
      (input as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      /* the tap itself opens the picker on phones */
    }
  });
  return h('label', { class: 'date-btn' }, h('span', { class: 'date-face' }, prettyDate(value, true)), h('span', { class: 'muted' }, 'Change'), input);
}

function addScreen(app: App, ctx: Ctx, screen: Extract<Screen, { kind: 'add' }>): { body: Child[]; bar: HTMLElement | null } {
  const add = ctx.add!;
  const body: Child[] = [h('div', { class: 'flow-top' }, h('button', { type: 'button', class: 'quiet', onclick: ctx.cancelAdd }, 'Cancel'), h('span', { class: 'muted' }, `Step ${screen.step} of 2`))];
  if (screen.step === 1) {
    body.push(h('h1', {}, 'Add a missed session'), h('p', { class: 'sub' }, "For a day you trained but didn't log it."));
    body.push(
      h('div', { class: 'flow-block' }, h('span', { class: 'lab' }, 'When did you train?'), dateButton(screen.date, add.firstDate, app.today, ctx.addDate), h('p', { class: 'sub' }, `Any day from ${prettyDate(add.firstDate)} up to today.`), screen.error ? h('p', { class: 'err', role: 'alert' }, screen.error) : null),
    );
    const choice = (d: SessionDay) =>
      h(
        'button',
        { type: 'button', role: 'radio', 'aria-checked': String(screen.day === d), class: `radio-card${screen.day === d ? ' on' : ''}`, onclick: () => ctx.addDay(d) },
        h('span', { class: 'dot', 'aria-hidden': 'true' }),
        h('span', {}, h('span', { class: 'rc-title' }, `Day ${d}`), h('span', { class: 'rc-sub' }, add.dayLines[d])),
      );
    body.push(h('div', { class: 'flow-block', role: 'radiogroup', 'aria-label': 'Which session?' }, h('span', { class: 'lab' }, 'Which session?'), choice(1), choice(2)));
    const existing = add.existing;
    if (existing.length && !screen.separate) {
      const days = existing.map((g) => (g.day !== undefined ? `Day ${g.day}` : 'a session')).join(' and ');
      body.push(
        h(
          'section',
          { class: 'card attention' },
          h('h2', {}, `${prettyDate(screen.date)} already has ${days}`),
          h('p', { class: 'sub' }, 'Add what you did to that one, or make it a separate session.'),
          h('div', { class: 'col actions' }, h('button', { type: 'button', class: 'primary', onclick: () => ctx.addToExisting(existing[existing.length - 1]!.id) }, 'Add to that session'), h('button', { type: 'button', onclick: ctx.addSeparate }, 'Add a separate session')),
        ),
      );
    }
    body.push(h('div', { class: 'callout info' }, "This can change your weights and which day comes next. You'll see every change before anything is saved."));
    if (app.banner) body.push(h('div', { class: 'banner', role: 'alert' }, app.banner));
    const blocked = existing.length > 0 && !screen.separate;
    const bar = blocked ? null : h('div', { class: 'end' }, h('button', { type: 'button', class: 'primary', onclick: ctx.addNext }, 'Next: enter what you did'));
    return { body, bar };
  }
  body.push(h('div', { class: 'mode edit' }, `Adding ${prettyDate(screen.date)} · Day ${screen.day}. Nothing is saved until you check the changes.`));
  if (app.banner) body.push(h('div', { class: 'banner', role: 'alert' }, app.banner));
  if (!add.plan) {
    body.push(h('p', { class: 'refer' }, "There's no session in the programme for that date."));
  } else {
    const items: PlanItem[] = [...(add.plan.pre.includes('cmj') ? [{ slot: 'cmj', name: 'Jump test', block: 0 } as PlanItem] : []), ...add.plan.items];
    const byBlock = new Map<number, PlanItem[]>();
    for (const it of items) byBlock.set(it.block, [...(byBlock.get(it.block) ?? []), it]);
    for (const [, list] of [...byBlock.entries()].sort((a, b) => a[0] - b[0])) {
      body.push(h('section', { class: 'card' }, ...list.map((item) => editRow(app, ctx, screen.date, { item, status: 'not_logged', twice: false }, screen.drafts, false))));
    }
    body.push(skipLeftButton(ctx, items.filter((i) => !screen.drafts.some((d) => d.slot === i.slot)).length));
  }
  const n = screen.drafts.length;
  const bar = h('div', { class: 'end two' }, h('button', { type: 'button', class: 'primary', onclick: ctx.reviewAdd }, n ? `Check changes (${n})` : 'Check changes'), h('button', { type: 'button', onclick: ctx.addBack }, 'Back'));
  return { body, bar };
}

// ---------------------------------------------------------------------
// sheets
// ---------------------------------------------------------------------

function previewSheet(ctx: Ctx, sheet: Extract<Sheet, { kind: 'preview' }>): HTMLElement {
  const note = h('input', { type: 'text', placeholder: 'Miscounted reps', 'aria-label': 'Note, optional' });
  const body: Child[] = [h('h2', {}, 'Check the change')];
  if (sheet.error) {
    body.push(h('p', { class: 'err' }, sheet.error), h('div', { class: 'row actions' }, h('button', { type: 'button', onclick: ctx.closeSheet }, 'Close')));
  } else {
    body.push(
      h('h3', {}, "What you're changing"),
      h('ul', { class: 'list' }, ...sheet.changes.map((c) => h('li', {}, c))),
      h('h3', {}, 'What that does'),
      sheet.effects.length ? h('ul', { class: 'list' }, ...sheet.effects.map((c) => h('li', {}, c))) : h('p', { class: 'sub' }, 'Nothing else changes.'),
      h('label', { class: 'f' }, 'Note, optional', note),
      h('p', { class: 'sub' }, 'What you logged first stays in your log, marked as changed.'),
      h('div', { class: 'row actions' }, h('button', { type: 'button', class: 'primary', onclick: () => ctx.saveCorrection(note.value.trim()) }, 'Save changes'), h('button', { type: 'button', onclick: ctx.closeSheet }, 'Cancel')),
    );
  }
  return h('div', { class: 'sheet-wrap', onclick: (e: Event) => { if (e.target === e.currentTarget) ctx.closeSheet(); } }, h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Check the change' }, ...body));
}



function tmSheet(app: App, ctx: Ctx, lift: LiftId): HTMLElement {
  const cfg = ctx.config;
  const name = displayName(lift, cfg);
  const cur = app.state.lifts[lift].tm;
  // v1.8 §33: the athlete sees and sets the estimated max; the engine keeps the training max, 90% of it.
  const curEst = estimatedMax(cur);
  let next = Math.round(curEst * 10) / 10;
  const mode = mesocycleOn(cfg, app.today)?.barbell_mode;
  const round = (x: number) => roundLoad(x, cfg.equipment.barbell_round_kg);
  const loadsFor = (est: number): string => {
    const tm = est * 0.9;
    if (mode === 'heavy_doubles') return `doubles ${kg(round(tm * DOUBLES_PCT))} kg (87% of it)`;
    return `${(['1', '2', '3'] as const).map((p) => `${POSITION_LABEL[Number(p) as Position].split(' ')[0]!.toLowerCase()} ${kg(round(tm * cfg.wave.positions[p].pct))}`).join(' · ')} kg`;
  };
  const tmLine = (est: number) => `Your weights come from 90% of it: ${kg1(est * 0.9)} kg, your training max.`;
  const loads = h('p', { class: 'sub' }, `At this max: ${loadsFor(curEst)}`);
  const tmText = h('p', { class: 'sub muted' }, tmLine(curEst));
  const msg = h('p', { class: 'sub' });
  const note = h('input', { type: 'text', placeholder: 'Felt strong on the single', 'aria-label': 'Reason, optional' });
  const s = stepper({ label: 'Estimated max', unit: 'kg', value: next, step: 0.5, start: next, onChange: (x) => {
    if (x !== null) {
      next = x;
      loads.textContent = `At this max: ${loadsFor(x)}`;
      tmText.textContent = tmLine(x);
      msg.textContent = '';
    }
  } });
  return h(
    'div',
    { class: 'sheet-wrap', onclick: (e: Event) => { if (e.target === e.currentTarget) ctx.closeSheet(); } },
    h(
      'div',
      { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${name} estimated max` },
      h('h2', {}, `${name} estimated max`),
      h('div', { class: 'rx' }, h('span', { class: 'big' }, curEst.toFixed(1)), h('span', { class: 'unit' }, 'kg')),
      h('p', { class: 'sub' }, 'The most you could lift once, worked out from what you log. An estimate, not a test.'),
      tmText,
      loads,
      h('p', { class: 'sub' }, `Next session: ${planLiftText(app.state, lift, cfg, app.today)}.`),
      h('h3', {}, 'Change it by hand'),
      h('div', { class: 'fields' }, s.el),
      h('label', { class: 'f' }, 'Reason, optional', note),
      msg,
      h(
        'div',
        { class: 'row actions' },
        h('button', { type: 'button', class: 'primary', onclick: () => {
          if (Math.abs(next - curEst) < 0.05) {
            msg.textContent = "That's the current max. Nothing to save.";
            return;
          }
          ctx.saveTm(lift, next * 0.9, note.value.trim());
        } }, 'Save'),
        h('button', { type: 'button', onclick: ctx.closeSheet }, 'Close'),
      ),
    ),
  );
}

// ---------------------------------------------------------------------
// save-a-copy panel
// ---------------------------------------------------------------------

function allEntries(app: App, ctx: Ctx): HTMLElement {
  const steps = [...ctx.history.steps].reverse().slice(0, 200);
  return h(
    'details',
    { class: 'card hist' },
    h('summary', {}, `Everything in the log (${app.state.log.length})`),
    h('ul', { class: 'raw' }, ...steps.map((s) => h('li', {}, h('time', {}, prettyDate(s.item.log.date)), h('span', {}, s.entry.summary)))),
  );
}

function exportPanel(app: App, ctx: Ctx): HTMLElement {
  const file = h('input', { type: 'file', accept: '.md,text/markdown,text/plain' });
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    if (f) ctx.importFile(f);
  });
  return h(
    'div',
    { class: 'panel' },
    h(
      'section',
      { class: 'card' },
      h('h2', {}, 'Save a copy of your log'),
      h('p', {}, 'Phones can lose app data without warning. This file holds everything and puts it back exactly.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: ctx.exportNow }, 'Export log')),
      app.lastExport ? h('p', { class: 'ok' }, app.lastExport) : null,
    ),
    h('section', { class: 'card' }, h('h2', {}, 'Restore from a file'), h('p', {}, 'Pick a file you exported earlier. If the file is damaged, nothing changes.'), h('div', { class: 'row' }, file)),
    backupSection(app, ctx),
    allEntries(app, ctx),
    h('div', { class: 'row' }, h('button', { type: 'button', onclick: ctx.closeExport }, 'Back')),
  );
}

function backupSection(app: App, ctx: Ctx): HTMLElement {
  const status = h('p', { class: 'sub backup-status' }, app.backup.status);
  const s = app.backup.settings;
  if (s) {
    return h(
      'section',
      { class: 'card' },
      h('h2', {}, 'Automatic backup to GitHub'),
      h('p', {}, `On. Every change is copied to your private repo ${s.owner}/${s.repo} a few seconds later, or as soon as you have signal again.`),
      status,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: ctx.backupNow }, 'Back up now'), h('button', { type: 'button', onclick: ctx.restoreFromGitHub }, 'Restore from GitHub'), h('button', { type: 'button', class: 'subtle', onclick: ctx.forgetBackup }, 'Remove token')),
    );
  }
  const text = (label: string, value: string, type = 'text') => {
    const input = h('input', { type, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    input.value = value;
    return { input, wrap: h('label', { class: 'f' }, h('span', {}, label), input) };
  };
  const owner = text('GitHub user', DEFAULT_OWNER);
  const repo = text('Private repo', DEFAULT_REPO);
  const token = text('Token', '', 'password');
  return h(
    'section',
    { class: 'card' },
    h('h2', {}, 'Automatic backup to GitHub'),
    h('p', {}, 'Off. Paste a token that can write only to your private logs repo, and every change is backed up there automatically. The token stays on this phone and is never included in an export.'),
    owner.wrap,
    repo.wrap,
    token.wrap,
    status,
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'primary', onclick: () => {
      const t = token.input.value.trim();
      if (!t) {
        token.input.focus();
        return;
      }
      ctx.saveBackup({ owner: owner.input.value.trim(), repo: repo.input.value.trim(), token: t });
    } }, 'Save and back up now')),
  );
}

// ---------------------------------------------------------------------
// screen
// ---------------------------------------------------------------------




const TABS: [Tab, string, string][] = [
  ['today', 'Today', 'tabToday'],
  ['history', 'History', 'tabHistory'],
  ['more', 'More', 'tabMore'],
];

export function renderApp(app: App, ctx: Ctx, appVersion: string): HTMLElement {
  let body: Child[];
  let bar: HTMLElement | null;
  const sc = app.screen;
  const tabs = (t: Tab): HTMLElement => tabBar(TABS, t, ctx.go);
  if (sc.kind === 'edit' && ctx.record) ({ body, bar } = editScreen(app, ctx, sc.drafts));
  else if (sc.kind === 'add' && ctx.add) ({ body, bar } = addScreen(app, ctx, sc));
  else if (sc.kind === 'record' && ctx.record) [body, bar] = [recordScreen(app, ctx), tabs(sc.from)];
  else if (sc.kind === 'lift') {
    const b = sc.back.kind === 'today' ? 'today' : 'history';
    [body, bar] = [liftScreen(ctx, sc.slot, b === 'today' ? '‹ Today' : '‹ History'), tabs(b)];
  } else if (sc.kind === 'history') [body, bar] = [[...pageTop(app, ctx, 'History'), ...historyBody(app, ctx)], tabs('history')];
  else if (sc.kind === 'more') [body, bar] = [moreScreen(app, ctx, appVersion), tabs('more')];
  else [body, bar] = [todayScreen(app, ctx), tabs('today')];

  const sheet = app.sheet === null ? null : app.sheet.kind === 'preview' ? previewSheet(ctx, app.sheet) : app.sheet.kind === 'tm' ? tmSheet(app, ctx, app.sheet.lift) : liveSheet(app, ctx, app.sheet);
  return h('div', { class: `screen-${sc.kind}` }, ...body, bar, app.showExport ? exportPanel(app, ctx) : null, sheet);
}
