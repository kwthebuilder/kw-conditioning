/**
 * More (ui_spec_v1_13.md §53): his numbers, the programme, the backup, and the
 * version, as grouped list rows. Colour means time here too: past weeks done,
 * this week doing, the rest next up.
 */
import type { LiftId, Position } from '../config/types';
import { DOUBLES_PCT, mesocycleOn, roundLoad } from '../engine';
import type { App, Ctx } from './app';
import { DEFAULT_OWNER, DEFAULT_REPO } from './backup';
import { badge, dotStrip, glyph, listRow, mainButton, notice, quietButton, sheetShell } from './components';
import { h, stepper, type Child } from './dom';
import { BLOCK_LABEL, blockWeekText, contextFor, displayName, estimatedMax, kg, kg1, planLiftText, POSITION_LABEL, prettyDate, weekLine } from './model';

const sub = (t: string, cls = ''): HTMLElement => h('p', { class: `sub ${cls}`.trim() }, t);

function programme(app: App, ctx: Ctx): Child[] {
  const cfg = ctx.config;
  const { week, total } = contextFor(cfg, app.today);
  const current = mesocycleOn(cfg, app.today);
  const when = (n: number): 'done' | 'now' | 'next' => (n < week ? 'done' : n === week ? 'now' : 'next');
  const weeks = Array.from({ length: total }, (_, i) => i + 1).map((n) => ({ group: cfg.mesocycles.findIndex((m) => n >= m.weeks[0] && n <= m.weeks[1]), state: when(n), slot: String(n) }));
  const strip = dotStrip(weeks);
  strip.classList.add('weeks');
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', week < 1 ? `${total} weeks, not started` : week > total ? `All ${total} weeks done` : `Week ${week} of ${total}`);
  strip.removeAttribute('aria-hidden');
  return [
    h('div', { class: 'weeks-row' }, h('p', {}, week < 1 ? `Starts ${prettyDate(cfg.mesocycles[0]!.start)}` : week > total ? `The ${total} weeks are done` : `Week ${week} of ${total}`), strip),
    ...cfg.mesocycles.map((m) => {
      const [name, what] = BLOCK_LABEL[m.id].split(': ');
      const state = current?.id === m.id ? 'now' : m.end < app.today ? 'done' : 'next';
      const title = what ? `${name}: ${what}` : name!;
      return listRow({ title, sub: `${prettyDate(m.start)} to ${prettyDate(m.end)}${state === 'now' ? ` · now, ${blockWeekText(cfg, app.today).split(' · ')[1]}` : ''}`, lead: h('span', { class: `mark-box ${state} k-${state}`, 'aria-hidden': 'true' }, state === 'done' ? glyph('tick') : null), attrs: { class: `lrow block ${state}` } });
    }),
  ];
}

function backup(app: App, ctx: Ctx): Child[] {
  const on = app.backup.settings;
  const file = h('input', { type: 'file', accept: '.md,text/markdown,text/plain', class: 'file-native', 'aria-label': 'Import a file' });
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    if (f) ctx.importFile(f);
  });
  const row = (title: string, text: string, onclick: () => void, chev = false): HTMLElement => listRow({ title, sub: text, chev, onclick });
  return [
    h('div', { class: 'lrow' }, h('span', { class: 'txt' }, h('span', { class: 't' }, 'Automatic backup'), h('span', { class: 's' }, h('span', { class: 'backup-warn' }, glyph('warn')), h('span', { class: 'backup-status' }, app.backup.status)))),
    on ? row('Back up now', `To your private repo ${on.owner}/${on.repo}`, ctx.backupNow) : row('Set up automatic backup', 'To a private GitHub repo of yours', () => ctx.openSheet({ kind: 'setupbackup' }), true),
    on ? row('Restore from GitHub', 'Puts the last backup on this phone', ctx.restoreFromGitHub, true) : null,
    row('Export a copy', app.lastExport ?? 'One file that holds everything and puts it back exactly', ctx.exportNow),
    h('label', { class: 'lrow' }, h('span', { class: 'txt' }, h('span', { class: 't' }, 'Import a file'), h('span', { class: 's' }, 'One you exported earlier. If it is damaged, nothing changes')), file),
    row('Everything in the log', `${app.state.log.length} entries`, () => ctx.openSheet({ kind: 'everything' }), true),
    on ? row('Remove the token', 'Stops the automatic backup on this phone', ctx.forgetBackup, true) : null,
  ];
}

export function moreScreen(app: App, ctx: Ctx, appVersion: string): Child[] {
  const cfg = ctx.config;
  // ui §23 (v1.5): each lift's next session in its block's own terms.
  const max = (lift: LiftId): HTMLElement =>
    listRow({ title: displayName(lift, cfg), sub: `Estimated max. Next time: ${planLiftText(app.state, lift, cfg, app.today)}`, lead: badge(lift, 'done'), value: `${kg1(estimatedMax(app.state.lifts[lift].tm))} kg`, chev: true, onclick: () => ctx.openLift(lift) });
  const card = (label: string, ...rows: Child[]): HTMLElement => h('section', { 'data-card': label }, h('h2', { class: 'label' }, label), h('div', { class: 'card rows' }, ...rows));
  return [
    h('p', { class: 'eyebrow dateline' }, weekLine(cfg, app.today)),
    h('h1', { class: 'page-title' }, 'More'),
    app.banner ? notice('banner', h('p', { role: 'alert' }, app.banner)) : null,
    card('Your numbers', max('front_squat'), max('deadlift')),
    card('The programme', ...programme(app, ctx)),
    card('Backup', ...backup(app, ctx)),
    card('About', listRow({ title: 'Acro Base S&C', value: `v${appVersion}` })),
  ];
}

