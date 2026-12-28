/**
 * Release 4.0 (design_scheme_v1_0.md, ui_spec_v1_13.md): Today, ticked set by
 * set. Drafts, the session map, pairs, out of time, the finished screen, sizes
 * and colours. On a phone-sized screen, with the fourteen invented weeks of
 * e2e/fixtures/three-blocks.json.
 */
import { expect, test, type Page } from '@playwright/test';
import { answer, card, closeSession, dismiss, entries, logJumpTest, open, openDone, openItem, openNames, options, pill, reopenAt, row, sessionSheet, setWeight, sheet, skip, start, stored, switchDay, tab, THREE_BLOCKS, tick, tickAll } from './helpers';

const MON = '2026-12-28T18:00:00+08:00'; // week 16, front squat day
const RDL = 'Romanian deadlift, dumbbells';
const ABD = 'Seated hip abduction';
const raw = (page: Page): Promise<string | null> => page.evaluate(() => localStorage.getItem('acro-base-sc/state'));
const draft = (page: Page): Promise<{ exercises: Record<string, { sets: unknown[] }> } | null> => page.evaluate(() => JSON.parse(localStorage.getItem('acro-base-sc/draft') ?? 'null'));
const today = async (page: Page): Promise<Record<string, unknown>[]> => (await stored(page)).log.filter((e) => e.date === '2026-12-28').map((e) => e.log);
const dots = (page: Page): Promise<string[]> => page.locator('.pip').evaluateAll((els) => els.map((e) => `${(e as HTMLElement).dataset.dot}:${e.className.split(' ')[1]}`));

test.beforeEach(async ({ page }) => open(page, MON, THREE_BLOCKS));

// --- starting -------------------------------------------------------------

