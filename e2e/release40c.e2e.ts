/**
 * Release 4.0, what the independent review found (ui_spec_v1_13.md §54). One
 * test or more per finding, numbered as in the review. Synthetic data only.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answer, card, dismiss, entries, logJumpTest, open, openItem, options, pill, sessionSheet, setWeight, sheet, start, stored, THREE_BLOCKS, tick, tickAll } from './helpers';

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
const refuse = (page: Page, on: boolean): Promise<void> =>
  page.evaluate((off) => {
    const w = window as unknown as { realSet?: Storage['setItem'] };
    w.realSet ??= Storage.prototype.setItem;
    const real = w.realSet;
    Storage.prototype.setItem = off
      ? function (this: Storage, k: string, v: string) {
          if (k === 'acro-base-sc/state') throw new DOMException('full', 'QuotaExceededError');
          real.call(this, k, v);
        }
      : real;
  }, on);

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
      await page.locator('.done-row').click();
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

  /** What the undo pill gets in the way of: a control of the set being done under or beside it, or any control showing at its height. */
  const covered = (page: Page): Promise<string[]> =>
    page.evaluate(() => {
      const pillBox = document.querySelector('.undo-pill')?.getBoundingClientRect();
      if (!pillBox) return ['no pill'];
      const out: string[] = [];
      for (const b of document.querySelectorAll('.live .set.now button, .live .answer button, .live .answer input')) {
        const r = b.getBoundingClientRect();
        if (r.height && r.bottom > pillBox.top) out.push(`${b.getAttribute('aria-label') ?? b.textContent} reaches ${Math.round(r.bottom)}, the pill starts at ${Math.round(pillBox.top)}`);
      }
      for (let y = pillBox.top; y <= pillBox.bottom; y += 6) {
        for (let x = 2; x < innerWidth; x += 8) {
          const hit = document.elementFromPoint(x, y)?.closest('main button, main input, main label');
          if (hit) out.push(`${hit.getAttribute('aria-label') ?? hit.textContent} shows beside the pill`);
        }
      }
      return [...new Set(out)];
    });

  for (const [w, h] of [[390, 844], [360, 640]] as const) {
    test(`5: the undo pill never sits on anything that can be tapped (${w} x ${h})`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await start(page);
      expect(await covered(page), 'after the warm-up').toEqual([]);
      await openItem(page, FS);
      await tick(page, FS);
      expect(await covered(page), 'front squat, set 1').toEqual([]);
      await tick(page, FS);
      expect(await covered(page), 'front squat, the question').toEqual([]);
      const c = card(page, FS);
      await c.getByRole('group', { name: 'How many reps were left?' }).getByRole('button', { name: '2', exact: true }).click();
      expect(await covered(page), 'front squat, answered').toEqual([]);
      // The review's own steps: a tap in the middle of Log it, with the pill still up.
      const b = (await c.getByRole('button', { name: 'Log it' }).boundingBox())!;
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      expect(await last(page, 'barbell')).toMatchObject({ last_set: { reps: 3, rir: 2 } });
      expect(await covered(page), 'front squat logged').toEqual([]);
      // A pair with a long name.
      await openItem(page, RDL);
      for (const name of [RDL, 'Seated hip abduction', RDL]) {
        await tick(page, name);
        expect(await covered(page), `after ${name}`).toEqual([]);
      }
      // Wherever the page is scrolled to.
      for (const y of [0, 150, 300, 450, 600, 5000]) {
        await page.evaluate((to) => window.scrollTo(0, to), y);
        const beside = (await covered(page)).filter((t) => t.includes('beside'));
        expect(beside, `scrolled to ${y}`).toEqual([]);
      }
    });
  }

  // --- 6 --------------------------------------------------------------------

  test('6: after only the warm-up, its row and its dot open the list', async ({ page }) => {
    await start(page);
    await page.locator('.done-row').click();
    await expect(sheet(page, 'So far')).toContainText('Warm-up');
    await dismiss(page);
    const d = (await page.locator('[data-dot="*warmup"]').boundingBox())!;
    await page.mouse.click(d.x + 4, d.y + 4);
    await expect(sheet(page, 'So far')).toContainText('Ticked for today');
  });
//MORE
});
