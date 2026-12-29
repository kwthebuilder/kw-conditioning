/**
 * Sets ticked before they reach the log (src/ui/draft.ts; ui_spec_v1_13.md
 * §43, §44). What comes out must be the entry the app has always written.
 * Invented numbers only.
 */
import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, PROGRAMME_CONFIG as cfg } from '../src/config/load';
import { prescribe, update } from '../src/engine';
import type { AnyLog, SessionDay } from '../src/engine';
import { allTicked, answering, buildLog, changeSet, endEarly, exerciseOf, needsAnswer, newDraft, openEnded, parseDraft, shortSets, tickedCount, tickTo, totalSets, turnOf, withExercise, withoutExercise, type Answer, type ExerciseDraft } from '../src/ui/draft';
import { sessionGroups, specFromLive, type Spec } from '../src/ui/spec';
import { threeBlocksState } from './fixtures/threeBlocks';

const AT = '2026-12-28T10:00:00.000Z';
const none = (): ExerciseDraft => exerciseOf(null, 'x');
const d = '2026-12-28';
const barbell: Spec = { slot: 'front_squat', type: 'barbell', date: d, load: 92.5, sets: 3, reps: 3, mode: 'heavy_doubles', amrap: false };
const repOut: Spec = { slot: 'deadlift', type: 'barbell', date: d, load: 100, sets: 3, reps: 3, mode: 'wave', position: 3, amrap: true, par: 6 };
const slot: Spec = { slot: 'db_rdl', type: 'slot', date: d, load: 26, sets: 2, reps: 6, tempo: true, targetReps: 6 };
const rdl: Spec = { slot: 'rdl', type: 'rdl', date: d, load: 100, sets: 3, rep_range: [6, 8], tempo: true };
const shrug: Spec = { slot: 'jump_shrug', type: 'explosive', date: d, load: 60, sets: 2, reps: 3 };
const jumps: Spec = { slot: 'trap_bar_jump', type: 'fixed', date: d, load: 24, sets: 4, reps: 3 };
const drop: Spec = { slot: 'depth_jump', type: 'fixed', date: d, load: null, contacts: 9 };

const all = (s: Spec, a: Answer = {}, ex = none()): ExerciseDraft => {
  const t = tickTo(s, ex, totalSets(s, ex) - 1, AT);
  return { ...t, answer: { ...t.answer, ...a } };
};
const log = (s: Spec, ex: ExerciseDraft): AnyLog => {
  const b = buildLog(s, ex);
  if (!b.ok) throw new Error(b.error);
  return b.log;
};
const error = (s: Spec, ex: ExerciseDraft): string => {
  const b = buildLog(s, ex);
  return b.ok ? '' : b.error;
};

