/**
 * The open exercise (design_scheme_v1_0.md §7): header, last time, one row per
 * set, the rest row, the last set's question, and the words for this moment.
 */
import { h, calculator, stepper, type Child } from './dom';
import { answering, exerciseOf, hasLoad, loadAt, repsAt, shortSets, singleKey, tickUnsaved, totalSets, WARMUP } from './draft';
import { alternate, badge, capsules, glyph, mainButton, moreButton, quietButton } from './components';
import type { LiveItem } from './live';
import { clockText, kg, lastLogged, loadText, numberWord, POSITION_LABEL, POSITION_PCT, shortDid, tissueTags } from './model';
import { guidance, PER_HAND, warmupText, type Spec } from './spec';
import { undoSlot } from './undo';
import type { App, Ctx } from './app';

/** The interface's own line on a last set. It says nothing about effort: the config's rule does. */
export const LAST_SET_LINE = 'Last one. Tell me how many reps were left.';
const REPS_LEFT = [0, 1, 2, 3, 4].map((v) => ({ value: v, text: v === 4 ? '4+' : String(v) }));

const side = (s: Spec): string => (s.per_side ? ' each side' : '');

/** A set in words, as its weight and the rest: ["26 kg", "× 6"]. */
export function doseParts(s: Spec, load: number | null, reps: number | null): [string, string] {
  const amount = reps !== null ? `${reps}` : s.rep_range ? `${s.rep_range[0]}–${s.rep_range[1]}` : s.secs !== undefined ? `${s.secs} s` : '';
  if (hasLoad(s) || load !== null) {
    const w = load === null ? 'Pick a weight' : loadText(s.slot, load);
    return [w, amount ? `× ${amount}${side(s)}` : ''];
  }
  if (s.type === 'cmj') return ['3 jumps', ''];
  if (s.type === 'phase_test') return ['Your best of each', ''];
  if (s.contacts !== undefined) return [`${s.contacts} jumps`, ''];
  if (s.landings) return [`${s.landings[0]}–${s.landings[1]} landings`, ''];
  if (reps !== null) return [`${amount} reps`, side(s).trim()];
  if (amount) return [amount, side(s).trim()];
  return ['As usual', side(s).trim()];
}

/** "2 sets of 6 each side". */
export function setsLine(s: Spec): string {
  if (s.type === 'cmj') return 'Average of 3 jumps';
  if (s.type === 'phase_test') return 'For the record';
  const n = s.sets;
  const amount = s.reps !== undefined ? `${s.reps}` : s.rep_range ? `${s.rep_range[0]} to ${s.rep_range[1]}` : s.secs !== undefined ? `${s.secs} s` : '';
  const range = s.sets_max !== undefined && n !== undefined ? `${n} to ${s.sets_max}` : `${n}`;
  const parts: string[] = [];
  if (n !== undefined) parts.push(`${range} ${n === 1 && s.sets_max === undefined ? 'set' : 'sets'}${amount ? ` of ${amount}` : ''}${side(s)}`);
  else if (amount) parts.push(`${amount}${s.reps !== undefined ? ' reps' : ''}${side(s)}`);
  if (s.contacts !== undefined) parts.push(`${s.contacts} jumps`);
  if (s.box !== undefined) parts.push(`${s.box} cm box`);
  if (s.landings) parts.push(`${s.landings[0]}–${s.landings[1]} landings`);
  if (s.variant) parts.push(s.variant);
  if (s.inside_rest) parts.push('inside the rests');
  return parts.join(' · ') || 'As usual';
}

