/**
 * What the independent review of release 4.0 found, where it can be checked
 * without a screen (ui_spec_v1_13.md §54). Invented numbers only.
 */
import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import { PROGRAMME_CONFIG as cfg } from '../src/config/load';
import { buildLog, changeSet, endEarly, exerciseOf, fellShort, loadAt, newDraft, pendingWork, repsAt, tickTo, withExercise, type ExerciseDraft } from '../src/ui/draft';
import { historyLines, midName, noSessionText, weekLine } from '../src/ui/model';
import type { Spec } from '../src/ui/spec';

const AT = '2026-12-28T10:00:00.000Z';
const d = '2026-12-28';
const none = (): ExerciseDraft => exerciseOf(null, 'x');
const squat: Spec = { slot: 'front_squat', type: 'barbell', date: d, load: 77.5, sets: 3, reps: 3, mode: 'heavy_doubles', amrap: false };
const row: Spec = { slot: 'cs_row', type: 'slot', date: d, load: 40, sets: 3, reps: 8, targetReps: 8 };
const missed = (ex: ExerciseDraft): unknown => {
  const b = buildLog(squat, { ...ex, answer: { ...ex.answer, rir: 2 } });
  return b.ok ? (b.log as { missed?: boolean }).missed : b.error;
};

describe('1: whether a set fell short comes from the sets as they stand', () => {
  const short = tickTo(squat, changeSet(squat, none(), 0, { reps: 2 }), 2, AT);
  it('a short set counts unless the athlete says otherwise', () => {
    expect(missed(short)).toBe(true);
    expect(missed({ ...short, answer: { ...short.answer, missed: false } })).toBe(false);
  });
  it('an answer never outlives the short set, and is not remembered for the next', () => {
    for (const said of [true, false]) {
      const fixed = changeSet(squat, { ...short, answer: { ...short.answer, missed: said } }, 0, { reps: 3 });
      expect(missed(fixed)).toBe(false);
      expect(fellShort(squat, changeSet(squat, fixed, 0, { reps: 2 }))).toBe(true);
    }
    // Even an answer left behind by some other route is not believed.
    const whole = tickTo(squat, none(), 2, AT);
    expect(missed({ ...whole, answer: { ...whole.answer, missed: true } })).toBe(false);
  });
  it('after stopping early, changing an earlier set asks again', () => {
    const early = endEarly(squat, tickTo(squat, none(), 1, AT));
    const said = { ...early, answer: { ...early.answer, missed: false } };
    expect(missed(said)).toBe(false);
    expect(missed(changeSet(squat, said, 0, { reps: 1 }))).toBe('Say whether you did every earlier set as planned.');
    // The last set's own reps, or a weight, are not about the earlier sets.
    expect(missed(changeSet(squat, said, 1, { reps: 2 }))).toBe(false);
    expect(missed(changeSet(squat, said, 0, { load: 75 }))).toBe(false);
  });
});

describe('2 and 3: a set holds exactly what was saved for it', () => {
  it('whatever it held before, planned number or not', () => {
    for (const spec of [squat, row]) for (const ticked of [0, 1, 2]) for (const first of [50, 77.5]) for (const load of [40, 50, 77.5]) for (const reps of [3, 8, 10]) for (const at of [0, 1, 2]) {
      let ex = changeSet(spec, none(), 0, { load: first, reps: 5 });
      if (ticked) ex = tickTo(spec, ex, ticked - 1, AT);
      ex = changeSet(spec, ex, at, { load, reps });
      const got = at < ticked ? [ex.sets[at]!.load, ex.sets[at]!.reps] : [loadAt(spec, ex, at), repsAt(spec, ex, at)];
      expect(got).toEqual([load, reps]);
    }
  });
  it('the answer takes saved reps too: 2 to 3, 10 to 8, blank to 8', () => {
    const s = tickTo(squat, none(), 2, AT);
    expect(changeSet(squat, { ...s, answer: { reps: 2 } }, 2, { load: 77.5, reps: 3 }).answer.reps).toBe(3);
    const r = tickTo(row, none(), 2, AT);
    expect(r.answer.reps).toBeUndefined();
    expect(changeSet(row, r, 2, { load: 40, reps: 8 }).answer.reps).toBe(8);
    expect(changeSet(row, { ...r, answer: { reps: 10 } }, 2, { load: 40, reps: 8 }).answer.reps).toBe(8);
  });
  it('a new weight holds for every set after it; saving the same weight leaves a later choice alone', () => {
    const later = changeSet(squat, none(), 2, { load: 60 });
    expect([0, 1, 2].map((i) => loadAt(squat, changeSet(squat, later, 0, { load: 77.5, reps: 2 }), i))).toEqual([77.5, 77.5, 60]);
    expect([0, 1, 2].map((i) => loadAt(squat, changeSet(squat, later, 0, { load: 70 }), i))).toEqual([70, 70, 70]);
  });
});

it('17: a changed weight counts as something to lose, and an empty draft does not', () => {
  const x = newDraft('k', d, 1);
  expect(pendingWork(x)).toEqual({ ticked: [], changed: [] });
  expect(pendingWork(withExercise(x, 'a', { answer: {} })).changed).toEqual([]);
  expect(pendingWork(withExercise(x, 'a', changeSet(squat, none(), 0, { load: 70 }))).changed).toEqual(['a']);
  expect(pendingWork(withExercise(x, 'a', tickTo(squat, none(), 1, AT))).ticked).toEqual([['a', 2]]);
});

it('10: dates without gym sessions are put in words, and no week past the last is numbered', () => {
  expect(noSessionText(cfg, '2027-03-07')).toBeUndefined();
  expect(noSessionText(cfg, '2027-03-08')?.title).toBe('The intensive');
  expect(noSessionText(cfg, '2027-03-19')?.title).toBe('The intensive');
  expect(noSessionText(cfg, '2027-03-20')?.title).toBe('The programme has finished');
  expect(noSessionText(cfg, '2026-09-13')?.title).toBe('The programme has not started');
  expect(weekLine(cfg, '2027-03-07')).toContain('Week 25 of 25');
  expect(weekLine(cfg, '2027-03-09')).toBe('The intensive');
  expect(weekLine(cfg, '2027-06-01')).toBe('The programme has finished');
  const g = { id: 'x', date: '2027-03-04', steps: [] } as unknown as Parameters<typeof historyLines>[0][number];
  for (const l of historyLines([g], cfg, '2027-04-05').lines) expect(l.kind === 'week' ? l.week : l.last).toBeLessThanOrEqual(25);
});

it('12: names inside a sentence', () => {
  expect(['Front squat', 'Romanian deadlift', 'Spanish squat hold', 'Nordic curl', 'Jump test'].map(midName)).toEqual(['front squat', 'Romanian deadlift', 'Spanish squat hold', 'Nordic curl', 'jump test']);
});

it('15 and the frame: values in index.html', () => {
  const dark = html.slice(html.indexOf('@media (prefers-color-scheme: dark)'));
  expect(html).toContain('--chosen: var(--card);');
  expect(dark).toContain('--chosen: rgb(var(--ink) / 0.16);');
  expect(html).toContain('<meta name="theme-color" content="#F7F3EC" media="(prefers-color-scheme: light)" />');
  expect(html).toContain('<meta name="theme-color" content="#111219" media="(prefers-color-scheme: dark)" />');
});
