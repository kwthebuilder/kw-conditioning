/**
 * Shared steps for the phone-screen tests, in the layout of
 * design_scheme_v1_0.md and ui_spec_v1_13.md. Synthetic data only:
 * either the initial state, or e2e/fixtures/athlete-shaped.json (a log
 * shaped like the athlete's, with invented numbers), or
 * e2e/fixtures/three-blocks.json (fourteen weeks, invented).
 */
import { expect, type Locator, type Page } from '@playwright/test';
import athleteShaped from './fixtures/athlete-shaped.json' with { type: 'json' };
import threeBlocks from './fixtures/three-blocks.json' with { type: 'json' };

export const THREE_BLOCKS = JSON.stringify(threeBlocks);
export const ATHLETE_SHAPED = JSON.stringify(athleteShaped);

/** Open the app at a fixed time, optionally with a stored state (set once, so reloads keep what the test logged). */
export async function open(page: Page, at: string, state?: string): Promise<void> {
  await page.clock.install({ time: new Date(at) });
  if (state) {
    await page.addInitScript((s) => {
      if (!localStorage.getItem('acro-base-sc/state')) localStorage.setItem('acro-base-sc/state', s);
    }, state);
  }
  await page.goto('/');
  await expect(page.locator('h1.today')).toBeVisible();
}

/** Move the clock and open the app again, as the athlete would the next day. */
export async function reopenAt(page: Page, at: string): Promise<void> {
  await page.clock.setSystemTime(new Date(at));
  await page.reload();
  await expect(page.locator('h1.today')).toBeVisible();
}

/** An exercise's row in a record, or in the sheet that edits or adds a session. */
export const line = (scope: Page | Locator, slot: string): Locator => scope.locator(`[data-row="${slot}"]`);

/** Open an exercise's own sheet from a record. */
export async function openLine(page: Page, slot: string): Promise<Locator> {
  await line(page, slot).click();
  return sheet(page);
}

/** Edit the session whose record is showing. */
export async function editSession(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Record options' }).click();
  await sheet(page).getByRole('button', { name: /^Edit the session/ }).click();
  return sheet(page, /^Edit /);
}

/** Open one exercise's correction from the edit or add sheet. */
export async function correct(page: Page, slot: string): Promise<Locator> {
  await line(sheet(page), slot).locator('.open-row').click();
  return sheet(page);
}

/** Check the pending changes and save them. */
export async function saveChanges(page: Page): Promise<void> {
  await sheet(page).getByRole('button', { name: /^Check changes/ }).click();
  await sheet(page, 'Check the change').getByRole('button', { name: 'Save changes' }).click();
}

/** Remove the session whose record is showing, through its confirmation. */
export async function askToRemove(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Record options' }).click();
  await sheet(page).getByRole('button', { name: /^Remove the session/ }).click();
  return sheet(page, 'Remove this session?');
}

/** Open Add a missed session from History. */
export async function openAdd(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'History options' }).click();
  await sheet(page).getByRole('button', { name: /^Add a missed session/ }).click();
  return sheet(page, 'Add a missed session');
}

/** Add the jump test in the sheet for a missed session. */
export async function addJumpTest(page: Page, cm: string): Promise<void> {
  const s = await correct(page, 'cmj');
  await s.getByLabel('Jump height, average of 3', { exact: true }).fill(cm);
  await s.getByRole('button', { name: 'Add it' }).click();
}

/** The open exercise on Today. */
export function card(page: Page, name: string): Locator {
  return page.locator('.live .ex', { has: page.getByRole('heading', { name, exact: true }) });
}

/** The names of what is open. */
export const openNames = (page: Page): Promise<string[]> => page.locator('.live').getByRole('heading').allInnerTexts();

