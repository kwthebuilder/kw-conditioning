/**
 * Release 3.8 (config v1.14, engine_spec_v1_14.md A.48 to A.50, design
 * rationale v3.12): the rest of Block 3, programme weeks 16 to 19.
 * Day 1 loses the explosive DB push press; Day 2 runs the jump shrug at
 * 2 sets, then the Bulgarian split squat jump (a new fixed slot) and the
 * explosive DB push press. The seated abduction moves from Day 2 to Day 1,
 * paired with the Romanian deadlift. The jump shrug holds its load from week 16.
 * Week 15, Block 4, the taper and Blocks 1 and 2 are untouched.
 * Synthetic data only. Vectors: engine_test_vectors_v1_14.json
 * `templates`, `explosive`.
 */
import { describe, expect, it } from 'vitest';
import v114 from '../spec/programme_config_v1_14.json';
import v113 from '../spec/programme_config_v1_13.json';
import { INITIAL_STATE } from '../src/config/load';
import type { ProgrammeConfig, State } from '../src/config/types';
import { parseProgrammeConfig } from '../src/config/validate';
import { planSnapshot, prescribe, replay, update } from '../src/engine';
import type { AnyLog, ExplosiveOutcome, Session, SessionSlotItem } from '../src/engine';
import { dayFor } from '../src/ui/model';
import { ATHLETE_SHAPED_LOGS } from './fixtures/athleteShaped';

const old: ProgrammeConfig = parseProgrammeConfig(v113 as unknown);
/** The config this release shipped; v1.15 changes words only (tests/release39.test.ts). */
const cfg: ProgrammeConfig = parseProgrammeConfig(v114 as unknown);

function session(state: State, date: string, day: 1 | 2, config: ProgrammeConfig = cfg): Session {
  const s = prescribe(state, config, date, day);
  if (s.kind !== 'session') throw new Error(`refer: ${s.reason}`);
  return s;
}
const slotsOf = (s: Session): SessionSlotItem[] => s.blocks.flatMap((b) => b.items.filter((it): it is SessionSlotItem => it.kind === 'slot'));
const ids = (s: Session): string[] => slotsOf(s).map((i) => i.slot);
const itemOf = (s: Session, slot: string): SessionSlotItem => {
  const it = slotsOf(s).find((i) => i.slot === slot);
  if (!it) throw new Error(`${slot} not in the session`);
  return it;
};
const shrug = (date: string, load: number, cut = false, sets = 2): AnyLog => ({ kind: 'explosive', slot: 'jump_shrug', date, load, sets_done: sets, cut });

