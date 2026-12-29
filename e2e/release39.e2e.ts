/**
 * Release 3.9 (ui_spec_v1_12.md §38 to §41): Today as one list, History as
 * sessions and lifts, quicker logging, catching up, and the words. Today's
 * steps are in the layout of ui_spec_v1_13.md. On a phone-sized screen. Synthetic data only: fourteen invented weeks
 * (e2e/fixtures/three-blocks.json) or the initial state.
 */
import { expect, test } from '@playwright/test';
import { answer, card, dismiss, entries, exerciseNames, expectNoNumericDate, line, logJumpTest, open, openAdd, openDone, openItem, openNames, options, pill, reopenAt, row, saveChanges, sessionSheet, setWeight, sheet as dialog, skipNext, stored, switchDay, tab, THREE_BLOCKS, tick, tickAll } from './helpers';

const MON_28_DEC = '2026-12-28T18:00:00+08:00'; // week 16, Day 1 next
const THU_31_DEC = '2026-12-31T18:00:00+08:00';

test('§38 Today is one list: every exercise with its dose, and what differs from last time', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await expect(page.locator('h1.today')).toHaveText('Front squat day');
  const names = ['Jump test', 'Drop jump', 'Skater bound', 'Trap-bar jump', 'Front squat', 'Romanian deadlift, dumbbells', 'Seated hip abduction', 'Dumbbell push press', 'Weighted pull-up', 'Spanish squat hold'];
  expect(await exerciseNames(page)).toEqual(names);
  await expect(row(page, 'Front squat')).toContainText('2 sets of 3');
  await expect(row(page, 'Front squat')).toContainText('92.5 kg');
  // Four lines say what differs; they sit behind one.
  await page.locator('.about').click();
  await expect(dialog(page)).toContainText('Compared with Tue 22 Dec.');
  await expect(dialog(page)).toContainText('Front squat: 2 × 3 at 92.5 kg, was 2 × 2 at 95 kg');
  await expect(dialog(page)).toContainText('New: Seated hip abduction');
  await dismiss(page);
  // Started, one is open and every other is still on the screen.
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('button', { name: 'Done: warm-up' }).click();
  expect(await openNames(page)).toEqual(['Jump test']);
  expect(await exerciseNames(page)).toEqual(names);
  // The advice for a short day is out of the way until asked for.
  await expect(page.locator('.short-day')).toHaveCount(0);
  await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  await expect(page.locator('.short-day')).toContainText('skip it and pick Out of time.');
  await expectNoNumericDate(page);
});

// ui_spec_v1_13.md §45: at the top of the page when the set to do is in view there, so the map stays; else at the top of the screen.
test('§38 logging opens the next exercise in view, from where the athlete is; a pair opens together', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  // Jump ahead: the list carries on from there, not from the top.
  await openItem(page, 'Front squat');
  expect(await openNames(page)).toEqual(['Front squat']);
  await tickAll(page, 'Front squat');
  await answer(page, 'Front squat', { left: '2' });
  expect(await openNames(page)).toEqual(['Romanian deadlift, dumbbells', 'Seated hip abduction']);
  const inView = async (): Promise<void> => {
    const r = (await page.locator('.set.now').boundingBox())!;
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.y + r.height).toBeLessThanOrEqual((await page.locator('.tabs').boundingBox())!.y);
  };
  await inView();
  await expect(page.locator('.map')).toBeInViewport();
  await expect(page.locator('.done-row')).toContainText('1 done');
  await expect(page.locator('.pip.done')).toHaveCount(1);
  // On a short screen the row of what is done, with undo in it, comes to the top instead.
  await page.setViewportSize({ width: 360, height: 560 });
  await openItem(page, 'Spanish squat hold');
  await inView();
  expect((await page.locator('.done-row').boundingBox())!.y).toBeLessThan(80);
  expect((await page.locator('.done-row').boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await page.setViewportSize({ width: 390, height: 844 });
  // Undo goes back to where he was.
  await pill(page).click();
  expect(await openNames(page)).toEqual(['Front squat']);
});

test('§38 a stop rule is never folded; the technique is, once the exercise is known', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await openItem(page, 'Trap-bar jump');
  const tbj = card(page, 'Trap-bar jump');
  await expect(tbj.getByText('Stop the set at the first slower jump.')).toBeVisible();
  await expect(tbj.getByText('Hold the empty bar, dip and jump')).toHaveCount(0);
  await tick(page, 'Trap-bar jump', 2);
  await expect(tbj.getByText('Stop the set at the first slower jump.')).toBeVisible();
  await (await options(page, 'Trap-bar jump')).getByRole('button', { name: 'How to do it' }).click();
  await expect(dialog(page)).toContainText('Hold the empty bar, dip and jump');
});

test('§38 an exercise never logged shows how to do it straight away', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00');
  await openItem(page, 'Trap-bar jump');
  await expect(card(page, 'Trap-bar jump').getByText('Hold the empty bar, dip and jump')).toBeVisible();
});