/** A next-up row on Today. */
export function row(page: Page, name: string): Locator {
  return page.locator('.r', { has: page.locator('.name', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
}

/** Every exercise on Today in order, the open one included, without the warm-up. */
export const exerciseNames = async (page: Page): Promise<string[]> => (await page.locator('.live h2, .r .name').allInnerTexts()).filter((t) => !t.startsWith('Warm-up'));

/** The first exercise whose name starts with this, opened if it is not. */
export async function openItem(page: Page, name: string): Promise<void> {
  if (await page.locator('.live h2', { hasText: name }).count()) return;
  await page.locator('.r', { has: page.locator('.name', { hasText: name }) }).first().click();
}

/** Go to one of the three tabs. */
export async function tab(page: Page, name: 'Today' | 'History' | 'More'): Promise<void> {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true }).click();
}

export const sheet = (page: Page, name?: string | RegExp): Locator => (name === undefined ? page.getByRole('dialog') : page.getByRole('dialog', { name }));

export async function sessionSheet(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Session options' }).click();
  return sheet(page, 'Session');
}

/** Show the deadlift day or the front squat day, whatever is showing now. */
export async function switchDay(page: Page, day: 1 | 2): Promise<void> {
  const title = day === 1 ? 'Front squat day' : 'Deadlift day';
  if ((await page.locator('h1.today').innerText()) !== title) await (await sessionSheet(page)).getByRole('button', { name: /^Switch to/ }).click();
  await expect(page.locator('h1.today')).toHaveText(title);
}

/** The options sheet of the open exercise. */
export async function options(page: Page, name: string): Promise<Locator> {
  await page.getByRole('button', { name: `Options: ${name}` }).click();
  return sheet(page, name);
}

/** Tap Done on the set being done, `n` times. */
export async function tick(page: Page, name: string, n = 1): Promise<void> {
  for (let i = 0; i < n; i++) await card(page, name).getByRole('button', { name: /^Done: / }).click();
}

/** Tick every set of an exercise, by the circle of its last one. */
export async function tickAll(page: Page, name: string): Promise<void> {
  const c = card(page, name);
  const left = await c.locator('.set.todo .dot-btn').count();
  if (left) await c.locator('.set.todo .dot-btn').last().click();
  else await tick(page, name);
}

/** Set the reps of the last set, then the reps left. Main lifts also need Log it. */
export async function answer(page: Page, name: string, o: { reps?: number; left: string; log?: boolean }): Promise<void> {
  const c = card(page, name);
  if (o.reps !== undefined) await c.getByLabel('Reps, last set', { exact: true }).fill(String(o.reps));
  await c.getByRole('group', { name: 'How many reps were left?' }).getByRole('button', { name: o.left, exact: true }).click();
  const log = c.getByRole('button', { name: 'Log it' });
  if (o.log !== false && (await log.count())) await log.click();
}

/** Change the weight of the set being done, which holds for the ones after it. */
export async function setWeight(page: Page, name: string, value: string): Promise<void> {
  await card(page, name).locator('.set.now .w, .set.todo .w').first().click();
  await sheet(page).getByLabel('Weight', { exact: true }).fill(value);
  await sheet(page).getByRole('button', { name: 'Save' }).click();
}

export async function more(scope: Locator, label: string, times: number): Promise<void> {
  for (let i = 0; i < times; i++) await scope.getByRole('button', { name: `${label}: more` }).click();
}

export type Stored = {
  log: { kind: string; date: string; log: Record<string, unknown> }[];
  lifts: Record<string, { tm: number; next_position: number; neg_streak: number; last_logged?: string }>;
  rdl: { load_kg: number };
  accessories: Record<string, unknown>;
  explosive?: Record<string, unknown>;
  depth_jump: { height_cm: number | null };
};

export async function stored(page: Page): Promise<Stored> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('acro-base-sc/state') ?? '{"log":[]}'));
}

/** Entries of a kind in the raw log. */
export async function entries(page: Page, kind: string): Promise<Stored['log']> {
  return (await stored(page)).log.filter((e) => e.kind === kind);
}

/** Undo, in whatever row of the page it sits. */
export const pill = (page: Page): Locator => page.locator('[data-undo]:visible');

/** Log the jump test on Today's session (the front squat day). */
export async function logJumpTest(page: Page, cm = '45'): Promise<void> {
  await openItem(page, 'Jump test');
  await tick(page, 'Jump test');
  await card(page, 'Jump test').getByLabel('Jump height, average of 3', { exact: true }).fill(cm);
  await card(page, 'Jump test').getByRole('button', { name: 'Save' }).click();
  await expect(pill(page)).toHaveAccessibleName('Undo: Jump test');
}

/** Skip an exercise from its options, with a reason or none. */
export async function skip(page: Page, name: string, reason = 'No reason'): Promise<void> {
  await openItem(page, name);
  await (await options(page, name)).getByRole('button', { name: 'Skip it' }).click();
  await sheet(page, /^Skip/).getByRole('button', { name: reason }).click();
}

