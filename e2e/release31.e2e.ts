/**
 * Release 3.1 (ui_spec_v1_5.md §23 to §26, config v1.7), on a phone-sized
 * screen. Synthetic data only: the initial state or the athlete-shaped
 * fixture with invented numbers.
 */
import { expect, test } from '@playwright/test';
import { ATHLETE_SHAPED, card, closeSession, dismiss, entries, logJumpTest, open, openItem, row, sessionSheet, sheet, switchDay, tab } from './helpers';

test('§24 the finished screen asks the session length and saves it as a record', async ({ page }) => {
  await open(page, '2026-11-09T18:00:00+08:00', ATHLETE_SHAPED);
  await logJumpTest(page, '50');
  await closeSession(page);
  await page.getByRole('button', { name: /^How long were you there/ }).click();
  const input = sheet(page).getByLabel('Minutes', { exact: true });
  // A 0-minute logging clock is no guess: the field starts empty.
  await expect(input).toHaveValue('');
  await input.fill('74');
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.closing')).toContainText("That's the session. 74 minutes.");
  await expect(page.getByRole('button', { name: /^How long were you there/ })).toContainText('74 min');
  const l = (await entries(page, 'session_length')).at(-1)!;
  expect(l.log).toMatchObject({ kind: 'session_length', date: '2026-11-09', day: 1, minutes: 74 });
});

test('§23 the card of maxes reads Block 2 in its own terms', async ({ page }) => {
  await open(page, '2026-11-09T18:00:00+08:00', ATHLETE_SHAPED);
  await tab(page, 'More');
  const line = page.locator('[data-card="Your numbers"]');
  await expect(line).toContainText(/Front squat\s*Estimated max\. Next time: test single, then 3 × 2 at/); // config v1.10: 3 heavy doubles
  await expect(line).not.toContainText('heavy week');
});

test('§26 the jump shrug card loads by speed; the seated abduction offers its swap', async ({ page }) => {
  await open(page, '2026-11-12T18:00:00+08:00', ATHLETE_SHAPED);
  await switchDay(page, 2);
  await openItem(page, 'Jump shrug');
  const shrug = card(page, 'Jump shrug');
  await expect(shrug).toContainText('Load by speed, not by a percentage');
  await expect(shrug).not.toContainText('70%');
  await openItem(page, 'Seated hip abduction');
  await page.getByRole('button', { name: 'Options: Seated hip abduction' }).click();
  await sheet(page).getByRole('button', { name: 'Do something else' }).click();
  await expect(sheet(page).getByRole('button', { name: 'Standing cable hip abduction, 3 s lowering' })).toBeVisible();
});

test('§28 the short-session list sits in Out of time, per day, not in the taper', async ({ page }) => {
  const out = async (): Promise<void> => (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  await open(page, '2026-11-09T18:00:00+08:00', ATHLETE_SHAPED);
  await out();
  await expect(sheet(page)).toContainText('Only 45 to 50 minutes? Keep the jump test, drop jumps, trap-bar jumps, front squat and dumbbell Romanian deadlift.');
  await dismiss(page);
  await switchDay(page, 2);
  await out();
  await expect(sheet(page)).toContainText('Only 45 to 50 minutes? Keep the jump shrug and landmine clean and push press at 2 sets each');
  await page.clock.setSystemTime(new Date('2027-03-01T18:00:00+08:00'));
  await page.reload();
  await expect(row(page, 'Front squat').or(row(page, 'Deadlift'))).toBeVisible();
  await out();
  await expect(sheet(page)).toContainText('Running long?');
  await expect(sheet(page)).not.toContainText('Only 45 to 50 minutes');
});
