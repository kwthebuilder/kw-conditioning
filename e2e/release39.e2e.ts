/**
 * Release 3.9 (ui_spec_v1_12.md §38 to §41): Today as one list, History as
 * sessions and lifts, quicker logging, catching up, and the words. On a
 * phone-sized screen. Synthetic data only: fourteen invented weeks
 * (e2e/fixtures/three-blocks.json) or the initial state.
 */
import { expect, test, type Page } from '@playwright/test';
import { entries, expectNoNumericDate, item, line, logJumpTest, open, openItem, reopenAt, skipNext, stored, tab, THREE_BLOCKS } from './helpers';

const MON_28_DEC = '2026-12-28T18:00:00+08:00'; // week 16, Day 1 next
const THU_31_DEC = '2026-12-31T18:00:00+08:00';
const openName = (page: Page) => page.locator('.run-sheet .item.is-open:not(.done-item)').getByRole('heading').allInnerTexts();

test('§38 Today is one list: every exercise with its dose, one open, and what differs from last time', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await expect(page.locator('.next-head')).toContainText('Next session · Front squat day');
  const names = await page.locator('.run-sheet .item:not(.warmup)').getByRole('heading').allInnerTexts();
  expect(names).toEqual(['Jump test', 'Drop jump', 'Skater bound', 'Trap-bar jump', 'Front squat', 'Romanian deadlift, dumbbells', 'Seated hip abduction', 'Dumbbell push press', 'Weighted pull-up', 'Spanish squat hold']);
  await expect(line(page, 'Front squat')).toContainText('92.5 kg · 2 × 3');
  expect(await openName(page)).toEqual(['Jump test']);
  const diff = page.locator('.different');
  await expect(diff).toContainText('Different from last time, Tue 22 Dec');
  await expect(diff).toContainText('Front squat: 2 × 3 at 92.5 kg, was 2 × 2 at 95 kg');
  await expect(diff).toContainText('New: Seated hip abduction');
  // The advice for a short day is folded until asked for.
  await expect(page.locator('.session-note .short-day')).toBeHidden();
  await page.getByText('Short on time?').click();
  await expect(page.locator('.session-note .short-day')).toContainText('skip it and pick Out of time.');
  await expectNoNumericDate(page);
});

test('§38 logging opens the next exercise at the top of the screen, from where the athlete is; a superset opens as a pair', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  // Jump ahead: the list carries on from there, not from the top.
  await openItem(page, 'Front squat');
  expect(await openName(page)).toEqual(['Front squat']);
  const fs = item(page, 'Front squat');
  await fs.getByRole('button', { name: /^Set 1/ }).click();
  await fs.getByRole('radio', { name: '2' }).click();
  await fs.getByRole('button', { name: 'Log', exact: true }).click();
  expect(await openName(page)).toEqual(['Romanian deadlift, dumbbells', 'Seated hip abduction']);
  const top = (await item(page, 'Romanian deadlift, dumbbells').boundingBox())!.y;
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top).toBeLessThan(80);
  await expect(page.locator('.session-head')).toContainText('1 of 10 logged');
  await expect(page.locator('.progress .done')).toHaveCount(1);
  await expect(page.locator('.progress .todo')).toHaveCount(9);
  // Undo goes back to where he was.
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  expect(await openName(page)).toEqual(['Front squat']);
});

test('§38 a stop rule is never folded; the technique is, once the exercise is known', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await openItem(page, 'Trap-bar jump');
  const tbj = item(page, 'Trap-bar jump');
  await expect(tbj.getByText('Stop the set at the first slower jump.')).toBeVisible();
  await expect(tbj.getByText('Hold the empty bar, dip and jump')).toBeHidden();
  await tbj.getByText('How to do it').click();
  await expect(tbj.getByText('Hold the empty bar, dip and jump')).toBeVisible();
});

