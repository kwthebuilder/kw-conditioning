/**
 * Release 3.9 (ui_spec_v1_12.md): the interface and its words. No engine
 * rule, prescription, load, log or export format changes. Synthetic data only.
 */
import { describe, expect, it } from 'vitest';
import fixture from '../e2e/fixtures/three-blocks.json';
import v114 from '../spec/programme_config_v1_14.json';
import v115 from '../spec/programme_config_v1_15.json';
import vec114 from '../spec/engine_test_vectors_v1_14.json';
import vec115 from '../spec/engine_test_vectors_v1_15.json';
import { INITIAL_STATE, PROGRAMME_CONFIG as cfg } from '../src/config/load';
import type { State } from '../src/config/types';
import { parseProgrammeConfig } from '../src/config/validate';
import { planSnapshot, prescribe, replay, update } from '../src/engine';
import type { AnyLog, PlanSnapshot } from '../src/engine';
import { exportMarkdown, importMarkdown } from '../src/storage';
import { buildHistory, dailyValues, differences, didText, liftHistories, mainLiftLine, outcomeLine, recordOf, sessionsFrom, trendText, type RecordView } from '../src/ui/model';
import { athleteShapedState } from './fixtures/athleteShaped';
import { threeBlocksState } from './fixtures/threeBlocks';

const old = parseProgrammeConfig(v114 as unknown);
/** The config this release shipped. Config v1.16 (release 4.1) changes the sessions of weeks 17 to 19; tests/release41.test.ts covers that. */
const shipped = parseProgrammeConfig(v115 as unknown);
const STATE = threeBlocksState();
const HISTORY = buildHistory(INITIAL_STATE, STATE, cfg);
const SESSIONS = sessionsFrom(HISTORY, cfg);
const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));

type Json = null | string | number | boolean | Json[] | { [k: string]: Json };
/** Every place two JSON values differ, as "path". Throws if the shape or a non-text value differs. */
function changedText(a: Json, b: Json, path = ''): string[] {
  if (typeof a === 'string' && typeof b === 'string') return a === b ? [] : [path];
  if (Array.isArray(a) && Array.isArray(b)) {
    expect(b.length, path).toBe(a.length);
    return a.flatMap((x, i) => changedText(x, b[i]!, `${path}/${i}`));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    expect(Object.keys(b), path).toEqual(Object.keys(a));
    return Object.keys(a).flatMap((k) => changedText(a[k]!, b[k]!, `${path}/${k}`));
  }
  expect(b, path).toBe(a);
  return [];
}

describe('config v1.15 is config v1.14 with button names reworded', () => {
  it('differs only in the short-session lines, three swap notes, the version and its note', () => {
    expect(changedText(v114 as unknown as Json, v115 as unknown as Json).sort()).toEqual(
      [
        '/version', '/scope_note',
        '/text/short_day1', '/text/short_day2',
        '/text/short_day1_M1', '/text/short_day2_M1', '/text/short_day1_M2', '/text/short_day2_M2', '/text/short_day1_M3', '/text/short_day2_M3',
        '/templates/M2/day2/blocks/4/items/0/alternate/note', '/templates/M2/day2/blocks/4/items/1/alternate/note', '/templates/M34/day2/blocks/6/items/1/alternate/note',
      ].sort(),
    );
  });

  it('each rewording is only the button name', () => {
    const undo = (s: string): string => s.replaceAll(/skip (it|them) and pick Out of time\./g, 'skip $1 with Time as the reason.').replaceAll('Log it with Swap, then', 'Log it with Swapped to…, then');
    const back = JSON.parse(undo(JSON.stringify(v115))) as typeof v115;
    expect({ ...back, version: '', scope_note: '' }).toEqual({ ...v114, version: '', scope_note: '' });
  });

  it('the vectors move only their version and the pinned config', () => {
    expect(changedText(vec114 as unknown as Json, vec115 as unknown as Json).sort()).toEqual(['/pinned/default', '/version']);
  });
});

