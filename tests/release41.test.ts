/**
 * Release 4.1 (config v1.16, design rationale v3.13, ui_spec_v1_14.md §55):
 * the three overhead presses change day in programme weeks 17 to 19.
 * Day 1 gets the light (explosive) push press back with the jumps, and its
 * upper pair is the strict press with the pull-up (the one-arm landmine press
 * in week 18). Day 2 runs the heavy push press as its own block before the
 * deadlift, and the row stands alone. Week 16 and everything outside weeks
 * 17 to 19 read exactly as under config v1.15. No engine rule changes: the
 * template uses A.47 (alternate.slot), A.48 (from_week, until_week) and A.50
 * (target_min_by_week) as they stand. One interface rule is new: a
 * running-long or short-session line may be keyed by a span of weeks.
 * Synthetic data only. Vectors: engine_test_vectors_v1_16.json `templates`,
 * `audit_trims`, `alternate_weeks.items`.
 */
import { describe, expect, it } from 'vitest';
import v115 from '../spec/programme_config_v1_15.json';
import v116 from '../spec/programme_config_v1_16.json';
import vec115 from '../spec/engine_test_vectors_v1_15.json';
import vec116 from '../spec/engine_test_vectors_v1_16.json';
import pkg from '../package.json';
import { INITIAL_STATE, PROGRAMME_CONFIG, TEST_VECTORS } from '../src/config/load';
import type { ProgrammeConfig, State } from '../src/config/types';
import { parseProgrammeConfig, parseTestVectors } from '../src/config/validate';
import { planSnapshot, prescribe, replay, update } from '../src/engine';
import type { AnyLog, Session, SessionDay, SessionSlotItem } from '../src/engine';
import { allDifferences, buildHistory, dayFor, historyLines, lastSessionOfDay, recordOf, sessionsFrom, timeLines } from '../src/ui/model';
import { ATHLETE_SHAPED_LOGS } from './fixtures/athleteShaped';
import { threeBlocksState } from './fixtures/threeBlocks';

const old: ProgrammeConfig = parseProgrammeConfig(v115 as unknown);
const cfg: ProgrammeConfig = parseProgrammeConfig(v116 as unknown);

