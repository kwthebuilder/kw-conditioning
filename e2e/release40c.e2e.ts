/**
 * Release 4.0, what the independent review found (ui_spec_v1_13.md §54). One
 * test or more per finding, numbered as in the review. Synthetic data only.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answer, card, closeSession, correct, dismiss, editSession, entries, logJumpTest, open, openAdd, openItem, options, pill, reopenAt, row, saveChanges, sessionSheet, setWeight, sheet, skip, start, stored, switchDay, tab, THREE_BLOCKS, tick, tickAll } from './helpers';

const MON = '2026-12-28T18:00:00+08:00'; // week 16, front squat day
const RDL = 'Romanian deadlift, dumbbells';
const FS = 'Front squat';
const last = async (page: Page, kind: string): Promise<Record<string, unknown>> => (await entries(page, kind)).filter((e) => e.date === '2026-12-28').at(-1)!.log;
const today = async (page: Page): Promise<Record<string, unknown>[]> => (await stored(page)).log.filter((e) => e.date === '2026-12-28').map((e) => e.log);

/** Open the change sheet of a set by its place in the card. */
async function changeSet(page: Page, name: string, n: number): Promise<Locator> {
  await card(page, name).locator('.set .w, .answer .ans-head .w').nth(n - 1).click();
  return sheet(page);
}
const reps = (s: Locator): Locator => s.getByLabel('Reps', { exact: true });
const weight = (s: Locator): Locator => s.getByLabel('Weight', { exact: true });
const save = (s: Locator): Promise<void> => s.getByRole('button', { name: 'Save' }).click();

/** Make the phone refuse to save the state, or let it again. Everything else still saves. */
const refuse = (page: Page, on: boolean, what = 'state'): Promise<void> =>
  page.evaluate(([off, name]) => {
    const w = window as unknown as { realSet?: Storage['setItem'] };
    w.realSet ??= Storage.prototype.setItem;
    const real = w.realSet;
    Storage.prototype.setItem = off
      ? function (this: Storage, k: string, v: string) {
          if (k === `acro-base-sc/${name}`) throw new DOMException('full', 'QuotaExceededError');
          real.call(this, k, v);
        }
      : real;
  }, [on, what] as const);

