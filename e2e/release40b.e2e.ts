/**
 * Release 4.0, History and More (design_scheme_v1_0.md §8, ui_spec_v1_13.md
 * §50 to §53). Synthetic data only: the fourteen invented weeks of
 * e2e/fixtures/three-blocks.json.
 */
import { expect, test, type Page } from '@playwright/test';
import { addJumpTest, askToRemove, correct, dismiss, editSession, entries, line, logJumpTest, open, openAdd, openLine, reopenAt, sheet, stored, tab, THREE_BLOCKS } from './helpers';

const MON = '2026-12-28T18:00:00+08:00';
test.beforeEach(async ({ page }) => open(page, MON, THREE_BLOCKS));

const day = (page: Page, date: string) => page.getByRole('button', { name: new RegExp(date) });

// --- History --------------------------------------------------------------

test('a session row: done dots, neutral dashes, a length only where there is one, and no other time colour', async ({ page }) => {
  await tab(page, 'History');
  await page.getByRole('button', { name: 'Show earlier weeks' }).click();
  for (const r of await page.locator('.session-row').all()) {
    const said = await r.locator('.counts').innerText();
    const n = (w: string): number => Number(new RegExp(`(\\d+) ${w}`).exec(said)?.[1] ?? 0);
    await expect(r.locator('.pip.done')).toHaveCount(n('done'));
    await expect(r.locator('.pip.none')).toHaveCount(n('skipped') + n('not logged'));
  }
  await expect(page.locator('.screen-history .k-now, .screen-history .k-next')).toHaveCount(0);
  // Clocks that ran for hours are not lengths; his own figure is.
  await expect(day(page, 'Thu 22 Oct').locator('.v')).toHaveText('80 min');
  for (const t of await page.locator('.session-row .v').allInnerTexts()) expect(parseInt(t, 10)).toBeLessThanOrEqual(150);
});

test('a session left open says so, in the list and in its record', async ({ page }) => {
  await logJumpTest(page);
  await tab(page, 'History');
  await expect(day(page, 'Mon 28 Dec')).toContainText('Still open · 9 not logged');
  await reopenAt(page, '2026-12-31T09:00:00+08:00');
  await tab(page, 'History');
  await expect(day(page, 'Mon 28 Dec')).toContainText('Left open · 9 not logged');
  await expect(day(page, 'Mon 28 Dec').locator('.v')).toHaveCount(0);
  await day(page, 'Mon 28 Dec').click();
  await expect(page.locator('.summary')).toContainText('Left open. It was never closed, so there is no length for it.');
});

test('a record is read only until "..."; a row, or its dot, opens what was logged', async ({ page }) => {
  await tab(page, 'History');
  await day(page, 'Tue 15 Dec').click();
  await expect(page.locator('input, .set, .stepper')).toHaveCount(0);
  const s = await openLine(page, 'front_squat');
  await expect(s).toContainText('92.5 kg × 3 on the last set, 3 left');
  await expect(s).toContainText('Plan: 92.5 kg · 3 × 3');
  await s.getByRole('button', { name: 'Show the maths' }).click();
  await expect(s.locator('.steps li')).not.toHaveCount(0);
  await dismiss(page);
  const d = (await page.locator('[data-dot="pull_up"]').boundingBox())!;
  await page.mouse.click(d.x + 4, d.y + 1);
  await expect(sheet(page, 'Weighted pull-up')).toContainText('Skipped: too tired');
});