test('§38 an exercise never logged shows how to do it straight away', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await openItem(page, 'Trap-bar jump');
  await expect(item(page, 'Trap-bar jump').getByText('Hold the empty bar, dip and jump')).toBeVisible();
});

test('§40 done / not-done exercises are ticked from the list without opening them', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await page.getByRole('button', { name: 'Done: Skater bound' }).click();
  expect((await entries(page, 'fixed')).at(-1)!.log).toEqual({ kind: 'fixed', slot: 'skater_bound', date: '2026-12-28', done: true });
  await expect(line(page, 'Skater bound').locator('.mark.done')).toHaveCount(1);
  // Only exercises that need no number have the button.
  await expect(page.getByRole('button', { name: 'Done: Front squat' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Done: Dumbbell push press' })).toHaveCount(0);
});

test('§40 Undo never covers the form: the message sits in the strip above the tabs', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await logJumpTest(page);
  const toast = (await page.locator('.toast').boundingBox())!;
  const tabs = (await page.locator('.tabs').boundingBox())!;
  const done = (await item(page, 'Drop jump').getByRole('button', { name: 'Done', exact: true }).boundingBox())!;
  expect(done.y + done.height).toBeLessThanOrEqual(toast.y);
  expect(toast.y + toast.height).toBeLessThanOrEqual(tabs.y + 1);
});

test('§40 Swap takes a typed name, needs one, and changes no weight', async ({ page }) => {
  await open(page, THU_31_DEC, THREE_BLOCKS);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await openItem(page, 'Chest-supported row');
  const row = item(page, 'Chest-supported row');
  const before = await stored(page);
  await row.getByRole('button', { name: 'Swap', exact: true }).click();
  await row.getByRole('radio', { name: 'Something else' }).click();
  await row.getByRole('button', { name: 'Log swap' }).click();
  await expect(row.getByText('Type what you did.')).toBeVisible();
  await row.getByLabel('Name of the exercise').fill('Sled push');
  await row.getByRole('button', { name: 'Log swap' }).click();
  const after = await stored(page);
  expect(after.log.at(-1)!.log).toEqual({ kind: 'swap', slot: 'cs_row', date: '2026-12-31', to: 'Sled push' });
  for (const k of ['lifts', 'rdl', 'accessories', 'explosive', 'depth_jump'] as const) expect(after[k]).toEqual(before[k]);
  await expect(line(page, 'Chest-supported row')).toContainText('Did Sled push instead');
});

test('§40 Finish: tick what was done from the sheet, give one reason for the rest', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await logJumpTest(page);
  await page.getByRole('button', { name: 'Finish session' }).click();
  const sheet = page.getByRole('dialog', { name: 'Finish' });
  await expect(sheet.locator('h2')).toHaveText('9 not logged yet');
  await sheet.getByRole('button', { name: 'Done: Drop jump' }).click();
  await expect(sheet.locator('h2')).toHaveText('8 not logged yet');
  // The Undo message stays clear of the sheet's buttons.
  const toast = (await page.locator('.toast').boundingBox())!;
  expect(toast.y + toast.height).toBeLessThan((await sheet.boundingBox())!.y);
  await sheet.getByRole('button', { name: 'Out of time' }).click();
  await sheet.getByRole('button', { name: 'Skip the rest and finish' }).click();
  await expect(sheet).toContainText('Session finished');
  const today = (await stored(page)).log.filter((e) => e.date === '2026-12-28');
  expect(today.filter((e) => e.kind === 'fixed').map((e) => e.log.slot)).toEqual(['depth_jump']);
  const skips = today.filter((e) => e.kind === 'skip');
  expect(skips).toHaveLength(8);
  expect(skips.every((e) => e.log.reason === 'time')).toBe(true);
  expect(today.filter((e) => e.kind === 'session_end')).toHaveLength(1);
});

