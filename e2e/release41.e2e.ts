/**
 * Release 4.1 (config v1.16, ui_spec_v1_14.md §55), on a phone-sized screen.
 * Programme weeks 17 to 19: the front squat day gets the light push press
 * back with the jumps ("Dumbbell push press, fast") and pairs the strict
 * press with the pull-up (the one-arm landmine press in week 18); the
 * deadlift day runs the heavy push press ("Dumbbell push press") alone
 * before the deadlift, and the row alone at the end. Week 16 and week 20
 * read as before.
 * Synthetic data only: the initial state with both main lifts placed inside
 * the block, so that no day here is a test-single day; every number typed
 * is invented.
 */
import { expect, test, type Page } from '@playwright/test';
import initial from '../spec/initial_state_v1_1.json' with { type: 'json' };
import { answer, card, correct, dismiss, entries, exerciseNames, open, openAdd, openItem, reopenAt, row, saveChanges, sessionSheet, setWeight, sheet, stored, switchDay, tab, tickAll } from './helpers';

/** The initial state with both main lifts already inside a block. */
function inside(block: 'M3' | 'M4', on: string): string {
  const s = structuredClone(initial) as unknown as { lifts: Record<string, Record<string, unknown>> };
  for (const l of ['front_squat', 'deadlift']) Object.assign(s.lifts[l]!, { last_mesocycle: block, last_logged: on, entered_on: on });
  return JSON.stringify(s);
}
const BLOCK_3 = inside('M3', '2026-12-24');
const BLOCK_4 = inside('M4', '2027-01-25');

const MON_28_DEC = '2026-12-28T18:00:00+08:00'; // week 16, a B week
const THU_31_DEC = '2026-12-31T18:00:00+08:00'; // week 16
const MON_4_JAN = '2027-01-04T18:00:00+08:00'; // week 17
const THU_7_JAN = '2027-01-07T18:00:00+08:00'; // week 17
const MON_11_JAN = '2027-01-11T18:00:00+08:00'; // week 18, a B week
const THU_14_JAN = '2027-01-14T18:00:00+08:00'; // week 18
const MON_18_JAN = '2027-01-18T18:00:00+08:00'; // week 19
const THU_21_JAN = '2027-01-21T18:00:00+08:00'; // week 19
const WED_27_JAN = '2027-01-27T18:00:00+08:00'; // week 20, Block 4, a B week
const THU_28_JAN = '2027-01-28T18:00:00+08:00'; // week 20

const LIGHT = 'Dumbbell push press, fast';
const HEAVY = 'Dumbbell push press';
const STRICT = 'Dumbbell strict press, standing';
const LANDMINE = '1-arm landmine press, no leg drive';
const PULL = 'Weighted pull-up';
const ROW = 'Chest-supported row';
const SPLIT = 'Bulgarian split squat, 3 s lowering';
const RDL = 'Romanian deadlift, dumbbells';

const DAY_1 = (press: string): string[] => ['Jump test', 'Drop jump', 'Skater bound', 'Trap-bar jump', LIGHT, 'Front squat', RDL, 'Seated hip abduction', press, PULL, 'Spanish squat hold'];
const DAY_2 = ['Jump shrug', 'Bulgarian split squat jump', HEAVY, 'Deadlift', SPLIT, ROW];

const LONG_1 = 'Running long? First drop the pull-up to 2 sets, then leave it out. The strict press never drops below 2 sets. Never cut the jumps, the light push press, the front squat, the Romanian deadlift or the abduction.';
const LONG_2 = 'Running long? First drop the row to 2 sets, then leave it out. Then swap the split squat for the hack squat. The heavy push press never drops below 1 set. Never cut the jump shrug or the deadlift.';
const SHORT_1 = 'Only 45 to 50 minutes? Keep the jump test, drop jumps, trap-bar jumps, front squat, the dumbbell Romanian deadlift with the seated abduction, and the strict press at 2 sets. Everything else goes this time; skip it and pick Out of time.';
const SHORT_2 = 'Only 45 to 50 minutes? Keep the jump shrug, 1 set of the heavy push press, the deadlift and the split squat. The split squat jump and the row go this time; skip them and pick Out of time.';

