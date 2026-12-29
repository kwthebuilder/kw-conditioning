/**
 * Release 1 on a phone-sized screen (ui_spec_v1_3.md §13, kept for
 * regression; steps in the layout of ui_spec_v1_13.md). Starts from the
 * initial state (week 2 is the first logged week) with a fixed clock.
 * Synthetic numbers only; no training data in this repo.
 */
import { expect, test, type Page } from '@playwright/test';
import { answer, card, closeSession, correct, editSession, entries, line, more, open, openDone, openItem, openLine, saveChanges, pill, reopenAt, sheet, stored, tab, tickAll, dismiss } from './helpers';

test('live session: reps left required, 0 reps asks, skip, undo, finish once', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await expect(page.locator('h1.today')).toHaveText('Front squat day');
  await expect(page.locator('.about')).toContainText('About 72 min');

  await openItem(page, 'Front squat');
  const fs = card(page, 'Front squat');
  await expect(fs).toContainText('77.5 kg');
  await expect(fs).toContainText('Medium week');
  await tickAll(page, 'Front squat');
  await more(fs, 'Reps, last set', 5); // 3, 4, 5, 6, 7
  await fs.getByRole('button', { name: 'Log it' }).click();
  await expect(fs.getByText('Choose how many reps were left.')).toBeVisible();
  await answer(page, 'Front squat', { left: '2' });
  await expect(pill(page)).toHaveAccessibleName('Undo: Front squat');
  await expect(page.locator('.done-row')).toContainText('1 done');
  // A logged exercise folds into the done row, and reads there as what was lifted.
  await page.locator('.done-row .open').click();
  await expect(page.locator('[data-done="front_squat"]')).toContainText('77.5 kg × 7 on the last set, 2 left');
  await dismiss(page);

  // Undo, still offered in the session sheet, restores the question.
  await page.getByRole('button', { name: 'Session options' }).click();
  await sheet(page, 'Session').getByRole('button', { name: 'Undo: Front squat' }).click();
  await expect(card(page, 'Front squat').getByRole('button', { name: 'Log it' })).toBeVisible();
  expect(await entries(page, 'barbell')).toHaveLength(0);

  // 0 reps on the Romanian deadlift asks first; skip instead records a reason and moves nothing.
  await openItem(page, 'Romanian deadlift');
  await tickAll(page, 'Romanian deadlift');
  await answer(page, 'Romanian deadlift', { reps: 0, left: '2' });
  await expect(sheet(page)).toContainText('0 reps counts as a failed set and brings the weight down.');
  await sheet(page).getByRole('button', { name: 'Skip instead' }).click();
  await sheet(page).getByRole('button', { name: 'Out of time' }).click();
  const done = await openDone(page, 'rdl');
  await expect(done).toContainText('Skipped: out of time');
  await expect(done).toContainText("Your weights don't change.");
  await dismiss(page);

  // Closing asks about what is not logged, then logs one end.
  await closeSession(page);
  await expect(page.locator('.closing')).toContainText("That's the session.");
  expect(await entries(page, 'session_end')).toHaveLength(1);
});

test('a past session is a record; a correction is previewed and kept', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await openItem(page, 'Front squat');
  await tickAll(page, 'Front squat');
  await answer(page, 'Front squat', { reps: 7, left: '2' });
  await openItem(page, 'Romanian deadlift');
  await tickAll(page, 'Romanian deadlift');
  await answer(page, 'Romanian deadlift', { reps: 0, left: '2' });
  await page.getByRole('dialog', { name: '0 reps?' }).getByRole('button', { name: 'Log 0 reps' }).click();

  // Three days later the 21st opens from History as a record: the plan as shown on the day, never inputs.
  await reopenAt(page, '2026-09-24T18:00:00+08:00');
  await tab(page, 'History');
  await page.getByRole('button', { name: /Mon 21 Sep/ }).click();
  await expect(page.locator('.rec-title')).toHaveText('Front squat day');
  await expect(page.locator('.summary')).toContainText('Medium week');
  await expect(page.getByText('The plan is the one you saw on the day.')).toBeVisible();
  await expect(await openLine(page, 'front_squat')).toContainText('Plan: Medium week · 77.5 kg · 3 × 3');
  await dismiss(page);
  await expect(page.locator('.set, .answer, input')).toHaveCount(0);

  // Correct the 0-rep set to a skip: the preview shows the load coming back.
  await editSession(page);
  await (await correct(page, 'rdl')).getByRole('button', { name: 'Skip it' }).click();
  await sheet(page).getByRole('button', { name: 'Another reason' }).click();
  await sheet(page).getByRole('button', { name: /^Check changes/ }).click();
  await expect(sheet(page, 'Check the change')).toContainText('Romanian deadlift next time 95 → 100 kg');
  await dismissTo(page);
  await saveChanges(page);
  await expect(line(page, 'rdl')).toContainText(/changed Thu 24 Sep/);
  expect((await stored(page)).rdl.load_kg).toBe(100);
});

/** Closing the check goes back to the edit, with the change still there. */
async function dismissTo(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(sheet(page, 'Edit front squat day')).toContainText('Will read: Skipped');
}

test('an unchanged training max saves nothing', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await tab(page, 'More');
  await page.getByRole('button', { name: /^Front squat/ }).click();
  await page.getByRole('button', { name: /^What this max means/ }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText("That's the current max. Nothing to save.")).toBeVisible();
  expect(await entries(page, 'tm_override')).toHaveLength(0);
});