// ---------------------------------------------------------------------
// sheets
// ---------------------------------------------------------------------

/** From the finished screen when no automatic backup is set up: the copy CLAUDE.md rule 7 asks for. */
export function saveCopySheet(app: App, ctx: Ctx): HTMLElement {
  return sheetShell('Save a copy', ctx.closeSheet,
    sub('Phones can lose app data without warning. This file holds everything and puts it back exactly.'),
    app.lastExport ? h('p', { class: 'said' }, app.lastExport) : null,
    mainButton('Export a copy', ctx.exportNow, { wide: true }),
    quietButton('Set up automatic backup', () => ctx.openSheet({ kind: 'setupbackup' }), true));
}

export function setupSheet(app: App, ctx: Ctx): HTMLElement {
  const text = (label: string, value: string, type = 'text'): { input: HTMLInputElement; wrap: HTMLElement } => {
    const input = h('input', { type, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    input.value = value;
    return { input, wrap: h('label', { class: 'f' }, label, input) };
  };
  const owner = text('GitHub user', DEFAULT_OWNER);
  const repo = text('Private repo', DEFAULT_REPO);
  const token = text('Token', '', 'password');
  return sheetShell('Automatic backup to GitHub', ctx.closeSheet,
    sub('Paste a token that can write only to your private logs repo, and every change is backed up there. The token stays on this phone and is never in an export.'),
    owner.wrap, repo.wrap, token.wrap,
    sub(app.backup.status, 'backup-status'),
    mainButton('Save and back up now', () => {
      const t = token.input.value.trim();
      if (!t) return token.input.focus();
      ctx.saveBackup({ owner: owner.input.value.trim(), repo: repo.input.value.trim(), token: t });
    }, { wide: true }));
}

export function everythingSheet(app: App, ctx: Ctx): HTMLElement {
  const steps = [...ctx.history.steps].reverse().slice(0, 200);
  return sheetShell(`Everything in the log (${app.state.log.length})`, ctx.closeSheet, steps.length < ctx.history.steps.length ? sub('The last 200 entries. An export has them all.') : null, h('div', { class: 'rows' }, ...steps.map((s) => listRow({ title: prettyDate(s.item.log.date), sub: s.entry.summary }))));
}

/** ui §33: the estimated max, what comes from it, and setting it by hand. */
export function tmSheet(app: App, ctx: Ctx, lift: LiftId): HTMLElement {
  const cfg = ctx.config;
  // The athlete sees and sets the estimated max; the engine keeps the training max, 90% of it.
  const curEst = estimatedMax(app.state.lifts[lift].tm);
  let next = Math.round(curEst * 10) / 10;
  const mode = mesocycleOn(cfg, app.today)?.barbell_mode;
  const round = (x: number): number => roundLoad(x, cfg.equipment.barbell_round_kg);
  const loadsFor = (est: number): string => {
    const tm = est * 0.9;
    if (mode === 'heavy_doubles') return `doubles ${kg(round(tm * DOUBLES_PCT))} kg (87% of it)`;
    return `${(['1', '2', '3'] as const).map((p) => `${POSITION_LABEL[Number(p) as Position].split(' ')[0]!.toLowerCase()} ${kg(round(tm * cfg.wave.positions[p].pct))}`).join(' · ')} kg`;
  };
  const tmLine = (est: number): string => `Your weights come from 90% of it: ${kg1(est * 0.9)} kg, your training max.`;
  const loads = sub(`At this max: ${loadsFor(curEst)}`);
  const tmText = sub(tmLine(curEst));
  const msg = h('p', { class: 'said', role: 'status' });
  const note = h('input', { type: 'text', placeholder: 'Felt strong on the single', 'aria-label': 'Reason, optional' });
  const s = stepper({ label: 'Estimated max', unit: 'kg', value: next, step: 0.5, start: next, onChange: (x) => {
    if (x === null) return;
    next = x;
    loads.textContent = `At this max: ${loadsFor(x)}`;
    tmText.textContent = tmLine(x);
    msg.textContent = '';
  } });
  return sheetShell(`${displayName(lift, cfg)} estimated max`, ctx.closeSheet,
    h('p', { class: 'lift-now' }, h('span', { class: 'big' }, curEst.toFixed(1)), h('span', { class: 'unit' }, 'kg')),
    sub('The most you could lift once, worked out from what you log. An estimate, not a test.'),
    tmText, loads,
    sub(`Next session: ${planLiftText(app.state, lift, cfg, app.today)}.`),
    h('p', { class: 'q' }, 'Change it by hand'), s.el,
    h('label', { class: 'f' }, 'Reason, optional', note),
    msg,
    mainButton('Save', () => {
      if (Math.abs(next - curEst) < 0.05) {
        msg.textContent = "That's the current max. Nothing to save.";
        return;
      }
      ctx.saveTm(lift, next * 0.9, note.value.trim());
    }, { wide: true }));
}
