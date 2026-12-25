/**
 * Release 3.8 (config v1.14, engine A.48 to A.50, ui_spec_v1_11.md §37), on
 * a phone-sized screen. Programme weeks 16 to 19: Day 2 opens with the
 * jump shrug at 2 sets, the Bulgarian split squat jump and the explosive
 * DB push press (shown as "Dumbbell push press, fast"); Day 1 no longer
 * has the last one; the jump shrug's weight is held. Week 15 and Block 4
 * read as before.
 * Synthetic data only: the initial state.
 */
import { expect, test } from '@playwright/test';
import { item, open, openBlock, reopenAt, stored } from './helpers';

const FRI_25_DEC = '2026-12-25T18:00:00+08:00'; // week 15
const MON_28_DEC = '2026-12-28T18:00:00+08:00'; // week 16
const THU_31_DEC = '2026-12-31T18:00:00+08:00'; // week 16
const THU_7_JAN = '2027-01-07T18:00:00+08:00'; // week 17
const THU_28_JAN = '2027-01-28T18:00:00+08:00'; // week 20, Block 4

test('§37 week 16 Day 2: jump shrug 2 sets, split squat jump, light push press, about 77 min', async ({ page }) => {
  await open(page, THU_31_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.locator('body')).toContainText('about 77 min, 80 max');

  const shrug = item(page, 'Jump shrug');
  await expect(shrug).toContainText('2 sets in weeks 16 to 19. Use the same weight as last time: none is added, so do not work up to a heavier one.');
  await expect(shrug).toContainText('jump as high as you can');

  const jump = item(page, 'Bulgarian split squat jump');
  await expect(jump).toBeVisible();
  await expect(jump).toContainText('2 × 3 each side');
  await expect(jump).toContainText('Bodyweight, shoes on, back foot on the bench.');
  await expect(jump).toContainText('hold until you are fully still');

  const press = item(page, 'Dumbbell push press, fast');
  await expect(press).toBeVisible();
  await expect(press).toContainText('Moved here from Day 1 for weeks 16 to 19. First time: pick a light pair you can drive fast, then keep that pair every week.');

  // The three explosive items share the open block, in order; the deadlift is a later one.
  const names = await page.locator('.card.focus .item').getByRole('heading').allInnerTexts();
  expect(names).toEqual(['Jump shrug', 'Bulgarian split squat jump', 'Dumbbell push press, fast']);
  await expect(page.locator('.next-card', { hasText: 'Deadlift' })).toHaveCount(1);
  await expect(page.locator('body')).toContainText('The split squat jump and the row go this time');
});

test('§37 the split squat jump logs as done and moves nothing', async ({ page }) => {
  await open(page, THU_31_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  const jump = item(page, 'Bulgarian split squat jump');
  await jump.getByRole('button', { name: 'Done', exact: true }).click();
  const s = await stored(page);
  expect(s.log.at(-1)!.log).toMatchObject({ kind: 'fixed', slot: 'bss_jump', done: true });
  expect(s.explosive ?? {}).toEqual({});
});

test('§37 a held jump shrug: a clean session adds no weight and says so', async ({ page }) => {
  await open(page, THU_31_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  const shrug = item(page, 'Jump shrug');
  await shrug.getByRole('spinbutton', { name: 'Load', exact: true }).fill('60');
  await shrug.getByRole('button', { name: 'Log', exact: true }).click();
  expect((await stored(page)).explosive).toMatchObject({ jump_shrug: { load: 60, clean_streak: 0 } });

  // The next week it offers the same weight, says it is held, and logging it moves nothing.
  await reopenAt(page, THU_7_JAN);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(shrug).toContainText('60 kg');
  await expect(shrug).toContainText('Weight held: no more is added to this lift. Log a different weight if you change it.');
  await expect(shrug).not.toContainText('it goes up 2.5 kg');
  await shrug.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.locator('body')).toContainText('Holding 60 kg. No more weight is added to this lift.');
  expect((await stored(page)).explosive).toMatchObject({ jump_shrug: { load: 60, clean_streak: 0 } });
});

test('§37 week 16 Day 1: no light push press, about 61 min', async ({ page }) => {
  await open(page, MON_28_DEC);
  await page.getByRole('button', { name: 'Day 1', exact: true }).click();
  await expect(page.locator('body')).toContainText('about 61 min, 80 max');
  await expect(page.getByText('Dumbbell push press, fast')).toHaveCount(0);
  await expect(page.getByText('Trap-bar jump').first()).toBeVisible();
});

test('§37 week 15 and Block 4 read as before', async ({ page }) => {
  await open(page, FRI_25_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.locator('body')).toContainText('about 68 min, 80 max');
  await expect(page.getByText('Bulgarian split squat jump')).toHaveCount(0);
  await expect(page.getByText('Dumbbell push press, fast')).toHaveCount(0);

  await open(page, THU_28_JAN);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.locator('body')).toContainText('about 68 min, 80 max');
  await expect(page.getByText('Bulgarian split squat jump')).toHaveCount(0);
  await page.getByRole('button', { name: 'Day 1', exact: true }).click();
  await openBlock(page, 'Dumbbell push press, fast');
  await expect(page.getByText('Dumbbell push press, fast').first()).toBeVisible();
});