/** The one supporting line: the dose, then what is worth knowing about today's. */
export function supportLine(ctx: Ctx, item: LiveItem, full: boolean): string {
  const s = item.spec;
  if (!s) return item.min !== undefined ? `About ${item.min} min` : '';
  if (s.refer) return 'Ask your coach';
  const parts = [setsLine(s)];
  if (PER_HAND.has(s.slot) && s.load !== null) parts.push('per hand');
  if (s.type === 'barbell') {
    if (s.position !== undefined) parts.push(full ? `${POSITION_LABEL[s.position]}, ${POSITION_PCT[s.position].replace('of max', 'of your max')}` : POSITION_LABEL[s.position]);
    else if (s.pct !== undefined) parts.push(`${Math.round(s.pct * 90)}% of your max`);
  }
  if (s.type === 'slot' && s.pending) parts.push(`go ${s.pending} ${s.incText}`);
  if (hasLoad(s) && s.type !== 'barbell') {
    const prev = lastLogged(ctx.history, s.slot, s.date)?.item.log;
    const was = prev && 'load' in prev ? prev.load : undefined;
    if (s.load === null) parts.push(s.hint !== undefined ? `pick a weight, try ${kg(s.hint)} kg` : 'first time, pick a weight');
    // The open card has its last-time chip for that.
    else if (!full && was !== undefined && was !== s.load) parts.push(`${s.load > was ? 'up' : 'down'} from ${loadText(s.slot, was).toLowerCase()}`);
  }
  if (item.slot === 'cmj') parts.push((ctx.config.text?.cmj_when ?? 'Before the warm-up').toLowerCase());
  if (ctx.newSlots.has(item.slot)) parts.push('new today');
  if (full && s.trimmedFrom !== undefined) parts.push(`test-single day, ${s.trimmedFrom} sets cut to ${s.sets ?? 2}`);
  if (full && s.forced) parts.push('two sessions down in a row, so this is a light day: two sets');
  return parts.join(' · ');
}

// ---------------------------------------------------------------------
// rows
// ---------------------------------------------------------------------

function dose(s: Spec, load: number | null, reps: number | null, onclick?: () => void, label?: string): HTMLElement {
  const [w, rest] = doseParts(s, load, reps);
  const inner: Child[] = [h('b', {}, w), rest ? h('span', {}, ` ${rest}`) : null];
  return onclick ? h('button', { type: 'button', class: 'w', 'aria-label': `${label ?? ''}${w} ${rest}`.trim() + '. Change', onclick }, ...inner) : h('span', { class: 'w' }, ...inner);
}

/** The rest clock. main.ts keeps the time going; it is absent when nothing was ticked in the last 20 minutes. */
export function restRow(app: App, now: number): HTMLElement | null {
  const at = app.draft?.lastTickAt;
  if (!at || now - Date.parse(at) > 20 * 60_000) return null;
  return h('div', { class: 'restrow' }, undoSlot(true), h('div', { class: 'restpill', role: 'timer' }, glyph('clock'), h('span', { class: 'rest-word' }, 'Resting '), h('b', { class: 'rest-time' }, clockText(now - Date.parse(at)))));
}

/** Beside a tick the phone has not kept. */
const unsavedMark = (app: App, slot: string, i: number): HTMLElement | null => (app.unsaved && tickUnsaved(app.unsaved.kept, app.draft, slot, i) ? h('span', { class: 'note unsaved-mark' }, glyph('warn'), 'Not saved yet') : null);

