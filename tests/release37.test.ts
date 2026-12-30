/**
 * Release 3.7 (config v1.13, engine_spec_v1_13.md A.47, design rationale
 * v3.10, upper-body review v1): Blocks 3 and 4 and the taper. Day 2 drops
 * the landmine clean and push press and the overhead carry and pairs a
 * strict press with the row; on B weeks (programme weeks 16, 18, 20, 22, 24)
 * the press item is a different slot with its own load record (A.47), and
 * the main lifts are triples (A.46). The Spanish squat holds close Day 1.
 * Synthetic data only. Vectors: engine_test_vectors_v1_13.json
 * `alternate_weeks`, `templates`, `audit_trims`.
 */
import { describe, expect, it } from 'vitest';
import v112 from '../spec/programme_config_v1_12.json';
import v113 from '../spec/programme_config_v1_13.json';
import { INITIAL_STATE, PROGRAMME_CONFIG as cfg, TEST_VECTORS as V } from '../src/config/load';
import type { State, StatePatch } from '../src/config/types';
import { ConfigError, parseProgrammeConfig } from '../src/config/validate';
import { prescribe, update } from '../src/engine';
import type { AnyLog, LiftPrescription, Session, SessionSlotItem } from '../src/engine';

function patched(patch?: StatePatch): State {
  const s = structuredClone(INITIAL_STATE) as unknown as Record<string, unknown>;
  const merge = (into: Record<string, unknown>, from: Record<string, unknown>): void => {
    for (const [k, v] of Object.entries(from)) {
      if (v !== null && typeof v === 'object' && !Array.isArray(v) && into[k] !== null && typeof into[k] === 'object' && !Array.isArray(into[k])) merge(into[k] as Record<string, unknown>, v as Record<string, unknown>);
      else into[k] = structuredClone(v);
    }
  };
  if (patch) merge(s, patch);
  return s as unknown as State;
}

function session(state: State, date: string, day: 1 | 2): Session {
  const s = prescribe(state, cfg, date, day);
  if (s.kind !== 'session') throw new Error(`refer: ${s.reason}`);
  return s;
}

function slotsOf(s: Session): SessionSlotItem[] {
  return s.blocks.flatMap((b) => b.items.filter((it): it is SessionSlotItem => it.kind === 'slot'));
}

function itemOf(s: Session, slot: string): SessionSlotItem {
  const it = slotsOf(s).find((i) => i.slot === slot);
  if (!it) throw new Error(`${slot} not in the session`);
  return it;
}

function liftOf(s: Session, slot: string): LiftPrescription {
  const p = itemOf(s, slot).prescription;
  if (p.kind !== 'lift') throw new Error(`${slot} is not a lift`);
  return p;
}

function apply(logs: AnyLog[], from: State = INITIAL_STATE): State {
  let s = structuredClone(from);
  for (const l of logs) s = update(s, l, cfg).state;
  return s;
}

const A = V.alternate_weeks!;
const NEW = A.items.filter((v) => v.date >= '2026-12-21');

describe('B weeks in Blocks 3 and 4: main lifts (A.46)', () => {
  for (const v of A.prescribe.filter((x) => x.date >= '2026-12-21')) {
    it(v.name, () => {
      const p = liftOf(session(patched(v.state_patch), v.date, v.day), v.lift);
      expect(p.mode).toBe(v.expect.mode);
      expect(p.load).toBe(v.expect.load);
      expect(p.sets).toBe(v.expect.sets);
      expect(p.sets_max ?? null).toBe(v.expect.sets_max);
      expect(p.reps).toBe(v.expect.reps);
      expect(p.single_suggested !== undefined).toBe(v.expect.single);
    });
  }
});