/** Tap Start and tick the warm-up, so the first exercise is open. */
export async function start(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('button', { name: 'Done: warm-up' }).click();
}

/** Skip whatever exercise is open and not done, with no reason. */
export async function skipNext(page: Page): Promise<void> {
  if (await page.getByRole('button', { name: 'Start', exact: true }).count()) await start(page);
  const name = await page.locator('.live .ex', { has: page.locator('h2:not(.quiet-title)') }).first().getByRole('heading').innerText();
  await skip(page, name);
}

/** Close the session from its sheet, skipping what is left. */
export async function closeSession(page: Page): Promise<void> {
  await (await sessionSheet(page)).getByRole('button', { name: /^Close the session/ }).click();
  await sheet(page, /not logged yet/).getByRole('button', { name: 'Skip the rest and finish' }).click();
  await expect(page.locator('.closing')).toBeVisible();
}

/** The finished exercise's own sheet, from the "5 done" row. */
export async function openDone(page: Page, slot: string): Promise<Locator> {
  await page.locator('.done-row .open').click();
  await page.locator(`[data-done="${slot}"]`).click();
  return sheet(page);
}

/** Close whatever sheet is open. */
export async function dismiss(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** The History card for a programme week. */
export function week(page: Page, n: number): Locator {
  return page.locator('.hist-week', { has: page.locator('.week-head', { hasText: new RegExp(`^Week ${n} ·`) }) });
}

/**
 * No numeric date anywhere in the visible text (ui_spec_v1_3.md §2, §13A
 * test 1). A pain score out of 10 ("above 3/10", ui_spec_v1_4.md §20) is not
 * a date and is set aside first.
 */
export async function expectNoNumericDate(page: Page): Promise<void> {
  const text = (await page.locator('body').innerText()).replace(/\b\d{1,2}\/10\b/g, 'N out of 10');
  expect(text).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b/);
  expect(text).not.toMatch(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/);
  expect(text).not.toMatch(/\b\d{1,2}-\d{1,2}-\d{2,4}\b/);
}

/** Walks Today through its states and sheets, calling `look` in each. */
export async function walk(page: Page, look: (where: string) => Promise<void>): Promise<void> {
  await look('before');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await look('warm-up');
  await page.getByRole('button', { name: 'Done: warm-up' }).click();
  await tick(page, 'Jump test');
  await look('jump test');
  await page.getByRole('button', { name: 'Tendon check not answered' }).click();
  await look('tendon');
  await dismiss(page);
  await card(page, 'Jump test').getByLabel('Jump height, average of 3', { exact: true }).fill('45');
  await card(page, 'Jump test').getByRole('button', { name: 'Save' }).click();
  await openItem(page, 'Front squat');
  await tick(page, 'Front squat');
  await look('front squat');
  await tick(page, 'Front squat');
  await answer(page, 'Front squat', { left: '2', log: false });
  await look('answer');
  await card(page, 'Front squat').getByRole('button', { name: 'Log it' }).click();
  await tick(page, 'Romanian deadlift, dumbbells');
  await tick(page, 'Seated hip abduction');
  await tick(page, 'Romanian deadlift, dumbbells');
  await look('pair');
  const o = await options(page, 'Seated hip abduction');
  await look('options');
  for (const r of ['How to do it', 'Change weight or reps', 'Do something else', 'Buzz after a rest', 'Skip it']) {
    if (!(await o.count())) await options(page, 'Seated hip abduction');
    await sheet(page).getByRole('button', { name: r }).click();
    await look(r);
    await dismiss(page);
  }
  await page.locator('.done-row .open').click();
  await look('done list');
  await page.locator('[data-done="front_squat"]').click();
  await look('record');
  await sheet(page).getByRole('button', { name: 'Change', exact: true }).click();
  await look('correct');
  await dismiss(page);
  await sessionSheet(page);
  await look('session');
  await sheet(page).getByRole('button', { name: /^Out of time/ }).click();
  await sheet(page).getByRole('button', { name: 'Weighted pull-up: keep' }).click();
  await look('out of time');
  await dismiss(page);
  await (await sessionSheet(page)).getByRole('button', { name: /^Close the session/ }).click();
  await look('close');
  await sheet(page).getByRole('button', { name: 'Skip the rest and finish' }).click();
  await look('finished');
}