// ui_spec_v1_13.md §43: the Done on a closed line became the circle of the last set, or Done, all sets.
test('§40 done / not-done exercises are finished in one tap, by the last circle or from the options', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await openItem(page, 'Skater bound');
  await card(page, 'Skater bound').getByRole('button', { name: /^Tick set 2 and the ones before it|^Tick set 2/ }).click();
  expect((await entries(page, 'fixed')).at(-1)!.log).toEqual({ kind: 'fixed', slot: 'skater_bound', date: '2026-12-28', done: true });
  await expect(page.locator('[data-dot="skater_bound"]')).toHaveClass(/done/);
  await (await options(page, 'Trap-bar jump')).getByRole('button', { name: 'Done, all sets' }).click();
  expect((await entries(page, 'fixed')).at(-1)!.log).toEqual({ kind: 'fixed', slot: 'trap_bar_jump', date: '2026-12-28', done: true });
  // Exercises that need a number still ask for it.
  await (await options(page, 'Front squat')).getByRole('button', { name: 'Done, all sets' }).click();
  await expect(card(page, 'Front squat').getByText('How many reps were left?')).toBeVisible();
  expect((await entries(page, 'barbell')).filter((e) => e.date === '2026-12-28')).toHaveLength(0);
});

for (const [w, h] of [[390, 844], [360, 640]] as const) {
  test(`§40 undo sits in the rest row, goes after a few seconds without moving anything, and stays in the session sheet (${w} x ${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await open(page, MON_28_DEC, THREE_BLOCKS);
    await openItem(page, 'Front squat');
    await tick(page, 'Front squat');
    await expect(page.locator('.restrow [data-undo]')).toBeVisible();
    const place = (): Promise<string> => page.locator('.live .set, .restrow').evaluateAll((e) => e.map((x) => { const r = x.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].join(); }).join(' '));
    const before = await place();
    await page.clock.runFor(6_500);
    await expect(pill(page)).toHaveCount(0);
    expect(await place()).toBe(before);
    await expect((await sessionSheet(page)).getByRole('button', { name: 'Undo: Front squat set 1' })).toBeVisible();
  });
}

test('§40 something else takes a typed name, needs one, and changes no weight', async ({ page }) => {
  await open(page, THU_31_DEC, THREE_BLOCKS);
  await switchDay(page, 2);
  await openItem(page, 'Chest-supported row');
  const before = await stored(page);
  await (await options(page, 'Chest-supported row')).getByRole('button', { name: 'Do something else' }).click();
  await dialog(page).getByRole('button', { name: 'Something else' }).click();
  await dialog(page).getByRole('button', { name: 'Log it' }).click();
  await expect(dialog(page).getByText('Type what you did.')).toBeVisible();
  await dialog(page).getByLabel('Name of the exercise').fill('Sled push');
  await dialog(page).getByRole('button', { name: 'Log it' }).click();
  const after = await stored(page);
  expect(after.log.at(-1)!.log).toEqual({ kind: 'swap', slot: 'cs_row', date: '2026-12-31', to: 'Sled push' });
  for (const k of ['lifts', 'rdl', 'accessories', 'explosive', 'depth_jump'] as const) expect(after[k]).toEqual(before[k]);
  await expect(await openDone(page, 'cs_row')).toContainText('Did Sled push instead');
});

test('§40 Close the session: tick what was done from the sheet, give one reason for the rest', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await logJumpTest(page);
  await (await sessionSheet(page)).getByRole('button', { name: /^Close the session/ }).click();
  await dialog(page, '9 not logged yet').getByRole('button', { name: 'Done: Drop jump' }).click();
  const sheet = dialog(page, '8 not logged yet');
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Out of time' }).click();
  await sheet.getByRole('button', { name: 'Skip the rest and finish' }).click();
  await expect(page.locator('.closing')).toContainText("That's the session.");
  const today = (await stored(page)).log.filter((e) => e.date === '2026-12-28');
  expect(today.filter((e) => e.kind === 'fixed').map((e) => e.log.slot)).toEqual(['depth_jump']);
  const skips = today.filter((e) => e.kind === 'skip');
  expect(skips).toHaveLength(8);
  expect(skips.every((e) => e.log.reason === 'time')).toBe(true);
  expect(today.filter((e) => e.kind === 'session_end')).toHaveLength(1);
});

test('§40 Log in the closing sheet opens that exercise', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await logJumpTest(page);
  await (await sessionSheet(page)).getByRole('button', { name: /^Close the session/ }).click();
  await page.getByRole('button', { name: 'Log: Dumbbell push press' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await openNames(page)).toContain('Dumbbell push press');
  expect(await entries(page, 'session_end')).toHaveLength((JSON.parse(THREE_BLOCKS) as { log: { kind: string }[] }).log.filter((e) => e.kind === 'session_end').length);
});

test('§40 a session left open for hours says since when, offers to close first, and shows no false length', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await logJumpTest(page);
  await reopenAt(page, '2026-12-28T22:40:00+08:00');
  await expect(page.locator('.left-open')).toContainText('This has been open since 18:00');
  const close = (await page.locator('.left-open').getByRole('button', { name: 'Close the session' }).boundingBox())!.y;
  expect(close).toBeLessThan((await page.locator('.live').boundingBox())!.y);
  await expect(page.locator('.map-min')).toHaveCount(0);
  await page.locator('.left-open').getByRole('button', { name: 'Close the session' }).click();
  await dialog(page).getByRole('button', { name: 'Skip the rest and finish' }).click();
  await expect(page.locator('.closing h2')).toHaveText("That's the session.");
  await expect(page.locator('.closing .counts')).toHaveText('1 done · 9 skipped.');
  // ui_spec_v1_13.md §47: open past 150 minutes, the end is logged without minutes. Before v1.13 the log kept 280.
  const end = (await entries(page, 'session_end')).at(-1)!.log;
  expect(end).not.toHaveProperty('minutes');
  expect(end.at).toMatch(/^2026-12-28T14:40:/);
});

// ui_spec_v1_13.md §46: with everything logged there is no Finish left to tap.
test('§40 with everything logged, the session has finished itself', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  for (let i = 0; i < 10; i++) await skipNext(page);
  await expect(page.locator('.closing')).toContainText("That's the session.");
  await expect(page.locator('.closing')).toBeInViewport();
  expect((await entries(page, 'session_end')).filter((e) => e.date === '2026-12-28')).toHaveLength(1);
});

test('§40 catching up later: Done on the line, and one tap skips what is left', async ({ page }) => {
  await open(page, '2026-12-26T10:00:00+08:00', THREE_BLOCKS);
  await tab(page, 'History');
  await openAdd(page);
  await page.getByRole('radio', { name: /Front squat day/ }).click();
  await page.getByRole('button', { name: 'Next: enter what you did' }).click();
  await page.getByRole('button', { name: 'Done: Drop jump' }).click();
  await expect(line(page, 'depth_jump')).toContainText('Will read: Done');
  await page.getByRole('button', { name: /^Skip the \d+ left$/ }).click();
  await expect(page.getByRole('button', { name: /^Skip the/ })).toHaveCount(0);
  await saveChanges(page);
  await expect(page.getByRole('button', { name: /Fri 25 Dec/ })).toContainText(/1 done · \d+ skipped/);
});

test('§39 History: a session row says what was lifted; a record steps back to the same day before it', async ({ page }) => {
  await open(page, '2026-12-26T10:00:00+08:00', THREE_BLOCKS);
  await tab(page, 'History');
  const row = page.getByRole('button', { name: /Tue 15 Dec/ });
  await expect(row).toContainText('Front squat day');
  await expect(row).toContainText('Tue 15 Dec · 92.5 kg × 3, 3 left');
  await expect(row).toContainText('7 done · 1 skipped');
  await expect(row).toContainText('74 min');
  await expect(page.getByRole('button', { name: /Tue 22 Dec/ })).toContainText('All 11 done');
  await expect(page.getByRole('button', { name: /Tue 22 Dec/ })).toContainText('72 min');
  await row.click();
  await expect(line(page, 'pull_up')).toContainText('Skipped: too tired');
  await page.getByRole('button', { name: /^The front squat day before this\s*Tue 8 Dec/ }).click();
  await expect(page.locator('.eyebrow')).toContainText('Tue 8 Dec 2026');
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
  await expect(page.locator('.every-time .lrow').first()).toContainText('Thu 24 Dec');
  await expect(page.locator('.every-time .lrow').last()).toContainText('16 kg × 9, 3 left');
  await expectNoNumericDate(page);
  await page.getByRole('button', { name: '‹ History' }).click();
  await expect(page.getByRole('button', { name: 'Lifts', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('§39 "Last time" on an open exercise leads to its history and back, keeping what was changed', async ({ page }) => {
  await open(page, MON_28_DEC, THREE_BLOCKS);
  await openItem(page, 'Front squat');
  await setWeight(page, 'Front squat', '90');
  await card(page, 'Front squat').getByRole('button', { name: /^Last time 95 kg × 2 · 3 left/ }).click();
  await expect(page.locator('.rec-title')).toHaveText('Front squat');
  await expect(page.locator('.every-time .lrow').first()).toContainText('Tue 22 Dec');
  await page.getByRole('button', { name: '‹ Today' }).click();
  await expect(card(page, 'Front squat').locator('.set').first()).toContainText('90 kg');
});

test('§38 nothing is cut off on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, THU_31_DEC, THREE_BLOCKS);
  await switchDay(page, 2);
  const over = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await over()).toBeLessThanOrEqual(0);
  await openItem(page, 'Deadlift');
  await tickAll(page, 'Deadlift');
  expect(await over()).toBeLessThanOrEqual(0);
  const input = await card(page, 'Deadlift').getByLabel('Reps, last set', { exact: true }).evaluate((e: HTMLInputElement) => e.scrollWidth - e.clientWidth);
  expect(input).toBeLessThanOrEqual(0);
});