/** The day's short-session and running-long lines, as the Out of time sheet shows them. */
async function timeLines(page: Page): Promise<{ short: string; long: string }> {
  await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  const short = await sheet(page).locator('.short-day').innerText();
  const long = await sheet(page).locator('.session-note').innerText();
  await dismiss(page);
  return { short, long };
}
/** The group of next-up rows an exercise sits in. */
const group = (page: Page, name: string) => page.locator('.next', { has: row(page, name) });
/** The names in an exercise's group, and whether the group says to alternate. */
async function groupOf(page: Page, name: string): Promise<{ names: string[]; alternate: boolean }> {
  const g = group(page, name);
  await expect(g).toHaveCount(1);
  return { names: await g.locator('.name').allInnerTexts(), alternate: /alternate/.test(await g.locator('.label').innerText()) };
}
const day = (page: Page, date: string) => page.getByRole('button', { name: new RegExp(date) });

test.describe('§55 week 16 reads as before', () => {
  test('front squat day: the heavy push press with the pull-up, no light push press, about 65 min', async ({ page }) => {
    await open(page, MON_28_DEC, BLOCK_3);
    await switchDay(page, 1);
    await expect(page.locator('body')).toContainText('About 65 min, 80 at most');
    expect(await exerciseNames(page)).toEqual(['Jump test', 'Drop jump', 'Skater bound', 'Trap-bar jump', 'Front squat', RDL, 'Seated hip abduction', HEAVY, PULL, 'Spanish squat hold']);
    expect(await groupOf(page, HEAVY)).toEqual({ names: [HEAVY, PULL], alternate: true });
    await expect(row(page, HEAVY)).toContainText('2 sets of 6');
    await expect(row(page, LIGHT)).toHaveCount(0);
    await expect(row(page, STRICT)).toHaveCount(0);
    await expect(row(page, LANDMINE)).toHaveCount(0);
    expect(await timeLines(page)).toEqual({
      short: 'Only 45 to 50 minutes? Keep the jump test, drop jumps, trap-bar jumps, front squat, the dumbbell Romanian deadlift with the seated abduction, and 1 set of the push press. Everything else goes this time; skip it and pick Out of time.',
      long: 'Running long? First drop the pull-up to 2 sets, then leave it out. The push press never drops below 1 set. Never cut the jumps, the front squat, the Romanian deadlift or the abduction.',
    });
  });

  test('deadlift day: the light push press with the jumps, the landmine press with the row, about 73 min', async ({ page }) => {
    await open(page, THU_31_DEC, BLOCK_3);
    await switchDay(page, 2);
    await expect(page.locator('body')).toContainText('About 73 min, 80 at most');
    expect(await exerciseNames(page)).toEqual(['Jump shrug', 'Bulgarian split squat jump', LIGHT, 'Deadlift', SPLIT, LANDMINE, ROW]);
    expect(await groupOf(page, LANDMINE)).toEqual({ names: [LANDMINE, ROW], alternate: true });
    await expect(row(page, LANDMINE)).toContainText('3 sets of 6');
    await expect(row(page, ROW)).toContainText('3 sets of 10');
    await expect(row(page, HEAVY)).toHaveCount(0);
    expect(await timeLines(page)).toEqual({
      short: 'Only 45 to 50 minutes? Keep the jump shrug, the light push press at 2 sets, the deadlift, the split squat, and the strict press at 2 sets. The split squat jump and the row go this time; skip them and pick Out of time.',
      long: 'Running long? First drop the row to 2 sets, then leave it out. Then swap the split squat for the hack squat. Never cut the jump shrug, the deadlift or the press.',
    });
    await openItem(page, LIGHT);
    await expect(card(page, LIGHT)).toContainText('Moved here from Day 1 for weeks 16 to 19. First time: pick a light pair you can drive fast, then keep that pair every week.');
  });
});