function setRows(app: App, ctx: Ctx, item: LiveItem, doing: boolean): Child[] {
  const s = item.spec!;
  const ex = exerciseOf(app.draft, item.slot);
  const n = totalSets(s, ex);
  const editable = hasLoad(s);
  const out: Child[] = [];
  const ask = answering(s, ex);
  for (let i = 0; i < n; i++) {
    const t = ex.sets[i];
    const change = editable ? () => ctx.openSheet({ kind: 'change', slot: item.slot, index: i }) : undefined;
    if (t && !(ask && i === n - 1)) {
      out.push(h('div', { class: 'set done k-done' }, h('span', { class: 'dot' }, glyph('tick')), dose(s, t.load, t.reps, change, `Set ${i + 1}, done: `), unsavedMark(app, item.slot, i) ?? h('span', { class: 'note' }, n > 1 ? `Set ${i + 1}` : 'Done')));
      continue;
    }
    if (t) {
      if (doing) out.push(restRow(app, ctx.now()));
      out.push(answerStep(app, ctx, item, i));
      continue;
    }
    const load = loadAt(s, ex, i);
    const reps = repsAt(s, ex, i);
    if (doing && i === ex.sets.length) {
      out.push(restRow(app, ctx.now()));
      out.push(h('div', { class: 'set now' }, h('span', { class: 'dot' }, String(i + 1)), dose(s, load, reps, change, `Set ${i + 1}: `), mainButton('Done', () => ctx.tickTo(item.slot, i), { tick: true, label: `Done: ${item.name}, set ${i + 1}` })));
    } else {
      out.push(h('div', { class: 'set todo' }, h('button', { type: 'button', class: 'dot-btn', 'aria-label': `Tick set ${i + 1}${i > ex.sets.length ? ' and the ones before it' : ''}: ${item.name}`, onclick: () => ctx.tickTo(item.slot, i) }, h('span', { class: 'dot' }, String(i + 1))), dose(s, load, reps, change, `Set ${i + 1}: `)));
    }
  }
  return out;
}

function answerStep(app: App, ctx: Ctx, item: LiveItem, i: number): HTMLElement {
  const s = item.spec!;
  const slot = item.slot;
  const ex = exerciseOf(app.draft, slot);
  const a = ex.answer;
  const t = ex.sets[i]!;
  const err = app.errors.get(`answer|${slot}`);
  const set = (patch: typeof a, redraw = false): void => ctx.setAnswer(slot, patch, redraw);
  const change = hasLoad(s) ? () => ctx.openSheet({ kind: 'change', slot, index: i }) : undefined;
  const [w] = doseParts(s, t.load, null);
  const head = h('div', { class: 'ans-head' }, h('span', { class: 'dot' }, String(i + 1)), change ? h('button', { type: 'button', class: 'w', 'aria-label': `Weight: ${w}. Change`, onclick: change }, h('b', {}, w)) : h('span', { class: 'w' }, h('b', {}, item.name)), unsavedMark(app, slot, i));
  const body: Child[] = [head];
  const q = (text: string): HTMLElement => h('p', { class: 'q' }, text);
  const errLine = err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null;

  if (s.type === 'barbell' || s.type === 'rdl' || s.type === 'slot') {
    const main = s.type === 'barbell';
    const pv = main ? h('p', { class: 'preview', 'aria-live': 'polite' }) : null;
    const refresh = (): void => {
      if (pv) pv.textContent = ctx.previewAnswer(slot) ?? (s.amrap && s.par !== undefined ? `About ${s.par} reps with 2 left keeps your max where it is.` : 'Choose the reps left and I will show what it does to your max.');
    };
    body.push(stepper({ label: 'Reps, last set', value: a.reps ?? null, step: 1, start: s.reps ?? s.rep_range?.[0] ?? 1, integer: true, onChange: (x) => { set({ reps: x }); refresh(); }, invalid: err !== undefined && a.reps == null }).el);
    if (s.tempo) body.push(h('button', { type: 'button', class: `toggle${a.tempo ? ' on' : ''}`, 'aria-pressed': String(a.tempo ?? false), onclick: () => set({ tempo: !a.tempo }, true) }, h('span', { class: 'tick-box' }, a.tempo ? glyph('tick') : null), 'The 3-second lowering sped up'));
    if (main && ex.early) body.push(q('Did you do every earlier set as planned?'), capsules('Every earlier set as planned', [{ value: false, text: 'All done' }, { value: true, text: 'One fell short' }], (v) => set({ missed: v }, true), a.missed, true));
    else if (main) {
      const short = shortSets(s, ex);
      if (short.length) {
        const said = short.map(([k, r]) => `Set ${k} was ${r}, not ${s.reps}.`).join(' ');
        body.push(h('div', { class: 'short' }, h('p', {}, a.missed === false ? `${said} I'll count it as done.` : `${said} That counts as falling short.`), quietButton(a.missed === false ? 'Count it as short' : 'Count it as done', () => set({ missed: a.missed === false }, true))));
      }
    }
    body.push(q('How many reps were left?'), capsules('How many reps were left?', REPS_LEFT, (v) => { set({ rir: v }, main); if (!main) ctx.logIt(slot, { rir: v }); }, a.rir));
    if (s.sets_max !== undefined && !ex.early && ex.sets.length < s.sets_max) body.push(quietButton('One more set', () => ctx.oneMore(slot)));
    if (pv) {
      refresh();
      body.push(pv, errLine, mainButton('Log it', () => ctx.logIt(slot), { wide: true }));
    } else body.push(errLine);
  } else if (s.type === 'explosive') {
    body.push(q('Did a set slow down and get cut short?'), capsules('Did a set slow down and get cut short?', [{ value: false, text: 'No' }, { value: true, text: 'Yes' }], (v) => ctx.logIt(slot, { missed: v }), undefined, true), errLine);
  } else if (s.type === 'cmj') {
    const st = stepper({ label: 'Jump height, average of 3', unit: 'cm', value: a.value ?? null, step: 0.5, start: 40, onChange: (x) => set({ value: x }), invalid: err !== undefined });
    body.push(st.el, calculator('height', (x) => { set({ value: x }); st.input.value = String(x); }), errLine, mainButton('Save', () => ctx.logIt(slot), { wide: true }));
  } else {
    const r = stepper({ label: 'Best reactive strength index', value: a.rsi ?? null, step: 0.01, start: 1.5, onChange: (x) => set({ rsi: x }), invalid: err !== undefined });
    const j = stepper({ label: 'Best trap-bar jump height', unit: 'cm', value: a.trapCm ?? null, step: 0.5, start: 35, onChange: (x) => set({ trapCm: x }), invalid: err !== undefined });
    body.push(r.el, calculator('rsi', (x) => { set({ rsi: x }); r.input.value = String(x); }), j.el, calculator('height', (x) => { set({ trapCm: x }); j.input.value = String(x); }), errLine, mainButton('Save', () => ctx.logIt(slot), { wide: true }));
  }
  return h('div', { class: 'answer', 'data-answer': slot }, ...body);
}