test.describe('on the front squat day of week 16', () => {
  test.beforeEach(async ({ page }) => open(page, MON, THREE_BLOCKS));

  // --- 1 --------------------------------------------------------------------

  test('1: an answer about a short set goes when the set is put right, and is asked again when it falls short again', async ({ page }) => {
    await openItem(page, FS);
    let s = await changeSet(page, FS, 1);
    await reps(s).fill('2');
    await save(s);
    await tickAll(page, FS);
    const c = card(page, FS);
    await expect(c).toContainText('Set 1 was 2, not 3. That counts as falling short.');
    await c.getByRole('button', { name: 'Count it as done' }).click();
    await c.getByRole('button', { name: 'Count it as short' }).click();
    s = await changeSet(page, FS, 1);
    await reps(s).fill('3');
    await save(s);
    await expect(c.getByText('falling short')).toHaveCount(0);
    // Short once more: the old answer is not remembered.
    s = await changeSet(page, FS, 1);
    await reps(s).fill('2');
    await save(s);
    await c.getByRole('button', { name: 'Count it as done' }).click();
    s = await changeSet(page, FS, 1);
    await reps(s).fill('3');
    await save(s);
    s = await changeSet(page, FS, 1);
    await reps(s).fill('2');
    await save(s);
    await expect(c).toContainText('That counts as falling short.');
    s = await changeSet(page, FS, 1);
    await reps(s).fill('3');
    await save(s);
    await answer(page, FS, { left: '2' });
    expect(await last(page, 'barbell')).toMatchObject({ missed: false });
  });

  // --- 2 --------------------------------------------------------------------

  test('2: every sheet opens on what the draft holds; dismissing one keeps nothing', async ({ page }) => {
    await openItem(page, FS);
    await expect(weight(await changeSet(page, FS, 2))).toHaveValue('92.5');
    await dismiss(page);
    await setWeight(page, FS, '80');
    let s = await changeSet(page, FS, 2);
    await expect(weight(s)).toHaveValue('80');
    await reps(s).fill('2');
    await save(s);
    await expect(card(page, FS).locator('.set').nth(1)).toContainText('80 kg × 2');
    // Typed, not saved, opened again.
    s = await changeSet(page, FS, 2);
    await weight(s).fill('60');
    await dismiss(page);
    await expect(weight(await changeSet(page, FS, 2))).toHaveValue('80');
    await dismiss(page);
    await tickAll(page, FS);
    await answer(page, FS, { left: '2' });
    expect(await last(page, 'barbell')).toMatchObject({ last_set: { load: 80, reps: 2 }, override: { from: 92.5 } });
  });

  test('2: the same for the tendon scores, a swap, a correction and the reason for closing', async ({ page }) => {
    // The tendon scores.
    const yes = page.locator('.session-check').getByRole('button', { name: 'Yes' });
    await yes.click();
    await sheet(page).getByLabel('Patellar tendon', { exact: true }).fill('7');
    await dismiss(page);
    await yes.click();
    await expect(sheet(page).getByLabel('Patellar tendon', { exact: true })).toHaveValue('0');
    await dismiss(page);
    // A swap's numbers, and its typed name.
    const swap = async (): Promise<Locator> => {
      await openItem(page, FS);
      await (await options(page, FS)).getByRole('button', { name: 'Do something else' }).click();
      await sheet(page).getByRole('button', { name: 'Something else' }).click();
      return sheet(page);
    };
    let s = await swap();
    await s.getByLabel('Name of the exercise').fill('Sled push');
    await s.getByLabel('Weight, optional', { exact: true }).fill('60');
    await dismiss(page);
    s = await swap();
    await expect(s.getByLabel('Name of the exercise')).toHaveValue('');
    await expect(s.getByLabel('Weight, optional', { exact: true })).toHaveValue('');
    await dismiss(page);
    // The reason for closing.
    await logJumpTest(page);
    const why = async (): Promise<Locator> => {
      await (await sessionSheet(page)).getByRole('button', { name: /^Close the session/ }).click();
      return sheet(page).getByRole('button', { name: 'Too tired' });
    };
    await (await why()).click();
    await expect(sheet(page).getByRole('button', { name: 'Too tired' })).toHaveAttribute('aria-pressed', 'true');
    await dismiss(page);
    await expect(await why()).toHaveAttribute('aria-pressed', 'false');
    await dismiss(page);
    // A correction.
    const fix = async (): Promise<Locator> => {
      await page.locator('.done-row .open').click();
      await page.locator('[data-done="cmj"]').click();
      await sheet(page).getByRole('button', { name: 'Change', exact: true }).click();
      return sheet(page).getByLabel('Jump height, average of 3', { exact: true });
    };
    await (await fix()).fill('60');
    await dismiss(page);
    await expect(await fix()).toHaveValue('45');
  });

  // --- 3 --------------------------------------------------------------------

  test('3: reps saved in the sheet are what is logged, also when they are the planned number', async ({ page }) => {
    // A main lift: the answer said 2, the sheet says 3.
    await openItem(page, FS);
    await tickAll(page, FS);
    await card(page, FS).getByLabel('Reps, last set', { exact: true }).fill('2');
    let s = await changeSet(page, FS, 2);
    await expect(reps(s)).toHaveValue('2');
    await reps(s).fill('3');
    await save(s);
    await expect(card(page, FS).getByLabel('Reps, last set', { exact: true })).toHaveValue('3');
    await answer(page, FS, { left: '2' });
    expect(await last(page, 'barbell')).toMatchObject({ last_set: { reps: 3 } });
    // An accessory planned at 8: blank to 8, then 10 to 8.
    const ABD = 'Seated hip abduction';
    await openItem(page, ABD);
    await tickAll(page, ABD);
    const field = card(page, ABD).getByLabel('Reps, last set', { exact: true });
    await expect(field).toHaveValue('');
    s = await changeSet(page, ABD, 2);
    await reps(s).fill('8');
    await save(s);
    await expect(field).toHaveValue('8');
    await field.fill('10');
    s = await changeSet(page, ABD, 2);
    await reps(s).fill('8');
    await save(s);
    await expect(field).toHaveValue('8');
    await answer(page, ABD, { left: '1' });
    expect(await last(page, 'slot')).toMatchObject({ slot: 'seated_abduction', last_set: { reps: 8 } });
  });

  // --- 4 --------------------------------------------------------------------

  test('4: when the phone will not save, the athlete is told, nothing moves, and trying again makes one entry', async ({ page }) => {
    await openItem(page, FS);
    await tickAll(page, FS);
    await answer(page, FS, { left: '2', log: false });
    const before = await page.evaluate(() => localStorage.getItem('acro-base-sc/state'));
    await refuse(page, true);
    const log = card(page, FS).getByRole('button', { name: 'Log it' });
    await log.click();
    const said = sheet(page, 'Not saved');
    await expect(said).toContainText('Nothing was logged');
    await expect(said).toContainText('Free some space');
    await expect(said.getByRole('button', { name: 'Export a copy' })).toBeVisible();
    await dismiss(page);
    // The question is still there with its answers, and the screen shows nothing logged.
    await expect(page.locator('.done-row')).toHaveCount(0);
    await log.click();
    await said.getByRole('button', { name: 'Try again' }).click();
    await expect(said).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('acro-base-sc/state'))).toBe(before);
    await refuse(page, false);
    await said.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await today(page)).map((l) => l.kind)).toEqual(['session_start', 'barbell']);
  });

  test('4: ticks the phone will not keep are told of once, marked, and all saved when it can again', async ({ page }) => {
    const said = sheet(page, 'Not saved');
    const kept = async (): Promise<number> => page.evaluate(() => JSON.parse(localStorage.getItem('acro-base-sc/draft') ?? 'null')?.exercises?.pull_up?.sets.length ?? 0);
    const PU = 'Weighted pull-up'; // three sets
    const marks = card(page, PU).getByText('Not saved yet');
    await openItem(page, PU);
    await tick(page, PU);
    expect(await kept()).toBe(1);
    await refuse(page, true, 'draft');
    await card(page, PU).getByRole('button', { name: /^Tick set 2/ }).click();
    await expect(said).toContainText('still on the screen');
    await expect(said).toContainText('Free some space');
    await said.getByRole('button', { name: 'Try again' }).click();
    await expect(said).toBeVisible();
    await dismiss(page);
    // Set 1 was saved before the trouble; set 2 is not.
    await expect(card(page, PU).locator('.set.done')).toHaveCount(2);
    await expect(marks).toHaveCount(1);
    // The next tap is not met with the message again.
    await card(page, PU).getByRole('button', { name: /^Tick set 3/ }).click();
    await expect(card(page, PU).locator('.answer')).toBeVisible();
    await expect(said).toHaveCount(0);
    await expect(marks).toHaveCount(2);
    await page.locator('.unsaved').getByRole('button', { name: 'Try again' }).click();
    await expect(said).toBeVisible();
    await dismiss(page);
    // Saving works again: everything pending goes in by itself.
    await refuse(page, false);
    await page.clock.runFor(1500);
    expect(await kept()).toBe(3);
    await expect(marks).toHaveCount(0);
    await expect(page.locator('.unsaved')).toHaveCount(0);
    await page.reload();
    await expect(card(page, PU).locator('.answer')).toBeVisible();
    // A new failure is told of again, also for a number typed in the question; its Try again saves.
    await refuse(page, true, 'draft');
    await card(page, PU).getByLabel('Reps, last set', { exact: true }).fill('6');
    await expect(said).toBeVisible();
    await refuse(page, false);
    await said.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await expect(card(page, PU).getByLabel('Reps, last set', { exact: true })).toHaveValue('6');
  });

  test('4: an import that cannot be saved leaves the phone as it was', async ({ page }) => {
    const before = await page.evaluate(() => localStorage.getItem('acro-base-sc/state'));
    await tab(page, 'More');
    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: /^Export a copy/ }).click();
    const path = await (await dl).path();
    await tab(page, 'Today');
    await logJumpTest(page);
    const logged = await page.evaluate(() => localStorage.getItem('acro-base-sc/state'));
    expect(logged).not.toBe(before);
    await refuse(page, true);
    await tab(page, 'More');
    await page.locator('input[type=file]').setInputFiles(path);
    await sheet(page).getByRole('button', { name: 'Replace it' }).click();
    await expect(sheet(page, 'Not saved')).toBeVisible();
    await dismiss(page);
    await tab(page, 'Today');
    await expect(page.locator('.done-row')).toContainText('1 done');
    expect(await page.evaluate(() => localStorage.getItem('acro-base-sc/state'))).toBe(logged);
  });

  test('4: a done-or-not exercise, a skip, an undo, closing and a tendon answer are refused as plainly', async ({ page }) => {
    const said = sheet(page, 'Not saved');
    const kinds = async (): Promise<unknown[]> => (await today(page)).map((l) => l.kind);
    await refuse(page, true);
    await openItem(page, 'Drop jump');
    await tick(page, 'Drop jump');
    await expect(said).toBeVisible();
    await dismiss(page);
    // The set can be ticked again: it did not get stuck as done.
    await refuse(page, false);
    await tick(page, 'Drop jump');
    expect(await kinds()).toEqual(['session_start', 'fixed']);
    await refuse(page, true);
    await pill(page).click();
    await expect(said).toBeVisible();
    await dismiss(page);
    await expect(page.locator('.done-row')).toContainText('1 done');
    await refuse(page, false);
    await (await sessionSheet(page)).getByRole('button', { name: /^Undo: Drop jump/ }).click();
    expect(await kinds()).toEqual([]);
    await refuse(page, true);
    await page.locator('.session-check').getByRole('button', { name: 'No' }).click();
    await expect(said).toBeVisible();
    await dismiss(page);
    await expect(page.locator('.session-check')).toBeVisible();
    await refuse(page, false);
    await logJumpTest(page);
    await refuse(page, true);
    await (await sessionSheet(page)).getByRole('button', { name: /^Close the session/ }).click();
    await sheet(page).getByRole('button', { name: 'Skip the rest and finish' }).click();
    await expect(said).toBeVisible();
    expect(await kinds()).toEqual(['session_start', 'cmj']);
    await refuse(page, false);
    await said.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.closing')).toBeVisible();
    expect((await kinds()).filter((k) => k === 'skip')).toHaveLength(9);
    expect((await kinds()).filter((k) => k === 'session_end')).toHaveLength(1);
  });

  // --- 5 --------------------------------------------------------------------

  /** Anything floating that is not the tab bar or a sheet; undo outside its row; a control of the open exercise that cannot be brought clear of the tab bar. */
  const inTheWay = (page: Page): Promise<string[]> =>
    page.evaluate(() => {
      const out: string[] = [];
      for (const e of document.querySelectorAll('body *')) {
        const p = getComputedStyle(e).position;
        if ((p === 'fixed' || p === 'sticky') && e.getClientRects().length && !e.closest('.tabs, .sheet-wrap')) out.push(`${e.tagName}.${e.className} floats`);
      }
      const undos = [...document.querySelectorAll('[data-undo]')].filter((e) => getComputedStyle(e).visibility === 'visible');
      if (undos.length !== 1) out.push(`${undos.length} undo controls`);
      for (const u of undos) {
        const row = u.closest('.restrow, .done-row, .undo-row')?.getBoundingClientRect();
        const r = u.getBoundingClientRect();
        if (!row || r.left < row.left - 0.5 || r.right > row.right + 0.5 || r.top < row.top - 0.5 || r.bottom > row.bottom + 0.5) out.push('undo is not inside its row');
      }
      const at = window.scrollY;
      for (const b of document.querySelectorAll('.live button, .live input')) {
        if (getComputedStyle(b).visibility !== 'visible' || !b.getClientRects().length) continue;
        b.scrollIntoView({ block: 'nearest' });
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (r.bottom > document.querySelector('.tabs')!.getBoundingClientRect().top || !(hit && b.contains(hit))) out.push(`${b.getAttribute('aria-label') ?? b.textContent} stays behind something`);
      }
      window.scrollTo(0, at);
      return out;
    });

  for (const [w, h] of [[390, 844], [360, 640]] as const) {
    test(`5: nothing floats over the page but the tab bar; undo is in its row, and Log it logs at once (${w} x ${h})`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      await expect(page.locator('.undo-row [data-undo]')).toBeVisible(); // no row to sit in yet
      expect(await inTheWay(page), 'after Start').toEqual([]);
      await page.getByRole('button', { name: 'Done: warm-up' }).click();
      await expect(page.locator('.done-row [data-undo]')).toBeVisible();
      expect(await inTheWay(page), 'after the warm-up').toEqual([]);
      await openItem(page, FS);
      await tick(page, FS);
      await expect(page.locator('.restrow [data-undo]')).toBeVisible();
      expect(await inTheWay(page), 'front squat, set 1').toEqual([]);
      await tick(page, FS);
      await expect(page.locator('.restrow [data-undo]')).toBeVisible();
      const c = card(page, FS);
      await c.getByRole('group', { name: 'How many reps were left?' }).getByRole('button', { name: '2', exact: true }).click();
      expect(await inTheWay(page), 'front squat, answered').toEqual([]);
      const log = c.getByRole('button', { name: 'Log it' });
      await log.scrollIntoViewIfNeeded();
      const b = (await log.boundingBox())!;
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      expect(await last(page, 'barbell')).toMatchObject({ last_set: { reps: 3, rir: 2 } });
      await expect(page.locator('.done-row [data-undo]')).toHaveAccessibleName('Undo: Front squat');
      expect(await inTheWay(page), 'front squat logged').toEqual([]);
      for (const name of [RDL, 'Seated hip abduction', RDL]) {
        await tick(page, name);
        expect(await inTheWay(page), `after ${name}`).toEqual([]);
      }
      // The capsule undoes; the rest of its row opens the list.
      await pill(page).click();
      await expect(card(page, RDL).locator('.set.done')).toHaveCount(1);
    });
  }

  for (const day of [1, 2] as const) {
    test(`5: the same on the question of every exercise at 360 x 640, day ${day}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 360, height: 640 });
      await switchDay(page, day);
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      const slots = await page.locator('.r[data-slot]').evaluateAll((r) => r.map((x) => (x as HTMLElement).dataset.slot!));
      expect(slots.length).toBeGreaterThan(6);
      for (const slot of slots) {
        const r = page.locator(`.r[data-slot="${slot}"]`);
        if (await r.count()) await r.click();
        const ex = page.locator(`.live .ex[data-slot="${slot}"]`);
        const later = ex.locator('.set.todo .dot-btn');
        if (await later.count()) await later.last().click();
        else await ex.getByRole('button', { name: /^Done: / }).click();
        // A first-ever weight is asked for on the way.
        if (await page.getByRole('dialog').count()) await sheet(page).getByRole('button', { name: 'Done' }).click();
        await page.clock.runFor(300);
        expect(await inTheWay(page), slot).toEqual([]);
        if (await ex.locator('.answer').count()) {
          await ex.getByRole('button', { name: `Options: ${await ex.getByRole('heading').innerText()}` }).click();
          await sheet(page).getByRole('button', { name: 'Skip it' }).click();
          await sheet(page).getByRole('button', { name: 'No reason' }).click();
        }
      }
    });
  }

  // --- 6 --------------------------------------------------------------------

  test('6: after only the warm-up, its row and its dot open the list', async ({ page }) => {
    await start(page);
    await page.locator('.done-row .open').click();
    await expect(sheet(page, 'So far')).toContainText('Warm-up');
    await dismiss(page);
    const d = (await page.locator('[data-dot="*warmup"]').boundingBox())!;
    await page.mouse.click(d.x + 4, d.y + 4);
    await expect(sheet(page, 'So far')).toContainText('Ticked for today');
  });
  // --- 9, 11, 12, 13, 14, 17, 18, 19 ------------------------------------------

  test('9: closing a session left open says which ticked sets would be dropped, and offers to log them first', async ({ page }) => {
    await openItem(page, FS);
    await tickAll(page, FS);
    await answer(page, FS, { left: '2' });
    await openItem(page, RDL);
    await tick(page, RDL);
    await reopenAt(page, '2026-12-29T09:00:00+08:00');
    await page.getByRole('button', { name: 'Close it' }).click();
    const s = sheet(page);
    await expect(s.locator('.dropped')).toHaveText('1 Romanian deadlift set was ticked but never logged. Closing drops it.');
    await s.getByRole('button', { name: 'Log Romanian deadlift first' }).click();
    await expect(card(page, RDL).locator('.set.done')).toHaveCount(1);
    await tick(page, RDL);
    await answer(page, RDL, { reps: 7, left: '1' });
    expect(await last(page, 'slot')).toMatchObject({ slot: 'db_rdl', date: '2026-12-28', last_set: { reps: 7 } });
    await (await sessionSheet(page)).getByRole('button', { name: /^Close the session/ }).click();
    await expect(s.locator('.dropped')).toHaveCount(0);
  });

  test('11: the finished screen has a "..." only while there is something behind it', async ({ page }) => {
    await logJumpTest(page);
    await closeSession(page);
    const dots = page.getByRole('button', { name: 'Session options' });
    await expect(dots).toBeVisible();
    await dots.click();
    await expect(sheet(page).getByRole('button', { name: /^Undo/ })).toBeVisible();
    await dismiss(page);
    await page.reload();
    await expect(page.locator('.closing')).toBeVisible();
    await expect(dots).toHaveCount(0);
  });

  test('12: a name keeps its capital after a colon and in a title, and is lower case inside a sentence', async ({ page }) => {
    await openItem(page, RDL);
    await tick(page, RDL);
    await expect(pill(page)).toHaveAccessibleName(`Undo: ${RDL} set 1`);
    await (await options(page, RDL)).getByRole('button', { name: 'Skip it' }).click();
    await expect(sheet(page, `Skip ${RDL}`)).toBeVisible();
    await dismiss(page);
    await (await options(page, RDL)).getByRole('button', { name: 'Do something else' }).click();
    await expect(sheet(page)).toContainText(`In place of ${RDL}.`);
    await dismiss(page);
    await openItem(page, FS);
    await (await options(page, FS)).getByRole('button', { name: 'Do something else' }).click();
    await expect(sheet(page)).toContainText('In place of front squat.');
  });

  test('13: a single-step item is never counted in sets', async ({ page }) => {
    await openItem(page, 'Jump test');
    await tick(page, 'Jump test');
    await (await options(page, 'Jump test')).getByRole('button', { name: 'Skip it' }).click();
    await expect(sheet(page)).toContainText("You've ticked it as done. Skipping keeps none of it.");
    await expect(sheet(page).getByRole('button', { name: 'That was my last set' })).toHaveCount(0);
    await dismiss(page);
    await (await sessionSheet(page)).getByRole('button', { name: /^Out of time/ }).click();
    await expect(sheet(page).locator('.keep', { hasText: 'Jump test' })).toContainText('Ticked, not logged yet');
    await expect(sheet(page)).not.toContainText('1 of 1');
  });

  test('14: one long unbroken word wraps inside its row at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const word = 'Reverselungewithdeficitandpauseatthebottomofeverysinglerep';
    const over = (): Promise<string[]> =>
      page.evaluate(() => {
        const out: string[] = [];
        for (const box of document.querySelectorAll('.card, .sheet, .chip, .lrow')) {
          const right = box.getBoundingClientRect().right;
          const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
          for (let n = tw.nextNode(); n; n = tw.nextNode()) {
            const r = document.createRange();
            r.selectNodeContents(n);
            for (const b of r.getClientRects()) if (b.right > right + 0.5) out.push(`${box.className}: ${n.textContent}`);
          }
        }
        return out;
      });
    await openItem(page, RDL);
    await (await options(page, RDL)).getByRole('button', { name: 'Do something else' }).click();
    await sheet(page).getByRole('button', { name: 'Something else' }).click();
    await sheet(page).getByLabel('Name of the exercise').fill(word);
    await sheet(page).getByRole('button', { name: 'Log it' }).click();
    await page.locator('.done-row .open').click();
    await expect(sheet(page)).toContainText(word);
    expect(await over()).toEqual([]);
    // Nothing sits on the chevron either.
    const r = sheet(page).locator('[data-done="db_rdl"]');
    const text = (await r.locator('.txt').boundingBox())!;
    expect(text.x + text.width).toBeLessThanOrEqual((await r.locator('.chev').boundingBox())!.x);
    await r.click();
    expect(await over()).toEqual([]);
    await dismiss(page);
    await tab(page, 'History');
    await page.locator('.session-row').first().click();
    await expect(page.locator('[data-row="db_rdl"]')).toContainText(word);
    expect(await over()).toEqual([]);
  });

  test('17: switching day with only a weight changed asks first and says what goes', async ({ page }) => {
    await openItem(page, FS);
    await setWeight(page, FS, '80');
    await (await sessionSheet(page)).getByRole('button', { name: /^Switch to deadlift day/ }).click();
    await expect(sheet(page)).toContainText("You've changed front squat. Switching puts it back to the plan.");
    await sheet(page).getByRole('button', { name: 'Stay here' }).click();
    await expect(card(page, FS)).toContainText('80 kg');
    await tick(page, FS);
    await openItem(page, RDL);
    await setWeight(page, RDL, '20');
    await (await sessionSheet(page)).getByRole('button', { name: /^Switch to deadlift day/ }).click();
    await expect(sheet(page)).toContainText("You've ticked 1 set that isn't in the log yet. Switching clears it. You've changed Romanian deadlift, dumbbells. Switching puts it back to the plan.");
    await sheet(page).getByRole('button', { name: 'Switch', exact: true }).click();
    await expect(page.locator('h1.today')).toHaveText('Deadlift day');
    await pill(page).click();
    await expect(card(page, RDL)).toContainText('20 kg');
  });

  test('18: a session open for hours says since when, with the day', async ({ page }) => {
    await logJumpTest(page);
    await reopenAt(page, '2026-12-29T09:00:00+08:00');
    await page.getByRole('button', { name: 'Carry on' }).click();
    await expect(page.locator('.left-open')).toContainText('This has been open since 18:00 on Monday');
  });

  test('19: a missing answer is a darker field, a glyph and words, with no box drawn round it', async ({ page }) => {
    await openItem(page, RDL);
    await tickAll(page, RDL);
    const field = card(page, RDL).getByRole('spinbutton', { name: 'Reps, last set' }).locator('xpath=..');
    const look = (): Promise<string[]> => field.evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.outlineStyle, c.borderStyle, c.boxShadow]; });
    const plain = await look();
    await answer(page, RDL, { left: '1' });
    const missing = await look();
    expect(missing[0]).not.toBe(plain[0]);
    expect(missing.slice(1)).toEqual(['none', 'none', 'none']);
    const err = card(page, RDL).getByRole('alert');
    await expect(err).toHaveText('Set the reps first.');
    await expect(err.locator('svg')).toBeVisible();
  });

  // --- 7 --------------------------------------------------------------------

  for (const [w, h] of [[390, 844], [360, 640]] as const) {
    test(`7: after a pain score above 3 the full text shows before starting, and is one row once live (${w} x ${h})`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.locator('.session-check').getByRole('button', { name: 'Yes' }).click();
      await sheet(page).getByLabel('Patellar tendon', { exact: true }).fill('5');
      await sheet(page).getByRole('button', { name: 'Save' }).click();
      const full = await page.locator('.protocol').innerText();
      expect(full).toContain('Never cease; reduce.');
      await start(page);
      await expect(page.locator('.protocol')).toHaveCount(0);
      const flare = page.getByRole('button', { name: 'You reported tendon pain above 3' });
      expect((await flare.boundingBox())!.y).toBeGreaterThan((await page.locator('.done-row').boundingBox())!.y);
      await expect(flare.locator('svg')).toHaveCount(2);
      await openItem(page, FS);
      const doing = (await page.locator('.set.now').boundingBox())!;
      expect(doing.y).toBeGreaterThan(0);
      expect(doing.y + doing.height).toBeLessThan((await page.locator('.tabs').boundingBox())!.y);
      await flare.click();
      const said = await sheet(page).innerText();
      for (const part of full.split('\n').filter(Boolean)) expect(said).toContain(part);
      await dismiss(page);
      await logJumpTest(page);
      await closeSession(page);
      const b = (await page.getByRole('button', { name: 'Back up now' }).boundingBox())!;
      if (h === 844) expect(b.y + b.height).toBeLessThan((await page.locator('.tabs').boundingBox())!.y);
      await expect(flare).toBeVisible();
    });
  }

  // --- the switch in dark, and the frame ---------------------------------------

  test('15: in dark the chosen half of Sessions / Lifts is a shape of its own; the frame follows the theme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await tab(page, 'History');
    const bg = (sel: string): Promise<string> => page.locator(sel).evaluate((e) => getComputedStyle(e).backgroundColor);
    expect(await bg('.seg .on')).toBe('rgba(243, 241, 236, 0.16)');
    const frame = await page.locator('meta[name="theme-color"]').evaluateAll((m) => m.map((x) => [(x as HTMLMetaElement).media, (x as HTMLMetaElement).content]));
    expect(frame).toEqual([['(prefers-color-scheme: light)', '#F7F3EC'], ['(prefers-color-scheme: dark)', '#111219']]);
  });
});

// --- 8 ----------------------------------------------------------------------

test('8: three to alternate are called three, and a pair is called a pair', async ({ page }) => {
  await open(page, '2026-09-21T18:00:00+08:00'); // week 2
  await expect(page.locator('.next', { has: row(page, 'Nordic curl') }).locator('.label')).toContainText('alternate these three');
  await expect(page.locator('.next', { has: row(page, 'Weighted pull-up') }).locator('.label')).toContainText('alternate these two');
  await openItem(page, 'Nordic curl');
  await expect(page.locator('.pairtag')).toHaveText('Group of three · alternate these three');
  await skip(page, 'Nordic curl');
  await openItem(page, 'Incline Y-raise');
  await expect(page.locator('.pairtag')).toHaveText('Pair · alternate these two');
});

// --- 10 ---------------------------------------------------------------------

for (const [at, title, line] of [
  ['2027-03-09', 'The intensive', 'No gym sessions are planned in the app from Monday 8 Mar to Friday 19 Mar.'],
  ['2027-04-05', 'The programme has finished', 'No gym sessions are planned in the app after Friday 19 Mar.'],
] as const) {
  test(`10: ${title}: one plain line, and no impossible week or internal word on any tab`, async ({ page }) => {
    await open(page, `${at}T18:00:00+08:00`, THREE_BLOCKS);
    await expect(page.locator('h1.today')).toHaveText(title);
    expect((await page.locator('main').innerText()).split('\n').filter(Boolean).slice(0, 2)).toEqual([title, line]);
    await expect(page.getByRole('button', { name: 'Session options' })).toHaveCount(0);
    for (const t of ['Today', 'History', 'More'] as const) {
      await tab(page, t);
      const text = await page.locator('body').innerText();
      expect(text).not.toMatch(/Week (2[6-9]|3\d)|[Mm]esocycle|template|config|INTENSIVE|ask your coach/);
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    }
  });
}

test('10: a session left open just before the intensive is still asked about, under a plain title', async ({ page }) => {
  await open(page, '2027-03-07T18:00:00+08:00', THREE_BLOCKS);
  await skip(page, (await page.locator('.r .name').nth(1).innerText()));
  await reopenAt(page, '2027-03-08T09:00:00+08:00');
  await expect(page.locator('h1.today')).toHaveText('The intensive');
  await page.getByRole('button', { name: 'Carry on' }).click();
  await expect(page.locator('h1.today')).toHaveText(/ day$/);
  await expect(page.locator('.eyebrow')).toContainText("Sun 7 Mar's session");
});

// --- a test single logged with the exercise on screen --------------------------

test('after a test single the exercise on screen moves to the new weight, which is no change from the plan', async ({ page }) => {
  await open(page, '2027-01-25T18:00:00+08:00', THREE_BLOCKS);
  await openItem(page, FS);
  const c = card(page, FS);
  const shown = (): Promise<string> => c.locator('.set .w b').last().innerText();
  const before = await shown();
  await c.getByRole('button', { name: 'Done: Front squat test single' }).click();
  await c.getByLabel('Single', { exact: true }).fill('120');
  await c.getByRole('group', { name: 'Reps left after the single' }).getByRole('button', { name: '2' }).click();
  await c.getByRole('button', { name: 'Log it' }).click();
  const after = await shown();
  expect(after).not.toBe(before);
  await tickAll(page, FS);
  await answer(page, FS, { left: '2' });
  const log = (await entries(page, 'barbell')).at(-1)!.log as { last_set: { load: number }; override?: unknown };
  expect(`${log.last_set.load} kg`).toBe(after);
  expect(log).not.toHaveProperty('override');
});

// --- 20 ---------------------------------------------------------------------

test.describe('20: only what the athlete changed in the sheet stops following the plan', () => {
  const DL = 'Deadlift';
  // Week 9, a test-single day; the invented log is the initial state.
  test.beforeEach(async ({ page }) => {
    await open(page, '2026-11-12T18:00:00+08:00');
    await switchDay(page, 2);
    await openItem(page, DL);
  });
  const loads = (page: Page): Promise<string[]> => card(page, DL).locator('.set.now button.w b, .set.todo button.w b').allInnerTexts();
  const saved = async (page: Page, change?: (s: Locator) => Promise<void>): Promise<void> => {
    await card(page, DL).locator('.set.todo button.w').first().click();
    if (change) await change(sheet(page));
    await save(sheet(page));
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  const single = async (page: Page, kg: string): Promise<void> => {
    const c = card(page, DL);
    await c.getByRole('button', { name: 'Done: Deadlift test single' }).click();
    await c.getByLabel('Single', { exact: true }).fill(kg);
    await c.getByRole('group', { name: 'Reps left after the single' }).getByRole('button', { name: '1' }).click();
    await c.getByRole('button', { name: 'Log it' }).click();
  };
  const moved = async (page: Page, before: string[]): Promise<void> => {
    const after = await loads(page);
    expect(after.length).toBeGreaterThan(1);
    expect(new Set(after).size).toBe(1);
    expect(after[0]).not.toBe(before[0]);
  };
  const logged = async (page: Page): Promise<{ last_set: { load: number }; override?: unknown }> => {
    await tickAll(page, DL);
    await answer(page, DL, { left: '2' });
    return (await entries(page, 'barbell')).at(-1)!.log as never;
  };

  test('reps changed, then a test single: the weight moves with the plan and the reps stay', async ({ page }) => {
    const before = await loads(page);
    await saved(page, (s) => reps(s).fill('3'));
    await single(page, '100');
    await moved(page, before);
    await expect(card(page, DL).locator('.set.now')).toContainText('× 3');
    const now = (await loads(page))[0];
    const log = await logged(page);
    expect(`${log.last_set.load} kg`).toBe(now);
    expect(log).not.toHaveProperty('override');
  });

  test('saved untouched, then a test single: the weight moves; and that Save offered no undo', async ({ page }) => {
    const before = await loads(page);
    const draft = (): Promise<string | null> => page.evaluate(() => localStorage.getItem('acro-base-sc/draft'));
    const was = await draft();
    await saved(page);
    // A number moved and put back is untouched too.
    await saved(page, async (s) => {
      await s.getByRole('button', { name: 'Weight: more' }).click();
      await s.getByRole('button', { name: 'Weight: less' }).click();
    });
    expect(await draft()).toBe(was);
    await expect(pill(page)).toHaveCount(0);
    await expect((await sessionSheet(page)).getByRole('button', { name: /^Undo/ })).toHaveCount(0);
    await dismiss(page);
    await single(page, '100');
    await moved(page, before);
    expect(await logged(page)).not.toHaveProperty('override');
  });

  test('saved untouched, then a max set by hand: the weight moves; a chosen one stays', async ({ page }) => {
    const byHand = async (kg: string): Promise<void> => {
      await tab(page, 'More');
      await page.getByRole('button', { name: /^Deadlift/ }).click();
      await page.getByRole('button', { name: /^What this max means/ }).click();
      await sheet(page).getByLabel('Estimated max', { exact: true }).fill(kg);
      await sheet(page).getByRole('button', { name: 'Save' }).click();
      await tab(page, 'Today');
      await openItem(page, DL);
    };
    const before = await loads(page);
    await saved(page);
    await byHand('110');
    await moved(page, before);
    await saved(page, (s) => weight(s).fill('82.5'));
    await byHand('130');
    expect(new Set(await loads(page))).toEqual(new Set(['82.5 kg']));
  });
});

test('20: a correction checked with nothing different is not a change', async ({ page }) => {
  await open(page, '2027-01-25T18:00:00+08:00', THREE_BLOCKS);
  await openItem(page, FS);
  const c = card(page, FS);
  await c.getByRole('button', { name: 'Done: Front squat test single' }).click();
  await c.getByLabel('Single', { exact: true }).fill('120');
  await c.getByRole('group', { name: 'Reps left after the single' }).getByRole('button', { name: '2' }).click();
  await c.getByRole('button', { name: 'Log it' }).click();
  await c.getByRole('button', { name: /^Test single 120 kg/ }).click();
  await sheet(page, 'Test single').getByRole('button', { name: 'Check the change' }).click();
  await expect(sheet(page, 'Test single')).toContainText('Nothing is different yet.');
  await dismiss(page);
  await tickAll(page, FS);
  await answer(page, FS, { left: '2' });
  await page.locator('.done-row .open').click();
  await page.locator('[data-done="front_squat"]').click();
  await sheet(page).getByRole('button', { name: 'Change', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Check the change' }).click();
  await expect(sheet(page, `Change ${FS}`)).toContainText('Nothing is different yet.');
  expect(await entries(page, 'correction')).toHaveLength(0);
});

// --- 22 ---------------------------------------------------------------------

test.describe('22: a skipped or swapped exercise can be corrected to done as planned', () => {
  const JUMP = 'Bulgarian split squat jump'; // done or not
  const SHRUG = 'Jump shrug'; // explosive
  const PRESS = 'Dumbbell push press, fast'; // explosive, swapped below
  const slots = ['bss_jump', 'jump_shrug', 'db_pp_explosive'];
  test.beforeEach(async ({ page }) => {
    await open(page, MON, THREE_BLOCKS);
    await switchDay(page, 2);
    await skip(page, JUMP, 'Out of time');
    await skip(page, SHRUG, 'Out of time');
    await openItem(page, PRESS);
    await (await options(page, PRESS)).getByRole('button', { name: 'Do something else' }).click();
    await sheet(page).getByRole('button', { name: 'Something else' }).click();
    await sheet(page).getByLabel('Name of the exercise').fill('Sled push');
    await sheet(page).getByRole('button', { name: 'Log it' }).click();
  });
  const entriesNow = async (page: Page): Promise<Record<string, unknown>[]> =>
    (await entries(page, 'correction')).flatMap((e) => (e.log.actions as { entry: Record<string, unknown> }[]).map((a) => a.entry));
  const expected = [
    { kind: 'fixed', slot: 'bss_jump', done: true },
    { kind: 'explosive', slot: 'jump_shrug', cut: false },
    { kind: 'explosive', slot: 'db_pp_explosive', cut: false },
  ];

  test('from the done row; and checking the corrected entry again is no change', async ({ page }) => {
    const change = async (slot: string): Promise<void> => {
      await page.locator('.done-row .open').click();
      await page.locator(`[data-done="${slot}"]`).click();
      await sheet(page).getByRole('button', { name: 'Change', exact: true }).click();
    };
    for (const slot of slots) {
      await change(slot);
      await sheet(page).getByRole('button', { name: 'Check the change' }).click();
      await sheet(page, 'Check the change').getByRole('button', { name: 'Save changes' }).click();
    }
    expect(await entriesNow(page)).toMatchObject(expected);
    await expect(page.locator('.done-row .t')).toHaveText('3 done');
    await change('jump_shrug');
    await sheet(page).getByRole('button', { name: 'Check the change' }).click();
    await expect(sheet(page)).toContainText('Nothing is different yet.');
    expect(await entries(page, 'correction')).toHaveLength(3);
  });

  test('through Edit; an untouched logged entry stays no change there; Add saves an exercise at its planned values', async ({ page }) => {
    await tab(page, 'History');
    await page.locator('.session-row').first().click();
    await editSession(page);
    for (const slot of slots) await (await correct(page, slot)).getByRole('button', { name: 'Keep this change' }).click();
    await saveChanges(page);
    expect(await entriesNow(page)).toMatchObject(expected);
    await editSession(page);
    await (await correct(page, 'jump_shrug')).getByRole('button', { name: 'Keep this change' }).click();
    await expect(sheet(page)).toContainText('Nothing is different yet.');
    await page.keyboard.press('Escape'); // back to Edit, which waits under it
    await expect(sheet(page, /^Edit /)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await entries(page, 'correction')).toHaveLength(1);
    // Add: 20 December is free; the deadlift day.
    await tab(page, 'History');
    await openAdd(page);
    await sheet(page).getByLabel('When did you train?').fill('2026-12-20');
    await sheet(page).getByRole('radio', { name: /^Deadlift day/ }).click();
    await sheet(page).getByRole('button', { name: /^Next/ }).click();
    await (await correct(page, 'jump_shrug')).getByRole('button', { name: 'Add it' }).click();
    await expect(sheet(page).getByRole('button', { name: 'Check changes (1)' })).toBeEnabled();
  });
});