test.describe('§55 weeks 17 and 19, the dumbbell weeks', () => {
  for (const [week, at] of [[17, MON_4_JAN], [19, MON_18_JAN]] as const) {
    test(`week ${week}, front squat day: the light push press with the jumps, the strict press with the pull-up, about 73 min`, async ({ page }) => {
      await open(page, at, BLOCK_3);
      await switchDay(page, 1);
      await expect(page.locator('body')).toContainText('About 73 min, 80 at most');
      expect(await exerciseNames(page)).toEqual(DAY_1(STRICT));

      // The light push press sits with the jumps, before the front squat: 3 sets of 3.
      expect((await groupOf(page, LIGHT)).names).toEqual(['Drop jump', 'Skater bound', 'Trap-bar jump', LIGHT]);
      expect((await groupOf(page, LIGHT)).alternate).toBe(false);
      await expect(row(page, LIGHT)).toContainText('3 sets of 3');

      // The upper pair: the strict press with the pull-up, 3 sets each.
      expect(await groupOf(page, STRICT)).toEqual({ names: [STRICT, PULL], alternate: true });
      await expect(row(page, STRICT)).toContainText('3 sets of 6');
      await expect(row(page, PULL)).toContainText('3 sets of 5');
      expect(await groupOf(page, RDL)).toEqual({ names: [RDL, 'Seated hip abduction'], alternate: true });
      await expect(row(page, HEAVY)).toHaveCount(0);
      await expect(row(page, LANDMINE)).toHaveCount(0);
      await expect(row(page, 'Front squat')).toContainText('2 sets of 2');

      expect(await timeLines(page)).toEqual({ short: SHORT_1, long: LONG_1 });

      await openItem(page, LIGHT);
      await expect(card(page, LIGHT)).toContainText('Back on Day 1 for weeks 17 to 19. Use the same light pair every week; about 20 kg per hand is a sensible start. Every rep fast.');
      await openItem(page, STRICT);
      await expect(page.locator('.live .pairtag')).toHaveText('Pair · alternate these two');
      await expect(card(page, STRICT)).toContainText('On Day 1 for weeks 17 to 19, alternated with the pull-up. A week: dumbbells. Next week the one-arm landmine press; each keeps its own load.');
      await expect(card(page, PULL)).toBeVisible();
    });
  }

  for (const [week, at] of [[17, THU_7_JAN], [19, THU_21_JAN]] as const) {
    test(`week ${week}, deadlift day: the heavy push press alone before the deadlift, the row alone, about 68 min`, async ({ page }) => {
      await open(page, at, BLOCK_3);
      await switchDay(page, 2);
      await expect(page.locator('body')).toContainText('About 68 min, 80 at most');
      expect(await exerciseNames(page)).toEqual(DAY_2);

      expect(await groupOf(page, 'Jump shrug')).toEqual({ names: ['Jump shrug', 'Bulgarian split squat jump'], alternate: false });
      await expect(row(page, 'Jump shrug')).toContainText('2 sets of 3');
      await expect(row(page, 'Bulgarian split squat jump')).toContainText('2 sets of 3 each side');
      expect(await groupOf(page, HEAVY)).toEqual({ names: [HEAVY], alternate: false });
      await expect(row(page, HEAVY)).toContainText('2 sets of 6');
      expect(await groupOf(page, SPLIT)).toEqual({ names: [SPLIT], alternate: false });
      await expect(row(page, SPLIT)).toContainText('2 sets of 8 each side');
      expect(await groupOf(page, ROW)).toEqual({ names: [ROW], alternate: false });
      await expect(row(page, ROW)).toContainText('3 sets of 10');
      await expect(row(page, 'Deadlift')).toContainText('2 sets of 2');
      for (const gone of [LIGHT, STRICT, LANDMINE, 'Seated hip abduction']) await expect(row(page, gone)).toHaveCount(0);

      expect(await timeLines(page)).toEqual({ short: SHORT_2, long: LONG_2 });

      await openItem(page, HEAVY);
      await expect(page.locator('.live .pairtag')).toHaveCount(0);
      await expect(card(page, HEAVY)).toContainText('On Day 2 for weeks 17 to 19, before the deadlift. Rest 2 to 3 minutes between the two sets. First set with 1 to 2 left; last set to the last good rep.');
      await openItem(page, ROW);
      await expect(page.locator('.live .pairtag')).toHaveCount(0);
      await expect(card(page, ROW)).not.toContainText('B week');
    });
  }
});

