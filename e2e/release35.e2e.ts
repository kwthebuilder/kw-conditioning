/**
 * Release 3.5 (config v1.11, design rationale v3.8), on a phone-sized screen.
 * Block 2 Day 2 rebuilt to fit the 80-minute cap. Synthetic data only: the
 * athlete-shaped fixture with invented numbers.
 */
import { expect, test } from '@playwright/test';
import { ATHLETE_SHAPED, card, dismiss, open, openItem, row, sessionSheet, sheet, switchDay } from './helpers';

const THU_19_NOV = '2026-11-19T18:00:00+08:00';

test('Block 2 Day 2 reads about 71 minutes and the new running-long line', async ({ page }) => {
  await open(page, THU_19_NOV, ATHLETE_SHAPED);
  await switchDay(page, 2);
  await expect(page.locator('.about')).toContainText('About 71 min, 80 at most');
  await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  await expect(sheet(page)).toContainText('Running long? First drop the carry and row. Then swap the split squat for the hack squat.');
  await dismiss(page);
});

test('Block 2 Day 2: split squat and abduction at 2 sets, the jump shrug still its own item before the deadlift', async ({ page }) => {
  await open(page, THU_19_NOV, ATHLETE_SHAPED);
  await switchDay(page, 2);
  const names = await page.locator('.r .name').allInnerTexts();
  expect(names.indexOf('Jump shrug')).toBeGreaterThan(-1);
  expect(names.indexOf('Jump shrug')).toBeLessThan(names.indexOf('Deadlift'));
  await expect(row(page, 'Seated hip abduction').locator('.pips i')).toHaveCount(2);
  await openItem(page, 'Bulgarian split squat');
  const bss = card(page, 'Bulgarian split squat, 3 s lowering');
  await expect(bss).toContainText('2 sets of 8 each side');
  await expect(bss.locator('.set')).toHaveCount(2);
  await expect(card(page, 'Seated hip abduction').locator('.set')).toHaveCount(2);
});
