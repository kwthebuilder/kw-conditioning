/**
 * The sets ticked so far, before the exercise is written to the log
 * (design_scheme_v1_0.md §9; ui_spec_v1_13.md §43). Pure: no DOM, no storage,
 * no clock; times are passed in. A draft never touches the engine state: it
 * becomes one ordinary log entry, built by buildLog(), when the exercise is
 * complete.
 */
import type { IsoDate, LiftId } from '../config/types';
import type { AnyLog, SessionDay } from '../engine';
import type { Spec } from './spec';

/** The warm-up has no log entry, so its tick lives only here. */
export const WARMUP = '*warmup';
/** The draft slot of a test single, which is its own entry. */
export const singleKey = (slot: string): string => `single:${slot}`;

/** What a finished set was: frozen when it is ticked. */
export interface SetTick {
  at: string;
  load: number | null;
  reps: number | null;
}

/** Answers to the last set's question, kept while they are being given. */
export interface Answer {
  reps?: number | null;
  rir?: number;
  tempo?: boolean;
  /** A main lift: an earlier set fell short. An explosive lift: a set was cut short. Only ever set by the athlete. */
  missed?: boolean;
  value?: number | null;
  rsi?: number | null;
  trapCm?: number | null;
}

export interface ExerciseDraft {
  sets: SetTick[];
  /** Changes by set index: a weight holds from that set on, reps for that set only. */
  plan: Record<string, { load?: number; reps?: number }>;
  answer: Answer;
  /** "That was my last set", before the planned number. */
  early?: boolean;
  /** Sets added inside the plan's range. */
  extra?: number;
}

export interface SessionDraft {
  v: 1;
  /** The session's key, "2026-12-28#0". */
  key: string;
  date: IsoDate;
  day: SessionDay;
  /** When the session was started; absent while it has only had a weight changed. */
  begunAt?: string;
  /** When the warm-up was ticked. */
  warmup?: string;
  /** In a pair, the exercise picked out of turn. */
  lead?: string;
  exercises: Record<string, ExerciseDraft>;
  /** The rest clock counts from here. */
  lastTickAt?: string;
  lastTickSlot?: string;
}

const EMPTY: ExerciseDraft = { sets: [], plan: {}, answer: {} };

export function newDraft(key: string, date: IsoDate, day: SessionDay, begunAt?: string): SessionDraft {
  return { v: 1, key, date, day, ...(begunAt !== undefined ? { begunAt } : {}), exercises: {} };
}

export const exerciseOf = (d: SessionDraft | null | undefined, slot: string): ExerciseDraft => d?.exercises[slot] ?? EMPTY;

export function withExercise(d: SessionDraft, slot: string, patch: Partial<ExerciseDraft>): SessionDraft {
  return { ...d, exercises: { ...d.exercises, [slot]: { ...exerciseOf(d, slot), ...patch } } };
}

/** The draft without one exercise (and its test single), once that exercise is in the log. */
export function withoutExercise(d: SessionDraft, slot: string): SessionDraft {
  const { [slot]: _gone, [singleKey(slot)]: _single, ...rest } = d.exercises;
  void _gone;
  void _single;
  const out: SessionDraft = { ...d, exercises: rest };
  if (out.lead === slot) delete out.lead;
  return out;
}

export const tickedCount = (d: SessionDraft | null | undefined): number => (d ? Object.values(d.exercises).reduce((n, e) => n + e.sets.length, 0) : 0);

// ---------------------------------------------------------------------
// sets
// ---------------------------------------------------------------------

export function plannedSets(spec: Spec): number {
  if (spec.type === 'cmj' || spec.type === 'phase_test') return 1;
  return Math.max(1, spec.sets ?? 1);
}

/** How many rows the exercise shows. */
export function totalSets(spec: Spec, ex: ExerciseDraft): number {
  return ex.early ? ex.sets.length : Math.max(plannedSets(spec) + (ex.extra ?? 0), ex.sets.length);
}

/** The weight a set not yet done will use: the latest change at or before it, else the plan. */
export function loadAt(spec: Spec, ex: ExerciseDraft, index: number): number | null {
  for (let i = index; i >= 0; i--) {
    const c = ex.plan[String(i)]?.load;
    if (c !== undefined) return c;
  }
  return spec.load ?? null;
}

