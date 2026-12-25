/**
 * Release 3.8 (config v1.14, engine A.48 to A.50, ui_spec_v1_11.md §37), on
 * a phone-sized screen. Programme weeks 16 to 19: Day 2 opens with the
 * jump shrug at 2 sets, the Bulgarian split squat jump and the explosive
 * DB push press (shown as "Dumbbell push press, fast"); Day 1 no longer
 * has the last one; the jump shrug's weight is held. Week 15 and Block 4
 * read as before. The seated hip abduction is on Day 1 in these weeks,
 * alternated with the Romanian deadlift; the split squat stands alone.
 * Synthetic data only: the initial state.
 */
import { expect, test } from '@playwright/test';
import { item, open, openItem, reopenAt, stored } from './helpers';

const FRI_25_DEC = '2026-12-25T18:00:00+08:00'; // week 15
const MON_28_DEC = '2026-12-28T18:00:00+08:00'; // week 16
const THU_31_DEC = '2026-12-31T18:00:00+08:00'; // week 16
const THU_7_JAN = '2027-01-07T18:00:00+08:00'; // week 17
const THU_28_JAN = '2027-01-28T18:00:00+08:00'; // week 20, Block 4

test('§37 week 16 Day 2: jump shrug 2 sets, split squat jump, light push press, about 73 min', async ({ page }) => {
  await open(page, THU_31_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.locator('body')).toContainText('about 73 min, 80 max');

  const shrug = item(page, 'Jump shrug');
  await expect(shrug).toContainText('2 sets in weeks 16 to 19. Use the same weight as last time: none is added, so do not work up to a heavier one.');
  await expect(shrug).toContainText('jump as high as you can');

  // Opened in turn: one exercise is open at a time.
  await openItem(page, 'Bulgarian split squat jump');
  const jump = item(page, 'Bulgarian split squat jump');
  await expect(jump).toBeVisible();
  await expect(jump).toContainText('2 × 3 each side');
  await expect(jump).toContainText('Bodyweight, shoes on, back foot on the bench.');
  await expect(jump).toContainText('hold until you are fully still');

  await openItem(page, 'Dumbbell push press, fast');
  const press = item(page, 'Dumbbell push press, fast');
  await expect(press).toBeVisible();
  await expect(press).toContainText('Moved here from Day 1 for weeks 16 to 19. First time: pick a light pair you can drive fast, then keep that pair every week.');

  // The three explosive items come first, in order; the deadlift follows them.
  const names = await page.locator('.run-sheet .item:not(.warmup)').getByRole('heading').allInnerTexts();
  expect(names.slice(0, 4)).toEqual(['Jump shrug', 'Bulgarian split squat jump', 'Dumbbell push press, fast', 'Deadlift']);
  await expect(page.locator('.item.closed.todo', { hasText: 'Deadlift' })).toHaveCount(1);
  await expect(page.locator('body')).toContainText('The split squat jump and the row go this time');
});

test('§37 the split squat jump logs as done and moves nothing', async ({ page }) => {
  await open(page, THU_31_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await openItem(page, 'Bulgarian split squat jump');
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
  await shrug.getByRole('spinbutton', { name: 'Weight', exact: true }).fill('60');
  await shrug.getByRole('button', { name: 'Log', exact: true }).click();
  expect((await stored(page)).explosive).toMatchObject({ jump_shrug: { load: 60, clean_streak: 0 } });

  // The next week it offers the same weight, says it is held, and logging it moves nothing.
  await reopenAt(page, THU_7_JAN);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(shrug).toContainText('60 kg');
  await expect(shrug).toContainText('Keep this weight: no more goes on this lift. If you use a different one, log it.');
  await expect(shrug).not.toContainText('it goes up 2.5 kg');
  await shrug.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.locator('body')).toContainText('Stay at 60 kg. No more weight goes on this lift.');
  expect((await stored(page)).explosive).toMatchObject({ jump_shrug: { load: 60, clean_streak: 0 } });
});

test('§37 week 16 Day 1: no light push press, about 65 min', async ({ page }) => {
  await open(page, MON_28_DEC);
  await page.getByRole('button', { name: 'Day 1', exact: true }).click();
  await expect(page.locator('body')).toContainText('about 65 min, 80 max');
  await expect(page.getByText('Dumbbell push press, fast')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Trap-bar jump', exact: true })).toBeVisible();
});

test('§37 the seated abduction alternates with the Romanian deadlift on Day 1; the split squat stands alone on Day 2', async ({ page }) => {
  await open(page, MON_28_DEC);
  await page.getByRole('button', { name: 'Day 1', exact: true }).click();
  await expect(page.locator('body')).toContainText('the Romanian deadlift or the abduction.');
  await expect(page.locator('body')).toContainText('the dumbbell Romanian deadlift with the seated abduction, and 1 set of the push press.');
  await openItem(page, 'Seated hip abduction');
  const pair = page.locator('.group', { hasText: 'Seated hip abduction' });
  await expect(pair).toContainText('Superset: alternate the two');
  expect(await pair.locator('.item').getByRole('heading').allInnerTexts()).toEqual(['Romanian deadlift, dumbbells', 'Seated hip abduction']);
  await expect(item(page, 'Seated hip abduction')).toContainText('Moved here from Day 2 for weeks 16 to 19. Alternate it with the Romanian deadlift.');

  await reopenAt(page, THU_31_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.locator('body')).toContainText('Never cut the jump shrug, the deadlift or the press.');
  await expect(page.locator('.item.closed.todo', { hasText: 'Seated hip abduction' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Seated hip abduction', exact: true })).toHaveCount(0);
  const squat = page.locator('.item.closed.todo', { hasText: 'Bulgarian split squat, 3 s lowering' });
  await expect(squat).toHaveCount(1);
  await expect(page.locator('.group', { hasText: 'Bulgarian split squat, 3 s lowering' })).not.toContainText('Superset');
});

test('§37 week 15 and Block 4 read as before', async ({ page }) => {
  await open(page, FRI_25_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.locator('body')).toContainText('about 68 min, 80 max');
  await expect(page.locator('.group', { hasText: 'Seated hip abduction' })).toContainText('Superset: alternate the two');
  await expect(page.locator('.group', { hasText: 'Seated hip abduction' })).toContainText('Bulgarian split squat, 3 s lowering');
  await expect(page.getByText('Bulgarian split squat jump')).toHaveCount(0);
  await expect(page.getByText('Dumbbell push press, fast')).toHaveCount(0);

  await open(page, THU_28_JAN);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.locator('body')).toContainText('about 68 min, 80 max');
  await expect(page.locator('.group', { hasText: 'Seated hip abduction' })).toContainText('Superset: alternate the two');
  await expect(page.locator('.group', { hasText: 'Seated hip abduction' })).toContainText('Bulgarian split squat, 3 s lowering');
  await expect(page.getByText('Bulgarian split squat jump')).toHaveCount(0);
  await page.getByRole('button', { name: 'Day 1', exact: true }).click();
  await expect(page.locator('.item.closed.todo', { hasText: 'Seated hip abduction' })).toHaveCount(0);
  await expect(page.locator('.group', { hasText: 'Romanian deadlift, dumbbells' })).not.toContainText('Superset');
  await openItem(page, 'Dumbbell push press, fast');
  await expect(page.getByText('Dumbbell push press, fast').first()).toBeVisible();
});
