/**
 * Release 2 on a phone-sized screen (ui_spec_v1_3.md §14), in the
 * layout of ui_spec_v1_13.md. Starts from the initial state with a
 * fixed clock. Synthetic numbers only.
 */
import { expect, test, type Page } from '@playwright/test';
import { answer, card, closeSession, dismiss, openItem, options, sheet, switchDay, tick } from './helpers';

async function open(page: Page, at: string): Promise<void> {
  await page.clock.install({ time: new Date(at) });
  await page.addInitScript(() => {
    (window as unknown as { __buzz: number }).__buzz = 0;
    Object.defineProperty(navigator, 'vibrate', { value: () => { (window as unknown as { __buzz: number }).__buzz += 1; return true; }, configurable: true });
  });
  await page.goto('/');
  await expect(page.locator('h1.today')).toBeVisible();
}

async function stored(page: Page): Promise<{ log: { kind: string; date: string; log: Record<string, unknown> }[]; lifts: Record<string, { tm: number }> }> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('acro-base-sc/state') ?? '{}'));
}

test('one exercise open at a time; logging moves on', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('button', { name: 'Done: warm-up' }).click();
  // The session opens on the jump test; every other exercise waits as one row.
  await expect(page.locator('.live .ex')).toHaveCount(1);
  await expect(card(page, 'Jump test')).toBeVisible();
  await expect(page.locator('.r')).toHaveCount(9);
  await tick(page, 'Jump test');
  await card(page, 'Jump test').getByLabel('Jump height, average of 3', { exact: true }).fill('48');
  await card(page, 'Jump test').getByRole('button', { name: 'Save' }).click();
  // The next exercise opens.
  await expect(page.locator('.live .ex')).toHaveCount(1);
  await expect(card(page, 'Drop jump')).toBeVisible();
  await expect(page.locator('.live')).not.toContainText('ladder');
});

// ui_spec_v1_13.md §43: sets are ticked in order, so the question is asked about a set that was short, not one left unticked.
test('an earlier set that fell short is said before it counts; the live preview shows the change first', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await openItem(page, 'Front squat');
  const fs = card(page, 'Front squat');
  await tick(page, 'Front squat');
  // The rest clock starts on a tick.
  await expect(page.locator('.restpill')).toContainText(/Resting\s*0:0/);
  await tick(page, 'Front squat', 2);
  await answer(page, 'Front squat', { reps: 8, left: '2', log: false });
  // ui_spec v1.8 §33: the estimated max (TM ÷ 0.90) is the number shown.
  await expect(fs.locator('.preview')).toContainText('If you log this: estimated max up 1.1 kg to 103.3 kg.');
  await expect(fs).not.toContainText('falling short');
  // Set 2 was only 2 reps.
  await fs.locator('.set.done .w').nth(1).click();
  await sheet(page).getByRole('button', { name: 'Reps: less' }).click();
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(fs).toContainText('Set 2 was 2, not 3. That counts as falling short.');
  await fs.getByRole('button', { name: 'Count it as done' }).click();
  await expect(fs.locator('.preview')).toContainText('estimated max up 1.1 kg');
  await fs.getByRole('button', { name: 'Count it as short' }).click();
  await fs.getByRole('button', { name: 'Log it' }).click();
  const s = await stored(page);
  const last = s.log[s.log.length - 1]!;
  expect(last.kind).toBe('barbell');
  expect(last.log.missed).toBe(true);
  // "Fell short" is a failure signal: 92.0 less 2.5%.
  expect(s.lifts.front_squat!.tm).toBeCloseTo(89.7, 1);
});

test('stopping before the last planned set asks whether every earlier set was done', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await openItem(page, 'Front squat');
  await tick(page, 'Front squat', 2);
  await (await options(page, 'Front squat')).getByRole('button', { name: /^That was my last set/ }).click();
  await answer(page, 'Front squat', { reps: 5, left: '2' });
  const fs = card(page, 'Front squat');
  await expect(fs.getByText('Say whether you did every earlier set as planned.')).toBeVisible();
  await fs.getByRole('button', { name: 'All done' }).click();
  await fs.getByRole('button', { name: 'Log it' }).click();
  const last = (await stored(page)).log.at(-1)!;
  expect(last.log).toMatchObject({ kind: 'barbell', missed: false, prescribed: { sets: 3 }, last_set: { reps: 5, rir: 2 } });
});