test.describe('§55 week 18, the B week', () => {
  test('front squat day: the one-arm landmine press stands in with the pull-up, and logs to its own record; about 76 min', async ({ page }) => {
    await open(page, MON_11_JAN, BLOCK_3);
    await switchDay(page, 1);
    await expect(page.locator('body')).toContainText('About 76 min, 80 at most');
    expect(await exerciseNames(page)).toEqual(DAY_1(LANDMINE));
    expect(await groupOf(page, LANDMINE)).toEqual({ names: [LANDMINE, PULL], alternate: true });
    await expect(row(page, LANDMINE)).toContainText('3 sets of 6');
    await expect(row(page, PULL)).toContainText('3 sets of 5 · neutral grip');
    await expect(row(page, 'Front squat')).toContainText('2 sets of 3');
    await expect(row(page, STRICT)).toHaveCount(0);
    await expect(row(page, HEAVY)).toHaveCount(0);
    await expect(row(page, LIGHT)).toContainText('3 sets of 3');
    expect(await timeLines(page)).toEqual({ short: SHORT_1, long: LONG_1 });

    await openItem(page, LANDMINE);
    const press = card(page, LANDMINE);
    await expect(page.locator('.live .pairtag')).toHaveText('Pair · alternate these two');
    await expect(press).toContainText('On Day 1 for weeks 17 to 19, alternated with the pull-up. B week: one-arm landmine press, no leg drive, 6 to 8 reps each side. It keeps its own load, so log it here as usual. Dumbbells come back next week.');
    await expect(press).toContainText('try 25 kg');
    await setWeight(page, LANDMINE, '25');
    await tickAll(page, LANDMINE);
    await answer(page, LANDMINE, { reps: 7, left: '2' });
    const s = await stored(page);
    expect(s.log.at(-1)!.log).toMatchObject({ kind: 'slot', slot: 'landmine_strict_press', load: 25, sets_done: 3 });
    expect(s.accessories).toMatchObject({ landmine_strict_press: { load: 25 } });
    expect((s.accessories as Record<string, unknown>).db_strict_press).toBeUndefined();
    expect((await entries(page, 'session_start')).at(-1)!.log).toMatchObject({ day: 1 });
  });

  test('deadlift day: the heavy push press before the triples, the row alone with its B-week note; about 70 min', async ({ page }) => {
    await open(page, THU_14_JAN, BLOCK_3);
    await switchDay(page, 2);
    await expect(page.locator('body')).toContainText('About 70 min, 80 at most');
    expect(await exerciseNames(page)).toEqual(DAY_2);
    expect(await groupOf(page, HEAVY)).toEqual({ names: [HEAVY], alternate: false });
    expect(await groupOf(page, ROW)).toEqual({ names: [ROW], alternate: false });
    await expect(row(page, HEAVY)).toContainText('2 sets of 6');
    await expect(row(page, ROW)).toContainText('3 sets of 10');
    await expect(row(page, 'Deadlift')).toContainText('2 sets of 3');
    expect(await timeLines(page)).toEqual({ short: SHORT_2, long: LONG_2 });
    await openItem(page, ROW);
    await expect(card(page, ROW)).toContainText('B week: split-stance one-arm cable row instead, 3 × 10 each side');
  });
});

