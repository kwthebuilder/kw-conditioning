/**
 * Release 3.3 (ui_spec_v1_7.md §29 to §31, config v1.9), on a phone-sized
 * screen. Synthetic data only: the athlete-shaped fixture with invented numbers.
 */
import { expect, test } from '@playwright/test';
import { ATHLETE_SHAPED, card, logJumpTest, open, row, tick } from './helpers';

test('§30 the jump test card sits straight after the warm-up and says so', async ({ page }) => {
  await open(page, '2026-11-16T18:00:00+08:00', ATHLETE_SHAPED);
  const names = await page.locator('.r .name').allInnerTexts();
  expect(names[0]).toMatch(/^Warm-up/);
  expect(names[1]).toBe('Jump test');
  await expect(row(page, 'Jump test')).toContainText('end of the warm-up');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('.warm-text')).toContainText('Your glute warm-up');
  await page.getByRole('button', { name: 'Done: warm-up' }).click();
  await expect(card(page, 'Jump test')).toContainText('Straight after the 2 building jumps that end your warm-up.');
});

test('§31 the phase-start test says what reactive strength is and works it out from frames', async ({ page }) => {
  await open(page, '2026-11-09T18:00:00+08:00', ATHLETE_SHAPED);
  await logJumpTest(page);
  const pt = card(page, 'Phase-start test');
  await expect(pt).toContainText('Reactive strength index is time in the air divided by time on the floor');
  await tick(page, 'Phase-start test');
  await expect(pt.getByRole('button', { name: 'Calculate from video' })).toHaveCount(2);
  await pt.getByRole('button', { name: 'Calculate from video' }).first().click();
  await pt.getByLabel('frames per second').first().fill('240');
  await pt.getByLabel('frames in the air').first().fill('120');
  await pt.getByLabel('frames on the ground').fill('60');
  await pt.getByRole('button', { name: 'Use' }).first().click();
  await expect(pt.getByLabel('Best reactive strength index', { exact: true })).toHaveValue('2');
  await expect(page.locator('body')).not.toContainText('jump height divided by ground contact');
});

test('§29 Block 3 Day 1 keeps a heavy press: 2 × 6 dumbbell push press alternating with the pull-up', async ({ page }) => {
  await open(page, '2026-12-28T18:00:00+08:00', ATHLETE_SHAPED);
  const pair = page.locator('.next', { has: page.locator('[data-slot="db_pp_strength"]') });
  await expect(pair).toContainText('alternate these two');
  await expect(pair).toContainText('Dumbbell push press');
  await expect(pair).toContainText('Weighted pull-up');
  // config v1.14 (rationale v3.12): in weeks 16 to 19 the fast push press is on Day 2 and the seated abduction on Day 1, so Day 1 reads about 65 min.
  await expect(page.locator('.about')).toContainText('About 65 min');
});