test('the athlete\'s own rest reminder buzzes once when reached; the pill shows no target', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await openItem(page, 'Front squat');
  await (await options(page, 'Front squat')).getByRole('button', { name: /^Buzz after a rest/ }).click();
  await sheet(page).getByRole('button', { name: '1:30' }).click();
  await expect(sheet(page).getByRole('button', { name: /^Buzz after a rest/ })).toContainText('1:30');
  await dismiss(page);
  await tick(page, 'Front squat');
  await page.clock.runFor(92_000);
  await expect(page.locator('.restpill')).toHaveText(/^Resting 1:3\d$/);
  await page.clock.runFor(30_000);
  expect(await page.evaluate(() => (window as unknown as { __buzz: number }).__buzz)).toBe(1);
});

test('closing skips what is left and finishes with a summary', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await openItem(page, 'Jump test');
  await tick(page, 'Jump test');
  await card(page, 'Jump test').getByLabel('Jump height, average of 3', { exact: true }).fill('48');
  await card(page, 'Jump test').getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Session options' }).click();
  await sheet(page).getByRole('button', { name: /^Close the session/ }).click();
  await expect(sheet(page)).toContainText('Romanian deadlift');
  await expect(page.getByRole('dialog', { name: '9 not logged yet' })).toBeVisible();
  await dismiss(page);
  await closeSession(page);
  await expect(page.locator('.closing')).toContainText("That's the session.");
  await expect(page.locator('.closing').getByRole('button', { name: 'Back up now' })).toBeVisible();
  await page.getByRole('button', { name: /^What changed/ }).click();
  await expect(sheet(page)).toContainText('No weights changed today.');
  await expect(sheet(page)).toContainText('Next time');
  const s = await stored(page);
  expect(s.log.filter((e) => e.kind === 'skip').length).toBeGreaterThan(5);
  expect(s.log.filter((e) => e.kind === 'session_end').length).toBe(1);
});

test('Block 2 doubles: plain sets, 3 heavy doubles (config v1.10); no contrast rounds', async ({ page }) => {
  await open(page, '2026-11-12T18:00:00+08:00');
  await switchDay(page, 2);
  await expect(page.getByText(/Contrast/)).toHaveCount(0);
  await openItem(page, 'Deadlift');
  const dl = card(page, 'Deadlift');
  // The boundary test single sits on the lift, before the work sets.
  await expect(dl).toContainText('Test single first, because a new block starts.');
  await (await options(page, 'Deadlift')).getByRole('button', { name: /^Skip the test single/ }).click();
  // Skipping the single starts the session and stays on the lift.
  await expect(dl.getByRole('button', { name: 'Done: Deadlift, set 1' })).toBeVisible();
  await expect(dl.locator('.set')).toHaveCount(3);
  await tick(page, 'Deadlift', 3);
  await answer(page, 'Deadlift', { left: '3' });
  const s = await stored(page);
  const last = s.log.filter((e) => e.kind === 'barbell').pop()!;
  expect(last.log).toMatchObject({ mode: 'heavy_doubles', prescribed: { sets: 3, reps: 2 }, last_set: { reps: 2, rir: 3 }, missed: false });
});

test('the flare protocol shows when a session-start score is above 3 (ui_spec_v1_4.md §20)', async ({ page }) => {
  await open(page, '2026-10-19T18:00:00+08:00');
  await page.locator('.session-check').getByRole('button', { name: 'Yes', exact: true }).click();
  for (let i = 0; i < 4; i++) await sheet(page).getByRole('button', { name: 'Gluteal tendon: more' }).click();
  await sheet(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.protocol')).toContainText('Pain above 3/10 persisting beyond 24 h: drop plyometrics');
  await expect(page.locator('.session-check')).toHaveCount(0);
  const s = await stored(page);
  const tc = s.log.find((e) => e.kind === 'tissue_check')!;
  expect(tc.log).toMatchObject({ for_date: '2026-10-19', above_3: true, scores: { patellar: 0, gluteal: 4, shoulder: 0 } });
  // The score also sits on the exercises that load it.
  await openItem(page, 'Romanian deadlift');
  await expect(page.locator('.live')).toContainText('Gluteal 4/10 today');
});
