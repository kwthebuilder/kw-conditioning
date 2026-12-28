/**
 * The programme 1.6 release (ui_spec_v1_4.md §18 to §21, config v1.6), on a
 * phone-sized screen. Synthetic data only: the initial state, or the
 * athlete-shaped fixture with invented numbers. Today's date is set by
 * each test.
 */
import { expect, test } from '@playwright/test';
import { answer, ATHLETE_SHAPED, card, closeSession, dismiss, entries, logJumpTest, open, openDone, openItem, options, row, sessionSheet, sheet, stored, switchDay, tab, tick, tickAll } from './helpers';

const MON_19_OCT = '2026-10-19T18:00:00+08:00';
// Config v1.11 (rationale v3.8): the Day 2 line drops the carry and row first, since Block 2 already runs the upper pair at 2 rounds.
const NOTE = 'Running long? First drop the carry and row. Then swap the split squat for the hack squat. Never cut the explosive work, the deadlift or the abduction.';

test('the session-start tendon question: one tap for No, never blocks logging', async ({ page }) => {
  await open(page, MON_19_OCT, ATHLETE_SHAPED);
  const check = page.locator('.session-check');
  await expect(check).toContainText('Any tendon pain above 3/10 in the last 48 hours?');
  // It does not block: the jump test logs with the question still open.
  await logJumpTest(page);
  // Live, it steps back to one row, which opens it.
  await expect(page.locator('.session-check')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tendon check not answered' }).click();
  await sheet(page).getByRole('button', { name: 'No', exact: true }).click();
  await expect(page.getByText('Tendon check not answered')).toHaveCount(0);
  const tc = (await entries(page, 'tissue_check')).at(-1)!;
  expect(tc.log).toMatchObject({ kind: 'tissue_check', date: '2026-10-19', for_date: '2026-10-19', above_3: false, scores: {} });
  // The morning-after card is gone: the next day shows no check-in card.
  await page.clock.setSystemTime(new Date('2026-10-20T08:00:00+08:00'));
  await page.reload();
  await expect(page.locator('.checkin')).toHaveCount(0);
});

test('the session-start question on Day 2 asks site and score only after Yes', async ({ page }) => {
  await open(page, '2026-10-22T18:00:00+08:00', ATHLETE_SHAPED);
  await switchDay(page, 2);
  await expect(page.getByLabel('Patellar tendon', { exact: true })).toHaveCount(0);
  await page.locator('.session-check').getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(sheet(page).getByLabel('Patellar tendon', { exact: true })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Patellar tendon: more' }).click();
  await sheet(page).getByRole('button', { name: 'Save', exact: true }).click();
  const tc = (await entries(page, 'tissue_check')).at(-1)!;
  expect(tc.log).toMatchObject({ above_3: true, scores: { patellar: 1, gluteal: 0, shoulder: 0 } });
});

test('the running-long note and the minutes line show on every session', async ({ page }) => {
  await open(page, MON_19_OCT, ATHLETE_SHAPED);
  await expect(page.locator('.about')).toContainText('About 70 min, 80 at most');
  // Config v1.8 (ui §28): Day 1 has its own running-long line; Day 2 has its own from config v1.11.
  await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  await expect(page.locator('.session-note')).toContainText('Running long? First drop the upper pair to 2 rounds, then leave it out.');
  await dismiss(page);
  await switchDay(page, 2);
  await expect(page.locator('.about')).toContainText('About 63 min, 80 at most');
  await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  await expect(page.locator('.session-note')).toContainText(NOTE);
});

test('the warm-up and the jump test carry the new words', async ({ page }) => {
  await open(page, MON_19_OCT, ATHLETE_SHAPED);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  // Config v1.9 (ui §30): the warm-up hands over to the jump test on Day 1.
  await expect(page.locator('.warm-text')).toContainText('2 jumps building from easy to near-max. On Day 1 the jump test comes straight after');
  await page.getByRole('button', { name: 'Done: warm-up' }).click();
  await expect(card(page, 'Jump test')).toContainText('Leave the same gap between the three jumps every time.');
});

test('the light-week card reads the new line', async ({ page }) => {
  await open(page, MON_19_OCT, ATHLETE_SHAPED);
  // The athlete-shaped log ends with the front squat due a medium week; a light week is two Day 1s on.
  const s = JSON.parse(ATHLETE_SHAPED) as { lifts: { front_squat: { next_position: number } } };
  s.lifts.front_squat.next_position = 1;
  await page.evaluate((x) => localStorage.setItem('acro-base-sc/state', x), JSON.stringify(s));
  await page.reload();
  await openItem(page, 'Front squat');
  await expect(card(page, 'Front squat')).toContainText('Light week: 3 sets of 4 at this load. Stop at 4, even if you have more.');
});

test('Do something else: one tap picks the swap, the numbers are optional, nothing moves', async ({ page }) => {
  await open(page, MON_19_OCT, ATHLETE_SHAPED);
  await openItem(page, 'Weighted pull-up');
  const before = await stored(page);
  await (await options(page, 'Weighted pull-up')).getByRole('button', { name: 'Do something else' }).click();
  await sheet(page).getByRole('button', { name: 'Chest-supported row' }).click();
  await sheet(page).getByLabel('Weight, optional', { exact: true }).fill('30');
  await sheet(page).getByRole('button', { name: 'Log it' }).click();
  await expect(page.locator('.undo-pill')).toHaveText('Undo: weighted pull-up swap');
  const after = await stored(page);
  const swap = after.log.at(-1)!;
  expect(swap.log).toMatchObject({ kind: 'swap', slot: 'pull_up', date: '2026-10-19', to: 'Chest-supported row', load: 30 });
  for (const k of ['lifts', 'rdl', 'accessories', 'explosive', 'depth_jump'] as const) expect(after[k]).toEqual(before[k]);
  // The pull-up counts as done and reads as swapped; opened, it says that no weight changes.
  await expect(page.locator('[data-dot="pull_up"]')).toHaveClass(/done/);
  const done = await openDone(page, 'pull_up');
  await expect(done).toContainText('Did Chest-supported row instead, 30 kg');
  await expect(done).toContainText("Your weights don't change.");
});

test('a swapped front squat moves nothing, and Day 2 comes next', async ({ page }) => {
  await open(page, MON_19_OCT, ATHLETE_SHAPED);
  await openItem(page, 'Front squat');
  const tm = (await stored(page)).lifts.front_squat!.tm;
  await (await options(page, 'Front squat')).getByRole('button', { name: 'Do something else' }).click();
  await sheet(page).getByRole('button', { name: 'Belt squat' }).click();
  await sheet(page).getByRole('button', { name: 'Log it' }).click();
  await expect(await openDone(page, 'front_squat')).toContainText("It counts as the day's main lift, so the other day comes next.");
  await dismiss(page);
  const s = await stored(page);
  expect(s.lifts.front_squat!.tm).toBe(tm);
  expect(s.lifts.front_squat!.next_position).toBe(2);
  await closeSession(page);
  await expect(page.locator('.next')).toContainText('Deadlift day');
});

test('the phase-start test sits at the start of the explosive work on the first Day 1 of Block 2, record only', async ({ page }) => {
  await open(page, '2026-11-09T18:00:00+08:00', ATHLETE_SHAPED);
  await expect(page.locator('.next').nth(1).locator('.name').first()).toHaveText('Phase-start test');
  await logJumpTest(page);
  const pt = card(page, 'Phase-start test');
  // Config v1.9 (ui §31): filmed in slow motion, counted inside the session, with the formula in words.
  await expect(pt).toContainText('Film 3 drop jumps and 1 trap-bar jump set in slow motion; they are the first 3 of your drop jumps and your first trap-bar set, not extra.');
  const before = await stored(page);
  await tick(page, 'Phase-start test');
  await pt.getByRole('button', { name: 'Save' }).click();
  await expect(pt.getByText('Enter at least one number, or skip it.')).toBeVisible();
  await pt.getByLabel('Best reactive strength index', { exact: true }).fill('2.137');
  await pt.getByLabel('Best trap-bar jump height', { exact: true }).fill('41.5');
  await pt.getByRole('button', { name: 'Save' }).click();
  const after = await stored(page);
  expect(after.log.at(-1)!.log).toMatchObject({ kind: 'phase_test', date: '2026-11-09', rsi: 2.14, trap_bar_cm: 41.5 });
  for (const k of ['lifts', 'rdl', 'accessories', 'explosive', 'depth_jump'] as const) expect(after[k]).toEqual(before[k]);
  // Once the front squat is logged in Block 2, a later Day 1 does not offer the test again.
  await openItem(page, 'Front squat');
  await (await options(page, 'Front squat')).getByRole('button', { name: /^Skip the test single/ }).click();
  await tickAll(page, 'Front squat');
  await answer(page, 'Front squat', { left: '3' });
  expect((await stored(page)).lifts.front_squat!.last_logged).toBe('2026-11-09');
  await page.clock.setSystemTime(new Date('2026-11-16T18:00:00+08:00'));
  await page.reload();
  await switchDay(page, 1);
  await expect(row(page, 'Front squat')).toBeVisible();
  await expect(page.getByText('Phase-start test', { exact: true })).toHaveCount(0);
});

test('the export lists a swap and a phase-start test in plain words', async ({ page }) => {
  await open(page, '2026-11-09T18:00:00+08:00', ATHLETE_SHAPED);
  await logJumpTest(page);
  await tick(page, 'Phase-start test');
  await card(page, 'Phase-start test').getByLabel('Best reactive strength index', { exact: true }).fill('2.1');
  await card(page, 'Phase-start test').getByRole('button', { name: 'Save' }).click();
  await (await options(page, 'Drop jump')).getByRole('button', { name: 'Do something else' }).click();
  await sheet(page).getByRole('button', { name: 'Skater bound' }).click();
  await sheet(page).getByRole('button', { name: 'Log it' }).click();
  await tab(page, 'More');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Export a copy/ }).click()]);
  const text = await (await import('node:fs/promises' as string)).readFile(await download.path(), 'utf8') as string;
  expect(text).toContain('- 2026-11-09 Phase-start test: best reactive strength index 2.10');
  expect(text).toContain('- 2026-11-09 Depth jump: swapped to Skater bound');
});