/** The test single: its own row before the work sets, and its own log entry, because the day's weights come from it. */
function singleRow(app: App, ctx: Ctx, item: LiveItem, doing: boolean): Child[] {
  const s = item.spec!;
  if (item.single) {
    const l = item.single.item.log as { load: number; rir: number };
    return [h('div', { class: 'set done k-done' }, h('span', { class: 'dot' }, glyph('tick')), h('button', { type: 'button', class: 'w', 'aria-label': `Test single ${kg(l.load)} kg, ${l.rir} left. Change`, onclick: () => ctx.openSheet({ kind: 'single', slot: item.slot }) }, `${kg(l.load)} kg × 1 · ${l.rir} left`), h('span', { class: 'note' }, 'Test single'))];
  }
  if (!item.singlePending) return [];
  const k = singleKey(item.slot);
  const ex = exerciseOf(app.draft, k);
  if (!ex.sets.length) {
    if (!doing) return [h('div', { class: 'set todo' }, h('span', { class: 'dot' }, 'T'), h('span', { class: 'w' }, 'Test single'))];
    return [restRow(app, ctx.now()), h('div', { class: 'set now' }, h('span', { class: 'dot' }, 'T'), h('span', { class: 'w' }, h('b', {}, 'Test single')), mainButton('Done', () => ctx.tickSingle(item.slot), { tick: true, label: `Done: ${item.name} test single` }))];
  }
  const a = ex.answer;
  const err = app.errors.get(`answer|${k}`);
  return [
    doing ? restRow(app, ctx.now()) : null,
    h('div', { class: 'answer', 'data-answer': k },
      h('div', { class: 'ans-head' }, h('span', { class: 'dot' }, 'T'), h('span', { class: 'w' }, h('b', {}, 'Test single')), unsavedMark(app, k, 0)),
      stepper({ label: 'Single', unit: 'kg', value: a.value ?? null, step: 2.5, start: s.load ?? 0, onChange: (x) => ctx.setAnswer(k, { value: x }, false), invalid: err !== undefined && a.value == null }).el,
      h('p', { class: 'q' }, 'How many reps were left?'),
      capsules('Reps left after the single', REPS_LEFT.slice(0, 4), (v) => ctx.setAnswer(k, { rir: v }, true), a.rir),
      err ? h('p', { class: 'err', role: 'alert' }, glyph('warn'), err) : null,
      mainButton('Log it', () => ctx.logSingle(item.slot), { wide: true })),
  ];
}