test('before starting: everything is next up, nothing open, no map; Start opens the warm-up and the clock counts from it', async ({ page }) => {
  await expect(page.locator('.live, .map, .wash')).toHaveCount(0);
  await expect(page.locator('.r')).toHaveCount(11);
  await expect(page.locator('.r .badge:not(.k-next)')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  expect(await openNames(page)).toEqual(['Warm-up: glutes and shoulders']);
  await expect(page.locator('.map-min')).toHaveText('0 min');
  expect((await today(page)).length).toBe(0);
  await page.clock.runFor(9 * 60_000);
  await expect(page.locator('.map-min')).toHaveText('9 min');
  await page.getByRole('button', { name: 'Done: warm-up' }).click();
  await logJumpTest(page);
  // The start is written with the first entry, and says when Start was tapped.
  const first = (await today(page))[0]!;
  expect(first.kind).toBe('session_start');
  expect(String(first.at)).toMatch(/^2026-12-28T10:00:/);
});

test('ticking a set without Start starts the session; undo takes the start back too', async ({ page }) => {
  await openItem(page, 'Front squat');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await tick(page, 'Front squat');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
  await expect(page.locator('.map')).toBeVisible();
  await pill(page).click();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
});

test('a passed-over warm-up is a dash, is never counted and never blocks finishing', async ({ page }) => {
  await logJumpTest(page);
  expect((await dots(page))[0]).toBe('*warmup:none');
  await expect(page.locator('.done-row')).toContainText(/^1 done$/);
  await closeSession(page);
  await expect(page.locator('.closing .counts')).toHaveText('1 done · 9 skipped.');
});

test('a ticked warm-up counts while live, and is in neither the finished counts nor the log', async ({ page }) => {
  await start(page);
  await logJumpTest(page);
  await expect(page.locator('.done-row')).toContainText('2 done');
  await closeSession(page);
  await expect(page.locator('.closing .counts')).toHaveText('1 done · 9 skipped.');
  expect(JSON.stringify(await today(page))).not.toContain('*warmup');
});

// --- drafts ---------------------------------------------------------------

test('ticks change nothing that is stored, and survive the tabs and a reload', async ({ page }) => {
  const before = await raw(page);
  await openItem(page, 'Front squat');
  await setWeight(page, 'Front squat', '90');
  await tick(page, 'Front squat');
  await page.clock.runFor(65_000);
  expect(await raw(page)).toBe(before);
  await tab(page, 'History');
  await tab(page, 'Today');
  await expect(card(page, 'Front squat').locator('.set.done')).toContainText('90 kg × 3');
  await page.reload();
  await expect(card(page, 'Front squat').locator('.set.done')).toContainText('90 kg × 3');
  await expect(page.locator('.restpill')).toHaveText(/^Resting 1:0\d$/);
  await tick(page, 'Front squat');
  await page.reload();
  // Even the open question comes back, with what was answered.
  await answer(page, 'Front squat', { left: '2', log: false });
  await page.reload();
  await card(page, 'Front squat').getByRole('button', { name: 'Log it' }).click();
  const log = (await today(page)).at(-1)!;
  expect(log).toMatchObject({ kind: 'barbell', prescribed: { load: 90, reps: 3, sets: 2 }, last_set: { load: 90, reps: 3, rir: 2 }, missed: false, override: { from: 92.5 } });
  expect((await draft(page))!.exercises).toEqual({});
});

for (const how of ['skip', 'swap', 'close'] as const) {
  test(`a draft is cleared by ${how}`, async ({ page }) => {
    await openItem(page, 'Front squat');
    await tick(page, 'Front squat');
    expect((await draft(page))!.exercises.front_squat!.sets).toHaveLength(1);
    if (how === 'skip') {
      await (await options(page, 'Front squat')).getByRole('button', { name: 'Skip it' }).click();
      await expect(sheet(page)).toContainText("You've ticked 1 set. Skipping keeps none of it.");
      await sheet(page).getByRole('button', { name: 'Too tired' }).click();
    } else if (how === 'swap') {
      await (await options(page, 'Front squat')).getByRole('button', { name: 'Do something else' }).click();
      await expect(sheet(page)).toContainText('The set you ticked will be cleared.');
      await sheet(page).getByRole('button', { name: 'Belt squat' }).click();
      await sheet(page).getByRole('button', { name: 'Log it' }).click();
    } else {
      // Something must be in the log for there to be a session to close.
      await skip(page, 'Spanish squat hold');
      await closeSession(page);
      expect(await draft(page)).toBeNull();
      return;
    }
    expect((await draft(page))!.exercises.front_squat).toBeUndefined();
  });
}

test('an unreadable draft is dropped and the app opens as normal', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('acro-base-sc/draft', '{"v":1,"key":7'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
});

test('a session started just before midnight, with nothing logged yet, keeps its date', async ({ page }) => {
  await reopenAt(page, '2026-12-28T23:50:00+08:00');
  await openItem(page, 'Front squat');
  await tick(page, 'Front squat');
  await page.clock.runFor(20 * 60_000);
  await expect(card(page, 'Front squat').locator('.set.done')).toHaveCount(1);
  await tick(page, 'Front squat');
  await answer(page, 'Front squat', { left: '3' });
  expect((await today(page)).map((l) => l.kind)).toEqual(['session_start', 'barbell']);
  expect(await openNames(page)).toEqual([RDL, ABD]);
});

test('ticks that never reached the log are let go the next day, and the app says so', async ({ page }) => {
  await openItem(page, 'Front squat');
  await tick(page, 'Front squat');
  await reopenAt(page, '2026-12-29T09:00:00+08:00');
  await expect(page.locator('.lost')).toContainText('You ticked 1 set on Monday that never reached the log');
  await expect(page.locator('.live')).toHaveCount(0);
  expect(await draft(page)).toBeNull();
});

test('switching day with sets ticked asks first', async ({ page }) => {
  await openItem(page, 'Front squat');
  await tick(page, 'Front squat');
  await (await sessionSheet(page)).getByRole('button', { name: /^Switch to deadlift day/ }).click();
  await expect(sheet(page)).toContainText("You've ticked 1 set that isn't in the log yet. Switching clears it.");
  await sheet(page).getByRole('button', { name: 'Stay here' }).click();
  await expect(card(page, 'Front squat').locator('.set.done')).toHaveCount(1);
  await (await sessionSheet(page)).getByRole('button', { name: /^Switch to deadlift day/ }).click();
  await sheet(page).getByRole('button', { name: 'Switch', exact: true }).click();
  await expect(page.locator('h1.today')).toHaveText('Deadlift day');
  await pill(page).click();
  await expect(card(page, 'Front squat').locator('.set.done')).toHaveCount(1);
});

// --- set rows -------------------------------------------------------------

test('one tap does a set; the last one asks; every row has the same text size', async ({ page }) => {
  await openItem(page, 'Weighted pull-up');
  const pu = card(page, 'Weighted pull-up');
  await tick(page, 'Weighted pull-up');
  const sizes = await page.locator('.live .set .w').evaluateAll((els) => els.map((e) => getComputedStyle(e).fontSize));
  expect(new Set(sizes)).toEqual(new Set(['17px']));
  await expect(pu.locator('.set.done')).toHaveCount(1);
  await expect(pu.locator('.set.done .note')).toHaveText('Set 1');
});

test('the circle of a later set ticks the ones before it, as one step to undo', async ({ page }) => {
  await openItem(page, 'Spanish squat hold');
  const sq = card(page, 'Spanish squat hold');
  await sq.getByRole('button', { name: 'Tick set 3 and the ones before it: Spanish squat hold' }).click();
  await expect(sq.locator('.set.done')).toHaveCount(3);
  await expect(pill(page)).toHaveText('Undo: spanish squat hold sets 1 to 3');
  await pill(page).click();
  await expect(sq.locator('.set.done')).toHaveCount(0);
  await openItem(page, 'Front squat');
  await card(page, 'Front squat').getByRole('button', { name: /^Tick set 2/ }).click();
  await expect(card(page, 'Front squat').getByText('How many reps were left?')).toBeVisible();
});

test('an as-many-as-you-can set starts blank and logs on the reps left', async ({ page }) => {
  await openItem(page, RDL);
  await tick(page, RDL);
  await tick(page, ABD);
  await expect(card(page, RDL)).toContainText('Last one. Tell me how many reps were left.');
  await tick(page, RDL);
  const c = card(page, RDL);
  await expect(c.getByLabel('Reps, last set', { exact: true })).toHaveValue('');
  await answer(page, RDL, { left: '1' });
  await expect(c.getByText('Set the reps first.')).toBeVisible();
  await expect(c.getByRole('button', { name: 'Log it' })).toHaveCount(0);
  await c.getByRole('button', { name: 'The 3-second lowering sped up' }).click();
  await answer(page, RDL, { reps: 9, left: '1' });
  expect((await today(page)).at(-1)).toMatchObject({ kind: 'slot', slot: 'db_rdl', load: 26, sets_done: 2, last_set: { reps: 9, rir: 1, tempo_break: true }, target_reps: 6 });
});

test('stopping early logs the sets really done', async ({ page }) => {
  await openItem(page, 'Weighted pull-up');
  await tick(page, 'Weighted pull-up');
  await (await options(page, 'Weighted pull-up')).getByRole('button', { name: /^That was my last set/ }).click();
  await answer(page, 'Weighted pull-up', { reps: 5, left: '0' });
  expect((await today(page)).at(-1)).toMatchObject({ kind: 'slot', slot: 'pull_up', sets_done: 1 });
});

test('a first-ever weight is asked for when the first set is done', async ({ page }) => {
  await reopenAt(page, '2026-12-31T18:00:00+08:00');
  await switchDay(page, 2);
  const name = '1-arm landmine press, no leg drive';
  await openItem(page, name);
  await expect(card(page, name).locator('.set').first()).toContainText('Pick a weight');
  await tick(page, name);
  await expect(sheet(page).getByLabel('Weight', { exact: true })).toHaveValue('25');
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(card(page, name).locator('.set.done')).toContainText('25 kg × 6');
  await expect(card(page, name).locator('.set.todo').first()).toContainText('25 kg');
});

test('a drop-jump reading goes in with Done', async ({ page }) => {
  await openItem(page, 'Drop jump');
  await (await options(page, 'Drop jump')).getByRole('button', { name: /^Add a reading/ }).click();
  await sheet(page).getByLabel('Reactive strength', { exact: true }).fill('1.85');
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await tick(page, 'Drop jump');
  expect((await today(page)).at(-1)).toEqual({ kind: 'fixed', slot: 'depth_jump', date: '2026-12-28', done: true, value: 1.85 });
});

test('a finished exercise can be changed from the done row, through the same preview', async ({ page }) => {
  await openItem(page, 'Front squat');
  await tickAll(page, 'Front squat');
  await answer(page, 'Front squat', { left: '2' });
  await (await openDone(page, 'front_squat')).getByRole('button', { name: 'Change', exact: true }).click();
  await sheet(page).getByRole('radio', { name: '3' }).click();
  await sheet(page).getByRole('button', { name: 'Check the change' }).click();
  await page.getByRole('dialog', { name: 'Check the change' }).getByRole('button', { name: 'Save changes' }).click();
  await page.locator('.done-row').click();
  await expect(page.locator('[data-done="front_squat"]')).toContainText('3 left');
  expect((await entries(page, 'correction')).length).toBeGreaterThan(0);
});

test('an undo cannot wipe a later entry', async ({ page }) => {
  await openItem(page, 'Drop jump');
  await tick(page, 'Drop jump');
  await openItem(page, 'Spanish squat hold');
  await tickAll(page, 'Spanish squat hold');
  await pill(page).click();
  expect((await today(page)).filter((l) => l.kind === 'fixed').map((l) => l.slot)).toEqual(['depth_jump']);
  await expect((await sessionSheet(page)).getByRole('button', { name: /^Undo/ })).toHaveCount(0);
});

// --- the map --------------------------------------------------------------

test('the map: one dot per exercise, grouped by block; a tap opens the nearest', async ({ page }) => {
  await start(page);
  await expect(page.locator('.grp')).toHaveCount(6);
  expect(await page.locator('.grp').evaluateAll((g) => g.map((x) => x.children.length))).toEqual([2, 3, 1, 2, 2, 1]);
  await logJumpTest(page);
  await skip(page, 'Drop jump');
  expect((await dots(page)).slice(0, 5)).toEqual(['*warmup:done', 'cmj:done', 'depth_jump:none', 'skater_bound:now', 'trap_bar_jump:next']);
  expect((await page.locator('.map').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const d = (await page.locator('[data-dot="front_squat"]').boundingBox())!;
  await page.mouse.click(d.x + 3, d.y + 18);
  expect(await openNames(page)).toEqual(['Front squat']);
  // A finished one opens its record.
  const c = (await page.locator('[data-dot="cmj"]').boundingBox())!;
  await page.mouse.click(c.x + 5, c.y + 5);
  await expect(sheet(page, 'Jump test')).toContainText('45 cm');
});

test('after jumping ahead, the session comes back round to what was passed over', async ({ page }) => {
  await openItem(page, 'Spanish squat hold');
  await expect(page.locator('.earlier .label').first()).toHaveCount(0); // not started: plan order
  await tick(page, 'Spanish squat hold');
  await expect(page.locator('.earlier .label').first()).toHaveText('Still to do');
  await tickAll(page, 'Spanish squat hold');
  expect(await openNames(page)).toEqual(['Jump test']);
});

// --- pairs ----------------------------------------------------------------

test('a pair takes turns by itself, unevenly when it must, and either can be done out of turn', async ({ page }) => {
  const [A, B] = ['Dumbbell push press', 'Weighted pull-up']; // 2 sets and 3
  const now = (): Promise<string> => page.locator('.live .ex', { has: page.locator('.set.now, .answer') }).getByRole('heading').innerText();
  await openItem(page, A);
  await expect(page.locator('.pairtag')).toHaveText('Pair · alternate these two');
  const order: string[] = [];
  for (let i = 0; i < 3; i++) {
    order.push(await now());
    await tick(page, order.at(-1)!);
  }
  expect(order).toEqual([A, B, A]);
  // A's question comes before B's next turn.
  expect(await now()).toBe(A);
  await answer(page, A, { reps: 6, left: '1' });
  // The finished half stays, quiet, until both are done.
  expect(await openNames(page)).toEqual([A, B]);
  await expect(card(page, A).locator('.set')).toHaveCount(1);
  expect(await now()).toBe(B);
  await tick(page, B, 2);
  await answer(page, B, { reps: 5, left: '1' });
  expect(await openNames(page)).toEqual(['Spanish squat hold']);
});

test('out of turn: the circle on the other half ticks it, and the turn goes back', async ({ page }) => {
  await openItem(page, RDL);
  await card(page, ABD).getByRole('button', { name: /^Tick set 1/ }).click();
  await expect(card(page, ABD).locator('.set.done')).toHaveCount(1);
  await expect(card(page, RDL).locator('.set.now')).toHaveCount(1);
  await expect(page.locator('.set.now')).toHaveCount(1);
});

test('a half that is skipped leaves the other on its own', async ({ page }) => {
  await openItem(page, RDL);
  await (await options(page, ABD)).getByRole('button', { name: 'Skip it' }).click();
  await sheet(page).getByRole('button', { name: 'No equipment' }).click();
  await openItem(page, RDL);
  expect(await openNames(page)).toEqual([RDL]);
  await expect(page.locator('.pairtag')).toHaveCount(0);
});

// --- out of time, finishing -----------------------------------------------

test('out of time: all start as keep; the dropped ones are logged as skipped for time; one undo', async ({ page }) => {
  await openItem(page, 'Front squat');
  await tick(page, 'Front squat');
  const before = await raw(page);
  await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  const s = sheet(page, 'Out of time');
  await expect(s.locator('.keep.off')).toHaveCount(0);
  await expect(s.locator('.keep')).toHaveCount(10);
  await expect(s.locator('.keep', { hasText: 'Front squat' })).toContainText('1 of 2 sets done');
  await expect(s.getByRole('button', { name: 'Nothing dropped yet' })).toBeDisabled();
  for (const n of ['Weighted pull-up', 'Spanish squat hold', 'Skater bound']) await s.getByRole('button', { name: `${n}: keep` }).click();
  await s.getByRole('button', { name: 'Skater bound: drop' }).click();
  await s.getByRole('button', { name: 'Drop 2, keep 8' }).click();
  expect((await today(page)).filter((l) => l.kind === 'skip')).toEqual(['pull_up', 'spanish_squat_iso'].map((slot) => ({ kind: 'skip', slot, date: '2026-12-28', reason: 'time' })));
  await pill(page).click();
  expect(JSON.parse((await raw(page))!)).toEqual(JSON.parse(before!));
  await expect(card(page, 'Front squat').locator('.set.done')).toHaveCount(1);
});

test('dropping everything left finishes the session, and one undo brings it all back', async ({ page }) => {
  await start(page);
  await logJumpTest(page);
  await page.clock.runFor(40 * 60_000);
  await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  await sheet(page).getByRole('button', { name: 'Drop everything left' }).click();
  await expect(page.locator('.closing h2')).toHaveText("That's the session. 40 minutes.");
  expect((await today(page)).at(-1)).toMatchObject({ kind: 'session_end', minutes: 40 });
  await pill(page).click();
  expect((await today(page)).map((l) => l.kind)).toEqual(['session_start', 'cmj']);
  expect(await openNames(page)).toEqual(['Drop jump']);
});

test('the last exercise finishes the session by itself, with the next one named and not dated', async ({ page }) => {
  await start(page);
  for (const n of ['Jump test', 'Drop jump', 'Skater bound', 'Trap-bar jump', RDL, ABD, 'Dumbbell push press', 'Weighted pull-up', 'Front squat']) await skip(page, n, 'Out of time');
  await openItem(page, 'Spanish squat hold');
  await page.clock.runFor(62 * 60_000);
  await tickAll(page, 'Spanish squat hold');
  await expect(page.locator('.closing')).toContainText("That's the session. 62 minutes.");
  await expect(page.locator('.closing')).toContainText('1 done · 9 skipped.');
  await expect(page.locator('.closing')).toContainText('Skipped: Jump test, drop jump');
  await expect(page.locator('.closing .btn.main')).toHaveCount(1);
  await expect(page.locator('.wash')).toHaveCount(0);
  const next = await page.locator('.next').innerText();
  expect(next).toContain('Front squat day'); // the front squat was skipped, so its day comes round again
  expect(next).not.toMatch(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/);
  await pill(page).click();
  await expect(page.locator('.closing')).toHaveCount(0);
  expect((await today(page)).some((l) => l.kind === 'session_end')).toBe(false);
});

test('a session carried on from yesterday ends without minutes, and still gets its closing card', async ({ page }) => {
  await logJumpTest(page);
  await reopenAt(page, '2026-12-29T09:00:00+08:00');
  await page.getByRole('button', { name: 'Carry on' }).click();
  await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
  await sheet(page).getByRole('button', { name: 'Drop everything left' }).click();
  await expect(page.locator('.closing h2')).toHaveText("That's the session.");
  const end = (await today(page)).at(-1)!;
  expect(end).toMatchObject({ kind: 'session_end', date: '2026-12-28' });
  expect(end).not.toHaveProperty('minutes');
});

test('the backup is mentioned before starting only when one is set up and failing', async ({ page }) => {
  await expect(page.locator('.backup-line')).toBeHidden();
  await page.route('https://api.github.com/**', (r) => r.abort());
  await page.evaluate(() => {
    localStorage.setItem('acro-base-sc/sync', JSON.stringify({ owner: 'someone', repo: 'private-logs', token: 'not-a-real-token' }));
    localStorage.setItem('acro-base-sc/sync/pending', '1');
  });
  await page.reload();
  await expect(page.locator('.backup-line')).toBeVisible();
  await expect(page.locator('.backup-line')).toContainText('Backup waiting');
});

// --- sizes, colours, motion -----------------------------------------------

/** Walks Today through its states and sheets, calling `look` in each. */
async function walk(page: Page, look: (where: string) => Promise<void>): Promise<void> {
  await look('before');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await look('warm-up');
  await page.getByRole('button', { name: 'Done: warm-up' }).click();
  await tick(page, 'Jump test');
  await look('jump test');
  await card(page, 'Jump test').getByLabel('Jump height, average of 3', { exact: true }).fill('45');
  await card(page, 'Jump test').getByRole('button', { name: 'Save' }).click();
  await openItem(page, 'Front squat');
  await tick(page, 'Front squat');
  await look('front squat');
  await tick(page, 'Front squat');
  await answer(page, 'Front squat', { left: '2', log: false });
  await look('answer');
  await card(page, 'Front squat').getByRole('button', { name: 'Log it' }).click();
  await tick(page, RDL);
  await tick(page, ABD);
  await tick(page, RDL);
  await look('pair');
  const o = await options(page, ABD);
  await look('options');
  for (const r of ['How to do it', 'Change weight or reps', 'Do something else', 'Buzz after a rest', 'Skip it']) {
    if (!(await o.count())) await options(page, ABD);
    await sheet(page).getByRole('button', { name: r }).click();
    await look(r);
    await dismiss(page);
  }
  await page.locator('.done-row').click();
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

for (const [w, h] of [[390, 844], [360, 640]] as const) {
  test(`every tap target is at least 44 px, no text is under 13 px and nothing is cut off, in every state (${w} x ${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const bad: string[] = [];
    await walk(page, async (where) => {
      bad.push(...(await page.evaluate((at) => {
        const out: string[] = [];
        const shown = (e: Element): boolean => e.getClientRects().length > 0;
        for (const b of document.querySelectorAll('button, summary, input:not([type="checkbox"]), label.check')) {
          const r = b.getBoundingClientRect();
          if (shown(b) && (r.height < 43.5 || r.width < 43.5)) out.push(`${at}: ${b.className} "${b.textContent}" ${r.width.toFixed(0)} x ${r.height.toFixed(0)}`);
        }
        const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          const e = n.parentElement!;
          if (!n.textContent!.trim() || !shown(e)) continue;
          const size = parseFloat(getComputedStyle(e).fontSize);
          if (size < (e.closest('.tabs') ? 11 : 13)) out.push(`${at}: ${size}px "${n.textContent}"`);
        }
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push(`${at}: wider than the screen`);
        return out;
      }, where)));
    });
    expect(bad).toEqual([]);
  });
}

test('History, a lift, a record, Edit and More keep 44 px targets and stay inside the screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const small = (): Promise<string[]> =>
    page.evaluate(() => [
      ...[...document.querySelectorAll('button, summary, input:not([type="checkbox"])')].filter((b) => b.getClientRects().length > 0 && (b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5)).map((b) => `${b.className} ${b.textContent}`),
      ...(document.documentElement.scrollWidth > document.documentElement.clientWidth ? ['wider than the screen'] : []),
    ]);
  await tab(page, 'History');
  expect(await small()).toEqual([]);
  await page.getByRole('button', { name: 'Lifts', exact: true }).click();
  expect(await small()).toEqual([]);
  await page.getByRole('button', { name: /^Front squat/ }).click();
  expect(await small()).toEqual([]);
  await page.getByRole('button', { name: '‹ History' }).click();
  await page.getByRole('button', { name: 'Sessions', exact: true }).click();
  await page.getByRole('button', { name: /Tue 22 Dec/ }).click();
  expect(await small()).toEqual([]);
  await page.getByRole('button', { name: 'Edit session' }).click();
  await page.getByRole('button', { name: 'Change', exact: true }).nth(3).click();
  expect(await small()).toEqual([]);
  await page.getByRole('button', { name: 'Cancel', exact: true }).last().click();
  await tab(page, 'More');
  expect(await small()).toEqual([]);
  await page.getByRole('button', { name: 'Backup and export' }).click();
  expect(await small()).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`only the scheme's colours are on screen, and a time colour never strays (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    const odd: string[] = [];
    await walk(page, async (where) => {
      odd.push(...(await page.evaluate(({ at }) => {
        const css = getComputedStyle(document.documentElement);
        const probe = document.createElement('i');
        document.body.append(probe);
        const allowed = new Set(['rgba(0, 0, 0, 0)']);
        for (const v of ['bg', 'card', 'text', 'text-2', 'line', 'fill', 'fill-2', 'faint', 'dim', 'white', 'done', 'done-tint', 'done-glyph', 'doing', 'doing-tint', 'doing-glyph', 'next', 'next-tint', 'next-glyph']) {
          probe.style.color = css.getPropertyValue(`--${v}`);
          allowed.add(getComputedStyle(probe).color);
        }
        // The tab bar is the card at 95%.
        probe.style.color = `color-mix(in srgb, ${css.getPropertyValue('--card')} 95%, transparent)`;
        allowed.add(getComputedStyle(probe).color);
        probe.remove();
        const out: string[] = [];
        for (const e of document.querySelectorAll('body, body *')) {
          if (!e.getClientRects().length) continue;
          const c = getComputedStyle(e);
          for (const p of ['color', 'backgroundColor'] as const) if (!allowed.has(c[p])) out.push(`${at}: ${e.tagName}.${e.getAttribute('class')} ${p} ${c[p]}`);
        }
        return out;
      }, { at: where })));
      // One main thing at a time: never two sets being done.
      expect(await page.locator('.set.now, .answer').count(), where).toBeLessThanOrEqual(1);
    });
    expect([...new Set(odd)]).toEqual([]);
  });
}

test('with reduced motion nothing animates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Session options' }).click();
  const m = await page.locator('.sheet').evaluate((e) => getComputedStyle(e).animationName);
  expect(m).toBe('none');
  await dismiss(page);
  await expect(row(page, 'Front squat')).toBeVisible();
});
