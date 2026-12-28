/**
 * Correcting or adding one entry after the fact: what the sheet shows for an
 * entry, and the entry it writes back. Pure. Whatever the sheet does not show
 * (the plan's reps and sets, the position, a rep target) is carried over from
 * the entry being corrected, else from the plan.
 */
import type { LiftId } from '../config/types';
import type { AnyLog } from '../engine';
import type { FormValues } from './app';
import type { Built } from './draft';
import type { Spec } from './spec';

export function valuesOf(spec: Spec, init?: AnyLog): FormValues {
  switch (spec.type) {
    case 'barbell':
      return init?.kind === 'barbell' ? { load: init.last_set.load, reps: init.last_set.reps, rir: init.last_set.rir, missed: init.missed } : { load: spec.load, reps: spec.amrap ? null : (spec.reps ?? null), rir: null, missed: false };
    case 'rdl':
    case 'slot':
      return init?.kind === 'rdl' || init?.kind === 'slot' ? { load: init.load, reps: init.last_set.reps, rir: init.last_set.rir, tempo: init.last_set.tempo_break ?? false } : { load: spec.load ?? spec.hint ?? null, reps: null, rir: null, tempo: false };
    case 'explosive':
      return init?.kind === 'explosive' ? { load: init.load, sets: init.sets_done, cut: init.cut } : { load: spec.load, sets: spec.sets ?? 3, cut: false };
    case 'fixed':
      return { value: init?.kind === 'fixed' ? (init.value ?? null) : null };
    case 'cmj':
      return { value: init?.kind === 'cmj' ? init.value : null };
    case 'phase_test':
      return init?.kind === 'phase_test' ? { rsi: init.rsi ?? null, trapCm: init.trap_bar_cm ?? null } : { rsi: null, trapCm: null };
  }
}

/**
 * Whether writing this entry would change what the log says: another kind, or
 * other contents. A note is set aside, because no sheet shows it.
 */
export function differs(entry: AnyLog, logged: AnyLog): boolean {
  const plain = (x: unknown): unknown =>
    Array.isArray(x) ? x.map(plain) : x !== null && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k, v]) => v !== undefined && k !== 'note').sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, plain(v)])) : x;
  return JSON.stringify(plain(entry)) !== JSON.stringify(plain(logged));
}

const no = (error: string): Built => ({ ok: false, error });

export function entryFrom(spec: Spec, v: FormValues, init?: AnyLog, range?: [number, number], rangeError = ''): Built {
  if (spec.type === 'barbell' || spec.type === 'rdl' || spec.type === 'slot' || spec.type === 'explosive') {
    if (v.load == null) return no('Enter the weight.');
    if (range && (v.load < range[0] || v.load > range[1])) return no(rangeError);
  }
  switch (spec.type) {
    case 'barbell': {
      if (v.reps == null) return no('Enter the reps.');
      if (v.rir == null) return no('Choose reps left.');
      const was = init?.kind === 'barbell' ? init : undefined;
      const planned = was ? (was.override?.from ?? was.prescribed.load) : (spec.load ?? v.load!);
      const log: AnyLog = {
        kind: 'barbell',
        lift: spec.slot as LiftId,
        date: spec.date,
        mode: was?.mode ?? spec.mode ?? 'wave',
        prescribed: { load: v.load!, reps: was?.prescribed.reps ?? spec.reps ?? v.reps, sets: was?.prescribed.sets ?? spec.sets ?? 3 },
        last_set: { load: v.load!, reps: v.reps, rir: v.rir },
        missed: v.missed ?? false,
      };
      const position = was?.position ?? spec.position;
      if (position !== undefined) log.position = position;
      if (was?.single) log.single = was.single;
      if (v.load !== planned) log.override = { from: planned };
      return { ok: true, log };
    }
    case 'rdl':
    case 'slot': {
      if (v.reps == null) return no('Enter the reps.');
      if (v.rir == null) return no('Choose reps left.');
      const was = init?.kind === 'rdl' || init?.kind === 'slot' ? init : undefined;
      const planned = was ? (was.override?.from ?? was.load) : spec.load;
      const base = {
        date: spec.date,
        load: v.load!,
        sets_done: was?.sets_done ?? spec.sets ?? 3,
        last_set: { reps: v.reps, rir: v.rir, ...(v.tempo ? { tempo_break: true } : {}) },
        ...(planned !== null && v.load !== planned ? { override: { from: planned } } : {}),
      };
      if (spec.type === 'rdl') return { ok: true, log: { kind: 'rdl', slot: 'rdl', ...base } };
      const target = was ? (was.kind === 'slot' ? was.target_reps : undefined) : spec.targetReps;
      return { ok: true, log: { kind: 'slot', slot: spec.slot, ...base, ...(target !== undefined ? { target_reps: target } : {}) } };
    }
    case 'explosive':
      if (v.sets == null) return no('Enter the sets done.');
      return { ok: true, log: { kind: 'explosive', slot: spec.slot, date: spec.date, load: v.load!, sets_done: v.sets, cut: v.cut ?? false } };
    case 'cmj':
      return v.value == null ? no('Enter the jump height.') : { ok: true, log: { kind: 'cmj', date: spec.date, value: v.value } };
    case 'phase_test': {
      if (v.rsi == null && v.trapCm == null) return no('Enter at least one number, or skip it.');
      const log: AnyLog = { kind: 'phase_test', date: spec.date };
      if (v.rsi != null) log.rsi = Math.round(v.rsi * 100) / 100;
      if (v.trapCm != null) log.trap_bar_cm = v.trapCm;
      return { ok: true, log };
    }
    case 'fixed':
      return { ok: true, log: { kind: 'fixed', slot: spec.slot, date: spec.date, done: true, ...(v.value != null ? { value: v.value } : {}) } };
  }
}