describe('B weeks in Blocks 3 and 4: session items, including the stand-in slot (A.47)', () => {
  it('has vectors for every new case', () => expect(NEW.length).toBeGreaterThanOrEqual(9));
  for (const v of NEW) {
    it(v.name, () => {
      const it = itemOf(session(patched(), v.date, v.day), v.slot);
      const t = it.template;
      expect(t.reps ?? null).toBe(v.expect.reps);
      expect(t.variant ?? null).toBe(v.expect.variant);
      if (v.expect.note_prefix === null) expect(t.note).toBeUndefined();
      else expect(t.note?.startsWith(v.expect.note_prefix), t.note).toBe(true);
      expect(t.alternate === true).toBe(v.expect.alternate);
    });
  }

  it('the B weeks are 16, 18, 20, 22 and 24, the even weeks of Blocks 3 and 4, on the five agreed items', () => {
    const found: string[] = [];
    const t = cfg.templates.M34!;
    for (const d of [t.day1, t.day2]) for (const b of d!.blocks) for (const it of b.items) if (typeof it !== 'string' && it.alternate) found.push(`${it.slot}:${it.alternate.weeks.join(',')}`);
    // config v1.16 (rationale v3.13) keeps one copy of the press and the row for each week window, all with the same B weeks.
    expect([...new Set(found)].sort()).toEqual(['cs_row:16,18,20,22,24', 'db_strict_press:16,18,20,22,24', 'deadlift:16,18,20,22,24', 'front_squat:16,18,20,22,24', 'pull_up:16,18,20,22,24']);
    expect(cfg.mesocycles.find((m) => m.id === 'M3')!.weeks).toEqual([15, 19]);
    expect(cfg.mesocycles.find((m) => m.id === 'M4')!.weeks).toEqual([20, 24]);
  });

  it('on a B week the press item is the landmine press and the dumbbell press is absent, and the reverse on an A week', () => {
    const b = slotsOf(session(patched(), '2026-12-31', 2)).map((i) => i.slot);
    // config v1.16 (rationale v3.13): in weeks 17 to 19 the strict press is on Day 1, so the A week read here is week 21.
    const a = slotsOf(session(patched(), '2027-02-04', 2)).map((i) => i.slot);
    expect(b).toContain('landmine_strict_press');
    expect(b).not.toContain('db_strict_press');
    expect(a).toContain('db_strict_press');
    expect(a).not.toContain('landmine_strict_press');
    for (const s of [b, a]) for (const gone of ['landmine_cpp', 'oh_carry', 'landmine_press']) expect(s).not.toContain(gone);
  });
});

describe('the two strict presses keep separate records and step after one session (A.47, rationale v3.10)', () => {
  const dbLog = (date: string, load: number, reps: number): AnyLog => ({ kind: 'slot', slot: 'db_strict_press', date, load, sets_done: 3, last_set: { reps, rir: 0 } } as AnyLog);
  const lmLog = (date: string, load: number, reps: number): AnyLog => ({ kind: 'slot', slot: 'landmine_strict_press', date, load, sets_done: 3, last_set: { reps, rir: 0 } } as AnyLog);

  it('the first logged session sets each load; neither touches the other or the Block 1 landmine press', () => {
    const before = patched({ accessories: { landmine_press: { load: 25, streak_up: 0, streak_down: 0 } } } as unknown as StatePatch);
    const s = apply([dbLog('2026-12-24', 20, 7), lmLog('2026-12-31', 25, 7)], before);
    expect(s.accessories.db_strict_press?.load).toBe(20);
    expect(s.accessories.landmine_strict_press?.load).toBe(25);
    expect(s.accessories.landmine_press).toEqual(before.accessories.landmine_press);
  });

  it('dumbbell strict press: one session at 8 steps it up 2 kg per hand', () => {
    const s = apply([dbLog('2026-12-24', 20, 7), dbLog('2027-01-07', 20, 8)]);
    expect(s.accessories.db_strict_press?.load).toBe(22);
  });

  it('landmine press, no leg drive: one session at 8 steps it up 2.5 kg', () => {
    const s = apply([lmLog('2026-12-31', 25, 7), lmLog('2027-01-14', 25, 8)]);
    expect(s.accessories.landmine_strict_press?.load).toBe(27.5);
  });

  it('a B week shows the landmine press at its own load, with the 25 kg start hint before it is logged', () => {
    const p = itemOf(session(patched(), '2026-12-31', 2), 'landmine_strict_press').prescription;
    expect(p).toMatchObject({ kind: 'slot', load: null, reps: 6 });
    expect(cfg.slots.landmine_strict_press!.start_hint_kg).toBe(25);
    const logged = apply([lmLog('2026-12-31', 25, 7)]);
    // config v1.16 (rationale v3.13): the next B week with the press on Day 2 is week 20; in week 18 it is on Day 1, at the same load.
    expect(itemOf(session(logged, '2027-01-28', 2), 'landmine_strict_press').prescription).toMatchObject({ kind: 'slot', load: 25, reps: 6 });
    expect(itemOf(session(logged, '2027-01-14', 1), 'landmine_strict_press').prescription).toMatchObject({ kind: 'slot', load: 25, reps: 6 });
  });
});