describe('each kind becomes its usual entry', () => {
  it('a main lift at fixed reps: the reps are filled in, the reps left are not', () => {
    const ex = all(barbell);
    expect(ex.answer.reps).toBe(3);
    expect(error(barbell, ex)).toBe('Choose how many reps were left.');
    expect(log(barbell, all(barbell, { rir: 2 }))).toEqual({ kind: 'barbell', lift: 'front_squat', date: d, mode: 'heavy_doubles', prescribed: { load: 92.5, reps: 3, sets: 3 }, last_set: { load: 92.5, reps: 3, rir: 2 }, missed: false });
  });

  it('a rep-out: the reps start blank, and the position goes in', () => {
    expect(all(repOut).answer.reps).toBeUndefined();
    expect(error(repOut, all(repOut, { rir: 2 }))).toBe('Set the reps first.');
    expect(log(repOut, all(repOut, { reps: 7, rir: 2 }))).toEqual({ kind: 'barbell', lift: 'deadlift', date: d, mode: 'wave', position: 3, prescribed: { load: 100, reps: 3, sets: 3 }, last_set: { load: 100, reps: 7, rir: 2 }, missed: false });
  });

  it('class B and C slots, with the tempo and the target', () => {
    expect(log(slot, all(slot, { reps: 8, rir: 1, tempo: true }))).toEqual({ kind: 'slot', slot: 'db_rdl', date: d, load: 26, sets_done: 2, last_set: { reps: 8, rir: 1, tempo_break: true }, target_reps: 6 });
    expect(log(rdl, all(rdl, { reps: 7, rir: 0 }))).toEqual({ kind: 'rdl', slot: 'rdl', date: d, load: 100, sets_done: 3, last_set: { reps: 7, rir: 0 } });
  });

  it('explosive, done-or-not, the tests', () => {
    expect(log(shrug, all(shrug, { missed: true }))).toEqual({ kind: 'explosive', slot: 'jump_shrug', date: d, load: 60, sets_done: 2, cut: true });
    expect(log(jumps, all(jumps))).toEqual({ kind: 'fixed', slot: 'trap_bar_jump', date: d, done: true });
    expect(log(drop, all(drop, { value: 1.8 }))).toEqual({ kind: 'fixed', slot: 'depth_jump', date: d, done: true, value: 1.8 });
    const cmj: Spec = { slot: 'cmj', type: 'cmj', date: d, load: null };
    expect(error(cmj, all(cmj))).toBe('Enter the jump height.');
    expect(log(cmj, all(cmj, { value: 44 }))).toEqual({ kind: 'cmj', date: d, value: 44 });
    const pt: Spec = { slot: 'phase_test', type: 'phase_test', date: d, load: null };
    expect(error(pt, all(pt))).toBe('Enter at least one number, or skip it.');
    expect(log(pt, all(pt, { rsi: 2.137 }))).toEqual({ kind: 'phase_test', date: d, rsi: 2.14 });
  });

  it('0 reps is an answer, not a blank', () => {
    expect(log(slot, all(slot, { reps: 0, rir: 0 }))).toMatchObject({ last_set: { reps: 0, rir: 0 } });
  });
});

describe('weights', () => {
  it('a change holds for the sets after it; the log keeps the last and says what was planned', () => {
    let ex = tickTo(barbell, none(), 0, AT);
    ex = changeSet(barbell, ex, 1, { load: 90 });
    ex = tickTo(barbell, ex, 2, AT);
    expect(ex.sets.map((s) => s.load)).toEqual([92.5, 90, 90]);
    expect(log(barbell, { ...ex, answer: { ...ex.answer, rir: 2 } })).toMatchObject({ prescribed: { load: 90 }, last_set: { load: 90 }, override: { from: 92.5 } });
  });

  it('a first-ever weight is no override', () => {
    const s: Spec = { ...slot, load: null };
    const ex = changeSet(s, none(), 0, { load: 20 });
    expect(log(s, all(s, { reps: 6, rir: 1 }, ex))).not.toHaveProperty('override');
    expect(error(s, all(s, { reps: 6, rir: 1 }))).toBe('Set the weight first.');
  });

  it('a done set stays as it was when the plan moves under it', () => {
    const ex = tickTo(barbell, none(), 0, AT);
    const moved = tickTo({ ...barbell, load: 95 }, ex, 1, AT);
    expect(moved.sets.map((s) => s.load)).toEqual([92.5, 95]);
  });
});

describe('sets short, sets missing', () => {
  it('a main-lift set below the plan counts as short unless the athlete says otherwise', () => {
    let ex = tickTo(barbell, none(), 0, AT);
    ex = changeSet(barbell, ex, 0, { reps: 2 });
    ex = all(barbell, { rir: 2 }, ex);
    expect(shortSets(barbell, ex)).toEqual([[1, 2]]);
    expect(log(barbell, ex)).toMatchObject({ missed: true });
    expect(log(barbell, { ...ex, answer: { ...ex.answer, missed: false } })).toMatchObject({ missed: false });
  });

  it('stopping early asks about the earlier sets on a main lift, and logs the true count on the rest', () => {
    const b = endEarly(barbell, tickTo(barbell, none(), 1, AT));
    expect(answering(barbell, b)).toBe(true);
    expect(error(barbell, { ...b, answer: { ...b.answer, rir: 2 } })).toBe('Say whether you did every earlier set as planned.');
    expect(log(barbell, { ...b, answer: { ...b.answer, rir: 2, missed: false } })).toMatchObject({ prescribed: { sets: 3 }, missed: false });
    const s = endEarly(rdl, tickTo(rdl, none(), 0, AT));
    expect(log(rdl, { ...s, answer: { reps: 6, rir: 1 } })).toMatchObject({ sets_done: 1 });
  });

  it('a later circle ticks the ones before it, and never past the last', () => {
    expect(tickTo(jumps, none(), 2, AT).sets).toHaveLength(3);
    const ex = tickTo(jumps, none(), 9, AT);
    expect(ex.sets).toHaveLength(4);
    expect(allTicked(jumps, ex) && !needsAnswer(jumps)).toBe(true);
  });
});