describe('an existing log is unchanged by this release', () => {
  for (const [name, state] of [['the athlete-shaped log', athleteShapedState()], ['three blocks of training', STATE]] as const) {
    it(`${name} replays to the same numbers under both configs`, () => {
      const a = replay(INITIAL_STATE, state.log, old);
      const b = replay(INITIAL_STATE, state.log, cfg);
      expect(b.state).toEqual(a.state);
      expect(b.steps.map((s) => [s.explanation, s.outcome])).toEqual(a.steps.map((s) => [s.explanation, s.outcome]));
      for (const k of ['lifts', 'rdl', 'accessories', 'explosive', 'depth_jump', 'cmj'] as const) expect(plain(b.state[k]), k).toEqual(plain(state[k]));
    });

    it(`${name} exports word for word as before, and the file restores it exactly`, () => {
      const a = exportMarkdown(state, old, '2026-12-26');
      const b = exportMarkdown(state, cfg, '2026-12-26');
      expect(b).toEqual(a);
      const r = importMarkdown(b.markdown);
      expect(r.ok && plain(r.state)).toEqual(plain(state));
    });

    it(`${name} is prescribed the same loads on every date to the taper`, () => {
      for (const date of ['2026-12-26', '2026-12-28', '2026-12-31', '2027-01-07', '2027-01-28', '2027-02-11', '2027-03-02']) {
        for (const day of [1, 2] as const) {
          const [a, b] = [prescribe(state, old, date, day), prescribe(state, shipped, date, day)];
          if (a.kind !== 'session' || b.kind !== 'session') throw new Error('expected a session');
          expect(planSnapshot(b, shipped), `${date} Day ${day}`).toEqual(planSnapshot(a, old));
          // Under the config the app runs now, only weeks 17 to 19 may differ (2027-01-07 is week 17).
          const now = prescribe(state, cfg, date, day);
          if (now.kind !== 'session') throw new Error('expected a session');
          if (date !== '2027-01-07') expect(planSnapshot(now, cfg), `${date} Day ${day}, config now`).toEqual(planSnapshot(a, old));
        }
      }
    });
  }

  it('the phone-screen fixture is this state', () => {
    expect(fixture).toEqual(plain(STATE));
  });

  it('a swap with a typed name is the swap entry the log already has, and changes no weight', () => {
    const r = update(STATE, { kind: 'swap', slot: 'deadlift', date: '2026-12-31', to: 'Sled push' }, cfg);
    for (const k of ['lifts', 'rdl', 'accessories', 'explosive', 'depth_jump'] as const) expect(r.state[k], k).toEqual(STATE[k]);
    const file = exportMarkdown(r.state, cfg, '2026-12-31');
    expect(file.markdown).toContain('swapped to Sled push');
    const back = importMarkdown(file.markdown);
    expect(back.ok && plain(back.state)).toEqual(plain(r.state));
  });
});