test('one exercise corrected from its own sheet; undo brings the entry back', async ({ page }) => {
  await tab(page, 'History');
  await day(page, 'Tue 15 Dec').click();
  await (await openLine(page, 'front_squat')).getByRole('button', { name: 'Change', exact: true }).click();
  await sheet(page).getByRole('button', { name: '1', exact: true }).click();
  await sheet(page).getByRole('button', { name: 'An earlier set fell short' }).click();
  await sheet(page).getByRole('button', { name: 'Check the change' }).click();
  await sheet(page, 'Check the change').getByLabel('Note, optional').fill('Counted again');
  await sheet(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(line(page, 'front_squat')).toContainText('1 left. An earlier set fell short · changed Mon 28 Dec');
  expect((await entries(page, 'correction')).at(-1)!.log.note).toBe('Counted again');
  await page.locator('.undo-pill').click();
  await expect(line(page, 'front_squat')).toContainText('3 left');
});

test('a correction asks about 0 reps, as logging does', async ({ page }) => {
  await tab(page, 'History');
  await day(page, 'Tue 15 Dec').click();
  await (await openLine(page, 'db_rdl')).getByRole('button', { name: 'Change', exact: true }).click();
  await sheet(page).getByLabel('Reps, last set', { exact: true }).fill('0');
  await sheet(page).getByRole('button', { name: 'Check the change' }).click();
  await expect(sheet(page, '0 reps?')).toContainText('0 reps counts as a failed set');
  await sheet(page).getByRole('button', { name: 'Log 0 reps' }).click();
  await expect(sheet(page, 'Check the change')).toContainText('24 kg × 0');
});

test('Edit holds several changes, each can be taken back, and leaving asks first', async ({ page }) => {
  await tab(page, 'History');
  await day(page, 'Fri 18 Dec').click();
  const before = (await stored(page)).log.length;
  const e = await editSession(page);
  await expect(e.getByRole('button', { name: 'No changes yet' })).toBeDisabled();
  await e.getByRole('button', { name: 'Skip the one left' }).click();
  await (await correct(page, 'bss')).getByRole('button', { name: 'Do something else' }).click();
  await sheet(page).getByRole('button', { name: 'Hack squat, 3 s lowering' }).click();
  await sheet(page).getByRole('button', { name: 'Log it' }).click();
  await (await correct(page, 'seated_abduction')).getByRole('button', { name: 'Remove what was logged' }).click();
  await expect(line(e, 'cs_row')).toContainText('Will read: Skipped');
  await expect(line(e, 'bss')).toContainText('Will read: Did Hack squat, 3 s lowering instead');
  await expect(line(e, 'seated_abduction')).toContainText('Will be removed');
  await expect(e.getByRole('button', { name: 'Check changes (3)' })).toBeEnabled();
  await (await correct(page, 'seated_abduction')).getByRole('button', { name: 'Undo this change' }).click();
  await expect(e.getByRole('button', { name: 'Check changes (2)' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await sheet(page, 'Discard the changes?').getByRole('button', { name: 'Keep editing' }).click();
  await expect(line(e, 'bss')).toContainText('Will read');
  await page.keyboard.press('Escape');
  await sheet(page, 'Discard the changes?').getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await stored(page)).log.length).toBe(before);
});

test('Add: going back a step with something entered asks first', async ({ page }) => {
  await tab(page, 'History');
  await openAdd(page);
  await page.getByRole('button', { name: 'Next: enter what you did' }).click();
  await addJumpTest(page, '44');
  await sheet(page).getByRole('button', { name: 'Back', exact: true }).click();
  await sheet(page, 'Discard the changes?').getByRole('button', { name: 'Discard' }).click();
  await expect(sheet(page, 'Add a missed session')).toBeVisible();
});

test('removing a session can be undone, back on its record', async ({ page }) => {
  await tab(page, 'History');
  await day(page, 'Thu 24 Dec').click();
  await (await askToRemove(page)).getByRole('button', { name: 'Remove it' }).click();
  await expect(day(page, 'Thu 24 Dec')).toHaveCount(0);
  await page.locator('.undo-pill').click();
  await expect(page.locator('.eyebrow')).toContainText('Thu 24 Dec 2026');
});

// --- Lifts ----------------------------------------------------------------

test('Lifts: badge, value, small line; a weight held on purpose says so; a lift opens its sessions and comes back', async ({ page }) => {
  await tab(page, 'History');
  await page.getByRole('button', { name: 'Lifts', exact: true }).click();
  for (const r of await page.locator('.lift-row').all()) {
    await expect(r.locator('.badge.k-done')).toHaveCount(1);
    await expect(r.locator('.spark')).toHaveCount(1);
  }
  await expect(page.locator('[data-lift="jump_shrug"]')).toContainText('Held on purpose');
  await expect(page.getByText('Held on purpose')).toHaveCount(1);
  await page.locator('[data-lift="jump_shrug"]').click();
  await expect(page.locator('.lift-words')).toHaveText('Held on purpose');
  await expect(page.locator('.chart')).toContainText(/Week 9\s*Fri 13 Nov/);
  await page.locator('.every-time .lrow').first().click();
  await expect(page.locator('.eyebrow')).toContainText('Thu 24 Dec 2026');
  await page.getByRole('button', { name: '‹ Jump shrug' }).click();
  await expect(page.locator('.rec-title')).toHaveText('Jump shrug');
  await page.getByRole('button', { name: '‹ History' }).click();
  await expect(page.getByRole('button', { name: 'Lifts', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

// --- More -----------------------------------------------------------------

test('More: four cards; the weeks as done, doing and next up; the blocks with their dates', async ({ page }) => {
  await tab(page, 'More');
  expect(await page.locator('[data-card] .label').allInnerTexts()).toEqual(['Your numbers', 'The programme', 'Backup', 'About']);
  const p = page.locator('[data-card="The programme"]');
  await expect(p.locator('.weeks .pip.done')).toHaveCount(15);
  await expect(p.locator('.weeks .pip.now')).toHaveCount(1);
  await expect(p.locator('.weeks .pip.next')).toHaveCount(9);
  await expect(p.getByRole('img', { name: 'Week 16 of 25' })).toBeVisible();
  await expect(p.locator('.block.done')).toHaveCount(2);
  await expect(p.locator('.block.now')).toContainText('Mon 21 Dec to Sun 24 Jan · now, week 2 of 5');
  await expect(p.locator('.block')).toHaveCount(6);
  await expect(page.locator('[data-card="About"]')).toContainText('v4.0.0');
  await page.locator('[data-card="Your numbers"]').getByRole('button', { name: /^Deadlift/ }).click();
  await expect(page.locator('.rec-title')).toHaveText('Deadlift');
  await page.getByRole('button', { name: '‹ More' }).click();
  await page.getByRole('button', { name: /^Everything in the log/ }).click();
  await expect(sheet(page)).toContainText('The last 200 entries. An export has them all.');
});

test('importing a damaged file is refused and nothing changes; a good one asks first', async ({ page }) => {
  await tab(page, 'More');
  const before = await page.evaluate(() => localStorage.getItem('acro-base-sc/state'));
  const file = page.locator('input[type="file"]');
  await file.setInputFiles({ name: 'broken.md', mimeType: 'text/markdown', buffer: (globalThis as unknown as { Buffer: { from: (t: string) => never } }).Buffer.from('# not a log') });
  await expect(sheet(page, 'Nothing was changed')).toContainText('Import refused, nothing changed: no fenced json block found');
  await dismiss(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Export a copy/ }).click()]);
  await expect(page.getByRole('button', { name: /^Export a copy/ })).toContainText('downloaded.');
  await file.setInputFiles(await download.path());
  await sheet(page, 'Replace what is on this phone?').getByRole('button', { name: 'Cancel' }).click();
  expect(await page.evaluate(() => localStorage.getItem('acro-base-sc/state'))).toBe(before);
});

test('backup: set up against a private repo, working, then failing, then the token removed', async ({ page }) => {
  let up = true;
  await page.route('https://api.github.com/**', async (r) => {
    if (!up) return r.abort();
    const url = r.request().url();
    if (r.request().method() === 'PUT') return r.fulfill({ json: {} });
    return url.includes('/contents/') ? r.fulfill({ status: 404, json: {} }) : r.fulfill({ json: { private: true } });
  });
  await tab(page, 'More');
  const card = page.locator('[data-card="Backup"]');
  await expect(card).toContainText('Automatic backup is off.');
  await expect(card.getByRole('button', { name: /^Back up now|^Restore from GitHub|^Remove the token/ })).toHaveCount(0);
  await card.getByRole('button', { name: /^Set up automatic backup/ }).click();
  await sheet(page).getByLabel('GitHub user').fill('someone');
  await sheet(page).getByLabel('Private repo').fill('private-logs');
  await sheet(page).getByLabel('Token').fill('not-a-real-token');
  await sheet(page).getByRole('button', { name: 'Save and back up now' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(card).toContainText('Backed up to GitHub.');
  await expect(card.locator('.backup-warn')).toBeHidden();
  up = false;
  await card.getByRole('button', { name: /^Back up now/ }).click();
  await expect(card).toContainText('Backup waiting: No connection to GitHub.');
  await expect(card.locator('.backup-warn')).toBeVisible();
  await card.getByRole('button', { name: /^Remove the token/ }).click();
  await sheet(page, 'Remove the token?').getByRole('button', { name: 'Remove it' }).click();
  await expect(card).toContainText('Automatic backup is off.');
  expect(await page.evaluate(() => localStorage.getItem('acro-base-sc/sync'))).toBeNull();
});

// --- sizes and colours ------------------------------------------------------

async function walk(page: Page, look: (where: string) => Promise<void>): Promise<void> {
  await tab(page, 'History');
  await look('sessions');
  await page.getByRole('button', { name: 'Lifts', exact: true }).click();
  await look('lifts');
  await page.locator('[data-lift="front_squat"]').click();
  await look('lift');
  await page.getByRole('button', { name: /^What this max means/ }).click();
  await look('max');
  await dismiss(page);
  await page.getByRole('button', { name: '‹ History' }).click();
  await page.getByRole('button', { name: 'Sessions', exact: true }).click();
  await day(page, 'Tue 22 Dec').click();
  await look('record');
  for (const slot of ['front_squat', 'phase_test', 'depth_jump', 'bss']) {
    if (!(await line(page, slot).count())) continue;
    await (await openLine(page, slot)).getByRole('button', { name: 'Change', exact: true }).click();
    await look(`correct ${slot}`);
    await dismiss(page);
  }
  await (await openLine(page, 'front_squat')).getByRole('button', { name: 'Change the test single' }).click();
  await look('single');
  await dismiss(page);
  await askToRemove(page);
  await look('remove');
  await dismiss(page);
  const e = await editSession(page);
  await (await correct(page, 'front_squat')).getByRole('button', { name: 'Skip it' }).click();
  await look('skip');
  await sheet(page).getByRole('button', { name: 'No reason' }).click();
  await look('edit');
  await e.getByRole('button', { name: 'Check changes (1)' }).click();
  await look('check');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await look('discard');
  await sheet(page).getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('button', { name: '‹ History' }).click();
  await openAdd(page);
  await look('add');
  await sheet(page).getByRole('button', { name: 'Next: enter what you did' }).click();
  await look('add, entries');
  await dismiss(page);
  await tab(page, 'More');
  await look('more');
  await page.getByRole('button', { name: /^Set up automatic/ }).click();
  await look('setup');
  await dismiss(page);
  await page.getByRole('button', { name: /^Everything in/ }).click();
  await look('everything');
}

for (const [w, h] of [[390, 844], [360, 640]] as const) {
  test(`44 px targets, no text under 13 px, nothing cut off, in History and More (${w} x ${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const bad: string[] = [];
    await walk(page, async (where) => {
      bad.push(...(await page.evaluate((at) => {
        const out: string[] = [];
        const shown = (e: Element): boolean => e.getClientRects().length > 0;
        for (const b of document.querySelectorAll('button, summary, input')) {
          const r = b.getBoundingClientRect();
          if (shown(b) && (r.height < 43.5 || r.width < 43.5)) out.push(`${at}: ${b.className} "${b.textContent}" ${r.width.toFixed(0)} x ${r.height.toFixed(0)}`);
        }
        const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          const e = n.parentElement!;
          if (n.textContent!.trim() && shown(e) && parseFloat(getComputedStyle(e).fontSize) < (e.closest('.tabs') ? 11 : 13)) out.push(`${at}: small "${n.textContent}"`);
        }
        const root = document.querySelector('.sheet') ?? document.documentElement;
        if (root.scrollWidth > root.clientWidth) out.push(`${at}: wider than the screen`);
        return out;
      }, where)));
    });
    expect(bad).toEqual([]);
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`only the scheme's colours in History and More; next up and doing only for weeks and blocks (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    const odd: string[] = [];
    await walk(page, async (where) => {
      odd.push(...(await page.evaluate((at) => {
        const css = getComputedStyle(document.documentElement);
        const probe = document.createElement('i');
        document.body.append(probe);
        const seen = (v: string): string => { probe.style.color = v; return getComputedStyle(probe).color; };
        const allowed = new Set(['rgba(0, 0, 0, 0)', ...['bg', 'card', 'text', 'text-2', 'line', 'fill', 'fill-2', 'faint', 'dim', 'white', 'chosen', 'done', 'done-tint', 'done-glyph', 'doing', 'doing-tint', 'doing-glyph', 'next', 'next-tint', 'next-glyph'].map((v) => seen(css.getPropertyValue(`--${v}`))), seen(`color-mix(in srgb, ${css.getPropertyValue('--card')} 95%, transparent)`)]);
        probe.remove();
        const out: string[] = [];
        for (const e of document.querySelectorAll('body, body *')) {
          if (!e.getClientRects().length) continue;
          const c = getComputedStyle(e);
          for (const p of ['color', 'backgroundColor'] as const) if (!allowed.has(c[p])) out.push(`${at}: ${e.tagName}.${e.getAttribute('class')} ${p} ${c[p]}`);
          if ((e.classList.contains('k-now') || e.classList.contains('k-next')) && !e.closest('[data-card="The programme"]')) out.push(`${at}: ${e.getAttribute('class')} is not past`);
        }
        return out;
      }, where)));
    });
    expect([...new Set(odd)]).toEqual([]);
  });
}