describe('turns in a pair', () => {
  const specs = new Map<string, Spec>([['a', { ...slot, slot: 'a', sets: 2 }], ['b', { ...slot, slot: 'b', sets: 3 }]]);
  it('A1, B1, A2, B2, B3, with a question answered before the next turn', () => {
    let dr = newDraft('k', d, 1, AT);
    let left = ['a', 'b'];
    const order: string[] = [];
    for (let i = 0; i < 5; i++) {
      const t = turnOf(left, specs, dr)!;
      order.push(t);
      const ex = exerciseOf(dr, t);
      dr = withExercise(dr, t, tickTo(specs.get(t)!, ex, ex.sets.length, AT));
      if (allTicked(specs.get(t)!, exerciseOf(dr, t))) {
        expect(turnOf(left, specs, dr)).toBe(t);
        left = left.filter((x) => x !== t);
        dr = withoutExercise(dr, t);
      }
    }
    expect(order).toEqual(['a', 'b', 'a', 'b', 'b']);
  });
  it('the one picked goes next', () => {
    expect(turnOf(['a', 'b'], specs, { ...newDraft('k', d, 1, AT), lead: 'b' })).toBe('b');
  });
});

describe('a stored draft', () => {
  it('reads back exactly', () => {
    const x = withExercise({ ...newDraft('2026-12-28#0', d, 1, AT), lastTickAt: AT, lastTickSlot: 'front_squat', warmup: AT }, 'front_squat', all(barbell, { rir: 2 }));
    expect(parseDraft(JSON.stringify(x))).toEqual(x);
    expect(tickedCount(x)).toBe(3);
  });
  it('is refused when it is not one, and never throws', () => {
    for (const bad of [null, '', 'x', '[]', '{}', '{"v":2}', JSON.stringify({ ...newDraft('k', d, 1, AT), day: 3 }), JSON.stringify({ ...newDraft('k', d, 1, AT), begunAt: 'soon' })]) expect(parseDraft(bad)).toBeNull();
  });
  it('drops one unreadable exercise and keeps the rest', () => {
    const x = withExercise(newDraft('k', d, 1, AT), 'a', all(slot));
    const got = parseDraft(JSON.stringify({ ...x, exercises: { ...x.exercises, b: { sets: 'three' } } }));
    expect(Object.keys(got!.exercises)).toEqual(['a']);
  });
});

describe('every exercise of the programme', () => {
  it('can be ticked through and its entry is one the engine takes, on every session to the end of the taper', () => {
    let n = 0;
    for (const state of [INITIAL_STATE, threeBlocksState()]) {
      for (const date of ['2026-09-21', '2026-10-20', '2026-11-10', '2026-12-01', '2026-12-28', '2027-01-05', '2027-01-26', '2027-02-23', '2027-03-02']) {
        for (const day of [1, 2] as SessionDay[]) {
          const s = prescribe(state, cfg, date, day);
          if (s.kind !== 'session') throw new Error(s.reason);
          for (const g of sessionGroups(s)) for (const e of g.entries) {
            if (e.kind !== 'slot') continue;
            const spec = specFromLive(e.item, date, cfg);
            let ex = spec.load === null ? changeSet(spec, none(), 0, { load: 20 }) : none();
            ex = all(spec, {}, ex);
            if (openEnded(spec)) expect(ex.answer.reps, spec.slot).toBeUndefined();
            ex = { ...ex, answer: { reps: 5, rir: 2, value: 1, rsi: 1.5, ...ex.answer } };
            expect(() => update(state, log(spec, ex), cfg), `${date} ${spec.slot}`).not.toThrow();
            n += 1;
          }
        }
      }
    }
    expect(n).toBeGreaterThan(200);
  });
});
