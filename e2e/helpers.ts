/**
 * Shared steps for the phone-screen smoke tests. Synthetic data only:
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
  await expect(page.locator('.today-date')).toBeVisible();
}

/** Move the clock and open the app again, as the athlete would the next day. */
export async function reopenAt(page: Page, at: string): Promise<void> {
  await page.clock.setSystemTime(new Date(at));
  await page.reload();
  await expect(page.locator('.today-date')).toBeVisible();
}

export function item(page: Page, name: string): Locator {
  return page.locator('.item', { has: page.getByRole('heading', { name, exact: true }) }).first();
}

/** Go to one of the three tabs (ui_spec_v1_12.md §38). */
export async function tab(page: Page, name: 'Today' | 'History' | 'Plan'): Promise<void> {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true }).click();
}

/** A closed line of the session list, by its text. */
export function line(page: Page, text: string): Locator {
  return page.locator('.item.closed', { hasText: text });
}

/** The first exercise whose line has this text, opened if it is closed (one is open at a time; a superset opens as its pair). */
export async function openItem(page: Page, text: string): Promise<void> {
  const closed = page.locator('.item.closed.todo', { hasText: text });
  if (await closed.count()) await closed.first().getByRole('heading').getByRole('button').click();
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

/** Log the jump test on Today's session (Day 1). */
export async function logJumpTest(page: Page, cm = '45'): Promise<void> {
  const cmj = item(page, 'Jump test');
  await cmj.getByLabel('Jump height, average of 3', { exact: true }).fill(cm);
  await cmj.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Logged: Jump test');
}

/** Skip the first unlogged item in the open block, with no reason. */
export async function skipNext(page: Page): Promise<void> {
  const it = page.locator('.item.is-open:not(.done-item)').first();
  await it.getByRole('button', { name: 'Skip', exact: true }).click();
  await it.getByRole('button', { name: 'No reason' }).click();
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