describe('the rest of the approved changes', () => {
  it('Day 1: the Spanish squat holds close the session, 4 holds of about 10 s', () => {
    for (const date of ['2026-12-21', '2026-12-28', '2027-02-15']) {
      const items = slotsOf(session(patched(), date, 1));
      const last = items[items.length - 1]!;
      expect(last.slot, date).toBe('spanish_squat_iso');
      expect(last.template).toMatchObject({ sets: 4, secs: 10 });
    }
    expect(cfg.slots.spanish_squat_iso!.cue).toBe('4 hard holds of about 10 seconds, at the end of the session.');
  });

  it('Day 2: strict press 3 sets with the row 3 sets, as a superset, after the split squat and abduction', () => {
    // config v1.16 (rationale v3.13): in weeks 17 to 19 the strict press is on Day 1 and the row stands alone, so this reads week 21, an A week in Block 4.
    const s = session(patched({ lifts: { deadlift: { last_mesocycle: 'M4', last_logged: '2027-02-01', entered_on: '2027-01-28' } } } as StatePatch), '2027-02-04', 2);
    const upper = s.blocks.find((b) => b.upper)!;
    expect(upper.superset).toBe(true);
    expect(upper.items.map((i) => (i.kind === 'slot' ? [i.slot, i.template.sets] : i.name))).toEqual([['db_strict_press', 3], ['cs_row', 3]]);
    // config v1.14 (rationale v3.12): week 16 reads about 73 min on Day 2; week 15 and Block 4 keep 68.
    expect(s.target_min).toBe(68);
    expect(session(patched(), '2026-12-31', 2).target_min).toBe(73);
    expect(session(patched(), '2026-12-25', 2).target_min).toBe(68);
    expect(session(patched(), '2027-02-04', 2).target_min).toBe(68);
  });

  it('the running-long and short-session lines follow the approved cut order', () => {
    const text = cfg.text!;
    expect(text.session_note_day1).toContain('First drop the pull-up to 2 sets, then leave it out. The push press never drops below 1 set.');
    expect(text.session_note_day2).toContain('First drop the row to 2 sets, then leave it out. Then swap the split squat for the hack squat.');
    expect(text.session_note_day2).toContain('the press');
    expect(text.short_day2).not.toMatch(/landmine clean|carry/);
    // Blocks 1 and 2 keep their own v1.12 lines (ui §36).
    const old = parseProgrammeConfig(v112 as unknown).text!;
    for (const m of ['M1', 'M2']) for (const k of ['session_note_day1', 'session_note_day2', 'short_day1', 'short_day2']) expect(text[`${k}_${m}`], `${k}_${m}`).toBe(old[k]!.replace(/skip (it|them) with Time as the reason\./, 'skip $1 and pick Out of time.') /* config v1.15 names the button */);
  });

  it('a B-week landmine press cannot be named on a main lift or across slot classes', () => {
    const bad = (mut: (c: Record<string, any>) => void): unknown => {
      const c = structuredClone(cfg) as unknown as Record<string, any>;
      mut(c);
      return c;
    };
    const press = (c: Record<string, any>) => c.templates.M34.day2.blocks.find((b: { upper?: boolean }) => b.upper).items[0];
    const lift = (c: Record<string, any>) => c.templates.M34.day2.blocks.flatMap((b: { items: unknown[] }) => b.items).find((i: { slot?: string }) => i.slot === 'deadlift');
    expect(() => parseProgrammeConfig(bad((c) => { press(c).alternate.slot = 'no_such_slot'; }))).toThrow(ConfigError);
    expect(() => parseProgrammeConfig(bad((c) => { press(c).alternate.slot = 'seated_abduction'; }))).toThrow(/class/);
    expect(() => parseProgrammeConfig(bad((c) => { lift(c).alternate.slot = 'front_squat'; }))).toThrow(/main lift/);
  });
});

describe('config v1.13 changes nothing else (rationale v3.10)', () => {
  it('Block 1 and Block 2 templates, every engine number and every older slot are as in config v1.12', () => {
    const old = parseProgrammeConfig(v112 as unknown) as unknown as Record<string, any>;
    // Pinned to config v1.13, the release this checks (v1.14 is checked against v1.13 in release38.test.ts).
    const now = parseProgrammeConfig(v113 as unknown) as unknown as Record<string, any>;
    expect(now.templates.M1).toEqual(old.templates.M1);
    expect(now.templates.M2).toEqual(old.templates.M2);
    expect(now.templates_before).toEqual(old.templates_before);
    for (const k of ['mesocycles', 'freeze', 'ladder', 'wave', 'tissue_check', 'phase_tests', 'audit_trims', 'boundary_singles_on_entering', 'rir_step', 'equipment', 'instruments', 'athlete', 'budget_min']) expect(now[k], k).toEqual(old[k]);
    const added = Object.keys(now.slots).filter((k) => !(k in old.slots)).sort();
    expect(added).toEqual(['db_strict_press', 'landmine_strict_press']);
    for (const [id, slot] of Object.entries(old.slots)) {
      if (id === 'spanish_squat_iso') expect({ ...(now.slots[id] as object), cue: undefined }).toEqual({ ...(slot as object), cue: undefined });
      else expect(now.slots[id], id).toEqual(slot);
    }
  });
});