function session(state: State, date: string, day: SessionDay, config: ProgrammeConfig = cfg): Session {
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
/** Each block as its items and whether they are alternated. */
const shape = (s: Session): [string[], boolean][] => s.blocks.map((b) => [b.items.map((i) => (i.kind === 'slot' ? i.slot : i.name)), b.superset ?? false]);

function dates(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** Both main lifts already inside Block 3, so no session is a test-single day. */
function inBlock3(): State {
  const s = structuredClone(INITIAL_STATE);
  for (const l of ['front_squat', 'deadlift'] as const) Object.assign(s.lifts[l], { last_mesocycle: 'M3', last_logged: '2026-12-24', entered_on: '2026-12-21' });
  return s;
}
/** Both main lifts already inside Block 4. */
function inBlock4(): State {
  const s = structuredClone(INITIAL_STATE);
  for (const l of ['front_squat', 'deadlift'] as const) Object.assign(s.lifts[l], { last_mesocycle: 'M4', last_logged: '2027-01-25', entered_on: '2027-01-25' });
  return s;
}
/** A lift that has not yet entered the block it is dated in: its next session is a test-single day (A.34). */
function entering(lift: 'front_squat' | 'deadlift', from: 'M2' | 'M3', lastLogged: string): State {
  const s = structuredClone(INITIAL_STATE);
  Object.assign(s.lifts[lift], { last_mesocycle: from, last_logged: lastLogged, entered_on: from === 'M2' ? '2026-11-09' : '2026-12-21' });
  return s;
}

/** Log a whole session the way the app does: a start with the plan as shown, each item, a finish. Invented numbers. */
function logSession(state: State, config: ProgrammeConfig, date: string, day: SessionDay, opts: { only?: string[]; reps?: Record<string, number> } = {}): State {
  let s = state;
  const put = (l: AnyLog): void => { s = update(s, l, config).state; };
  const plan = session(s, date, day, config);
  put({ kind: 'session_start', date, day, at: `${date}T10:30:00.000Z`, plan: planSnapshot(plan, config) });
  for (const it of slotsOf(plan)) {
    if (opts.only && !opts.only.includes(it.slot)) continue;
    const p = it.prescription;
    if (p.kind === 'lift') put({ kind: 'barbell', lift: p.lift, date, mode: p.mode, prescribed: { load: p.load, reps: p.reps, sets: p.sets }, last_set: { load: p.load, reps: p.reps, rir: 3 }, missed: false });
    else if (p.kind === 'slot') put({ kind: 'slot', slot: it.slot, date, load: p.load ?? p.start_hint_kg ?? 20, sets_done: it.template.sets ?? 3, last_set: { reps: opts.reps?.[it.slot] ?? Number(p.target_reps ?? p.reps), rir: 1 }, ...(p.target_reps !== undefined ? { target_reps: p.target_reps } : {}) });
    else if (p.kind === 'explosive') put({ kind: 'explosive', slot: it.slot, date, load: p.load ?? 14, sets_done: it.template.sets ?? 3, cut: false });
    else if (p.kind === 'fixed') put({ kind: 'fixed', slot: it.slot, date, done: true });
  }
  put({ kind: 'session_end', date, day, at: `${date}T11:40:00.000Z`, minutes: 70 });
  return s;
}

const WEEK_16 = ['2026-12-28', '2026-12-31', '2027-01-03'];
const WEEKS_17_TO_19 = { 17: ['2027-01-04', '2027-01-07', '2027-01-10'], 18: ['2027-01-11', '2027-01-14', '2027-01-17'], 19: ['2027-01-18', '2027-01-21', '2027-01-24'] } as const;
const IN_FORCE = Object.values(WEEKS_17_TO_19).flat();

const LIGHT_NOTE = 'Back on Day 1 for weeks 17 to 19. Use the same light pair every week; about 20 kg per hand is a sensible start. Every rep fast.';
const DAY1_PRESS = 'On Day 1 for weeks 17 to 19, alternated with the pull-up. ';
const HEAVY_NOTE = 'On Day 2 for weeks 17 to 19, before the deadlift. Rest 2 to 3 minutes between the two sets. First set with 1 to 2 left; last set to the last good rep.';

const LINES = {
  long1: 'Running long? First drop the pull-up to 2 sets, then leave it out. The strict press never drops below 2 sets. Never cut the jumps, the light push press, the front squat, the Romanian deadlift or the abduction.',
  long2: 'Running long? First drop the row to 2 sets, then leave it out. Then swap the split squat for the hack squat. The heavy push press never drops below 1 set. Never cut the jump shrug or the deadlift.',
  short1: 'Only 45 to 50 minutes? Keep the jump test, drop jumps, trap-bar jumps, front squat, the dumbbell Romanian deadlift with the seated abduction, and the strict press at 2 sets. Everything else goes this time; skip it and pick Out of time.',
  short2: 'Only 45 to 50 minutes? Keep the jump shrug, 1 set of the heavy push press, the deadlift and the split squat. The split squat jump and the row go this time; skip them and pick Out of time.',
};

describe('the app runs config v1.16 at version 4.1.0', () => {
  it('loads the new config and vectors', () => {
    expect(PROGRAMME_CONFIG).toEqual(cfg);
    expect(cfg.version).toBe('1.16');
    expect(cfg.date).toBe('2026-12-31');
    expect(cfg.governs).toBe('programme_design_rationale_v3_13.md; engine_spec_v1_14.md');
    expect(TEST_VECTORS.version).toBe('1.16');
    expect(TEST_VECTORS.pinned!.default).toBe('programme_config_v1_16.json');
    expect(pkg.version).toBe('4.1.0');
  });
});

describe('week 16 reads exactly as it does under config v1.15', () => {
  const states: [string, State][] = [
    ['nothing logged', INITIAL_STATE],
    ['inside Block 3', inBlock3()],
    ['front squat entering Block 3', entering('front_squat', 'M2', '2026-12-17')],
    ['deadlift entering Block 3', entering('deadlift', 'M2', '2026-12-17')],
    ['fourteen invented weeks', threeBlocksState()],
  ];

  it('both days, every date of the week, from every starting state: the same session to the last field', () => {
    for (const [name, state] of states) for (const date of WEEK_16) for (const day of [1, 2] as const) expect(prescribe(state, cfg, date, day), `${name} ${date} day ${day}`).toEqual(prescribe(state, old, date, day));
  });

  it('Day 1 still has the heavy push press with the pull-up and no light push press; about 65 minutes', () => {
    const s = session(inBlock3(), '2026-12-28', 1);
    expect(shape(s).slice(-4)).toEqual([[['front_squat'], false], [['db_rdl', 'seated_abduction'], true], [['db_pp_strength', 'pull_up'], true], [['spanish_squat_iso'], false]]);
    expect(ids(s)).not.toContain('db_pp_explosive');
    expect(ids(s)).not.toContain('db_strict_press');
    expect(itemOf(s, 'db_pp_strength').template).toEqual({ sets: 2 });
    expect(s.target_min).toBe(65);
  });

  it('Day 2 still has the light push press with the jumps and the landmine press with the row; about 73 minutes', () => {
    const s = session(inBlock3(), '2026-12-31', 2);
    expect(shape(s)).toEqual([[['warmup'], false], [['jump_shrug', 'bss_jump', 'db_pp_explosive'], false], [['deadlift'], false], [['bss'], false], [['landmine_strict_press', 'cs_row'], true]]);
    expect(itemOf(s, 'db_pp_explosive').template.note).toBe('Moved here from Day 1 for weeks 16 to 19. First time: pick a light pair you can drive fast, then keep that pair every week.');
    expect(itemOf(s, 'landmine_strict_press').template.note).toMatch(/^B week: one-arm landmine press, no leg drive/);
    expect(ids(s)).not.toContain('db_pp_strength');
    expect(s.target_min).toBe(73);
  });

  it('the saved plan is the same too', () => {
    for (const day of [1, 2] as const) expect(planSnapshot(session(inBlock3(), '2026-12-31', day), cfg)).toEqual(planSnapshot(session(inBlock3(), '2026-12-31', day, old), old));
  });

  it('the running-long and short-session lines are still Block 3\'s own', () => {
    for (const date of ['2026-12-21', ...WEEK_16]) {
      for (const day of [1, 2] as const) {
        const s = session(inBlock3(), date, day);
        expect(timeLines(cfg, s), `${date} day ${day}`).toEqual({ long: old.text![`session_note_day${day}_M3`], short: old.text![`short_day${day}_M3`] });
        expect(timeLines(cfg, s)).toEqual(timeLines(old, session(inBlock3(), date, day, old)));
      }
    }
  });
});

describe('weeks 17 to 19, Day 1', () => {
  it('order: the jumps, the light push press, the front squat, the Romanian deadlift with the abduction, the strict press with the pull-up, the Spanish squat holds', () => {
    for (const [week, days] of Object.entries(WEEKS_17_TO_19)) {
      const press = week === '18' ? 'landmine_strict_press' : 'db_strict_press';
      for (const date of days) {
        const s = session(inBlock3(), date, 1);
        expect(shape(s), date).toEqual([
          [['warmup_glute_shoulder'], false],
          [['depth_jump', 'skater_bound', 'trap_bar_jump', 'db_pp_explosive'], false],
          [['front_squat'], false],
          [['db_rdl', 'seated_abduction'], true],
          [[press, 'pull_up'], true],
          [['spanish_squat_iso'], false],
        ]);
        expect(s.pre, date).toEqual(['cmj']);
        expect(ids(s), date).not.toContain('db_pp_strength');
      }
    }
  });

  it('the light push press is back with the jumps: 3 sets of 3, with its note', () => {
    for (const date of IN_FORCE) {
      const it0 = itemOf(session(inBlock3(), date, 1), 'db_pp_explosive');
      expect(it0.template, date).toEqual({ sets: 3, reps: 3, note: LIGHT_NOTE });
      expect(it0.log_kind).toBe('explosive');
    }
  });

  it('weeks 17 and 19: the dumbbell strict press, 3 sets, with the pull-up, 3 sets', () => {
    for (const date of [...WEEKS_17_TO_19[17], ...WEEKS_17_TO_19[19]]) {
      const s = session(inBlock3(), date, 1);
      expect(itemOf(s, 'db_strict_press').template, date).toEqual({ sets: 3, note: `${DAY1_PRESS}A week: dumbbells. Next week the one-arm landmine press; each keeps its own load.` });
      expect(itemOf(s, 'db_strict_press').name).toBe(cfg.slots.db_strict_press!.name);
      expect(itemOf(s, 'pull_up').template, date).toEqual({ sets: 3 });
      expect(ids(s)).not.toContain('landmine_strict_press');
    }
  });

  it('week 18, the B week: the one-arm landmine press stands in on Day 1, with its own record; the pull-up is neutral grip; the front squat is triples', () => {
    for (const date of WEEKS_17_TO_19[18]) {
      const s = session(inBlock3(), date, 1);
      const press = itemOf(s, 'landmine_strict_press');
      expect(press.template, date).toEqual({ sets: 3, alternate: true, note: `${DAY1_PRESS}B week: one-arm landmine press, no leg drive, 6 to 8 reps each side. It keeps its own load, so log it here as usual. Dumbbells come back next week.` });
      expect(press.name).toBe(cfg.slots.landmine_strict_press!.name);
      expect(press.log_kind).toBe('slot');
      expect(ids(s)).not.toContain('db_strict_press');
      expect(itemOf(s, 'pull_up').template).toMatchObject({ sets: 3, variant: 'neutral grip', alternate: true });
      expect(itemOf(s, 'front_squat').prescription).toMatchObject({ kind: 'lift', sets: 2, reps: 3 });
    }
    for (const date of [...WEEKS_17_TO_19[17], ...WEEKS_17_TO_19[19]]) expect(itemOf(session(inBlock3(), date, 1), 'front_squat').prescription, date).toMatchObject({ kind: 'lift', sets: 2, reps: 2 });
  });

  it('minutes: about 73 in weeks 17 and 19, about 76 in week 18', () => {
    for (const [week, min] of [[17, 73], [18, 76], [19, 73]] as const) for (const date of WEEKS_17_TO_19[week]) expect(session(inBlock3(), date, 1).target_min, date).toBe(min);
  });

  it('everything else on Day 1 is as under config v1.15', () => {
    const moved = new Set(['db_pp_explosive', 'db_pp_strength', 'db_strict_press', 'landmine_strict_press']);
    for (const date of IN_FORCE) {
      const rest = (c: ProgrammeConfig): SessionSlotItem[] => slotsOf(session(inBlock3(), date, 1, c)).filter((i) => !moved.has(i.slot));
      expect(rest(cfg), date).toEqual(rest(old));
    }
  });
});

describe('weeks 17 to 19, Day 2', () => {
  it('order: the jump shrug and the split squat jump, the heavy push press alone, the deadlift, the split squat alone, the row alone', () => {
    for (const date of IN_FORCE) {
      const s = session(inBlock3(), date, 2);
      expect(shape(s), date).toEqual([
        [['warmup'], false],
        [['jump_shrug', 'bss_jump'], false],
        [['db_pp_strength'], false],
        [['deadlift'], false],
        [['bss'], false],
        [['cs_row'], false],
      ]);
      expect(s.pre, date).toEqual([]);
      for (const gone of ['db_pp_explosive', 'db_strict_press', 'landmine_strict_press', 'seated_abduction']) expect(ids(s), `${date} ${gone}`).not.toContain(gone);
    }
  });

  it('the heavy push press: 2 sets, with its note, the same slot and step rule as on Day 1', () => {
    for (const date of IN_FORCE) {
      const it0 = itemOf(session(inBlock3(), date, 2), 'db_pp_strength');
      expect(it0.template, date).toEqual({ sets: 2, note: HEAVY_NOTE });
      expect(it0.log_kind).toBe('slot');
      expect(it0.prescription).toEqual(itemOf(session(inBlock3(), '2026-12-28', 1), 'db_pp_strength').prescription);
    }
    expect(cfg.slots.db_pp_strength).toEqual(old.slots.db_pp_strength);
  });

  it('the jump shrug is 2 sets of 3 and held; the split squat jump 2 sets of 3 each side; the split squat 2 sets each side', () => {
    for (const date of IN_FORCE) {
      const s = session(inBlock3(), date, 2);
      expect(itemOf(s, 'jump_shrug').template, date).toMatchObject({ sets: 2, reps: 3 });
      expect(itemOf(s, 'jump_shrug').prescription).toMatchObject({ kind: 'explosive', held: true });
      expect(itemOf(s, 'bss_jump').template).toEqual({ sets: 2, reps: 3, per_side: true });
      expect(itemOf(s, 'bss').template).toEqual({ sets: 2, per_side: true });
    }
  });

  it('the row: 3 sets, alone; in week 18 it points to the split-stance cable row; the deadlift is triples that week', () => {
    for (const [week, days] of Object.entries(WEEKS_17_TO_19)) {
      for (const date of days) {
        const s = session(inBlock3(), date, 2);
        const row = itemOf(s, 'cs_row');
        if (week === '18') expect(row.template, date).toEqual({ sets: 3, alternate: true, note: 'B week: split-stance one-arm cable row instead, 3 × 10 each side, opposite leg forward. Pull to the lowest rib without the torso turning. Log it with Swap, then Split-stance one-arm cable row.' });
        else expect(row.template, date).toEqual({ sets: 3 });
        expect(itemOf(s, 'deadlift').prescription, date).toMatchObject({ kind: 'lift', sets: 2, reps: week === '18' ? 3 : 2 });
      }
    }
  });

  it('minutes: about 68 in weeks 17 and 19, about 70 in week 18', () => {
    for (const [week, min] of [[17, 68], [18, 70], [19, 68]] as const) for (const date of WEEKS_17_TO_19[week]) expect(session(inBlock3(), date, 2).target_min, date).toBe(min);
    expect(cfg.budget_min.normal).toBe(80);
  });

  it('everything else on Day 2 is as under config v1.15', () => {
    const moved = new Set(['db_pp_explosive', 'db_pp_strength', 'db_strict_press', 'landmine_strict_press']);
    for (const date of IN_FORCE) {
      const rest = (c: ProgrammeConfig): SessionSlotItem[] => slotsOf(session(inBlock3(), date, 2, c)).filter((i) => !moved.has(i.slot));
      expect(rest(cfg), date).toEqual(rest(old));
    }
  });
});

describe('the saved plan in weeks 17 to 19: who is paired with whom', () => {
  const pairOf = (date: string, day: SessionDay, slot: string) => {
    const plan = planSnapshot(session(inBlock3(), date, day), cfg);
    const me = plan.items.find((i) => i.slot === slot)!;
    return { superset: me.superset ?? false, with: plan.items.filter((i) => i.block === me.block && i.slot !== slot).map((i) => i.slot) };
  };
  it('Day 1: the strict press with the pull-up', () => {
    expect(pairOf('2027-01-04', 1, 'db_strict_press')).toEqual({ superset: true, with: ['pull_up'] });
    expect(pairOf('2027-01-11', 1, 'landmine_strict_press')).toEqual({ superset: true, with: ['pull_up'] });
    expect(pairOf('2027-01-18', 1, 'db_pp_explosive').superset).toBe(false);
  });
  it('Day 2: the heavy push press alone and the row alone', () => {
    for (const date of ['2027-01-07', '2027-01-14', '2027-01-21']) {
      expect(pairOf(date, 2, 'db_pp_strength'), date).toEqual({ superset: false, with: [] });
      expect(pairOf(date, 2, 'cs_row'), date).toEqual({ superset: false, with: [] });
      expect(pairOf(date, 2, 'bss'), date).toEqual({ superset: false, with: [] });
    }
  });
});

describe('the four time lines, keyed by week (ui_spec_v1_14.md §55)', () => {
  it('weeks 17 to 19 read their own running-long and short-session lines', () => {
    for (const date of IN_FORCE) {
      expect(timeLines(cfg, session(inBlock3(), date, 1)), date).toEqual({ long: LINES.long1, short: LINES.short1 });
      expect(timeLines(cfg, session(inBlock3(), date, 2)), date).toEqual({ long: LINES.long2, short: LINES.short2 });
    }
  });

  it('the config carries them under a week span, and adds no other line', () => {
    expect(cfg.text!['session_note_day1_w17-19']).toBe(LINES.long1);
    expect(cfg.text!['session_note_day2_w17-19']).toBe(LINES.long2);
    expect(cfg.text!['short_day1_w17-19']).toBe(LINES.short1);
    expect(cfg.text!['short_day2_w17-19']).toBe(LINES.short2);
    for (const [k, v] of Object.entries(old.text!)) if (k !== 'note') expect(cfg.text![k], k).toBe(v);
    expect(Object.keys(cfg.text!).filter((k) => !(k in old.text!)).sort()).toEqual(['session_note_day1_w17-19', 'session_note_day2_w17-19', 'short_day1_w17-19', 'short_day2_w17-19']);
  });

  it('week 15 and week 16 keep Block 3\'s lines; Block 4 keeps the shared lines; the taper has no short-session line', () => {
    for (const day of [1, 2] as const) {
      for (const date of ['2026-12-23', '2026-12-28', '2027-01-03']) expect(timeLines(cfg, session(inBlock3(), date, day)), date).toEqual({ long: cfg.text![`session_note_day${day}_M3`], short: cfg.text![`short_day${day}_M3`] });
      for (const date of ['2027-01-25', '2027-02-25']) expect(timeLines(cfg, session(inBlock3(), date, day)), date).toEqual({ long: cfg.text![`session_note_day${day}`], short: cfg.text![`short_day${day}`] });
      expect(timeLines(cfg, session(inBlock3(), '2027-03-02', day))).toEqual({ long: cfg.text![`session_note_day${day}`] });
    }
  });

  it('on every date of the programme outside weeks 17 to 19 the lines are those of config v1.15', () => {
    for (const date of dates('2026-09-14', '2027-03-07')) {
      if (IN_FORCE[0]! <= date && date <= '2027-01-24') continue;
      for (const day of [1, 2] as const) expect(timeLines(cfg, session(inBlock3(), date, day)), `${date} day ${day}`).toEqual(timeLines(old, session(inBlock3(), date, day, old)));
    }
  });

  it('a week line wins over the block line, the block line over the shared line; a span that does not cover the week is passed over', () => {
    const c = structuredClone(cfg);
    c.text = { session_note: 'any day', session_note_day1: 'shared', short_day1: 'short shared', session_note_day1_M3: 'block', 'session_note_day1_w18-18': 'week 18', 'short_day1_w16-17': 'short, weeks 16 to 17' };
    const at = (date: string, day: SessionDay = 1) => timeLines(c, session(inBlock3(), date, day, c));
    expect(at('2027-01-11')).toEqual({ long: 'week 18', short: 'short shared' });
    expect(at('2027-01-04')).toEqual({ long: 'block', short: 'short, weeks 16 to 17' });
    expect(at('2027-01-25')).toEqual({ long: 'shared', short: 'short shared' });
    expect(at('2027-01-11', 2)).toEqual({ long: 'any day' });
  });
});

describe('week 20 and everything after reads exactly as under config v1.15', () => {
  it('every date from the start of the programme to the end of week 16, and from week 20 to the end of the taper: the same session to the last field', () => {
    const states = [INITIAL_STATE, inBlock3(), entering('front_squat', 'M3', '2027-01-21'), entering('deadlift', 'M3', '2027-01-21'), entering('front_squat', 'M2', '2026-12-17'), entering('deadlift', 'M2', '2026-12-17')];
    for (const state of states) {
      for (const date of [...dates('2026-09-14', '2027-01-03'), ...dates('2027-01-25', '2027-03-19')]) {
        for (const day of [1, 2] as const) expect(prescribe(state, cfg, date, day), `${date} day ${day}`).toEqual(prescribe(state, old, date, day));
      }
    }
  });

  it('week 20 Day 1: the light push press with the jumps, the heavy push press with the pull-up, the Romanian deadlift alone; about 68 minutes', () => {
    const s = session(inBlock4(), '2027-01-27', 1);
    expect(shape(s)).toEqual([
      [['warmup_glute_shoulder'], false],
      [['depth_jump', 'skater_bound', 'trap_bar_jump', 'db_pp_explosive'], false],
      [['front_squat'], false],
      [['db_rdl'], false],
      [['db_pp_strength', 'pull_up'], true],
      [['spanish_squat_iso'], false],
    ]);
    expect(itemOf(s, 'db_pp_explosive').template).toEqual({ sets: 3, reps: 3 });
    expect(itemOf(s, 'db_pp_strength').template).toEqual({ sets: 2 });
    expect(s.target_min).toBe(68);
  });

  it('week 20 Day 2: the jump shrug alone at 4 sets, the split squat with the abduction, the strict press back with the row; about 68 minutes', () => {
    const s = session(inBlock4(), '2027-01-28', 2);
    expect(shape(s)).toEqual([[['warmup'], false], [['jump_shrug'], false], [['deadlift'], false], [['bss', 'seated_abduction'], true], [['landmine_strict_press', 'cs_row'], true]]);
    expect(itemOf(s, 'landmine_strict_press').template.note).toMatch(/^B week: one-arm landmine press/);
    expect(shape(session(inBlock4(), '2027-02-04', 2)).at(-1)).toEqual([['db_strict_press', 'cs_row'], true]);
    expect(itemOf(session(inBlock4(), '2027-02-04', 2), 'db_strict_press').template.note).toBe('A week: dumbbells. Next week the one-arm landmine press; each keeps its own load.');
    expect(s.target_min).toBe(68);
  });
});

describe('the test-single day (A.34) and the last upper pair', () => {
  it('weeks 15, 16 and 20: the caps fall where they did', () => {
    const fs15 = session(entering('front_squat', 'M2', '2026-12-17'), '2026-12-21', 1);
    expect(fs15.audit_trims).toBe(true);
    expect(['db_rdl', 'db_pp_strength', 'pull_up'].map((x) => itemOf(fs15, x).template.sets)).toEqual([2, 2, 2]);
    const dl16 = session(entering('deadlift', 'M2', '2026-12-17'), '2026-12-31', 2);
    expect(dl16.audit_trims).toBe(true);
    expect(['bss', 'landmine_strict_press', 'cs_row'].map((x) => itemOf(dl16, x).template.sets)).toEqual([2, 2, 2]);
    expect(itemOf(dl16, 'cs_row').template.trimmed_from).toBe(3);
    const fs20 = session(entering('front_squat', 'M3', '2027-01-21'), '2027-01-25', 1);
    expect(fs20.audit_trims).toBe(true);
    expect(['db_rdl', 'db_pp_strength', 'pull_up'].map((x) => itemOf(fs20, x).template.sets)).toEqual([2, 2, 2]);
    const dl20 = session(entering('deadlift', 'M3', '2027-01-21'), '2027-01-28', 2);
    expect(dl20.audit_trims).toBe(true);
    expect(['bss', 'seated_abduction', 'landmine_strict_press', 'cs_row'].map((x) => itemOf(dl20, x).template.sets)).toEqual([2, 2, 2, 2]);
  });

  it('a lift that first enters Block 3 in weeks 17 to 19 still finds a last upper block: the strict press with the pull-up on Day 1, the row on Day 2', () => {
    const d1 = session(entering('front_squat', 'M2', '2026-12-17'), '2027-01-04', 1);
    expect(d1.audit_trims).toBe(true);
    expect(['db_rdl', 'seated_abduction', 'db_strict_press', 'pull_up', 'db_pp_explosive'].map((x) => itemOf(d1, x).template.sets)).toEqual([2, 2, 2, 2, 3]);
    expect(itemOf(d1, 'db_strict_press').template.trimmed_from).toBe(3);
    const d1b = session(entering('front_squat', 'M2', '2026-12-17'), '2027-01-11', 1);
    expect(['landmine_strict_press', 'pull_up'].map((x) => itemOf(d1b, x).template.sets)).toEqual([2, 2]);
    const d2 = session(entering('deadlift', 'M2', '2026-12-17'), '2027-01-07', 2);
    expect(d2.audit_trims).toBe(true);
    expect(['jump_shrug', 'bss_jump', 'db_pp_strength', 'bss', 'cs_row'].map((x) => itemOf(d2, x).template.sets)).toEqual([2, 2, 2, 2, 2]);
    expect(itemOf(d2, 'cs_row').template.trimmed_from).toBe(3);
    expect(itemOf(d2, 'db_pp_strength').template.trimmed_from).toBeUndefined();
  });

  it('in the template, every copy of the last upper block is marked, and nothing else is', () => {
    const marked = (day: 'day1' | 'day2'): string[][] => cfg.templates.M34![day]!.blocks.filter((b) => b.upper).map((b) => b.items.map((i) => (typeof i === 'string' ? i : `${i.slot}:${i.from_week ?? ''}-${i.until_week ?? ''}`)));
    expect(marked('day1')).toEqual([['db_pp_strength:-16', 'db_strict_press:17-19', 'db_pp_strength:20-', 'pull_up:-']]);
    expect(marked('day2')).toEqual([['db_strict_press:-16', 'cs_row:-16'], ['cs_row:17-19'], ['db_strict_press:20-', 'cs_row:20-']]);
  });
});

describe('one load record per press, whichever day it is on', () => {
  const press = (slot: string, date: string, load: number, reps: number): AnyLog => ({ kind: 'slot', slot, date, load, sets_done: 2, last_set: { reps, rir: 1 } });

  it('the heavy push press: Day 1 in week 16, Day 2 in weeks 17 to 19, Day 1 again in week 20, one record and one streak', () => {
    let s = update(inBlock3(), press('db_pp_strength', '2026-12-28', 22, 6), cfg).state;
    const before = structuredClone(s.accessories.db_pp_strength);
    expect(itemOf(session(s, '2027-01-07', 2), 'db_pp_strength').prescription).toMatchObject({ kind: 'slot', load: 22 });
    // Two sessions at the top of the range, both logged on Day 2, step it up by the slot's own rule.
    const up = cfg.slots.db_pp_strength!.up_at!;
    s = update(s, press('db_pp_strength', '2027-01-07', 22, up), cfg).state;
    s = update(s, press('db_pp_strength', '2027-01-14', 22, up), cfg).state;
    const oldWay = update(update(update(inBlock3(), press('db_pp_strength', '2026-12-28', 22, 6), old).state, press('db_pp_strength', '2027-01-07', 22, up), old).state, press('db_pp_strength', '2027-01-14', 22, up), old).state;
    expect(s.accessories.db_pp_strength).toEqual(oldWay.accessories.db_pp_strength);
    expect(s.accessories.db_pp_strength!.load).toBeGreaterThan(before!.load!);
    const load = s.accessories.db_pp_strength!.load;
    expect(itemOf(session(s, '2027-01-21', 2), 'db_pp_strength').prescription).toMatchObject({ load });
    expect(itemOf(session(s, '2027-01-27', 1), 'db_pp_strength').prescription).toMatchObject({ load });
  });

  it('the strict presses: Day 2 in week 16, Day 1 in weeks 17 to 19, Day 2 again in week 20, each with its own record', () => {
    let s = update(inBlock3(), press('landmine_strict_press', '2026-12-31', 25, 6), cfg).state;
    s = update(s, press('db_strict_press', '2027-01-04', 16, 6), cfg).state;
    expect(itemOf(session(s, '2027-01-11', 1), 'landmine_strict_press').prescription).toMatchObject({ kind: 'slot', load: 25 });
    expect(itemOf(session(s, '2027-01-18', 1), 'db_strict_press').prescription).toMatchObject({ kind: 'slot', load: 16 });
    expect(itemOf(session(s, '2027-01-28', 2), 'landmine_strict_press').prescription).toMatchObject({ load: 25 });
    expect(itemOf(session(s, '2027-02-04', 2), 'db_strict_press').prescription).toMatchObject({ load: 16 });
    // Each is seen every second week, so one session at the top of the range steps it, as before.
    const top = cfg.slots.db_strict_press!.up_at!;
    const stepped = update(s, press('db_strict_press', '2027-01-18', 16, top), cfg).state;
    expect(stepped.accessories.db_strict_press!.load).toBeGreaterThan(16);
    expect(stepped.accessories.landmine_strict_press).toEqual(s.accessories.landmine_strict_press);
    expect(cfg.slots.db_strict_press).toEqual(old.slots.db_strict_press);
    expect(cfg.slots.landmine_strict_press).toEqual(old.slots.landmine_strict_press);
  });

  it('the light push press: Day 2 in week 16, Day 1 from week 17, one load', () => {
    const s = update(inBlock3(), { kind: 'explosive', slot: 'db_pp_explosive', date: '2026-12-31', load: 14, sets_done: 3, cut: false }, cfg).state;
    for (const [date, day] of [['2027-01-04', 1], ['2027-01-18', 1], ['2027-01-27', 1]] as const) expect(itemOf(session(s, date, day), 'db_pp_explosive').prescription, date).toMatchObject({ kind: 'explosive', load: 14 });
  });
});

describe('which day a logged item belongs to, when only that item was logged (A.48)', () => {
  const dayOf = (slot: string, date: string, config: ProgrammeConfig = cfg, kind: 'skip' | 'slot' = 'skip'): SessionDay | undefined => {
    const log: AnyLog = kind === 'skip' ? ({ kind: 'skip', slot, date, reason: 'time' } as AnyLog) : { kind: 'slot', slot, date, load: 20, sets_done: 2, last_set: { reps: 6, rir: 1 } };
    return dayFor(replay(INITIAL_STATE, update(INITIAL_STATE, log, config).state.log, config).steps, date, config);
  };

  it('the heavy push press reads as Day 1 up to week 16, Day 2 in weeks 17 to 19, and Day 1 from week 20', () => {
    for (const date of ['2026-11-16', '2026-12-23', '2026-12-28', '2027-01-03']) expect(dayOf('db_pp_strength', date), date).toBe(1);
    for (const date of IN_FORCE) expect(dayOf('db_pp_strength', date), date).toBe(2);
    for (const date of ['2027-01-25', '2027-02-18']) expect(dayOf('db_pp_strength', date), date).toBe(1);
    expect(dayOf('db_pp_strength', '2027-01-07', cfg, 'slot')).toBe(2);
  });

  it('the dumbbell strict press reads as Day 2 up to week 16, Day 1 in weeks 17 to 19, and Day 2 from week 20', () => {
    for (const date of ['2026-12-24', '2026-12-28']) expect(dayOf('db_strict_press', date), date).toBe(2);
    for (const date of IN_FORCE) expect(dayOf('db_strict_press', date), date).toBe(1);
    for (const date of ['2027-01-25', '2027-02-18']) expect(dayOf('db_strict_press', date), date).toBe(2);
  });

  it('the one-arm landmine press, the B-week stand-in, reads as Day 2 in week 16, Day 1 in weeks 17 to 19, and Day 2 from week 20', () => {
    for (const date of ['2026-12-28', '2026-12-31', '2027-01-03']) expect(dayOf('landmine_strict_press', date), date).toBe(2);
    for (const date of IN_FORCE) expect(dayOf('landmine_strict_press', date), date).toBe(1);
    for (const date of ['2027-01-28', '2027-02-11']) expect(dayOf('landmine_strict_press', date), date).toBe(2);
    expect(dayOf('landmine_strict_press', '2027-01-14', cfg, 'slot')).toBe(1);
  });

  it('the stand-in gets its day under config v1.15 too (it had none before this release)', () => {
    for (const date of ['2026-12-31', '2027-01-14', '2027-01-28']) expect(dayOf('landmine_strict_press', date, old), date).toBe(2);
  });

  it('the light push press reads as Day 1 in week 15, Day 2 in week 16, and Day 1 from week 17', () => {
    expect(dayOf('db_pp_explosive', '2026-12-23')).toBe(1);
    for (const date of WEEK_16) expect(dayOf('db_pp_explosive', date), date).toBe(2);
    for (const date of [...IN_FORCE, '2027-01-27']) expect(dayOf('db_pp_explosive', date), date).toBe(1);
  });

  it('the row and the pull-up stay where they were', () => {
    for (const date of ['2026-12-31', ...IN_FORCE, '2027-01-28']) {
      expect(dayOf('cs_row', date), date).toBe(2);
      expect(dayOf('pull_up', date), date).toBe(1);
    }
  });

  it('every slot, on every week up to week 16 and from week 20, reads as it does under config v1.15', () => {
    for (const date of dates('2026-09-14', '2027-03-07').filter((_, i) => i % 7 === 0)) {
      if (date >= '2027-01-04' && date <= '2027-01-24') continue;
      for (const slot of Object.keys(old.slots)) expect(dayOf(slot, date), `${slot} ${date}`).toBe(dayOf(slot, date, old));
    }
  });

  it('in weeks 17 to 19 only the four moved slots read differently', () => {
    const moved = new Set(['db_pp_strength', 'db_strict_press', 'landmine_strict_press', 'db_pp_explosive']);
    for (const date of IN_FORCE) for (const slot of Object.keys(old.slots)) if (!moved.has(slot)) expect(dayOf(slot, date), `${slot} ${date}`).toBe(dayOf(slot, date, old));
  });
});

describe('past sessions do not change', () => {
  /** Fourteen invented weeks, then week 16 as the app logs it under config v1.15, plus one lone item with no session around it. */
  const logged = ((): State => {
    let s = threeBlocksState();
    s = logSession(s, old, '2026-12-28', 1);
    s = logSession(s, old, '2026-12-31', 2);
    return s;
  })();

  it('a log made before this release replays to the same state under either config', () => {
    const a = replay(INITIAL_STATE, logged.log, cfg);
    const b = replay(INITIAL_STATE, logged.log, old);
    expect(a.state).toEqual(b.state);
    expect(a.state).toEqual(logged);
    expect(a.steps.map((s) => [s.explanation.summary, s.outcome])).toEqual(b.steps.map((s) => [s.explanation.summary, s.outcome]));
  });

  it('the athlete-shaped log and a few lone press entries replay the same too', () => {
    const more: AnyLog[] = [
      { kind: 'slot', slot: 'db_pp_strength', date: '2026-12-21', load: 22, sets_done: 2, last_set: { reps: 7, rir: 1 } },
      { kind: 'slot', slot: 'db_strict_press', date: '2026-12-24', load: 16, sets_done: 3, last_set: { reps: 8, rir: 1 } },
      { kind: 'slot', slot: 'landmine_strict_press', date: '2026-12-31', load: 25, sets_done: 3, last_set: { reps: 8, rir: 0 } },
      { kind: 'explosive', slot: 'db_pp_explosive', date: '2026-12-31', load: 14, sets_done: 3, cut: false },
      { kind: 'skip', slot: 'db_pp_strength', date: '2026-12-28', reason: 'fatigue' } as AnyLog,
    ];
    let s: State = structuredClone(INITIAL_STATE);
    for (const l of [...ATHLETE_SHAPED_LOGS, ...more]) s = update(s, l, old).state;
    expect(replay(INITIAL_STATE, s.log, cfg).state).toEqual(replay(INITIAL_STATE, s.log, old).state);
  });

  it('History reads the same: every session, its day, its record and its line', () => {
    const view = (config: ProgrammeConfig) => {
      const h = buildHistory(INITIAL_STATE, logged, config);
      const groups = sessionsFrom(h, config);
      return {
        sessions: groups.map((g) => [g.date, g.day]),
        records: groups.map((g) => recordOf(h, INITIAL_STATE, logged, config, g)),
        lines: historyLines(groups, config, '2027-01-03', 30),
      };
    };
    const now = view(cfg);
    expect(now).toEqual(view(old));
    expect(now.sessions.slice(-2)).toEqual([['2026-12-28', 1], ['2026-12-31', 2]]);
  });

  it('"From last time" in week 17 names the presses that arrived on each day and the ones that left', () => {
    const h = buildHistory(INITIAL_STATE, logged, cfg);
    const groups = sessionsFrom(h, cfg);
    const said = (date: string, day: SessionDay): string[] => {
      const last = lastSessionOfDay(groups, day, date)!;
      return allDifferences(planSnapshot(session(logged, date, day), cfg), recordOf(h, INITIAL_STATE, logged, cfg, last), cfg).lines.filter((l) => /^(New|Not today): /.test(l));
    };
    expect(said('2027-01-04', 1)).toEqual(['New: Dumbbell push press, fast, dumbbell strict press, standing', 'Not today: Dumbbell push press']);
    expect(said('2027-01-07', 2)).toEqual(['New: Dumbbell push press', 'Not today: Dumbbell push press, fast, 1-arm landmine press, no leg drive']);
  });

  it('a session logged in weeks 17 to 19 keeps its day in History, even when only a moved press was logged', () => {
    let s = logged;
    s = logSession(s, cfg, '2027-01-04', 1);
    s = logSession(s, cfg, '2027-01-07', 2);
    // Two short sessions, added without a start or a finish, as a correction for a missed day would leave them.
    s = update(s, { kind: 'slot', slot: 'landmine_strict_press', date: '2027-01-11', load: 25, sets_done: 3, last_set: { reps: 7, rir: 1 } }, cfg).state;
    s = update(s, { kind: 'slot', slot: 'db_pp_strength', date: '2027-01-14', load: 22, sets_done: 2, last_set: { reps: 6, rir: 1 } }, cfg).state;
    const groups = sessionsFrom(buildHistory(INITIAL_STATE, s, cfg), cfg);
    expect(groups.slice(-4).map((g) => [g.date, g.day])).toEqual([['2027-01-04', 1], ['2027-01-07', 2], ['2027-01-11', 1], ['2027-01-14', 2]]);
    // The earlier sessions are untouched by the new ones.
    expect(groups.slice(0, -4).map((g) => [g.date, g.day])).toEqual(sessionsFrom(buildHistory(INITIAL_STATE, logged, cfg), cfg).map((g) => [g.date, g.day]));
  });
});

describe('config v1.16 changes nothing else (rationale v3.13)', () => {
  const a = structuredClone(cfg) as unknown as Record<string, any>;
  const b = structuredClone(old) as unknown as Record<string, any>;

  it('every slot, Blocks 1 and 2, the taper and every engine number are as in config v1.15', () => {
    expect(a.slots).toEqual(b.slots);
    for (const k of ['M1', 'M2', 'TAPER']) expect(a.templates[k], k).toEqual(b.templates[k]);
    expect(a.templates_before).toEqual(b.templates_before);
    for (const k of ['mesocycles', 'freeze', 'ladder', 'wave', 'tissue_check', 'phase_tests', 'audit_trims', 'boundary_singles_on_entering', 'rir_step', 'equipment', 'instruments', 'athlete', 'budget_min']) expect(a[k], k).toEqual(b[k]);
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
  });

  it('in the Blocks 3 and 4 template only the press items, the row copies and the minutes by week differ', () => {
    for (const d of ['day1', 'day2']) {
      expect(a.templates.M34[d].target_min, d).toBe(b.templates.M34[d].target_min);
      expect(a.templates.M34[d].pre, d).toEqual(b.templates.M34[d].pre);
    }
    const d1a = a.templates.M34.day1.blocks;
    const d1b = b.templates.M34.day1.blocks;
    expect(d1a).toHaveLength(d1b.length);
    for (const i of [0, 2, 3, 4, 5, 7]) expect(d1a[i], `day1 block ${i}`).toEqual(d1b[i]);
    const d2a = a.templates.M34.day2.blocks;
    const d2b = b.templates.M34.day2.blocks;
    expect(d2a).toHaveLength(d2b.length + 3);
    expect([d2a[0], d2a[3], d2a[4], d2a[5], d2a[6]]).toEqual([d2b[0], d2b[2], d2b[3], d2b[4], d2b[5]]);
    expect(a.templates.M34.day1.target_min_by_week).toEqual({ '16-16': 65, '17-17': 73, '18-18': 76, '19-19': 73 });
    expect(a.templates.M34.day2.target_min_by_week).toEqual({ '16-16': 73, '17-17': 68, '18-18': 70, '19-19': 68 });
  });

  it('no two copies of a slot on one day are in force in the same week (A.48)', () => {
    for (const d of ['day1', 'day2'] as const) {
      for (let week = 15; week <= 24; week++) {
        const seen: string[] = [];
        for (const blk of cfg.templates.M34![d]!.blocks) for (const it of blk.items) if (typeof it !== 'string' && (it.from_week === undefined || week >= it.from_week) && (it.until_week === undefined || week <= it.until_week)) seen.push(it.slot);
        expect(new Set(seen).size, `${d} week ${week}: ${seen.join(', ')}`).toBe(seen.length);
      }
    }
  });

  it('the config as shipped round-trips through the parser', () => {
    expect(parseProgrammeConfig(JSON.parse(JSON.stringify(cfg)))).toEqual(cfg);
  });

  it('the vectors move their version, the pinned config, and the three blocks that read weeks 17 to 19', () => {
    const x = parseTestVectors(vec115 as unknown) as unknown as Record<string, any>;
    const y = parseTestVectors(vec116 as unknown) as unknown as Record<string, any>;
    const changed = Object.keys(y).filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).sort();
    expect(changed).toEqual(['alternate_weeks', 'audit_trims', 'date', 'notes', 'pinned', 'templates', 'version']);
    expect(Object.keys(x).sort()).toEqual(Object.keys(y).sort());
    expect({ ...y.pinned, default: '' }).toEqual({ ...x.pinned, default: '' });
    expect(y.alternate_weeks.prescribe).toEqual(x.alternate_weeks.prescribe);
    expect(y.alternate_weeks.update).toEqual(x.alternate_weeks.update);
    // Every earlier case outside weeks 17 to 19 is still there, word for word.
    const outside = (list: { date: string }[]) => list.filter((v) => v.date < '2027-01-04' || v.date > '2027-01-24');
    const inside = (list: { date: string }[]) => list.filter((v) => v.date >= '2027-01-04' && v.date <= '2027-01-24');
    for (const k of ['templates', 'audit_trims']) expect(outside(y[k]), k).toEqual(outside(x[k]));
    expect(outside(y.alternate_weeks.items)).toEqual(x.alternate_weeks.items);
    expect([inside(y.templates).length, inside(y.audit_trims).length, inside(y.alternate_weeks.items).length]).toEqual([6, 2, 3]);
  });
});