test.describe('§55 week 20 reads as before', () => {
  test('front squat day: the light push press with the jumps, the heavy push press with the pull-up, about 68 min', async ({ page }) => {
    await open(page, WED_27_JAN, BLOCK_4);
    await switchDay(page, 1);
    await expect(page.locator('body')).toContainText('About 68 min, 80 at most');
    expect(await exerciseNames(page)).toEqual(['Jump test', 'Drop jump', 'Skater bound', 'Trap-bar jump', LIGHT, 'Front squat', RDL, HEAVY, PULL, 'Spanish squat hold']);
    expect(await groupOf(page, HEAVY)).toEqual({ names: [HEAVY, PULL], alternate: true });
    expect(await groupOf(page, RDL)).toEqual({ names: [RDL], alternate: false });
    await expect(row(page, STRICT)).toHaveCount(0);
    await expect(row(page, LANDMINE)).toHaveCount(0);
    expect(await timeLines(page)).toEqual({
      short: 'Only 45 to 50 minutes? Keep the jump test, drop jumps, trap-bar jumps, front squat, dumbbell Romanian deadlift and 1 set of the push press. Everything else goes this time; skip it and pick Out of time.',
      long: 'Running long? First drop the pull-up to 2 sets, then leave it out. The push press never drops below 1 set. Never cut the jumps, the front squat or the Romanian deadlift.',
    });
    await openItem(page, LIGHT);
    await expect(card(page, LIGHT)).not.toContainText('weeks 17 to 19');
  });

  test('deadlift day: the jump shrug alone at 4 sets, the strict press back with the row, about 68 min', async ({ page }) => {
    await open(page, THU_28_JAN, BLOCK_4);
    await switchDay(page, 2);
    await expect(page.locator('body')).toContainText('About 68 min, 80 at most');
    expect(await exerciseNames(page)).toEqual(['Jump shrug', 'Deadlift', SPLIT, 'Seated hip abduction', LANDMINE, ROW]);
    await expect(row(page, 'Jump shrug')).toContainText('4 sets of 3');
    expect(await groupOf(page, LANDMINE)).toEqual({ names: [LANDMINE, ROW], alternate: true });
    expect(await groupOf(page, SPLIT)).toEqual({ names: [SPLIT, 'Seated hip abduction'], alternate: true });
    await expect(row(page, HEAVY)).toHaveCount(0);
    await expect(row(page, LIGHT)).toHaveCount(0);
    expect(await timeLines(page)).toEqual({
      short: 'Only 45 to 50 minutes? Keep the jump shrug at 2 sets, the deadlift, the split squat with the seated abduction, and the strict press at 2 sets. The row goes this time; skip it and pick Out of time.',
      long: 'Running long? First drop the row to 2 sets, then leave it out. Then swap the split squat for the hack squat. Never cut the jump shrug, the deadlift, the abduction or the press.',
    });
    await openItem(page, LANDMINE);
    await expect(card(page, LANDMINE)).toContainText('B week: one-arm landmine press, no leg drive, 6 to 8 reps each side.');
    await expect(card(page, LANDMINE)).not.toContainText('On Day 1');
  });
});

