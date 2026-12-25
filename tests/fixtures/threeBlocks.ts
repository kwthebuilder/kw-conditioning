/**
 * Fourteen weeks of invented training (ui_spec_v1_12.md): the athlete-shaped
 * log, then two sessions a week to Thu 24 Dec 2026 as the app logs them now
 * (a start with the plan as shown, the items, a finish). It has what real use
 * has: skips with reasons, swaps, loads changed by hand, a session left with
 * items unrecorded, one whose clock ran for hours, and a week off. Every
 * number is computed from the prescription by a fixed rule; none is the
 * athlete's.
 *
 * e2e/fixtures/three-blocks.json is this state, for the phone-screen tests;
 * tests/release39.test.ts keeps the two identical.
 */
import { PROGRAMME_CONFIG as cfg } from '../../src/config/load';
import type { State } from '../../src/config/types';
import { planSnapshot, prescribe, update } from '../../src/engine';
import type { AnyLog, SessionDay, SessionSlotItem, SkipReason } from '../../src/engine';
import { athleteShapedState } from './athleteShaped';

interface Plan {
  date: string;
  day: SessionDay;
  /** Slots skipped, with the reason. */
  skip?: Record<string, SkipReason>;
  /** Slots swapped, to the slot's own alternative. */
  swap?: Record<string, string>;
  /** Slots left with nothing recorded. */
  leave?: string[];
  /** Loads changed by hand. */
  load?: Record<string, number>;
  /** Minutes from first log to Finish; none means it was never finished. */
  clock?: number;
  /** The length the athlete saved. */
  length?: number;
}

const SESSIONS: Plan[] = [
  { date: '2026-10-12', day: 1, clock: 71 },
  { date: '2026-10-15', day: 2, clock: 66, skip: { cs_row: 'time', landmine_press: 'time' } },
  { date: '2026-10-20', day: 1, clock: 74 },
  { date: '2026-10-22', day: 2, clock: 515, length: 80 },
  { date: '2026-11-02', day: 1, clock: 69, skip: { pull_up: 'fatigue' } },
  { date: '2026-11-05', day: 2, clock: 70 },
  { date: '2026-11-10', day: 1, clock: 78 },
  { date: '2026-11-13', day: 2, clock: 81, leave: ['oh_carry', 'cs_row'] },
  { date: '2026-11-17', day: 1, clock: 72, swap: { pull_up: 'Chest-supported row' } },
  { date: '2026-11-19', day: 2, clock: 75 },
  { date: '2026-11-24', day: 1, clock: 70, skip: { pull_up: 'time' } },
  { date: '2026-11-27', day: 2, clock: 73 },
  { date: '2026-12-01', day: 1, clock: 68, load: { db_pp_strength: 24 } },
  { date: '2026-12-04', day: 2, clock: 412, length: 75, skip: { oh_carry: 'time' } },
  { date: '2026-12-08', day: 1, clock: 71 },
  { date: '2026-12-10', day: 2, clock: 69 },
  { date: '2026-12-15', day: 1, clock: 74, skip: { pull_up: 'fatigue' } },
  { date: '2026-12-18', day: 2, clock: 77, leave: ['cs_row'] },
  { date: '2026-12-22', day: 1, clock: 72 },
  { date: '2026-12-24', day: 2, clock: 68 },
];

/** What is logged for one item: the prescription, with a fixed pattern of reps so loads climb, hold and once fall. */
function itemLog(it: SessionSlotItem, p: Plan, n: number): AnyLog | null {
  const date = p.date;
  const p0 = it.prescription;
  if (p.leave?.includes(it.slot)) return null;
  const reason = p.skip?.[it.slot];
  if (reason) return { kind: 'skip', slot: it.slot, date, reason };
  const to = p.swap?.[it.slot];
  if (to) return { kind: 'swap', slot: it.slot, date, to };
  const byHand = p.load?.[it.slot];
  if (it.log_kind === 'phase_test') return { kind: 'phase_test', date, rsi: 1.7 + n / 100, trap_bar_cm: 38 };
  switch (p0.kind) {
    case 'lift':
      return {
        kind: 'barbell', lift: it.slot as 'front_squat' | 'deadlift', date, mode: p0.mode,
        ...(p0.position !== undefined ? { position: p0.position } : {}),
        prescribed: { load: p0.load, reps: p0.reps, sets: p0.sets },
        last_set: { load: p0.load, reps: p0.mode === 'wave' && p0.position !== 1 ? p0.reps + 4 : p0.reps, rir: p0.mode === 'wave' ? 2 : n % 5 === 0 ? 2 : 3 },
        missed: false,
      };
    case 'rdl':
      return { kind: 'rdl', slot: 'rdl', date, load: p0.load, sets_done: it.template.sets ?? 3, last_set: { reps: 7 + (n % 3), rir: 2 } };
    case 'slot': {
      const load = byHand ?? p0.load ?? p0.start_hint_kg ?? 20;
      const top = p0.target_reps ?? p0.reps;
      return {
        kind: 'slot', slot: it.slot, date, load, sets_done: it.template.sets ?? 3, last_set: { reps: Number(top) + ((it.slot.length + n) % 5 === 0 ? -2 : 2), rir: 1 },
        ...(p0.load !== null && load !== p0.load ? { override: { from: p0.load } } : {}),
        ...(p0.target_reps !== undefined ? { target_reps: p0.target_reps } : {}),
      };
    }
    case 'explosive':
      return { kind: 'explosive', slot: it.slot, date, load: p0.load ?? (it.slot === 'jump_shrug' ? 50 : it.slot === 'landmine_cpp' ? 20 : 12), sets_done: it.template.sets ?? 3, cut: false };
    case 'fixed':
      return { kind: 'fixed', slot: it.slot, date, done: true };
    default:
      return null;
  }
}

export function threeBlocksState(): State {
  let s = athleteShapedState();
  SESSIONS.forEach((p, n) => {
    const plan = prescribe(s, cfg, p.date, p.day);
    if (plan.kind !== 'session') throw new Error(plan.reason);
    const put = (l: AnyLog): void => { s = update(s, l, cfg).state; };
    put({ kind: 'session_start', date: p.date, day: p.day, at: `${p.date}T10:30:00.000Z`, plan: planSnapshot(plan, cfg) });
    put({ kind: 'tissue_check', date: p.date, for_date: p.date, above_3: false, scores: {} });
    if (plan.pre.includes('cmj')) put({ kind: 'cmj', date: p.date, value: 46 + ((n * 7) % 5) / 2 + Math.floor(n / 4) / 2 });
    for (const b of plan.blocks) {
      for (const it of b.items) {
        if (it.kind !== 'slot') continue;
        const single = it.prescription.kind === 'lift' ? it.prescription.single_suggested : undefined;
        if (single && !single.taken) put({ kind: 'single', lift: it.slot as 'front_squat' | 'deadlift', date: p.date, load: it.slot === 'front_squat' ? 105 : 155, rir: 1 });
        const live = prescribe(s, cfg, p.date, p.day);
        const now = live.kind === 'session' ? live.blocks.flatMap((x) => x.items).find((x): x is SessionSlotItem => x.kind === 'slot' && x.slot === it.slot) : undefined;
        const l = itemLog(now ?? it, p, n);
        if (l) put(l);
      }
    }
    if (p.clock !== undefined) put({ kind: 'session_end', date: p.date, day: p.day, at: `${p.date}T12:00:00.000Z`, minutes: p.clock });
    if (p.length !== undefined) put({ kind: 'session_length', date: p.date, day: p.day, minutes: p.length });
  });
  return s;
}