export function repsAt(spec: Spec, ex: ExerciseDraft, index: number): number | null {
  return ex.plan[String(index)]?.reps ?? spec.reps ?? null;
}

/** Exercises whose entry holds a weight the athlete chooses. */
export const hasLoad = (spec: Spec): boolean => spec.type === 'barbell' || spec.type === 'rdl' || spec.type === 'slot' || spec.type === 'explosive';

/** The log needs more than "done" for these. */
export const needsAnswer = (spec: Spec): boolean => spec.type !== 'fixed';

/** The last set is "as many as you can", so its reps are never guessed (ui_spec_v1_13.md §44). */
export const openEnded = (spec: Spec): boolean => spec.type === 'rdl' || spec.type === 'slot' || (spec.type === 'barbell' && spec.amrap === true);

export const allTicked = (spec: Spec, ex: ExerciseDraft): boolean => ex.sets.length > 0 && ex.sets.length >= totalSets(spec, ex);

/** Every set is done and the question is showing. */
export const answering = (spec: Spec, ex: ExerciseDraft): boolean => needsAnswer(spec) && allTicked(spec, ex);

/** Tick every set up to and including `index`. Sets already done stay as they were. */
export function tickTo(spec: Spec, ex: ExerciseDraft, index: number, at: string): ExerciseDraft {
  const sets = [...ex.sets];
  for (let i = sets.length; i <= index && i < totalSets(spec, ex); i++) sets.push({ at, load: loadAt(spec, ex, i), reps: repsAt(spec, ex, i) });
  const out: ExerciseDraft = { ...ex, sets };
  if (!openEnded(spec) && spec.type === 'barbell' && allTicked(spec, out)) out.answer = { ...out.answer, reps: sets[sets.length - 1]!.reps };
  // On an open-ended set the reps are pre-filled only when the athlete has already set them.
  else if (openEnded(spec) && allTicked(spec, out)) {
    const own = ex.plan[String(sets.length - 1)]?.reps;
    if (own !== undefined) out.answer = { ...out.answer, reps: own };
  }
  return out;
}

/** "That was my last set": stop here and answer for the last one done. */
export function endEarly(spec: Spec, ex: ExerciseDraft): ExerciseDraft {
  const last = ex.sets[ex.sets.length - 1];
  if (!last) return ex;
  return { ...ex, early: true, answer: { ...ex.answer, ...(spec.type === 'barbell' && !openEnded(spec) ? { reps: last.reps } : {}) } };
}

/**
 * Change a set: a done one alone, or a set to come, whose weight then holds
 * for every set after it. Only what the athlete changed is given, and the set
 * holds it from then on, also when it equals the plan; the rest goes on
 * following the plan if it did. An answer about the earlier sets goes when one of
 * them changes: it was about something else (ui_spec_v1_13.md §54).
 */
export function changeSet(spec: Spec, ex: ExerciseDraft, index: number, v: { load?: number; reps?: number }): ExerciseDraft {
  if (index < ex.sets.length) {
    const was = ex.sets[index]!;
    const sets = ex.sets.map((s, i) => (i === index ? { ...s, ...(v.load !== undefined ? { load: v.load } : {}), ...(v.reps !== undefined ? { reps: v.reps } : {}) } : s));
    const answer = { ...ex.answer };
    if (index === ex.sets.length - 1) {
      if (answering(spec, ex) && v.reps !== undefined) answer.reps = v.reps;
    } else if (v.reps !== undefined && v.reps !== was.reps) delete answer.missed;
    return { ...ex, sets, answer };
  }
  const plan = { ...ex.plan };
  // A new weight takes the place of any chosen earlier for the sets after it.
  if (v.load !== undefined && v.load !== loadAt(spec, ex, index)) {
    for (const [k, p] of Object.entries(plan)) {
      if (Number(k) <= index || p.load === undefined) continue;
      const { load: _gone, ...rest } = p;
      void _gone;
      plan[k] = rest;
    }
  }
  plan[String(index)] = { ...plan[String(index)], ...v };
  return { ...ex, plan };
}