// ---------------------------------------------------------------------
// words
// ---------------------------------------------------------------------

/** Warm-up sets as the app works them out: "40 × 5, 60 × 3". */
export const rampText = (s: Spec): string => (s.ramp ?? []).map((r) => `${kg(r.load)} × ${r.reps}`).join(', ');

/** The words for this moment. Every effort and stop rule is shown in full; nothing from the config is reworded or cut. */
function cue(app: App, ctx: Ctx, item: LiveItem): HTMLElement | null {
  const s = item.spec!;
  const ex = exerciseOf(app.draft, item.slot);
  const lines: string[] = [];
  if (item.singlePending) {
    lines.push(`Test single first, because ${s.single?.reason === 'boundary' ? 'a new block starts' : "your last session didn't match your max"}.`);
    const ramp = rampText(s);
    if (ramp) lines.push(`Warm up: ${ramp}.`);
    lines.push(ctx.config.text?.single ?? 'Work up to one clean rep with 1 to 2 left, then log the weight and how many you had left.');
  } else {
    const g = guidance(s, ctx.config);
    const fresh = ex.sets.length === 0;
    const n = totalSets(s, ex);
    if ((s.type === 'barbell' || s.type === 'slot' || s.type === 'rdl') && !fresh && ex.sets.length === n - 1) lines.push(LAST_SET_LINE);
    if (fresh && s.ramp?.length && !item.single) lines.push(`Warm up: ${rampText(s)}.`);
    if (fresh && s.note) lines.push(s.note);
    if (g.rule) lines.push(g.rule);
    if (fresh && g.how && !lastLogged(ctx.history, item.slot, s.date)) lines.push(g.how);
  }
  return lines.length ? h('div', { class: 'cue' }, glyph('speech'), h('div', {}, ...lines.map((l) => h('p', {}, l)))) : null;
}

function lastChip(ctx: Ctx, item: LiveItem): HTMLElement | null {
  const s = item.spec!;
  const position = s.type === 'barbell' ? s.position : undefined;
  const log = lastLogged(ctx.history, item.slot, s.date, position)?.item.log;
  if (!log || (log.kind === 'fixed' && log.value === undefined)) return null;
  const label = position !== undefined ? `Last ${POSITION_LABEL[position].toLowerCase()}` : 'Last time';
  // Weight and reps carry the weight; anything after them steps back.
  const [head, ...rest] = shortDid(log, ctx.config).split(', ');
  const inner: Child[] = [glyph('last'), h('span', {}, `${label} `, h('b', {}, head!), rest.length ? ` · ${rest.join(' · ')}` : '')];
  if (log.kind === 'fixed') return h('div', { class: 'lastchip' }, h('span', { class: 'chip' }, ...inner));
  return h('button', { type: 'button', class: 'lastchip', onclick: () => ctx.openLift(item.slot) }, h('span', { class: 'chip' }, ...inner));
}

