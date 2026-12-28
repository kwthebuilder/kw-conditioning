/**
 * Correcting an entry (src/ui/correct.ts; ui_spec_v1_13.md §51) and the words
 * on a lift. Invented log only.
 */
import { describe, expect, it } from 'vitest';
import { INITIAL_STATE, PROGRAMME_CONFIG as cfg } from '../src/config/load';
import type { AnyLog } from '../src/engine';
import { differs, entryFrom, valuesOf } from '../src/ui/correct';
import { allDifferences, buildHistory, dailyValues, liftHistories, recordOf, sessionsFrom, trendText } from '../src/ui/model';
import { specFromPlan } from '../src/ui/spec';
import { athleteShapedState } from './fixtures/athleteShaped';
import { threeBlocksState } from './fixtures/threeBlocks';

const KINDS = new Set(['barbell', 'rdl', 'slot', 'explosive', 'fixed', 'cmj', 'phase_test']);

describe('opening an entry and saving it untouched changes nothing', () => {
  for (const [name, state] of [['fourteen weeks', threeBlocksState()], ['the athlete-shaped log', athleteShapedState()]] as const) {
    it(name, () => {
      const h = buildHistory(INITIAL_STATE, state, cfg);
      let n = 0;
      for (const g of sessionsFrom(h, cfg)) for (const r of recordOf(h, INITIAL_STATE, state, cfg, g).rows) {
        const log = r.step?.item.log;
        if (!log || !KINDS.has(log.kind) || r.viaLadder || (log.kind === 'fixed' && !log.done)) continue;
        const spec = specFromPlan(r.item, g.date, cfg);
        const { note: _note, ...plain } = log as AnyLog & { note?: string };
        void _note;
        expect(entryFrom(spec, valuesOf(spec, log), log), `${g.date} ${r.item.slot}`).toEqual({ ok: true, log: plain });
        expect(differs(plain as AnyLog, log), `${g.date} ${r.item.slot}`).toBe(false);
        n += 1;
      }
      expect(n).toBeGreaterThan(20);
    });
  }
});

describe('what a correction carries over and what it refuses', () => {
  const init: AnyLog = { kind: 'barbell', lift: 'front_squat', date: '2026-10-06', mode: 'wave', position: 2, prescribed: { load: 80, reps: 3, sets: 3 }, last_set: { load: 80, reps: 5, rir: 2 }, missed: false, override: { from: 77.5 } };
  const spec = specFromPlan({ slot: 'front_squat', name: 'Front squat', block: 1, load: 75, sets: 2, reps: 4 }, '2026-10-06', cfg);
  it('the plan of the day stays the one it was logged against', () => {
    expect(entryFrom(spec, { ...valuesOf(spec, init), load: 82.5 }, init)).toEqual({ ok: true, log: { ...init, prescribed: { load: 82.5, reps: 3, sets: 3 }, last_set: { load: 82.5, reps: 5, rir: 2 }, override: { from: 77.5 } } });
    expect(entryFrom(spec, { ...valuesOf(spec, init), load: 77.5 }, init)).not.toHaveProperty('log.override');
  });
  it('nothing is filled in for reps left', () => {
    expect(valuesOf(spec).rir).toBeNull();
    expect(entryFrom(spec, valuesOf(spec))).toEqual({ ok: false, error: 'Choose reps left.' });
    expect(entryFrom(spec, { ...valuesOf(spec), load: null })).toEqual({ ok: false, error: 'Enter the weight.' });
  });
  it('a dumbbell stays on the rack', () => {
    const bss = specFromPlan({ slot: 'bss', name: 'x', block: 1, load: 20, sets: 2, reps: 8 }, '2026-12-01', cfg);
    expect(entryFrom(bss, { load: 42, reps: 8, rir: 1 }, undefined, [2, 40], 'too heavy')).toEqual({ ok: false, error: 'too heavy' });
  });
});

it('a correction is different by what it writes: another kind, or other contents', () => {
  const date = '2026-12-28';
  const done: AnyLog = { kind: 'explosive', slot: 'jump_shrug', date, load: 60, sets_done: 3, cut: false };
  expect(differs(done, { kind: 'skip', slot: 'jump_shrug', date, reason: 'time' })).toBe(true);
  expect(differs(done, { kind: 'swap', slot: 'jump_shrug', date, to: 'Sled push', load: 60, sets_done: 3 })).toBe(true);
  expect(differs(done, { cut: false, date, kind: 'explosive', load: 60, sets_done: 3, slot: 'jump_shrug' })).toBe(false);
  expect(differs(done, { ...done, cut: true })).toBe(true);
  expect(differs({ kind: 'fixed', slot: 'nordic', date, done: true }, { kind: 'fixed', slot: 'nordic', date, done: false })).toBe(true);
  expect(differs({ kind: 'fixed', slot: 'depth_jump', date, done: true }, { kind: 'fixed', slot: 'depth_jump', date, done: true, value: 1.8 })).toBe(true);
});

describe('words about a lift are true of its numbers', () => {
  it('up means the last value is above the first, down below it, same that they match', () => {
    for (const l of liftHistories(buildHistory(INITIAL_STATE, threeBlocksState(), cfg)).values()) {
      const v = dailyValues(l).map((d) => d.value);
      const t = trendText(l);
      if (t.startsWith('Up ')) expect(v.at(-1)!, l.slot).toBeGreaterThan(v[0]!);
      if (t.startsWith('Down ')) expect(v.at(-1)!, l.slot).toBeLessThan(v[0]!);
      const same = /^Same for the last (\d+)$/.exec(t);
      if (same) expect(new Set(v.slice(-Number(same[1])).map((x) => x.toFixed(1))).size, l.slot).toBe(1);
    }
  });
  it('the count of changes is the number of exercises that differ', () => {
    const state = threeBlocksState();
    const h = buildHistory(INITIAL_STATE, state, cfg);
    const last = recordOf(h, INITIAL_STATE, state, cfg, sessionsFrom(h, cfg).at(-4)!);
    const gone = { ...last.plan!, items: last.plan!.items.slice(1) };
    expect(allDifferences(last.plan!, last, cfg)).toEqual({ lines: [], count: 0, added: [] });
    expect(allDifferences(gone, last, cfg).count).toBe(1);
  });
});