/** What the log will say about the earlier sets of a main lift: from the sets as they stand, and the athlete's answer only while it still applies. */
export function fellShort(spec: Spec, ex: ExerciseDraft): boolean {
  if (ex.early) return ex.answer.missed ?? false;
  return shortSets(spec, ex).length > 0 && (ex.answer.missed ?? true);
}

/** Whether a ticked set is on screen only: the phone's copy lacks it, or has it differently. */
export function tickUnsaved(kept: SessionDraft | null, d: SessionDraft | null, slot: string, index: number): boolean {
  const now = exerciseOf(d, slot).sets[index];
  const was = kept?.key === d?.key ? exerciseOf(kept, slot).sets[index] : undefined;
  return now !== undefined && (was === undefined || was.at !== now.at || was.load !== now.load || was.reps !== now.reps);
}

/** Anything the athlete has put in that is not in the log yet, by exercise. */
export function pendingWork(d: SessionDraft | null | undefined): { ticked: [string, number][]; changed: string[] } {
  const all = Object.entries(d?.exercises ?? {});
  return {
    ticked: all.filter(([, e]) => e.sets.length > 0).map(([k, e]) => [k, e.sets.length]),
    changed: all.filter(([, e]) => e.sets.length === 0 && (Object.values(e.plan).some((p) => p.load !== undefined || p.reps !== undefined) || Object.values(e.answer).some((x) => x != null))).map(([k]) => k),
  };
}

/** Earlier sets with fewer reps than planned, as [set number, reps done]. Main lifts only: it is what `missed` means. */
export function shortSets(spec: Spec, ex: ExerciseDraft): [number, number][] {
  if (spec.type !== 'barbell' || spec.reps === undefined) return [];
  return ex.sets.slice(0, -1).flatMap((s, i): [number, number][] => (s.reps !== null && s.reps < spec.reps! ? [[i + 1, s.reps]] : []));
}

/** Whose turn it is in a pair: the one picked, else the one with fewer sets done, else the first. A question waiting comes first. */
export function turnOf(slots: string[], specs: Map<string, Spec>, d: SessionDraft | null): string | undefined {
  const asking = slots.find((s) => specs.has(s) && answering(specs.get(s)!, exerciseOf(d, s)));
  if (asking) return asking;
  if (d?.lead && slots.includes(d.lead)) return d.lead;
  let best: string | undefined;
  for (const s of slots) if (best === undefined || exerciseOf(d, s).sets.length < exerciseOf(d, best).sets.length) best = s;
  return best;
}

// ---------------------------------------------------------------------
// the entry
// ---------------------------------------------------------------------

export type Built = { ok: true; log: AnyLog } | { ok: false; error: string };
const no = (error: string): Built => ({ ok: false, error });