test('§40 Log in the Finish sheet opens that exercise', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await logJumpTest(page);
  await page.getByRole('button', { name: 'Finish session' }).click();
  await page.getByRole('button', { name: 'Log: Dumbbell push press' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await openName(page)).toContain('Dumbbell push press');
  expect(await entries(page, 'session_end')).toHaveLength((JSON.parse(THREE_BLOCKS) as { log: { kind: string }[] }).log.filter((e) => e.kind === 'session_end').length);
});

test('§40 a session left open for hours says since when, offers Finish first, and shows no false length', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await logJumpTest(page);
  await reopenAt(page, '2026-12-28T22:40:00+08:00');
  await expect(page.locator('.finish-block')).toContainText('This has been open since 18:00.');
  const finish = (await page.getByRole('button', { name: 'Finish session' }).boundingBox())!.y;
  const list = (await page.locator('.run-sheet').boundingBox())!.y;
  expect(finish).toBeLessThan(list);
  await expect(page.locator('.restbar')).toContainText('Open since 18:00');
  await page.getByRole('button', { name: 'Finish session' }).click();
  const sheet = page.getByRole('dialog', { name: 'Finish' });
  await sheet.getByRole('button', { name: 'Skip the rest and finish' }).click();
  await sheet.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('.done-today .counts')).toHaveText('1 done · 9 skipped');
  // The log keeps the clock as it always has.
  expect((await entries(page, 'session_end')).at(-1)!.log.minutes).toBe(280);
});

test('§40 with everything logged, Finish is the one thing left', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  for (let i = 0; i < 10; i++) await skipNext(page);
  await expect(page.locator('.finish-block')).toContainText("That's everything.");
  await expect(page.locator('.finish-block')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Finish session' })).toHaveClass(/primary/);
});

test('§40 catching up later: Done on the line, and one tap skips what is left', async ({ page }) => {
  await open(page, '2026-12-26T10:00:00+08:00', THREE_BLOCKS);
  await tab(page, 'History');
  await page.getByRole('button', { name: 'Add a missed session' }).click();
  await page.getByRole('radio', { name: /Day 1/ }).click();
  await page.getByRole('button', { name: 'Next: enter what you did' }).click();
  await page.getByRole('button', { name: 'Done: Drop jump' }).click();
  await expect(item(page, 'Drop jump')).toContainText('Will read: Done');
  await page.getByRole('button', { name: /^Skip the \d+ left$/ }).click();
  await expect(page.getByRole('button', { name: /^Skip the/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^Check changes/ }).click();
  await page.getByRole('dialog', { name: 'Check the change' }).getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('button', { name: /Fri 25 Dec/ })).toContainText(/1 done · \d+ skipped/);
});

test('§39 History: a session row says what was lifted; a record steps back to the same day before it', async ({ page }) => {
  await open(page, '2026-12-26T10:00:00+08:00', THREE_BLOCKS);
  await tab(page, 'History');
  const row = page.getByRole('button', { name: /Tue 15 Dec/ });
  await expect(row).toContainText('Front squat 92.5 kg × 3, 3 left');
  await expect(row).toContainText('7 done · 1 skipped · 74 min');
  await expect(page.getByRole('button', { name: /Tue 22 Dec/ })).toContainText('All 11 done · 72 min');
  await row.click();
  await expect(item(page, 'Weighted pull-up')).toContainText('Skipped: too tired');
  await page.getByRole('button', { name: 'The Day 1 before this: Tue 8 Dec' }).click();
  await expect(page.locator('.rec-title')).toHaveText('Tue 8 Dec 2026');
  await page.getByRole('button', { name: '‹ History' }).click();
  await expect(page.locator('.week-head').first()).toContainText('Week 15');
  await expectNoNumericDate(page);
});