test('§55 the heavy push press keeps one weight across the move: logged on the front squat day in week 16, offered on the deadlift day in week 17', async ({ page }) => {
  await open(page, MON_28_DEC, BLOCK_3);
  await switchDay(page, 1);
  await openItem(page, HEAVY);
  await setWeight(page, HEAVY, '22');
  await tickAll(page, HEAVY);
  await answer(page, HEAVY, { reps: 6, left: '1' });
  expect((await stored(page)).log.at(-1)!.log).toMatchObject({ kind: 'slot', slot: 'db_pp_strength', load: 22 });

  await reopenAt(page, THU_7_JAN);
  await switchDay(page, 2);
  await expect(row(page, HEAVY)).toContainText('22 kg');
  await openItem(page, HEAVY);
  await tickAll(page, HEAVY);
  await answer(page, HEAVY, { reps: 6, left: '1' });
  const s = await stored(page);
  expect(s.log.at(-1)!.log).toMatchObject({ kind: 'slot', slot: 'db_pp_strength', load: 22, sets_done: 2 });
  expect((await entries(page, 'session_start')).at(-1)!.log).toMatchObject({ day: 2 });

  // History names both sessions by their day; the week 16 one is as it was.
  await tab(page, 'History');
  await expect(day(page, 'Thu 7 Jan').locator('.t')).toHaveText('Deadlift day');
  await expect(day(page, 'Mon 28 Dec').locator('.t')).toHaveText('Front squat day');
});

test('§55 a missed session added with only a moved press still gets its day in History', async ({ page }) => {
  // From the plain initial state, so that what is added replays from an empty log.
  await open(page, THU_21_JAN);
  const add = async (date: string, dayTitle: RegExp, slot: string): Promise<void> => {
    await tab(page, 'History');
    await openAdd(page);
    await sheet(page).getByLabel('When did you train?').fill(date);
    await sheet(page).getByRole('radio', { name: dayTitle }).click();
    await sheet(page).getByRole('button', { name: /^Next/ }).click();
    const s = await correct(page, slot);
    await s.getByLabel('Weight', { exact: true }).fill('20');
    await s.getByLabel('Reps, last set', { exact: true }).fill('6');
    await s.getByRole('group', { name: 'How many reps were left?' }).getByRole('button', { name: '1', exact: true }).click();
    await s.getByRole('button', { name: 'Add it' }).click();
    await saveChanges(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  // Week 18, front squat day: only the one-arm landmine press, the B-week stand-in.
  await add('2027-01-11', /^Front squat day/, 'landmine_strict_press');
  // Week 17, deadlift day: only the heavy push press. Week 17, front squat day: only the dumbbell strict press.
  await add('2027-01-07', /^Deadlift day/, 'db_pp_strength');
  await add('2027-01-04', /^Front squat day/, 'db_strict_press');
  expect(await entries(page, 'session_start')).toHaveLength(0);

  await tab(page, 'History');
  await expect(day(page, 'Mon 11 Jan').locator('.t')).toHaveText('Front squat day');
  await expect(day(page, 'Thu 7 Jan').locator('.t')).toHaveText('Deadlift day');
  await expect(day(page, 'Mon 4 Jan').locator('.t')).toHaveText('Front squat day');
});

test('§55 the landmine press logged with no session start around it still reads as the front squat day in week 18', async ({ page }) => {
  await open(page, MON_11_JAN);
  await switchDay(page, 1);
  await openItem(page, LANDMINE);
  await setWeight(page, LANDMINE, '25');
  await tickAll(page, LANDMINE);
  await answer(page, LANDMINE, { reps: 7, left: '2' });
  // Take the session start out of the stored log, as in a log that never had one: only the press is left on that date.
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('acro-base-sc/state')!);
    state.log = state.log.filter((e: { kind: string }) => e.kind !== 'session_start');
    localStorage.setItem('acro-base-sc/state', JSON.stringify(state));
    localStorage.removeItem('acro-base-sc/draft');
  });
  await reopenAt(page, THU_14_JAN);
  const left = (await stored(page)).log.filter((e) => e.date === '2027-01-11');
  expect(left.filter((e) => e.kind === 'session_start' || e.kind === 'session_end')).toHaveLength(0);
  expect(left.filter((e) => e.kind === 'slot').map((e) => e.log.slot)).toEqual(['landmine_strict_press']);
  await tab(page, 'History');
  await expect(day(page, 'Mon 11 Jan').locator('.t')).toHaveText('Front squat day');
  await day(page, 'Mon 11 Jan').click();
  await expect(page.locator('.rec-title')).toHaveText('Front squat day');
});