describe('History (§39)', () => {
  const on = (date: string): RecordView => recordOf(HISTORY, INITIAL_STATE, STATE, cfg, SESSIONS.find((g) => g.date === date)!);

  it('a row leads with the main lift', () => {
    expect(mainLiftLine(on('2026-12-15'), cfg)).toBe('Front squat 92.5 kg × 3, 3 left');
    expect(mainLiftLine(on('2026-12-24'), cfg)).toMatch(/^Deadlift \d+(\.5)? kg × 2, \d left$/);
  });

  it('a clock left running for hours is not shown as a length; the saved length is', () => {
    expect(on('2026-10-22').minutes).toBe(80);
    const noLength = { ...STATE, log: STATE.log.filter((e) => (e as { kind: string }).kind !== 'session_length') } as State;
    const h = buildHistory(INITIAL_STATE, noLength, cfg);
    const g = sessionsFrom(h, cfg).find((x) => x.date === '2026-10-22')!;
    expect(recordOf(h, INITIAL_STATE, noLength, cfg, g).minutes).toBeUndefined();
    expect(on('2026-12-22').minutes).toBe(72);
  });

  it('a lift has one value a day and says in words whether it moved', () => {
    const lifts = liftHistories(HISTORY);
    const bss = lifts.get('bss')!;
    expect(dailyValues(bss)[0]).toEqual({ date: '2026-09-24', value: 16 });
    expect(trendText(bss)).toBe('Up 8 kg since Thu 24 Sep');
    expect(trendText(lifts.get('cs_row')!)).toMatch(/^Same all \d+ times$/);
    // The test single and the doubles on Tue 22 Dec are one point: the max at the end of the day.
    const fs = lifts.get('front_squat')!;
    expect(fs.points.filter((p) => p.date === '2026-12-22')).toHaveLength(2);
    expect(dailyValues(fs).filter((d) => d.date === '2026-12-22')).toHaveLength(1);
    expect(dailyValues(fs).at(-1)!.value).toBeCloseTo(STATE.lifts.front_squat.tm / 0.9, 9);
  });

  it('a lift that came down says so', () => {
    const s = update(STATE, { kind: 'slot', slot: 'bss', date: '2026-12-31', load: 14, sets_done: 2, last_set: { reps: 8, rir: 1 }, override: { from: 24 } }, cfg).state;
    expect(trendText(liftHistories(buildHistory(INITIAL_STATE, s, cfg)).get('bss')!)).toBe('Down 2 kg since Thu 24 Sep');
  });
});

describe('what is different today (§38)', () => {
  const planOn = (date: string, day: 1 | 2, state: State = STATE): PlanSnapshot => {
    const s = prescribe(state, cfg, date, day);
    if (s.kind !== 'session') throw new Error(s.reason);
    return planSnapshot(s, cfg);
  };
  const last = (day: 1 | 2): RecordView => recordOf(HISTORY, INITIAL_STATE, STATE, cfg, [...SESSIONS].reverse().find((g) => g.day === day)!);

  it('week 16 Day 1 names the new triples against what was lifted, the exercise that moved in, and the one that moved out', () => {
    const did = HISTORY.steps.filter((s) => s.item.log.kind === 'barbell').map((s) => s.item.log as Extract<AnyLog, { kind: 'barbell' }>).filter((l) => l.lift === 'front_squat').at(-1)!;
    const lines = differences(planOn('2026-12-28', 1), last(1), cfg);
    expect(lines[0]).toBe(`Front squat: 2 × 3 at 92.5 kg, was 2 × 2 at ${did.prescribed.load} kg`);
    expect(lines).toContain('New: Seated hip abduction');
    expect(lines).toContain('Not today: Dumbbell push press, fast');
    expect(lines.length).toBeLessThanOrEqual(4);
  });

  it('the same plan again has nothing to say', () => {
    const v = last(1);
    expect(differences(v.plan!, { ...v, rows: [] }, cfg)).toEqual([]);
  });
});

describe('the words (§41)', () => {
  const line = (log: AnyLog, state: State = STATE): string => {
    const s = update(state, log, cfg).state;
    return outcomeLine(buildHistory(INITIAL_STATE, s, cfg).steps.at(-1)!, cfg);
  };
  it('says how many more sessions, and stops promising a step up once nothing goes up', () => {
    const slot = (date: string): AnyLog => ({ kind: 'slot', slot: 'db_rdl', date, load: 30, sets_done: 2, last_set: { reps: 12, rir: 1 }, override: { from: 24 } });
    expect(line(slot('2026-12-28'))).toBe('Stay at 30 kg per hand. One more session like this and it goes up to 32 kg per hand.');
    expect(line(slot('2027-02-15'))).toBe('Stay at 30 kg per hand.');
  });
  it('no line on screen uses the old machine words', () => {
    for (const s of HISTORY.steps) expect(`${didText(s.item.log, cfg)} ${outcomeLine(s, cfg)}`).not.toMatch(/moves|not recorded|banked|Holding|Tissue|training max/i);
  });
});