function dates(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

describe('weeks 16 to 19: the explosive work on each day (A.48)', () => {
  it('Day 1 has no explosive DB push press; the jumps before it are as they were', () => {
    for (const date of ['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-24']) {
      const s = session(INITIAL_STATE, date, 1);
      expect(ids(s), date).not.toContain('db_pp_explosive');
      expect(ids(s).filter((x) => x !== 'phase_test').slice(0, 4), date).toEqual(['depth_jump', 'skater_bound', 'trap_bar_jump', 'front_squat']);
      expect(itemOf(s, 'trap_bar_jump').template).toMatchObject({ sets: 4, reps: 3 });
    }
  });

  it('Day 2 opens with the jump shrug at 2 sets, then the split squat jump, then the explosive DB push press, before the deadlift', () => {
    for (const date of ['2026-12-28', '2026-12-31', '2027-01-07', '2027-01-21', '2027-01-24']) {
      const s = session(INITIAL_STATE, date, 2);
      expect(ids(s).slice(0, 4), date).toEqual(['jump_shrug', 'bss_jump', 'db_pp_explosive', 'deadlift']);
      expect(ids(s).filter((x) => x === 'jump_shrug'), date).toHaveLength(1);
      expect(itemOf(s, 'jump_shrug').template).toMatchObject({ sets: 2, reps: 3 });
      expect(itemOf(s, 'jump_shrug').template.note).toMatch(/^2 sets in weeks 16 to 19\. Use the same weight as last time: none is added, so do not work up to a heavier one\./);
      expect(itemOf(s, 'bss_jump').template).toMatchObject({ sets: 2, reps: 3, per_side: true });
      expect(itemOf(s, 'db_pp_explosive').template).toMatchObject({ sets: 3, reps: 3 });
      expect(itemOf(s, 'db_pp_explosive').template.note).toMatch(/^Moved here from Day 1 for weeks 16 to 19\. First time: pick a light pair you can drive fast, then keep that pair every week\.$/);
    }
  });

  it('the split squat jump is a fixed item: bodyweight, logged done or not done, and it moves nothing', () => {
    const it0 = itemOf(session(INITIAL_STATE, '2026-12-31', 2), 'bss_jump');
    expect(it0.log_kind).toBe('fixed');
    expect(it0.cls).toBe('D');
    expect(it0.name).toBe('Bulgarian split squat jump');
    const slot = cfg.slots.bss_jump!;
    expect(slot.cue).toMatch(/Bodyweight, shoes on/);
    expect(slot.cue).toMatch(/hold until you are fully still/);
    expect(slot.cue).toMatch(/End the set if the hip drops or the knee caves in/);
    expect(slot.swaps).toEqual(['Split squat jump, back foot on the floor']);
    const before = structuredClone(INITIAL_STATE);
    const r = update(before, { kind: 'fixed', slot: 'bss_jump', date: '2026-12-31', done: true } as AnyLog, cfg);
    expect({ ...r.state, log: [] }).toEqual({ ...before, log: [] });
    expect(r.state.log).toHaveLength(1);
  });

  it('the explosive DB push press keeps one record whichever day it is on', () => {
    const s1 = update(INITIAL_STATE, { kind: 'explosive', slot: 'db_pp_explosive', date: '2026-12-31', load: 14, sets_done: 3, cut: false }, cfg).state;
    const day2 = itemOf(session(s1, '2027-01-07', 2), 'db_pp_explosive').prescription;
    expect(day2).toMatchObject({ kind: 'explosive', load: 14 });
    const day1Block4 = itemOf(session(s1, '2027-02-01', 1), 'db_pp_explosive').prescription;
    expect(day1Block4).toMatchObject({ kind: 'explosive', load: 14 });
  });

  it('minutes: about 65 on Day 1 and about 73 on Day 2 in weeks 16 to 19; 68 in week 15 and in Block 4 (A.50)', () => {
    for (const [date, day, min] of [
      ['2026-12-23', 1, 68], ['2026-12-25', 2, 68],
      ['2026-12-28', 1, 65], ['2026-12-31', 2, 73], ['2027-01-24', 1, 65], ['2027-01-24', 2, 73],
      ['2027-01-25', 1, 68], ['2027-01-28', 2, 68], ['2027-02-25', 2, 68],
    ] as const) expect(session(INITIAL_STATE, date, day).target_min, `${date} day ${day}`).toBe(min);
    expect(cfg.budget_min.normal).toBe(80);
  });

  it('the seated abduction pairs with the Romanian deadlift on Day 1; the split squat stands alone on Day 2', () => {
    const shape = (date: string, day: 1 | 2): unknown[] => session(INITIAL_STATE, date, day).blocks.map((b) => [b.items.map((i) => (i.kind === 'slot' ? i.slot : i.name)), b.superset ?? false]);
    for (const date of ['2026-12-28', '2027-01-04', '2027-01-24']) {
      const d1 = shape(date, 1);
      expect(d1.slice(-4), date).toEqual([[['front_squat'], false], [['db_rdl', 'seated_abduction'], true], [['db_pp_strength', 'pull_up'], true], [['spanish_squat_iso'], false]]);
      const s1 = session(INITIAL_STATE, date, 1);
      expect(itemOf(s1, 'db_rdl').template).toMatchObject({ sets: 2, reps: 6 });
      expect(itemOf(s1, 'seated_abduction').template).toEqual({ sets: 2, note: 'Moved here from Day 2 for weeks 16 to 19. Alternate it with the Romanian deadlift.' });
      expect(itemOf(s1, 'seated_abduction').prescription).toMatchObject({ kind: 'slot', reps: 8 });
      const d2 = shape(date, 2);
      expect(d2.slice(-3, -1), date).toEqual([[['deadlift'], false], [['bss'], false]]);
      expect(itemOf(session(INITIAL_STATE, date, 2), 'bss').template).toMatchObject({ sets: 2, per_side: true });
      expect(ids(session(INITIAL_STATE, date, 2))).not.toContain('seated_abduction');
    }
    for (const date of ['2026-12-23', '2027-01-25', '2027-02-08']) {
      expect(shape(date, 1), date).toContainEqual([['db_rdl'], false]);
      expect(shape(date, 2), date).toContainEqual([['bss', 'seated_abduction'], true]);
    }
  });

  it('the saved plan carries the new pairing, and the abduction keeps one record across the move', () => {
    const plan = planSnapshot(session(INITIAL_STATE, '2026-12-28', 1), cfg);
    const rdl = plan.items.find((i) => i.slot === 'db_rdl')!;
    const abd = plan.items.find((i) => i.slot === 'seated_abduction')!;
    expect([rdl.superset, abd.superset, abd.block]).toEqual([true, true, rdl.block]);
    expect(planSnapshot(session(INITIAL_STATE, '2026-12-31', 2), cfg).items.find((i) => i.slot === 'bss')!.superset).toBeUndefined();
    const s1 = update(INITIAL_STATE, { kind: 'slot', slot: 'seated_abduction', date: '2026-12-22', load: 50, sets_done: 2, last_set: { reps: 9, rir: 1 } } as AnyLog, cfg).state;
    for (const [date, day] of [['2026-12-28', 1], ['2027-01-28', 2]] as const) expect(itemOf(session(s1, date, day), 'seated_abduction').prescription, date).toMatchObject({ load: 50 });
  });

  it('if a lift opens the block in these weeks, the test-single trims still find their items (A.34)', () => {
    const s = structuredClone(INITIAL_STATE);
    for (const l of ['front_squat', 'deadlift'] as const) Object.assign(s.lifts[l], { last_mesocycle: 'M2', last_logged: '2026-12-15', entered_on: '2026-11-09' });
    const d1 = session(s, '2026-12-28', 1);
    expect(d1.audit_trims).toBeTruthy();
    expect(['db_rdl', 'seated_abduction', 'db_pp_strength', 'pull_up'].map((x) => itemOf(d1, x).template.sets)).toEqual([2, 2, 2, 2]);
    const d2 = session(s, '2026-12-31', 2);
    expect(['bss', 'landmine_strict_press', 'cs_row'].map((x) => itemOf(d2, x).template.sets)).toEqual([2, 2, 2]);
  });

  it('Block 3 has its own running-long and short-session lines; the other lines are as they were', () => {
    expect(cfg.text!.session_note_day1_M3).toBe('Running long? First drop the pull-up to 2 sets, then leave it out. The push press never drops below 1 set. Never cut the jumps, the front squat, the Romanian deadlift or the abduction.');
    expect(cfg.text!.session_note_day2_M3).toBe('Running long? First drop the row to 2 sets, then leave it out. Then swap the split squat for the hack squat. Never cut the jump shrug, the deadlift or the press.');
    expect(cfg.text!.short_day1_M3).toBe('Only 45 to 50 minutes? Keep the jump test, drop jumps, trap-bar jumps, front squat, the dumbbell Romanian deadlift with the seated abduction, and 1 set of the push press. Everything else goes this time; skip it with Time as the reason.');
    expect(cfg.text!.short_day2_M3).toBe('Only 45 to 50 minutes? Keep the jump shrug, the light push press at 2 sets, the deadlift, the split squat, and the strict press at 2 sets. The split squat jump and the row go this time; skip them with Time as the reason.');
    for (const [k, v] of Object.entries(old.text!)) if (k !== 'note') expect(cfg.text![k], k).toBe(v);
    expect(Object.keys(cfg.text!).filter((k) => !(k in old.text!)).sort()).toEqual(['session_note_day1_M3', 'session_note_day2_M3', 'short_day1_M3', 'short_day2_M3']);
  });
});

describe('the jump shrug holds its load from week 16 (A.49)', () => {
  const week15 = update(update(INITIAL_STATE, shrug('2026-12-14', 60, false, 4), cfg).state, shrug('2026-12-22', 60, false, 4), cfg);

  it('up to week 15 it counts clean sessions as before', () => {
    expect((week15.outcome as ExplosiveOutcome).rule).toBe('clean');
    expect(week15.state.explosive!.jump_shrug).toEqual({ load: 60, clean_streak: 1 });
    const p = itemOf(session(week15.state, '2026-12-25', 2), 'jump_shrug').prescription;
    expect(p).toMatchObject({ kind: 'explosive', load: 60, increment_kg: 2.5, streak_needed: 2 });
    expect(p.kind === 'explosive' && p.held).toBeUndefined();
  });

  it('from week 16 a clean session steps nothing; the banked count is left as it is', () => {
    let s = week15.state;
    for (const date of ['2026-12-31', '2027-01-07', '2027-01-14', '2027-01-28', '2027-02-11']) {
      const r = update(s, shrug(date, 60), cfg);
      expect((r.outcome as ExplosiveOutcome).rule, date).toBe('held');
      expect(r.explanation.summary, date).toBe('Jump shrug: 60.0 → 60.0 kg (held).');
      s = r.state;
    }
    expect(s.explosive!.jump_shrug).toEqual({ load: 60, clean_streak: 1 });
  });

  it('under config v1.13 the same sessions would have added weight', () => {
    const r = update(week15.state, shrug('2026-12-31', 60), old);
    expect((r.outcome as ExplosiveOutcome).rule).toBe('step');
    expect(r.state.explosive!.jump_shrug!.load).toBe(62.5);
  });

  it('a held week is prescribed without a step on offer', () => {
    const p = itemOf(session(week15.state, '2026-12-31', 2), 'jump_shrug').prescription;
    expect(p).toMatchObject({ kind: 'explosive', load: 60, held: true });
    expect(p.kind === 'explosive' && p.increment_kg).toBeUndefined();
    expect(p.kind === 'explosive' && p.notes.join(' ')).toMatch(/Load held from programme week 16: no more weight is added\./);
  });

  it('a different logged weight is still taken, and a cut set still restarts the count', () => {
    const changed = update(week15.state, shrug('2026-12-31', 57.5), cfg);
    expect((changed.outcome as ExplosiveOutcome).rule).toBe('changed');
    expect(changed.state.explosive!.jump_shrug).toEqual({ load: 57.5, clean_streak: 0 });
    const cut = update(week15.state, shrug('2026-12-31', 60, true), cfg);
    expect((cut.outcome as ExplosiveOutcome).rule).toBe('cut');
    expect(cut.state.explosive!.jump_shrug).toEqual({ load: 60, clean_streak: 0 });
  });

  it('no other slot is held', () => {
    expect(Object.values(cfg.slots).filter((s) => s.hold_from_week !== undefined).map((s) => s.id)).toEqual(['jump_shrug']);
    expect(cfg.slots.jump_shrug!.hold_from_week).toBe(16);
  });
});

describe('which day a logged item belongs to, when only that item was logged (A.48)', () => {
  const dayOf = (slot: string, date: string, config: ProgrammeConfig = cfg): 1 | 2 | undefined => {
    const log: AnyLog = { kind: 'skip', slot, date, reason: 'time' } as AnyLog;
    return dayFor(replay(INITIAL_STATE, update(INITIAL_STATE, log, config).state.log, config).steps, date, config);
  };

  it('the explosive DB push press reads as Day 1 in week 15 and Block 4, and Day 2 in weeks 16 to 19', () => {
    expect(dayOf('db_pp_explosive', '2026-12-23')).toBe(1);
    expect(dayOf('db_pp_explosive', '2026-12-31')).toBe(2);
    expect(dayOf('db_pp_explosive', '2027-01-21')).toBe(2);
    expect(dayOf('db_pp_explosive', '2027-02-01')).toBe(1);
    expect(dayOf('bss_jump', '2026-12-31')).toBe(2);
  });

  it('the seated abduction reads as Day 2 in week 15 and Block 4, and Day 1 in weeks 16 to 19', () => {
    expect(dayOf('seated_abduction', '2026-12-25')).toBe(2);
    expect(dayOf('seated_abduction', '2026-12-28')).toBe(1);
    expect(dayOf('seated_abduction', '2027-01-24')).toBe(1);
    expect(dayOf('seated_abduction', '2027-01-28')).toBe(2);
    expect(dayOf('seated_abduction', '2027-02-18')).toBe(2);
    expect(dayOf('db_rdl', '2026-12-28')).toBe(1);
    expect(dayOf('bss', '2026-12-31')).toBe(2);
  });

  it('every other slot reads as it did under config v1.13, on every week', () => {
    for (const date of dates('2026-09-14', '2027-03-07').filter((_, i) => i % 7 === 0)) {
      const held = date >= '2026-12-28' && date <= '2027-01-24';
      for (const slot of Object.keys(old.slots)) {
        if ((slot === 'db_pp_explosive' || slot === 'seated_abduction') && held) continue;
        expect(dayOf(slot, date), `${slot} ${date}`).toBe(dayOf(slot, date, old));
      }
    }
  });
});

describe('the new fields are checked when a config is read', () => {
  const bad = (mut: (c: Record<string, any>) => void): unknown => {
    const c = structuredClone(cfg) as unknown as Record<string, any>;
    mut(c);
    return c;
  };
  const day2 = (c: Record<string, any>): Record<string, any>[] => c.templates.M34.day2.blocks[1].items;

  it('from_week after until_week is refused (A.48)', () => {
    expect(() => parseProgrammeConfig(bad((c) => { day2(c)[1]!.from_week = 20; }))).toThrow(/from_week 20 is after until_week 19/);
    expect(() => parseProgrammeConfig(bad((c) => { day2(c)[1]!.from_week = 0; }))).toThrow(/from_week/);
  });
  it('hold_from_week on a slot that carries no load is refused (A.49)', () => {
    expect(() => parseProgrammeConfig(bad((c) => { c.slots.skater_bound.hold_from_week = 16; }))).toThrow(/only a carry-load slot can hold its load/);
  });
  it('target_min_by_week takes week spans only (A.50)', () => {
    expect(() => parseProgrammeConfig(bad((c) => { c.templates.M34.day2.target_min_by_week = { sixteen: 77 }; }))).toThrow(/week span/);
  });
  it('the config as shipped round-trips through the parser', () => {
    expect(parseProgrammeConfig(JSON.parse(JSON.stringify(cfg)))).toEqual(cfg);
  });
});

describe('config v1.14 changes nothing else (rationale v3.12)', () => {
  it('every session before week 16 is prescribed exactly as under config v1.13, and from week 20 only the jump shrug step on offer differs', () => {
    const logged = update(update(INITIAL_STATE, shrug('2026-12-14', 60, false, 4), cfg).state, { kind: 'explosive', slot: 'db_pp_explosive', date: '2026-12-21', load: 14, sets_done: 3, cut: false }, cfg).state;
    for (const state of [INITIAL_STATE, logged]) {
      for (const date of dates('2026-09-14', '2026-12-27')) {
        for (const day of [1, 2] as const) expect(prescribe(state, cfg, date, day), `${date} day ${day}`).toEqual(prescribe(state, old, date, day));
      }
    }
    // Block 4 and the taper (weeks 20 to 25): the same items, sets, reps and minutes; only the jump shrug's step on offer differs (A.49).
    for (const date of dates('2027-01-25', '2027-03-07')) {
      for (const day of [1, 2] as const) {
        const now = session(logged, date, day);
        const was = session(logged, date, day, old);
        expect(now.target_min, date).toBe(was.target_min);
        const shape = (x: Session): unknown[] => x.blocks.map((b) => ({ ...b, items: b.items.map((i) => (i.kind === 'slot' ? [i.slot, i.template] : i.name)) }));
        expect(shape(now), `${date} day ${day}`).toEqual(shape(was));
        for (const i of slotsOf(now)) if (i.slot !== 'jump_shrug') expect(i.prescription, `${date} ${i.slot}`).toEqual(itemOf(was, i.slot).prescription);
      }
    }
  });

  it('Blocks 1 and 2, the taper, every engine number and every older slot are as in config v1.13', () => {
    const a = structuredClone(cfg) as unknown as Record<string, any>;
    const b = structuredClone(old) as unknown as Record<string, any>;
    for (const k of ['M1', 'M2', 'TAPER']) expect(a.templates[k], k).toEqual(b.templates[k]);
    expect(a.templates_before).toEqual(b.templates_before);
    for (const k of ['mesocycles', 'freeze', 'ladder', 'wave', 'tissue_check', 'phase_tests', 'audit_trims', 'boundary_singles_on_entering', 'rir_step', 'equipment', 'instruments', 'athlete', 'budget_min']) expect(a[k], k).toEqual(b[k]);
    expect(Object.keys(a.slots).filter((k) => !(k in b.slots))).toEqual(['bss_jump']);
    for (const [id, slot] of Object.entries(b.slots)) {
      if (id === 'jump_shrug') expect({ ...a.slots[id], progress: undefined, hold_from_week: undefined }).toEqual({ ...(slot as object), progress: undefined });
      else expect(a.slots[id], id).toEqual(slot);
    }
    // Blocks 3 and 4: outside the explosive block (1) and the hip block (3), now one copy per week window, nothing is touched.
    for (const d of ['day1', 'day2']) {
      const was = b.templates.M34[d].blocks as unknown[];
      const now = a.templates.M34[d].blocks as { items: { slot: string }[] }[];
      expect(now, d).toHaveLength(was.length + 2);
      expect([now[0], now[2], ...now.slice(6)], d).toEqual([was[0], was[2], ...was.slice(4)]);
      const hip = d === 'day1' ? [['db_rdl'], ['db_rdl', 'seated_abduction'], ['db_rdl']] : [['bss', 'seated_abduction'], ['bss'], ['bss', 'seated_abduction']];
      expect(now.slice(3, 6).map((x) => x.items.map((i) => i.slot)), d).toEqual(hip);
      expect(a.templates.M34[d].target_min, d).toBe(b.templates.M34[d].target_min);
    }
  });

  it('in weeks 16 to 19 everything but the explosive items and the abduction is as under config v1.13', () => {
    const moved = new Set(['jump_shrug', 'bss_jump', 'db_pp_explosive', 'seated_abduction']);
    for (const date of dates('2026-12-28', '2027-01-24')) {
      for (const day of [1, 2] as const) {
        const rest = (c: ProgrammeConfig): SessionSlotItem[] => slotsOf(session(INITIAL_STATE, date, day, c)).filter((i) => !moved.has(i.slot));
        expect(rest(cfg), `${date} day ${day}`).toEqual(rest(old));
      }
    }
  });

  it('a log made before this release replays to the same state under either config', () => {
    const raw: unknown[] = [];
    let s: State = structuredClone(INITIAL_STATE);
    const more: AnyLog[] = [shrug('2026-11-10', 60, false, 3), shrug('2026-11-17', 60, false, 3), shrug('2026-11-24', 60, false, 3), shrug('2026-12-15', 65, false, 3), shrug('2026-12-22', 67.5, false, 4), { kind: 'skip', slot: 'db_pp_explosive', date: '2026-12-21', reason: 'time' } as AnyLog];
    for (const l of [...ATHLETE_SHAPED_LOGS, ...more]) {
      s = update(s, l, old).state;
    }
    raw.push(...s.log);
    const a = replay(INITIAL_STATE, raw, cfg).state;
    const b = replay(INITIAL_STATE, raw, old).state;
    expect(a).toEqual(b);
    expect(a.explosive!.jump_shrug).toEqual({ load: 67.5, clean_streak: 0 });
  });
});