/** The one log entry for a finished exercise, in the format the app has always written. */
export function buildLog(spec: Spec, ex: ExerciseDraft): Built {
  const a = ex.answer;
  const last = ex.sets[ex.sets.length - 1];
  if (!last) return no('Tick a set first.');
  switch (spec.type) {
    case 'barbell': {
      if (last.load === null) return no('Set the weight first.');
      if (a.reps == null) return no('Set the reps first.');
      if (a.rir === undefined) return no('Choose how many reps were left.');
      if (ex.early && a.missed === undefined) return no('Say whether you did every earlier set as planned.');
      const planned = spec.load ?? last.load;
      const sets = spec.sets_max !== undefined ? Math.max(spec.sets ?? 1, ex.sets.length) : (spec.sets ?? 3);
      const log: AnyLog = {
        kind: 'barbell',
        lift: spec.slot as LiftId,
        date: spec.date,
        mode: spec.mode ?? 'wave',
        prescribed: { load: last.load, reps: spec.reps ?? a.reps, sets },
        last_set: { load: last.load, reps: a.reps, rir: a.rir },
        missed: fellShort(spec, ex),
      };
      if (spec.position !== undefined) log.position = spec.position;
      if (last.load !== planned) log.override = { from: planned };
      return { ok: true, log };
    }
    case 'rdl':
    case 'slot': {
      if (last.load === null) return no('Set the weight first.');
      if (a.reps == null) return no('Set the reps first.');
      if (a.rir === undefined) return no('Choose how many reps were left.');
      const base = {
        date: spec.date,
        load: last.load,
        sets_done: ex.sets.length,
        last_set: { reps: a.reps, rir: a.rir, ...(a.tempo ? { tempo_break: true } : {}) },
        ...(spec.load !== null && last.load !== spec.load ? { override: { from: spec.load } } : {}),
      };
      if (spec.type === 'rdl') return { ok: true, log: { kind: 'rdl', slot: 'rdl', ...base } };
      return { ok: true, log: { kind: 'slot', slot: spec.slot, ...base, ...(spec.targetReps !== undefined ? { target_reps: spec.targetReps } : {}) } };
    }
    case 'explosive':
      if (last.load === null) return no('Set the weight first.');
      return { ok: true, log: { kind: 'explosive', slot: spec.slot, date: spec.date, load: last.load, sets_done: ex.sets.length, cut: a.missed ?? false } };
    case 'fixed':
      return { ok: true, log: { kind: 'fixed', slot: spec.slot, date: spec.date, done: true, ...(a.value != null ? { value: a.value } : {}) } };
    case 'cmj':
      return a.value == null ? no('Enter the jump height.') : { ok: true, log: { kind: 'cmj', date: spec.date, value: a.value } };
    case 'phase_test': {
      if (a.rsi == null && a.trapCm == null) return no('Enter at least one number, or skip it.');
      const log: AnyLog = { kind: 'phase_test', date: spec.date };
      if (a.rsi != null) log.rsi = Math.round(a.rsi * 100) / 100;
      if (a.trapCm != null) log.trap_bar_cm = a.trapCm;
      return { ok: true, log };
    }
  }
}

// ---------------------------------------------------------------------
// reading a stored draft
// ---------------------------------------------------------------------

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const time = (x: unknown): x is string => typeof x === 'string' && Number.isFinite(Date.parse(x));

function parseExercise(x: unknown): ExerciseDraft | null {
  if (!isObj(x) || !Array.isArray(x.sets) || !isObj(x.plan) || !isObj(x.answer)) return null;
  const sets: SetTick[] = [];
  for (const s of x.sets as unknown[]) {
    if (!isObj(s) || !time(s.at) || !(s.load === null || num(s.load)) || !(s.reps === null || num(s.reps))) return null;
    sets.push({ at: s.at, load: s.load, reps: s.reps });
  }
  const plan: ExerciseDraft['plan'] = {};
  for (const [k, v] of Object.entries(x.plan)) if (/^\d+$/.test(k) && isObj(v)) plan[k] = { ...(num(v.load) ? { load: v.load } : {}), ...(num(v.reps) ? { reps: v.reps } : {}) };
  const answer: Answer = {};
  for (const k of ['reps', 'rir', 'value', 'rsi', 'trapCm'] as const) if (num(x.answer[k])) answer[k] = x.answer[k] as number;
  for (const k of ['tempo', 'missed'] as const) if (typeof x.answer[k] === 'boolean') answer[k] = x.answer[k] as boolean;
  return { sets, plan, answer, ...(x.early === true ? { early: true } : {}), ...(num(x.extra) ? { extra: x.extra } : {}) };
}

/** A stored draft, or null when it is not one. Never throws; an unreadable exercise is dropped alone. */
export function parseDraft(raw: string | null): SessionDraft | null {
  if (!raw) return null;
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(o) || o.v !== 1 || typeof o.key !== 'string' || typeof o.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.date) || (o.day !== 1 && o.day !== 2) || !(o.begunAt === undefined || time(o.begunAt)) || !isObj(o.exercises)) return null;
  const d = newDraft(o.key, o.date, o.day, o.begunAt as string | undefined);
  if (time(o.warmup)) d.warmup = o.warmup;
  if (typeof o.lead === 'string') d.lead = o.lead;
  if (time(o.lastTickAt)) d.lastTickAt = o.lastTickAt;
  if (typeof o.lastTickSlot === 'string') d.lastTickSlot = o.lastTickSlot;
  for (const [k, v] of Object.entries(o.exercises)) {
    const ex = parseExercise(v);
    if (ex) d.exercises[k] = ex;
  }
  return d;
}
