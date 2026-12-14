/**
 * Release 3.7 (config v1.13, engine A.47, ui_spec_v1_10.md §36), on a
 * phone-sized screen. Blocks 3 and 4: the strict press alternates between
 * dumbbells (A weeks) and the one-arm landmine press with no leg drive
 * (B weeks, its own slot); the Spanish squat holds close Day 1.
 * Synthetic data only: the initial state.
 */
import { expect, test } from '@playwright/test';
import { item, open, openBlock, stored } from './helpers';

const THU_24_DEC = '2026-12-24T18:00:00+08:00'; // week 15, an A week
const THU_31_DEC = '2026-12-31T18:00:00+08:00'; // week 16, a B week
const MON_28_DEC = '2026-12-28T18:00:00+08:00'; // week 16, a B week

test('§36 A-week Day 2: dumbbell strict press with the row; no clean and push press, no carry', async ({ page }) => {
  await open(page, THU_24_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.getByText('Dumbbell strict press, standing').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /landmine clean and push press/i })).toHaveCount(0);
  await expect(page.getByText(/overhead carry/i)).toHaveCount(0);
  await expect(page.getByText(/landmine clean and push press/i)).toHaveCount(0);
  await openBlock(page, 'Dumbbell strict press, standing');
  const press = item(page, 'Dumbbell strict press, standing');
  await expect(press).toContainText('A week: dumbbells. Next week the one-arm landmine press; each keeps its own load.');
  await expect(page.locator('body')).toContainText('First drop the row to 2 sets, then leave it out.');
});

test('§36 B-week Day 2: the landmine press stands in, and a logged set goes to its own record', async ({ page }) => {
  await open(page, THU_31_DEC);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dumbbell strict press, standing' })).toHaveCount(0);
  await openBlock(page, '1-arm landmine press, no leg drive');
  const press = item(page, '1-arm landmine press, no leg drive');
  await expect(press).toContainText('B week: one-arm landmine press, no leg drive, 6 to 8 reps each side.');
  await expect(press).toContainText('try 25 kg');
  await press.getByRole('spinbutton', { name: 'Load', exact: true }).fill('25');
  await press.getByRole('spinbutton', { name: 'Reps, last set', exact: true }).fill('7');
  await press.getByRole('radio', { name: '2', exact: true }).click();
  await press.getByRole('button', { name: 'Log', exact: true }).click();
  const last = (await stored(page)).log.at(-1)!;
  expect(last.log).toMatchObject({ kind: 'slot', slot: 'landmine_strict_press', load: 25 });
});

test('§36 B-week Day 1: triples, and the Spanish squat holds come last', async ({ page }) => {
  await open(page, MON_28_DEC);
  await page.getByRole('button', { name: 'Day 1', exact: true }).click();
  await openBlock(page, 'Front squat');
  await expect(item(page, 'Front squat')).toContainText('B week: triples instead of doubles');
  const text = (await page.locator('main, body').first().innerText());
  expect(text.lastIndexOf('Spanish squat hold')).toBeGreaterThan(text.lastIndexOf('Weighted pull-up'));
  await openBlock(page, 'Spanish squat hold');
  await expect(item(page, 'Spanish squat hold')).toContainText('4 hard holds of about 10 seconds, at the end of the session.');
});