test('§39 Lifts: whether each lift is moving, and every time it was done', async ({ page }) => {
  await open(page, '2026-12-26T10:00:00+08:00', THREE_BLOCKS);
  await tab(page, 'History');
  await page.getByRole('button', { name: 'Lifts', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Front squat/ })).toContainText(/Estimated max\. Up \d+\.\d kg since Mon 21 Sep/);
  const bss = page.getByRole('button', { name: /^Bulgarian split squat, 3 s/ });
  await expect(bss).toContainText('Up 8 kg since Thu 24 Sep');
  await expect(bss).toContainText('24 kg');
  // Exercises no longer in the plan are kept, apart.
  await expect(page.locator('.lift-group').nth(1)).toContainText('From earlier blocks');
  await expect(page.locator('.lift-group').nth(1)).toContainText('Hack squat');
  await bss.click();
  await expect(page.locator('.rec-title')).toHaveText('Bulgarian split squat, 3 s lowering');
  await expect(page.getByRole('img', { name: /Up 8 kg since Thu 24 Sep\. Lowest 16 kg, highest 24 kg\./ })).toBeVisible();
  await expect(page.locator('.every-time li').first()).toContainText('Thu 24 Dec');
  await expect(page.locator('.every-time li').last()).toContainText('16 kg × 9, 3 left');
  await expectNoNumericDate(page);
  await page.getByRole('button', { name: '‹ History' }).click();
  await expect(page.getByRole('button', { name: 'Lifts', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('§39 "Last time" on an open exercise leads to its history and back, keeping what was typed', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await openItem(page, 'Front squat');
  const fs = item(page, 'Front squat');
  await fs.getByLabel('Weight', { exact: true }).fill('90');
  await fs.getByRole('button', { name: /^Last time: 95 kg × 2, 3 left, Tue 22 Dec/ }).click();
  await expect(page.locator('.rec-title')).toHaveText('Front squat');
  await page.getByRole('button', { name: '‹ Today' }).click();
  await expect(item(page, 'Front squat').getByLabel('Weight', { exact: true })).toHaveValue('90');
});

test('§38 thumbs and bright light: every control is at least 44 px and text stands out from its ground', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  const small = (): Promise<string[]> =>
    page.evaluate(() =>
      [...document.querySelectorAll('button, summary, input:not([type="checkbox"])')]
        // A closed line's name covers its whole row, which is measured instead.
        .map((b) => (b.classList.contains('opener') && b.closest('.item.closed')) || b)
        .filter((b) => b.getClientRects().length > 0)
        .filter((b) => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5)
        .map((b) => `${b.className} ${b.textContent}`),
    );
  await openItem(page, 'Front squat');
  expect(await small()).toEqual([]);
  await tab(page, 'History');
  expect(await small()).toEqual([]);
  await page.getByRole('button', { name: 'Lifts', exact: true }).click();
  expect(await small()).toEqual([]);
  await tab(page, 'Plan');
  expect(await small()).toEqual([]);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    const ratios = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      const lum = (name: string): number => {
        const short = css.getPropertyValue(name).trim().slice(1);
        const hex = short.length === 3 ? [...short].map((c) => c + c).join('') : short;
        const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const ratio = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
      return { ink: ratio('--ink', '--bg'), muted: ratio('--muted', '--bg'), mutedCard: ratio('--muted', '--card'), button: ratio('--accent-ink', '--accent'), warn: ratio('--warn', '--warn-soft'), accent: ratio('--accent', '--bg'), edge: ratio('--edge', '--bg'), bad: ratio('--bad', '--card') };
    });
    for (const [k, v] of Object.entries(ratios)) expect(v, `${scheme} ${k}`).toBeGreaterThanOrEqual(k === 'edge' ? 3 : k === 'accent' || k === 'bad' ? 4.5 : 6.4);
  }
});

test('§38 nothing is cut off on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, THU_31_DEC, THREE_BLOCKS);
  await page.getByRole('button', { name: 'Day 2', exact: true }).click();
  await openItem(page, 'Deadlift');
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const input = await item(page, 'Deadlift').getByLabel('Weight', { exact: true }).evaluate((e: HTMLInputElement) => e.scrollWidth - e.clientWidth);
  expect(input).toBeLessThanOrEqual(0);
});