// ---------------------------------------------------------------------
// the card
// ---------------------------------------------------------------------

function exercise(app: App, ctx: Ctx, item: LiveItem, doing: boolean): HTMLElement {
  const s = item.spec!;
  const box = h('section', { class: 'ex', 'data-slot': item.slot, 'aria-label': item.name });
  if (item.step) {
    // One half of a pair, finished: it stays, quiet, until the other is done too.
    const log = item.step.item.log;
    const done = item.state === 'done' || item.state === 'swapped';
    box.append(
      h('div', { class: 'hd' }, badge(item.slot, done ? 'done' : 'none'), h('div', { class: 't' }, h('h2', { class: 'quiet-title' }, item.name)), moreButton(`Options: ${item.name}`, () => ctx.openSheet({ kind: 'item', slot: item.slot }))),
      h('div', { class: 'sets' }, h('div', { class: `set done k-${done ? 'done' : 'none'}` }, h('span', { class: 'dot' }, glyph(done ? 'tick' : 'dash')), h('span', { class: 'w' }, shortDid(log, ctx.config)))),
    );
    return box;
  }
  box.append(h('div', { class: 'hd' }, badge(item.slot, 'now'), h('div', { class: 't' }, h('h2', {}, item.name), h('p', { class: 'sub' }, supportLine(ctx, item, true))), moreButton(`Options: ${item.name}`, () => ctx.openSheet({ kind: 'exercise', slot: item.slot }))));
  if (s.refer) {
    box.append(h('p', { class: 'refer' }, 'Ask your coach what to do here.'));
    return box;
  }
  const tags = tissueTags(ctx.history, app.today, item.slot, ctx.config);
  const chip = lastChip(ctx, item);
  if (chip || tags.length) box.append(h('div', { class: 'chips' }, chip, ...tags.map((t) => h('span', { class: 'chip tag' }, glyph('warn'), t))));
  box.append(h('div', { class: 'sets' }, ...present([...singleRow(app, ctx, item, doing), ...setRows(app, ctx, item, doing && !item.singlePending)])));
  // In a pair only the exercise being done speaks.
  if (doing) {
    const c = cue(app, ctx, item);
    if (c) box.append(c);
  }
  return box;
}
const present = (c: Child[]): Child[] => c.filter(Boolean);

export function openCard(app: App, ctx: Ctx, open: LiveItem[], doing: string | undefined): HTMLElement {
  const first = open[0]!;
  if (first.slot === WARMUP) {
    const text = warmupText(ctx.config);
    return h('div', { class: 'card live k-now', 'data-open': WARMUP },
      h('section', { class: 'ex', 'data-slot': WARMUP, 'aria-label': first.name },
        h('div', { class: 'hd' }, badge(WARMUP, 'now'), h('div', { class: 't' }, h('h2', {}, first.name), h('p', { class: 'sub' }, supportLine(ctx, first, true) || 'Before the first exercise'))),
        h('div', { class: 'sets' }, h('div', { class: 'set now' }, h('span', { class: 'dot' }, '1'), h('span', { class: 'w' }, h('b', {}, 'Warm up')), mainButton('Done', ctx.tickWarmup, { tick: true, label: 'Done: warm-up' }))),
        text ? h('div', { class: 'cue' }, glyph('speech'), h('div', {}, h('p', { class: 'warm-text' }, text))) : null));
  }
  const pair = open.length > 1;
  return h(
    'div',
    { class: 'card live k-now', 'data-open': open.map((i) => i.slot).join(' ') },
    pair ? h('p', { class: 'pairtag' }, glyph('pair'), `${open.length === 2 ? 'Pair' : `Group of ${numberWord(open.length).toLowerCase()}`} · ${alternate(open.length)}`) : null,
    ...open.flatMap((i, k) => [k ? h('div', { class: 'sep' }) : null, exercise(app, ctx, i, i.slot === doing)]),
  );
}

