/**
 * Release 3.4 (ui_spec_v1_8.md §32 to §34, config v1.10, engine A.43 and
 * A.44), on a phone-sized screen. Synthetic data only: the initial state.
 */
import { expect, test } from '@playwright/test';
import { answer, card, correct, editSession, line, more, open, openItem, options, reopenAt, saveChanges, sheet as dialog, stored, switchDay, tab, tick, tickAll } from './helpers';

const singleGroup = 'Reps left after the single';

test('§32 the test single asks for reps left, and a logged single can be changed', async ({ page }) => {
  await open(page, '2026-11-12T18:00:00+08:00');
  await switchDay(page, 2);
  await openItem(page, 'Deadlift');
  const dl = card(page, 'Deadlift');
  await expect(dl).toContainText('Work up to one clean rep with 1 to 2 left');
  await dl.getByRole('button', { name: 'Done: Deadlift test single' }).click();
  await more(dl, 'Single', 1);
  await dl.getByRole('button', { name: 'Log it' }).click();
  await expect(dl.getByText('Choose how many reps you had left.')).toBeVisible();
  await dl.getByRole('group', { name: singleGroup }).getByRole('button', { name: '1' }).click();
  await dl.getByRole('button', { name: 'Log it' }).click();

  let s = await stored(page);
  const single = s.log.filter((e) => e.kind === 'single').pop()!.log as { load: number; rir: number };
  expect(single.rir).toBe(1);
  expect(s.lifts.deadlift!.tm).toBeCloseTo(single.load * (0.9 / 0.955), 6);

  // The single stays on the lift as a done row that can be changed, and the doubles follow it.
  const rec = dl.locator('.set.done').first();
  await expect(rec).toContainText(`${single.load} kg × 1 · 1 left`);
  await expect(dl.getByRole('button', { name: 'Done: Deadlift, set 1' })).toBeVisible();
  await rec.getByRole('button').click();
  await expect(dialog(page)).toContainText('Estimated max');
  await dialog(page).getByRole('button', { name: '2', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Check the change' }).click();
  await page.getByRole('dialog', { name: 'Check the change' }).getByRole('button', { name: 'Save changes' }).click();
  s = await stored(page);
  expect(s.log.some((e) => e.kind === 'correction')).toBe(true);
  expect(s.lifts.deadlift!.tm).toBeCloseTo(single.load * (0.9 / 0.93), 6);
  await expect(rec).toContainText(`${single.load} kg × 1 · 2 left`);
});

test('§32 a skipped single is gone for the day', async ({ page }) => {
  await open(page, '2026-11-12T18:00:00+08:00');
  await switchDay(page, 2);
  await openItem(page, 'Deadlift');
  await (await options(page, 'Deadlift')).getByRole('button', { name: /^Skip the test single/ }).click();
  await expect(card(page, 'Deadlift')).toBeVisible();
  await expect(card(page, 'Deadlift')).not.toContainText('Test single');
  await expect((await options(page, 'Deadlift')).getByRole('button', { name: /test single/ })).toHaveCount(0);
});

test('§34 Block 2 heavy doubles: 3 doubles at 87% of max, the effort rule, and 1 left is not a failure', async ({ page }) => {
  await open(page, '2026-11-16T18:00:00+08:00');
  await openItem(page, 'Front squat');
  const fs = card(page, 'Front squat');
  await expect(fs).toContainText('87% of your max');
  await (await options(page, 'Front squat')).getByRole('button', { name: /^Skip the test single/ }).click();
  await expect(fs).toContainText('Earlier doubles: stop with 2 to 3 left. The last double may go to 1 left, never to 0.');
  await expect(fs.locator('.set')).toHaveCount(3);
  await tick(page, 'Front squat', 3);
  await answer(page, 'Front squat', { left: '1', log: false });
  await expect(fs.locator('.preview')).toContainText('estimated max');
  await expect(fs.locator('.preview')).not.toContainText('no reps left');
  await answer(page, 'Front squat', { left: '0', log: false });
  await expect(fs.locator('.preview')).toContainText('no reps left, or a double short');
  // Accessories: the last set may go to the last rep with good form.
  await openItem(page, 'Romanian deadlift');
  await expect(page.locator('.live')).toContainText('Earlier sets with 1 to 2 left. Last set: as many clean reps as you can, up to the last one with good form.');
});

test('§33 the estimated max is the headline; setting it by hand stores 90% as the training max', async ({ page }) => {
  await open(page, '2026-11-16T18:00:00+08:00');
  // Nothing is logged yet, so the max opens from More.
  await tab(page, 'More');
  const chip = page.getByRole('button', { name: /^Front squat/ });
  await expect(chip).toContainText('102.2 kg');
  await chip.click();
  await expect(page.locator('.lift-now')).toHaveText('102.2 kgestimated max');
  await page.getByRole('button', { name: /^What this max means/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Front squat estimated max' });
  await expect(sheet.locator('.big')).toHaveText('102.2');
  await expect(sheet).toContainText('Your weights come from 90% of it: 92.0 kg, your training max.');
  await expect(sheet).toContainText('At this max: doubles 90 kg (87% of it)');
  await more(sheet, 'Estimated max', 1);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  const s = await stored(page);
  const o = s.log.filter((e) => e.kind === 'tm_override').pop()!.log as { tm: number };
  expect(o.tm).toBeCloseTo(102.7 * 0.9, 6);
  expect(s.lifts.front_squat!.tm).toBeCloseTo(102.7 * 0.9, 6);
});

test('§32 a past session: the test single can be changed in Edit', async ({ page }) => {
  await open(page, '2026-11-12T18:00:00+08:00');
  await switchDay(page, 2);
  await openItem(page, 'Deadlift');
  const dl = card(page, 'Deadlift');
  await dl.getByRole('button', { name: 'Done: Deadlift test single' }).click();
  await more(dl, 'Single', 1);
  await dl.getByRole('group', { name: singleGroup }).getByRole('button', { name: '2' }).click();
  await dl.getByRole('button', { name: 'Log it' }).click();
  const single = (await stored(page)).log.filter((e) => e.kind === 'single').pop()!.log as { load: number };
  await tickAll(page, 'Deadlift');
  await answer(page, 'Deadlift', { left: '2' });

  await reopenAt(page, '2026-11-16T18:00:00+08:00');
  await tab(page, 'History');
  await page.getByRole('button', { name: /Thu 12 Nov/ }).first().click();
  await editSession(page);
  await (await correct(page, 'deadlift')).getByRole('button', { name: /^Change the test single/ }).click();
  await dialog(page, 'Test single').getByRole('button', { name: '0', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Keep this change' }).click();
  await expect(line(dialog(page), 'deadlift')).toContainText(`Test single: will read: Test single ${single.load} kg, 0 left`);
  await saveChanges(page);
  const after = await stored(page);
  const fixed = after.log.filter((e) => e.kind === 'correction').pop()!.log as { actions: { op: string; entry?: { rir: number } }[] };
  expect(fixed.actions.some((a) => a.op === 'replace' && a.entry?.rir === 0)).toBe(true);
});
