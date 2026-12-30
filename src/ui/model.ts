/**
 * View model for the interface (ui_spec_v1_3.md). Pure: no DOM, no
 * clock (the caller passes "now" and "today"). Everything the screens say
 * about the past comes from replaying the log (engine A.28), so a
 * corrected entry reads the same everywhere.
 */
import type { IsoDate, LiftId, MesocycleId, Position, ProgrammeConfig, SlotItem, State } from '../config/types';
import {
  alternateOn,
  daysBetween,
  defaultDay,
  derivedEqual,
  mesocycleOn,
  planSnapshot,
  prescribe,
  prescribeLift,
  programmeWeek,
  replay,
  slotOfLog,
  stateBefore,
  templateFor,
} from '../engine';
import type {
  AnyLog,
  BarbellOutcome,
  CorrectionAction,
  CorrectionTarget,
  EffectiveItem,
  ExplosiveOutcome,
  LogEntry,
  PlanItem,
  PlanSnapshot,
  RdlOutcome,
  ReplayStep,
  SessionDay,
  SkipReason,
  SlotOutcome,
} from '../engine';

// ---------------------------------------------------------------------
// words (ui_spec_v1_3.md §2)
// ---------------------------------------------------------------------

export const POSITION_LABEL: Record<Position, string> = { 1: 'Light week', 2: 'Medium week', 3: 'Heavy week' };
/** v1.8 §33: wave loads as a share of the estimated max (80/85/90% of the training max). */
export const POSITION_PCT: Record<Position, string> = { 1: '72% of max', 2: '77% of max', 3: '81% of max' };

export const BLOCK_LABEL: Record<MesocycleId, string> = {
  M1: 'Block 1: build tissue and reserve',
  M2: 'Block 2: convert strength to power',
  M3: 'Block 3: ballistic expression',
  M4: 'Block 4: reactive realisation',
  TAPER: 'Taper',
  INTENSIVE: 'Intensive',
};

export const SKIP_LABEL: Record<SkipReason, string> = {
  time: 'Out of time',
  tissue: 'Sore or in pain',
  equipment: 'No equipment',
  fatigue: 'Too tired',
  other: 'Another reason',
};

/** ui §41 (v1.12): the one phrase for a log that changes no weight. */
export const NO_CHANGE = "Your weights don't change.";

/** "Skipped: out of time", or "Skipped". */
function skipText(reason: SkipReason | undefined): string {
  return reason ? `Skipped: ${SKIP_LABEL[reason].toLowerCase()}` : 'Skipped';
}

/** On-screen names where the config's slot name is shorthand. Logs and exports keep the config name. */
export const DISPLAY_NAMES: Record<string, string> = {
  cmj: 'Jump test',
  rsi_ladder: 'Drop jump ladder',
  depth_jump: 'Drop jump',
  depth_landing: 'Drop landing',
  db_pp_strength: 'Dumbbell push press',
  db_pp_explosive: 'Dumbbell push press, fast',
  abductor_hsr: 'Cable hip abduction, slow',
  rdl: 'Romanian deadlift',
  db_rdl: 'Romanian deadlift, dumbbells',
  seated_abduction: 'Seated hip abduction',
  phase_test: 'Phase-start test',
  hack_squat: 'Hack squat',
  landmine_press: 'One-arm landmine press',
  landmine_cpp: 'Landmine clean and push press',
  cs_row: 'Chest-supported row',
  kb_swing: 'Kettlebell swing',
  oh_carry: 'One-arm overhead carry',
  spanish_squat_iso: 'Spanish squat hold',
  abd_iso: 'Hip abduction hold',
  y_raise: 'Incline Y-raise',
  pallof: 'Pallof press',
  nordic: 'Nordic curl',
  skater_bound: 'Skater bound',
  trap_bar_jump: 'Trap-bar jump',
  jump_shrug: 'Jump shrug',
  bss: 'Bulgarian split squat, 3 s lowering',
  pull_up: 'Weighted pull-up',
  front_squat: 'Front squat',
  deadlift: 'Deadlift',
};

/** A name in the middle of a sentence: lower case, except a word that always has its capital. */
export const midName = (name: string): string => (/^(Romanian|Spanish|Nordic|Bulgarian|Pallof)\b/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1));

export function displayName(slot: string, config: ProgrammeConfig): string {
  return DISPLAY_NAMES[slot] ?? config.slots[slot]?.name ?? slot;
}

/** Load step for the plus and minus buttons (ui_spec §5.1). Typing a value is allowed within the equipment's range. */
export const LOAD_STEP: Record<string, number> = {
  front_squat: 2.5,
  deadlift: 2.5,
  rdl: 2.5,
  jump_shrug: 2.5,
  landmine_press: 2.5,
  landmine_cpp: 2.5,
  pull_up: 2.5,
  hack_squat: 2.5,
  abductor_hsr: 2.5,
  db_pp_strength: 2,
  db_pp_explosive: 2,
  bss: 2,
  db_rdl: 2,
  seated_abduction: 2.5,
  cs_row: 2,
};
export const loadStep = (slot: string): number => LOAD_STEP[slot] ?? 2.5;

/** §5.1: dumbbell slots, held to the rack's range (config db_min_kg, db_max_kg). The chest-supported row is not one. */
export const DB_SLOTS = new Set(['db_pp_strength', 'db_pp_explosive', 'bss', 'db_rdl']);

/** The load range a slot's buttons and typed values must stay inside, if it has one. */
export function loadRange(slot: string, config: ProgrammeConfig): [number, number] | undefined {
  return DB_SLOTS.has(slot) ? [config.equipment.db_min_kg, config.equipment.db_max_kg] : undefined;
}

export function rangeText(range: [number, number]): string {
  return `Your dumbbells run ${kg(range[0])} to ${kg(range[1])} kg.`;
}

/** "77.5", "26", "0". */
export function kg(n: number): string {
  return String(Math.round(n * 100) / 100);
}
const f1 = (n: number): string => n.toFixed(1);
/**
 * v1.8 §33: the estimated max, the number the athlete sees. The engine keeps
 * the training max (TM), which is 90% of it (engine 2.1), and loads come from that.
 */
export const estimatedMax = (tm: number): number => tm / 0.9;
const em = (tm: number): string => f1(estimatedMax(tm));
/** One decimal, for estimated and training maxes. */
export const kg1 = f1;
export const leftText = (rir: number): string => (rir >= 4 ? '4+ left' : `${rir} left`);

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Tue 6 Oct", or "Tue 6 Oct 2026". */
export function prettyDate(iso: IsoDate, withYear = false): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  return `${WEEKDAYS[dt.getUTCDay()]} ${d} ${MONTHS[m! - 1]}${withYear ? ` ${y}` : ''}`;
}

/** "Thursday". */
export function weekdayName(iso: IsoDate): string {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS_LONG[new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay()]!;
}

/** "5 to 11 Oct", "28 Sep to 4 Oct". */
export function rangeOfDates(from: IsoDate, to: IsoDate): string {
  const [, m1, d1] = from.split('-').map(Number);
  const [, m2, d2] = to.split('-').map(Number);
  return m1 === m2 ? `${d1} to ${d2} ${MONTHS[m2! - 1]}` : `${d1} ${MONTHS[m1! - 1]} to ${d2} ${MONTHS[m2! - 1]}`;
}

/** "19:05" in the phone's time, from an ISO timestamp. */
export function clockTime(at: string | undefined): string | undefined {
  if (!at) return undefined;
  const t = new Date(at);
  if (!Number.isFinite(t.getTime())) return undefined;
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}

export function addDays(iso: IsoDate, n: number): IsoDate {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + n));
  return dt.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------
// history: the replayed log, by date
// ---------------------------------------------------------------------

export interface History {
  /** Replaying the log reproduces the stored state (A.28). When false, corrections are off and lines use the saved summaries. */
  ok: boolean;
  steps: ReplayStep[];
  byDate: Map<IsoDate, ReplayStep[]>;
  /** Dates with anything logged, newest first. */
  dates: IsoDate[];
}

function isLogEntry(e: unknown): e is LogEntry {
  return typeof e === 'object' && e !== null && 'kind' in e && 'date' in e && 'log' in e && 'summary' in e;
}

export function buildHistory(base: State, state: State, config: ProgrammeConfig): History {
  let steps: ReplayStep[] | null = null;
  let ok = false;
  try {
    const r = replay(base, state.log, config);
    ok = derivedEqual(r.state, state);
    if (ok) steps = r.steps;
  } catch {
    ok = false;
  }
  if (!steps) {
    // Fallback: the raw entries with the summaries saved at the time.
    steps = [];
    state.log.forEach((e, i) => {
      if (!isLogEntry(e) || e.log.kind === 'correction') return;
      const item: EffectiveItem = { origin: i, log: e.log, corrections: [] };
      const saved = (e as LogEntry & { steps?: string[] }).steps ?? [];
      steps!.push({ item, entry: e, explanation: { summary: e.summary, steps: saved.map((text) => ({ rule: 'saved', text, numbers: {} })) }, outcome: null });
    });
  }
  const byDate = new Map<IsoDate, ReplayStep[]>();
  for (const s of steps) {
    const d = s.item.log.date;
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d)!.push(s);
  }
  const dates = [...byDate.keys()].sort().reverse();
  return { ok, steps, byDate, dates };
}

const ITEM_KINDS = new Set(['barbell', 'rdl', 'slot', 'fixed', 'explosive', 'skip', 'cmj', 'swap', 'phase_test']);

/** The session's day for a date, from what was logged on it. */
export function dayFor(steps: readonly ReplayStep[], date: IsoDate, config: ProgrammeConfig): SessionDay | undefined {
  for (const s of steps) {
    const l = s.item.log;
    if (l.kind === 'session_start') return l.day;
  }
  for (const s of steps) {
    const l = s.item.log;
    if (l.kind === 'barbell' || l.kind === 'single') return l.lift === 'front_squat' ? 1 : 2;
    if (l.kind === 'swap' && (l.slot === 'front_squat' || l.slot === 'deadlift')) return l.slot === 'front_squat' ? 1 : 2;
  }
  for (const s of steps) {
    const l = s.item.log;
    if (l.kind === 'session_end') return l.day;
  }
  const meso = mesocycleOn(config, date);
  const tpl = meso ? templateFor(config, meso, date) : undefined;
  if (!tpl || tpl.both_days) return undefined;
  const itemsOf = (day: 'day1' | 'day2') => tpl[day]!.blocks.flatMap((b) => b.items).flatMap((it) => (typeof it === 'string' ? [] : [it]));
  const d1 = itemsOf('day1');
  const d2 = itemsOf('day2');
  const week = programmeWeek(config, date);
  // v1.14 (A.48): a slot may move between days part-way through a block, so the items in force that week are read first.
  const inForce = (it: SlotItem): boolean => (it.from_week === undefined || week >= it.from_week) && (it.until_week === undefined || week <= it.until_week);
  // Release 4.1 (ui_spec_v1_14.md §55): on a B week the item is its stand-in slot (A.47), which is logged under its own id.
  // So: the slot the item is that week; then the item in force under either of its slots; then any week.
  const anyWeek = (it: SlotItem, slot: string): boolean => it.slot === slot || it.alternate?.slot === slot;
  const thatWeek = (it: SlotItem, slot: string): boolean => inForce(it) && (alternateOn(it, week)?.slot ?? it.slot) === slot;
  const inForceEither = (it: SlotItem, slot: string): boolean => inForce(it) && anyWeek(it, slot);
  const onlyDay = (slot: string, is: (it: SlotItem, slot: string) => boolean): SessionDay | undefined => {
    const on = (items: SlotItem[]): boolean => items.some((it) => is(it, slot));
    return on(d1) === on(d2) ? undefined : on(d1) ? 1 : 2;
  };
  for (const s of steps) {
    const slot = slotOfLog(s.item.log);
    if (!slot || !ITEM_KINDS.has(s.item.log.kind)) continue;
    const day = onlyDay(slot, thatWeek) ?? onlyDay(slot, inForceEither) ?? onlyDay(slot, anyWeek);
    if (day !== undefined) return day;
  }
  return undefined;
}

/**
 * The programme's own running-long and short-session lines for a session,
 * as written (ui_spec_v1_10.md §36, ui_spec_v1_14.md §55). A line keyed by a
 * span of programme weeks ("session_note_day1_w17-19") is read first, then
 * the block's own ("session_note_day1_M3"), then the shared one. The taper
 * has no short-session line. Display only: no rule reads any of them.
 */
export function timeLines(config: ProgrammeConfig, s: { mesocycle: string; day: SessionDay; programme_week: number }): { short?: string; long?: string } {
  const text = config.text ?? {};
  const byWeek = (key: string): string | undefined => {
    for (const [k, v] of Object.entries(text)) {
      if (!k.startsWith(`${key}_w`)) continue;
      const m = /^(\d+)-(\d+)$/.exec(k.slice(key.length + 2));
      if (m && s.programme_week >= Number(m[1]) && s.programme_week <= Number(m[2])) return v;
    }
    return undefined;
  };
  const own = (key: string): string | undefined => byWeek(key) ?? text[`${key}_${s.mesocycle}`] ?? text[key];
  const long = own(`session_note_day${s.day}`) ?? text.session_note;
  const short = s.mesocycle === 'TAPER' ? undefined : own(`short_day${s.day}`);
  return { ...(short ? { short } : {}), ...(long ? { long } : {}) };
}

/** The last time a slot was logged before a date; for barbell lifts, optionally at the same week type. */
export function lastLogged(history: History, slot: string, before: IsoDate, position?: Position): ReplayStep | undefined {
  for (let i = history.steps.length - 1; i >= 0; i--) {
    const s = history.steps[i]!;
    const l = s.item.log;
    if (l.date >= before) continue;
    if (slotOfLog(l) !== slot) continue;
    if (!['barbell', 'rdl', 'slot', 'explosive', 'fixed', 'cmj'].includes(l.kind)) continue;
    if (position !== undefined && l.kind === 'barbell' && l.position !== position) continue;
    return s;
  }
  return undefined;
}

// ---------------------------------------------------------------------
// lines (ui_spec §12)
// ---------------------------------------------------------------------

/** What was done, in one line. */
export function didText(log: AnyLog, config: ProgrammeConfig): string {
  switch (log.kind) {
    case 'barbell':
      return `${log.single ? `Single ${kg(log.single.load)} kg, then ` : ''}${kg(log.last_set.load)} kg × ${log.last_set.reps} on the last set, ${leftText(log.last_set.rir)}${log.missed ? '. An earlier set fell short' : ''}`;
    case 'rdl':
    case 'slot':
      return `${loadText(log.slot, log.load)} × ${log.last_set.reps} on the last set, ${leftText(log.last_set.rir)}${log.last_set.tempo_break ? '. The lowering sped up' : ''}`;
    case 'fixed':
      return log.done ? `Done${log.value === undefined ? '' : log.slot === 'depth_jump' ? `, reactive strength ${log.value}` : ` · ${log.value}`}` : 'Not done';
    case 'explosive':
      return `${kg(log.load)} kg, ${log.sets_done} ${log.sets_done === 1 ? 'set' : 'sets'}${log.cut ? ', one cut short' : ''}`;
    case 'skip':
      return skipText(log.reason);
    case 'cmj':
      return `${kg(log.value)} cm`;
    case 'single':
      return `Test single ${kg(log.load)} kg, ${log.rir} left`;
    case 'single_skipped':
      return 'Test single skipped';
    case 'tm_override':
      return `Estimated max set by hand to ${em(log.tm)} kg`;
    case 'depth_jump_height':
      return `Drop height ${log.height_cm} cm`;
    case 'session_start':
      return `Day ${log.day} started`;
    case 'session_end':
      return `Day ${log.day} finished${log.minutes !== undefined ? `, ${log.minutes} min after the first log` : ''}`;
    case 'session_length':
      return `Session length ${log.minutes} min`;
    case 'tissue_check': {
      const sc = log.scores;
      const parts = TISSUE_SITES.filter((t) => sc[t.key] !== undefined).map((t) => `${t.label} ${sc[t.key]}`);
      if (log.above_3 === false && parts.length === 0) return 'No tendon pain above 3/10';
      if (log.above_3 !== undefined) return parts.join(' · ') || 'Tendon pain above 3/10';
      return `${parts.join(' · ') || 'No scores'}${log.for_date ? ` (after ${prettyDate(log.for_date)})` : ''}`;
    }
    case 'swap': {
      const parts = [`Did ${log.to} instead`];
      if (log.load !== undefined) parts.push(loadText(log.slot, log.load));
      if (log.sets_done !== undefined) parts.push(`${log.sets_done} sets`);
      if (log.last_set) parts.push(`${log.last_set.reps} on the last set`, leftText(log.last_set.rir));
      return parts.join(', ');
    }
    case 'phase_test': {
      const parts: string[] = [];
      if (log.rsi !== undefined) parts.push(`Reactive strength ${log.rsi.toFixed(2)}`);
      if (log.trap_bar_cm !== undefined) parts.push(`${parts.length ? 'trap' : 'Trap'}-bar jump ${kg(log.trap_bar_cm)} cm`);
      return parts.join(', ') || 'Done';
    }
  }
  return displayName((log as { kind: string }).kind, config);
}

/** "26 kg", or "Bodyweight" for an unloaded pull-up. */
export function loadText(slot: string, load: number): string {
  return slot === 'pull_up' && load === 0 ? 'Bodyweight' : `${kg(load)} kg`;
}

/** The plan for one item, in one line. */
export function plannedText(item: PlanItem): string {
  if (item.slot === 'phase_test') return 'Film 3 depth jumps and 1 trap-bar jump set';
  const parts: string[] = [];
  if (item.position !== undefined) parts.push(POSITION_LABEL[item.position]);
  if (item.load !== undefined && item.load !== null) parts.push(loadText(item.slot, item.load));
  const sets = item.sets !== undefined ? (item.sets_max !== undefined ? `${item.sets}–${item.sets_max}` : `${item.sets}`) : undefined;
  const side = item.per_side ? ' each side' : '';
  if (sets && item.reps !== undefined) parts.push(`${sets} × ${item.reps}${side}`);
  else if (sets && item.rep_range) parts.push(`${sets} × ${item.rep_range[0]}–${item.rep_range[1]}`);
  else if (sets && item.secs !== undefined) parts.push(`${sets} × ${item.secs} s${side}`);
  else if (sets) parts.push(`${sets} ${sets === '1' ? 'set' : 'sets'}${side}`);
  else if (item.reps !== undefined) parts.push(`${item.reps} reps${side}`);
  else if (item.secs !== undefined) parts.push(`${item.secs} s${side}`);
  if (item.contacts !== undefined) parts.push(`${item.contacts} jumps`);
  if (item.landings) parts.push(`${item.landings[0]}–${item.landings[1]} landings`);
  if (item.variant) parts.push(item.variant);
  if (item.inside_rest) parts.push('inside the rests');
  return parts.join(' · ') || 'As planned';
}

function numberFrom(step: ReplayStep, key: string): number | undefined {
  for (const s of step.explanation.steps) {
    const v = s.numbers?.[key];
    if (typeof v === 'number') return v;
  }
  return undefined;
}

/** What a logged entry changed, in plain words. Empty when it changes nothing worth saying. */
export function outcomeLine(step: ReplayStep, config: ProgrammeConfig): string {
  const log = step.item.log;
  const o = step.outcome;
  if (o === null && !['skip', 'cmj', 'single', 'tm_override', 'depth_jump_height', 'fixed', 'session_start', 'session_end', 'single_skipped', 'tissue_check', 'swap', 'phase_test', 'session_length'].includes(log.kind)) {
    return step.explanation.summary;
  }
  switch (log.kind) {
    case 'barbell': {
      const b = o as BarbellOutcome;
      let line: string;
      const delta = b.tm_after - b.tm_before;
      const now = em(b.tm_after);
      switch (b.rule) {
        case 'position1':
          line = `Light week, so your estimated max stays at ${now} kg.`;
          if (log.last_set.reps > log.prescribed.reps + 2) line += ` ${LIGHT_WEEK_EXTRA}`;
          break;
        case 'failure':
          line = `${log.mode === 'heavy_doubles' ? 'No reps left, or a double short' : 'Short of the plan'}: estimated max down ${em(-delta)} kg to ${now} kg (−2.5%).`;
          break;
        case 'single':
          line = `Estimated max stays at ${now} kg: the test single set it, so these sets don't change it.`;
          break;
        case 'hold':
          line = `Estimated max stays at ${now} kg. It doesn't move in this block.`;
          break;
        default:
          line = Math.abs(delta) < 0.05 ? `Estimated max stays at ${now} kg.` : `Estimated max ${delta > 0 ? 'up' : 'down'} ${em(Math.abs(delta))} kg to ${now} kg.`;
      }
      if (b.single_scheduled && b.rule !== 'position1') line += " You'll be offered a test single next time.";
      return line;
    }
    case 'single': {
      const tm = numberFrom(step, 'tm_after');
      return tm !== undefined ? `Estimated max set to ${em(tm)} kg. The day's sets are worked out from it.` : step.explanation.summary;
    }
    case 'rdl': {
      const r = o as RdlOutcome;
      if (r.withheld) return `Stay at ${kg(r.load_after)} kg. Nothing goes up after week 22.`;
      if (r.delta_kg > 0) return `Up ${kg(r.delta_kg)} kg to ${kg(r.load_after)} kg next time.`;
      if (r.delta_kg < 0) return `Down ${kg(-r.delta_kg)} kg to ${kg(r.load_after)} kg next time.`;
      return `Stay at ${kg(r.load_after)} kg next time.`;
    }
    case 'slot': {
      const s = o as SlotOutcome;
      const slot = config.slots[log.slot];
      const n = slot?.streak ?? 2;
      const inc = s.increment.kind === 'kg' ? s.increment.kg : null;
      const unit = s.increment.kind === 'kg' && s.increment.per_hand ? ' per hand' : '';
      const load = s.load_after;
      const at = load === null ? 'the same weight' : log.slot === 'pull_up' && load === 0 ? 'bodyweight' : `${kg(load)} kg${unit}`;
      if (s.withheld) return `You've earned a step up, but nothing goes up after week 22. Stay at ${at}.`;
      if (s.direction === 'up') return s.delta_kg !== undefined && load !== null ? `Up to ${at} next time.` : `Go up ${s.increment.kind === 'text' ? s.increment.text : 'one step'} next time.`;
      if (s.direction === 'down') return s.delta_kg !== undefined && load !== null ? `Down to ${at} next time.` : `Go down ${s.increment.kind === 'text' ? s.increment.text : 'one step'} next time.`;
      const head = s.direction === 'set' && load !== null ? `Starting at ${at}.` : `Stay at ${at}.`;
      if (s.streak_up > 0 && canStillGoUp(config, log.date)) return `${head} ${moreLikeThis(n - s.streak_up)} and it goes up${inc !== null && load !== null ? ` to ${kg(load + inc)} kg${unit}` : ' a step'}.`;
      if (s.streak_down > 0) return `${head} That was short; ${moreLikeThis(n - s.streak_down).toLowerCase()} and it goes down.`;
      return head;
    }
    case 'explosive': {
      const e = o as ExplosiveOutcome;
      switch (e.rule) {
        case 'first':
          return `Starting at ${kg(e.load_after)} kg.`;
        case 'changed':
          return `Now at ${kg(e.load_after)} kg. The count towards the next step starts again.`;
        case 'step':
          return `Up to ${kg(e.load_after)} kg next time.`;
        case 'clean': {
          const left = (config.slots[log.slot]?.streak ?? 2) - e.clean_streak;
          return `Stay at ${kg(e.load_after)} kg.${left > 0 && canStillGoUp(config, log.date) ? ` ${numberWord(left)} more ${left === 1 ? 'session' : 'sessions'} with no set cut short and it goes up.` : ''}`;
        }
        case 'cut':
          return `Stay at ${kg(e.load_after)} kg. A set was cut short, so the count towards the next step starts again.`;
        case 'withheld':
          return `You've earned a step up, but nothing goes up after week 22. Stay at ${kg(e.load_after)} kg.`;
        case 'held':
          return `Stay at ${kg(e.load_after)} kg. No more weight goes on this lift.`;
        case 'fixed':
          return 'Same dumbbells all block.';
      }
      return '';
    }
    case 'skip':
      return NO_CHANGE;
    case 'swap':
      // A.32: a swapped main lift counts for the rotation only.
      return step.explanation.steps.some((x) => x.rule === 'swap_day') ? `${NO_CHANGE} It counts as the day's main lift, so the other day comes next.` : NO_CHANGE;
    case 'phase_test':
      return `Kept for the record. ${NO_CHANGE}`;
    case 'cmj': {
      const m = /Running mean of (\d+): ([\d.]+) cm/.exec(step.explanation.summary);
      return m ? (m[1] === '1' ? 'Your first jump test.' : `Your average over ${m[1]} tests is ${m[2]} cm.`) : '';
    }
    case 'tm_override': {
      const from = numberFrom(step, 'from');
      const to = numberFrom(step, 'to');
      return from !== undefined && to !== undefined ? `You set the estimated max to ${em(to)} kg, from ${em(from)} kg.` : step.explanation.summary;
    }
    case 'depth_jump_height':
      return `Drop height set to ${log.height_cm} cm.`;
    case 'tissue_check':
      return Object.values(log.scores).some((v) => (v ?? 0) > 3) ? 'Above 3/10: follow the flare protocol.' : '';
    default:
      return '';
  }
}

export const numberWord = (n: number): string => ({ 1: 'One', 2: 'Two', 3: 'Three' })[n] ?? String(n);
/** "One more session like this". */
const moreLikeThis = (n: number): string => `${numberWord(n)} more ${n === 1 ? 'session' : 'sessions'} like this`;
/** Whether a next session could still step up (engine A.10: none after the freeze week). */
const canStillGoUp = (config: ProgrammeConfig, date: IsoDate): boolean => programmeWeek(config, date) < config.freeze.no_upward_steps_after_week;

// ---------------------------------------------------------------------
// release 2 helpers (ui_spec §14)
// ---------------------------------------------------------------------

/** §14.7: the extra line on a light week taken well past the prescription. */
export const LIGHT_WEEK_EXTRA = "Light weeks are for recovery; extra reps here don't count towards your max.";

export const TISSUE_SITES = [
  { key: 'patellar', label: 'Patellar', site: 'patellar' },
  { key: 'gluteal', label: 'Gluteal', site: 'gluteal' },
  { key: 'shoulder', label: 'Left shoulder', site: null },
] as const;
export type TissueKey = (typeof TISSUE_SITES)[number]['key'];

/**
 * §14.9: the athlete's flare protocol, word for word from the programme
 * context transfer (v8, clinical register item 5). Shown above 3/10.
 */
export const FLARE_PROTOCOL =
  'Pain above 3/10 persisting beyond 24 h: drop plyometrics, cut load 30-50%, reintroduce isotonic at 50-60% of pre-flare and progress ~10% every 3-4 sessions. Above 5/10 or worsening night pain: physio. Never cease; reduce. Return to plyometrics only when isotonic work at pre-flare levels is pain-free, restarting at 50% of pre-flare volume. Monitoring is the 24-48 h response.';

const SESSION_KINDS = new Set(['barbell', 'rdl', 'slot', 'fixed', 'explosive', 'cmj', 'single', 'swap', 'phase_test']);

/** The most recent date before `date` with a session item logged. */
export function lastSessionBefore(history: History, date: IsoDate): IsoDate | undefined {
  for (const d of history.dates) {
    if (d >= date) continue;
    if ((history.byDate.get(d) ?? []).some((s) => SESSION_KINDS.has(s.item.log.kind))) return d;
  }
  return undefined;
}

/** §14.9: the session a check-in is due for today (one or two days after it), if not yet done. */
export function checkInDue(history: History, today: IsoDate): IsoDate | undefined {
  const last = lastSessionBefore(history, today);
  if (!last) return undefined;
  const gap = daysBetween(last, today);
  if (gap < 1 || gap > 2) return undefined;
  const done = history.steps.some((s) => s.item.log.kind === 'tissue_check' && (s.item.log.for_date ?? s.item.log.date) === last);
  return done ? undefined : last;
}

/**
 * A.36 (v1.9): the session-start question is due for a session date until
 * a check-in for that date is logged. It never blocks logging.
 */
export function sessionCheckDue(history: History, date: IsoDate): boolean {
  return !history.steps.some((s) => s.item.log.kind === 'tissue_check' && (s.item.log.for_date ?? s.item.log.date) === date);
}

/** v1.6 config text (A.39), with the light week's numbers filled in. */
export function lightWeekText(config: ProgrammeConfig, sets: number, reps: number): string {
  const t = config.text?.light_week;
  if (!t) return `${sets} × ${reps} and stop. Light weeks don't change your max.`;
  return t.replaceAll('{sets}', String(sets)).replaceAll('{reps}', String(reps));
}

/** "about 70 min, 80 max". */
export function minutesText(config: ProgrammeConfig, target: number, audit = false): string {
  const max = audit ? config.budget_min.audit : config.budget_min.normal;
  return `about ${target} min, ${max} max`;
}

/** The latest check-in in the last two days, if any. */
export function recentCheckIn(history: History, today: IsoDate): { date: IsoDate; scores: Partial<Record<TissueKey, number>> } | undefined {
  for (let i = history.steps.length - 1; i >= 0; i--) {
    const l = history.steps[i]!.item.log;
    if (l.kind !== 'tissue_check') continue;
    const gap = daysBetween(l.date, today);
    if (gap < 0 || gap > 2) continue;
    return { date: l.date, scores: l.scores };
  }
  return undefined;
}

/** "Gluteal 2/10 yesterday" for each site an item loads that scored above 0 recently. */
export function tissueTags(history: History, today: IsoDate, slot: string, config: ProgrammeConfig): string[] {
  const c = recentCheckIn(history, today);
  if (!c) return [];
  const sites = config.slots[slot]?.sites ?? [];
  const when = c.date === today ? 'today' : daysBetween(c.date, today) === 1 ? 'yesterday' : prettyDate(c.date);
  const out: string[] = [];
  for (const t of TISSUE_SITES) {
    if (t.site === null || !(sites as readonly string[]).includes(t.site)) continue;
    const v = c.scores[t.key];
    if (v !== undefined && v > 0) out.push(`${t.label} ${v}/10 ${when}`);
  }
  return out;
}

/** Whole minutes from an ISO timestamp to now, or undefined. */
export function minutesSince(at: string | undefined, nowMs: number): number | undefined {
  if (!at) return undefined;
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return undefined;
  const m = Math.round((nowMs - t) / 60_000);
  return m > 0 && m < 600 ? m : undefined;
}

/** "1:05", "12:30", "1:02:03". */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

// ---------------------------------------------------------------------
// what changes (ui_spec §7 preview)
// ---------------------------------------------------------------------

const LIFTS: LiftId[] = ['front_squat', 'deadlift'];

/**
 * ui §23 (v1.5): the Plan card's line for a lift, read from the prescription
 * for the date in its own block's mode: "heavy week 90 kg" in Block 1,
 * "test single, then 3 to 4 × 2 at 87.5 kg" on entering Block 2, and so on.
 */
export function planLiftText(state: State, lift: LiftId, config: ProgrammeConfig, date: IsoDate): string {
  // The lift's own day, so the template's round range (Block 2: 3 to 4 sets) is read too.
  const s = prescribe(state, config, date, lift === 'front_squat' ? 1 : 2);
  const item = s.kind === 'session' ? s.blocks.flatMap((b) => b.items).find((i) => i.kind === 'slot' && i.slot === lift) : undefined;
  const p = item && item.kind === 'slot' ? item.prescription : prescribeLift(state, config, lift, date);
  if (p.kind !== 'lift') return noSessionText(config, date) ? 'nothing planned in the app' : 'ask your coach';
  const single = p.single_suggested && !p.single_suggested.taken ? 'test single, then ' : '';
  if (p.mode === 'wave' && p.position !== undefined) return `${single}${POSITION_LABEL[p.position].toLowerCase()} ${kg(p.load)} kg`;
  const sets = p.sets_max !== undefined && p.sets_max !== p.sets ? `${p.sets} to ${p.sets_max}` : `${p.sets}`;
  return `${single}${sets} × ${p.reps} at ${kg(p.load)} kg`;
}

/** The next session for a lift, in words: "Heavy week 87.5 kg". */
export function nextFor(state: State, lift: LiftId, config: ProgrammeConfig, date: IsoDate): string {
  const p = prescribeLift(state, config, lift, date);
  if (p.kind !== 'lift') return 'ask your coach';
  return `${p.position !== undefined ? `${POSITION_LABEL[p.position]} ` : ''}${kg(p.load)} kg`;
}

function streakText(up: number, down: number, n: number): string {
  if (up > 0) return `${up} of ${n} good sessions towards a step up`;
  if (down > 0) return `${down} of ${n} short sessions towards a step down`;
  return 'no count running';
}

/** Every derived difference between two states, in plain words. */
export function stateDiff(a: State, b: State, config: ProgrammeConfig, date: IsoDate): string[] {
  const lines: string[] = [];
  // §7 (release 1.1): which day Today offers next, by engine A.22.
  const da = defaultDay(a);
  const db = defaultDay(b);
  if (da !== db) lines.push(`Your next session: Day ${da} → Day ${db}`);
  for (const lift of LIFTS) {
    const name = displayName(lift, config);
    const la = a.lifts[lift];
    const lb = b.lifts[lift];
    if (Math.abs(la.tm - lb.tm) >= 0.05) lines.push(`${name} estimated max ${em(la.tm)} → ${em(lb.tm)} kg`);
    const na = nextFor(a, lift, config, date);
    const nb = nextFor(b, lift, config, date);
    if (na !== nb) lines.push(`${name} next session: ${na} → ${nb}`);
    if (la.single_scheduled !== lb.single_scheduled) lines.push(`${name}: test single ${lb.single_scheduled ? 'now suggested' : 'no longer suggested'}`);
  }
  if (a.rdl.load_kg !== b.rdl.load_kg) lines.push(`${displayName('rdl', config)} next time ${kg(a.rdl.load_kg)} → ${kg(b.rdl.load_kg)} kg`);
  const accIds = new Set([...Object.keys(a.accessories), ...Object.keys(b.accessories)]);
  for (const id of accIds) {
    const x = a.accessories[id] ?? { load: null, streak_up: 0, streak_down: 0 };
    const y = b.accessories[id] ?? { load: null, streak_up: 0, streak_down: 0 };
    const name = displayName(id, config);
    const n = config.slots[id]?.streak ?? 2;
    if (x.load !== y.load) lines.push(`${name} ${x.load === null ? 'not set' : `${kg(x.load)} kg`} → ${y.load === null ? 'not set' : `${kg(y.load)} kg`}`);
    if (x.pending !== y.pending) lines.push(`${name}: ${y.pending ? `go ${y.pending} one step next time` : 'no step owed'}`);
    if (x.streak_up !== y.streak_up || x.streak_down !== y.streak_down) lines.push(`${name}: ${streakText(x.streak_up, x.streak_down, n)} → ${streakText(y.streak_up, y.streak_down, n)}`);
  }
  const exIds = new Set([...Object.keys(a.explosive ?? {}), ...Object.keys(b.explosive ?? {})]);
  for (const id of exIds) {
    const x = a.explosive?.[id];
    const y = b.explosive?.[id];
    const name = displayName(id, config);
    if (x?.load !== y?.load) lines.push(`${name} ${x ? `${kg(x.load)} kg` : 'not set'} → ${y ? `${kg(y.load)} kg` : 'not set'}`);
    else if (x?.clean_streak !== y?.clean_streak) lines.push(`${name}: ${x?.clean_streak ?? 0} → ${y?.clean_streak ?? 0} sessions with no set cut short`);
  }
  if (a.depth_jump.height_cm !== b.depth_jump.height_cm) lines.push(`Drop height ${a.depth_jump.height_cm ?? 'not set'} → ${b.depth_jump.height_cm ?? 'not set'} cm`);
  if (a.cmj.series.length !== b.cmj.series.length) lines.push(`Jump test readings ${a.cmj.series.length} → ${b.cmj.series.length}`);
  return lines;
}


// ---------------------------------------------------------------------
// sessions (ui_spec_v1_3.md §9, §11): the replayed log grouped into sessions
// ---------------------------------------------------------------------

/** §9: sessions dated before this are never treated as open (SPEC_QUESTIONS Q28). */
export const OPEN_FROM: IsoDate = '2026-10-11';
/** §4.2: sessions before release 1 (9 Oct) were logged before the app could record a skip. */
export const RELEASE_1: IsoDate = '2026-10-09';

/** Entries that belong to a session. Others (a max set by hand, a check-in, a drop height) attach to one if it shares the date. */
const SESSION_ENTRY = new Set(['barbell', 'rdl', 'slot', 'fixed', 'explosive', 'skip', 'cmj', 'single', 'single_skipped', 'session_start', 'session_end', 'swap', 'phase_test']);

export interface SessionGroup {
  /** Stable key: the origin of the session's first entry in the log. */
  id: string;
  date: IsoDate;
  day?: SessionDay;
  /** The session_start entry, when the session was logged with one (engine A.27). */
  start?: ReplayStep;
  /** The first session_end entry. */
  end?: ReplayStep;
  /** Every entry of the session in log order, including entries attached by date. */
  steps: ReplayStep[];
}

export function originKey(o: CorrectionTarget): string {
  return typeof o === 'number' ? String(o) : `${o[0]}.${o[1]}`;
}

/**
 * The corrected log as sessions, oldest first. A session_start opens a
 * session; every other session entry joins the latest session of its
 * date that has not ended (else the latest of its date), so entries
 * logged on the next day into a carried-on session stay in it (§9), and
 * an added separate session keeps to itself (§11A). Sessions logged
 * before release 1 have no session_start and are grouped by date.
 */
export function sessionsFrom(history: History, config: ProgrammeConfig): SessionGroup[] {
  const groups: SessionGroup[] = [];
  const byDate = new Map<IsoDate, SessionGroup[]>();
  const index = new Map<ReplayStep, number>();
  const latest = (date: IsoDate): SessionGroup | undefined => {
    const list = byDate.get(date) ?? [];
    return [...list].reverse().find((g) => !g.end) ?? list[list.length - 1];
  };
  const extras: ReplayStep[] = [];
  history.steps.forEach((s, i) => {
    index.set(s, i);
    const l = s.item.log;
    if (!SESSION_ENTRY.has(l.kind)) {
      extras.push(s);
      return;
    }
    let g = l.kind === 'session_start' ? undefined : latest(l.date);
    if (!g) {
      g = { id: originKey(s.item.origin), date: l.date, steps: [] };
      groups.push(g);
      byDate.set(l.date, [...(byDate.get(l.date) ?? []), g]);
    }
    g.steps.push(s);
    if (l.kind === 'session_start' && !g.start) g.start = s;
    if (l.kind === 'session_end' && !g.end) g.end = s;
  });
  // Extras join the latest session of their date that started before them, else the first of that date.
  for (const x of extras) {
    const list = byDate.get(x.item.log.date);
    if (!list) continue;
    const at = index.get(x)!;
    const g = [...list].reverse().find((c) => index.get(c.steps[0]!)! < at) ?? list[0]!;
    g.steps.push(x);
    g.steps.sort((a, b) => index.get(a)! - index.get(b)!);
  }
  for (const g of groups) {
    const d = dayFor(g.steps, g.date, config);
    if (d !== undefined) g.day = d;
  }
  return groups;
}

/**
 * §9: open from its first log until Finish, Close it, or the end of the
 * day after its date. A session dated today is the live one; one from
 * before release 1.1 (OPEN_FROM) is never open on the day after, so it
 * never produces the unfinished-session card.
 */
export function isOpen(g: SessionGroup, today: IsoDate): boolean {
  if (!g.start || g.end) return false;
  const d = daysBetween(g.date, today);
  if (d === 0) return true;
  return d === 1 && g.date >= OPEN_FROM;
}

/** The open session, if any (there is at most one: the next cannot start while one is open). */
export function openSession(groups: readonly SessionGroup[], today: IsoDate): SessionGroup | undefined {
  return [...groups].reverse().find((g) => isOpen(g, today));
}

/** §11A: the latest session of a day before a date. */
export function lastSessionOfDay(groups: readonly SessionGroup[], day: SessionDay, before: IsoDate): SessionGroup | undefined {
  return [...groups].reverse().find((g) => g.day === day && g.date < before);
}

/** §4.3: Remove this session: one removal per entry of the session (entries attached by date stay). */
export function sessionRemoval(g: SessionGroup): CorrectionAction[] {
  return g.steps.filter((s) => SESSION_ENTRY.has(s.item.log.kind)).map((s) => ({ op: 'remove' as const, target: s.item.origin }));
}

/**
 * §11A: the derived state where entries for `date` will be inserted
 * (engine A.28 places them before the first entry dated later), so the
 * plan shown for an added session is the one its numbers replay from.
 */
export function stateAtInsert(base: State, raw: readonly unknown[], config: ProgrammeConfig, date: IsoDate): State {
  return replay(base, raw, config, (item) => item.log.date > date).state;
}

/** The derived state just before a session's first entry (what the session moved, §14.6). */
export function stateBeforeSession(base: State, raw: readonly unknown[], config: ProgrammeConfig, g: SessionGroup): State {
  const first = g.steps[0]?.item.origin;
  if (first === undefined) return replay(base, raw, config).state;
  return replay(base, raw, config, (item) => originKey(item.origin) === originKey(first)).state;
}

// ---------------------------------------------------------------------
// history by programme week (ui_spec §11)
// ---------------------------------------------------------------------

export type HistoryLine =
  | { kind: 'week'; week: number; from: IsoDate; to: IsoDate; sessions: SessionGroup[] }
  | { kind: 'empty'; first: number; last: number; current: boolean };

export function weekStart(config: ProgrammeConfig, week: number): IsoDate {
  return addDays(config.mesocycles[0]!.start, (week - 1) * 7);
}

/**
 * Newest week first, from the current week back to the first week with a
 * session. Consecutive weeks without sessions fold into one line; the
 * current week with nothing yet has a line of its own. `weeks` limits the
 * list to that many programme weeks; `more` says earlier weeks exist.
 */
export function historyLines(groups: readonly SessionGroup[], config: ProgrammeConfig, today: IsoDate, weeks?: number): { lines: HistoryLine[]; more: boolean } {
  if (!groups.length) return { lines: [], more: false };
  // Past the last planned week there are no weeks to number.
  const now = contextFor(config, today);
  const current = now.week <= now.total ? now.week : undefined;
  const byWeek = new Map<number, SessionGroup[]>();
  groups.forEach((g) => {
    const w = programmeWeek(config, g.date);
    byWeek.set(w, [...(byWeek.get(w) ?? []), g]);
  });
  const first = Math.min(...byWeek.keys());
  const top = Math.max(current ?? now.total, ...byWeek.keys());
  const bottom = weeks !== undefined ? Math.max(first, top - weeks + 1) : first;
  const lines: HistoryLine[] = [];
  let w = top;
  while (w >= bottom) {
    const list = byWeek.get(w);
    if (list) {
      lines.push({ kind: 'week', week: w, from: weekStart(config, w), to: addDays(weekStart(config, w), 6), sessions: [...list].reverse() });
      w -= 1;
      continue;
    }
    if (w === current) {
      lines.push({ kind: 'empty', first: w, last: w, current: true });
      w -= 1;
      continue;
    }
    let lo = w;
    while (lo - 1 >= bottom && !byWeek.has(lo - 1) && lo - 1 !== current) lo -= 1;
    lines.push({ kind: 'empty', first: lo, last: w, current: false });
    w = lo - 1;
  }
  return { lines, more: bottom > first };
}

export function historyLineText(line: HistoryLine): { left: string; right: string } {
  if (line.kind === 'week') {
    const n = line.sessions.length;
    return { left: `Week ${line.week} · ${rangeOfDates(line.from, line.to)}`, right: `${n} session${n === 1 ? '' : 's'}` };
  }
  if (line.current) return { left: `Week ${line.last} · no sessions yet`, right: '' };
  return { left: line.first === line.last ? `Week ${line.first} · no sessions` : `Weeks ${line.first} to ${line.last} · no sessions`, right: '' };
}

// ---------------------------------------------------------------------
// the record of a session (ui_spec §4.2)
// ---------------------------------------------------------------------

export type RowStatus = 'done' | 'skipped' | 'not_logged';

export interface RecordRow {
  item: PlanItem;
  status: RowStatus;
  /** The entry that decides the status (the last one for the slot in the session). */
  step?: ReplayStep;
  /** A test single logged before the work sets. */
  single?: ReplayStep;
  /** More than one entry for the slot in the session. */
  twice: boolean;
  /** SPEC_QUESTIONS Q27: a ladder entry counted as the drop jump on a rebuilt plan. */
  viaLadder?: boolean;
  /** A.32: the item was done as one of its swaps. */
  swapped?: boolean;
}

export interface RecordCounts {
  planned: number;
  done: number;
  skipped: number;
  notRecorded: number;
}

export interface RecordView {
  date: IsoDate;
  day?: SessionDay;
  source: 'snapshot' | 'rebuilt' | 'none';
  plan?: PlanSnapshot;
  rows: RecordRow[];
  /** Logged in the session but not in the plan. */
  extras: ReplayStep[];
  counts: RecordCounts;
  /** The length to show: the athlete's own figure, else the logging clock when it is believable (ui §40). */
  minutes?: number;
}

/** ui §40 (v1.12): past this a logging clock means the session was left open, not that it was long. */
export const LONGEST_CLOCK_MIN = 150;

const ROW_KINDS = new Set(['barbell', 'rdl', 'slot', 'fixed', 'explosive', 'skip', 'cmj', 'swap', 'phase_test']);

/** "2 done · 6 not logged", "7 done · 2 skipped · 1 not logged": separate counts, zeros left out; "All 8 done". */
export function countsText(c: RecordCounts): string {
  const parts: string[] = [];
  if (c.done > 1 && c.done === c.planned) return `All ${c.done} done`;
  if (c.done) parts.push(`${c.done} done`);
  if (c.skipped) parts.push(`${c.skipped} skipped`);
  if (c.notRecorded) parts.push(`${c.notRecorded} not logged`);
  return parts.join(' · ') || 'Nothing planned';
}

/** The plan for a session: the snapshot saved on the day, else rebuilt by replay (A.27). */
export function planFor(history: History, base: State, state: State, config: ProgrammeConfig, date: IsoDate, day: SessionDay, steps?: readonly ReplayStep[]): { plan?: PlanSnapshot; source: RecordView['source'] } {
  const start = (steps ?? history.byDate.get(date) ?? []).find((s) => s.item.log.kind === 'session_start');
  if (start && start.item.log.kind === 'session_start') return { plan: start.item.log.plan, source: 'snapshot' };
  if (!history.ok) return { source: 'none' };
  const before = stateBefore(base, state.log, config, date);
  const s = prescribe(before, config, date, day);
  if (s.kind !== 'session') return { source: 'none' };
  return { plan: planSnapshot(s, config), source: 'rebuilt' };
}

function buildRecord(history: History, base: State, state: State, config: ProgrammeConfig, date: IsoDate, steps: readonly ReplayStep[], dayHint?: SessionDay): RecordView {
  const day = dayFor(steps, date, config) ?? dayHint;
  const view: RecordView = { date, source: 'none', rows: [], extras: [], counts: { planned: 0, done: 0, skipped: 0, notRecorded: 0 } };
  if (day !== undefined) {
    view.day = day;
    const { plan, source } = planFor(history, base, state, config, date, day, steps);
    view.source = source;
    if (plan) view.plan = plan;
  }
  const used = new Set<ReplayStep>();
  const items: PlanItem[] = [];
  if (view.plan?.pre.includes('cmj')) items.push({ slot: 'cmj', name: 'Jump test', block: 0 });
  if (view.plan) items.push(...view.plan.items);
  // SPEC_QUESTIONS Q27: on a rebuilt plan with a drop jump and no ladder, a logged ladder entry is that day's drop jump.
  const ladderAsDrop = view.source === 'rebuilt' && items.some((i) => i.slot === 'depth_jump') && !items.some((i) => i.slot === 'rsi_ladder');
  for (const item of items) {
    const slots = item.slot === 'depth_jump' && ladderAsDrop ? ['depth_jump', 'rsi_ladder'] : [item.slot];
    const mine = steps.filter((s) => ROW_KINDS.has(s.item.log.kind) && slots.includes(slotOfLog(s.item.log) ?? ''));
    const singles = steps.filter((s) => s.item.log.kind === 'single' && slotOfLog(s.item.log) === item.slot);
    mine.forEach((s) => used.add(s));
    singles.forEach((s) => used.add(s));
    const last = mine[mine.length - 1];
    const isSkip = last ? last.item.log.kind === 'skip' || (last.item.log.kind === 'fixed' && !last.item.log.done) : false;
    const row: RecordRow = { item, status: last ? (isSkip ? 'skipped' : 'done') : 'not_logged', twice: mine.length > 1 };
    if (last) row.step = last;
    if (last && slotOfLog(last.item.log) === 'rsi_ladder' && item.slot === 'depth_jump') row.viaLadder = true;
    if (last?.item.log.kind === 'swap') row.swapped = true;
    if (singles.length) row.single = singles[singles.length - 1]!;
    view.rows.push(row);
  }
  for (const s of steps) {
    if (used.has(s)) continue;
    if (s.item.log.kind === 'session_start' || s.item.log.kind === 'session_end' || s.item.log.kind === 'session_length') continue;
    view.extras.push(s);
  }
  view.counts = {
    planned: view.rows.length,
    done: view.rows.filter((r) => r.status === 'done').length,
    skipped: view.rows.filter((r) => r.status === 'skipped').length,
    notRecorded: view.rows.filter((r) => r.status === 'not_logged').length,
  };
  const end = [...steps].reverse().find((s) => s.item.log.kind === 'session_end');
  if (end && end.item.log.kind === 'session_end' && end.item.log.minutes !== undefined && end.item.log.minutes <= LONGEST_CLOCK_MIN) view.minutes = end.item.log.minutes;
  // A.42: the athlete's own figure wins over the logging clock.
  const length = [...steps].reverse().find((s) => s.item.log.kind === 'session_length');
  if (length && length.item.log.kind === 'session_length') view.minutes = length.item.log.minutes;
  return view;
}

/** The record of one session. */
export function recordOf(history: History, base: State, state: State, config: ProgrammeConfig, g: SessionGroup, dayHint?: SessionDay): RecordView {
  return buildRecord(history, base, state, config, g.date, g.steps, g.day ?? dayHint);
}

/** The record of everything logged on a date (one session on most dates). */
export function recordFor(history: History, base: State, state: State, config: ProgrammeConfig, date: IsoDate, dayHint?: SessionDay): RecordView {
  return buildRecord(history, base, state, config, date, history.byDate.get(date) ?? [], dayHint);
}

/** "Light week" from a plan's barbell item, if any. */
export function weekTypeOf(plan: PlanSnapshot | undefined): string | undefined {
  const p = plan?.items.find((i) => i.position !== undefined)?.position;
  return p !== undefined ? POSITION_LABEL[p] : undefined;
}

/** Context line pieces for a date. */
export function contextFor(config: ProgrammeConfig, date: IsoDate): { week: number; total: number; block?: string } {
  const meso = mesocycleOn(config, date);
  const last = config.mesocycles.filter((m) => m.template !== null).at(-1);
  const out: { week: number; total: number; block?: string } = { week: programmeWeek(config, date), total: last ? last.weeks[1] : 25 };
  if (meso) out.block = BLOCK_LABEL[meso.id];
  return out;
}

/** "Week 4 of 25 · Block 1: build tissue and reserve". */
export function weekLine(config: ProgrammeConfig, date: IsoDate): string {
  const c = contextFor(config, date);
  if (c.week > c.total) return noSessionText(config, date)?.title ?? '';
  return [c.week >= 1 ? `Week ${c.week} of ${c.total}` : '', c.block ?? ''].filter(Boolean).join(' · ');
}

/** What Today says on a date the programme has no gym session for, in words (ui_spec_v1_13.md §54). */
export function noSessionText(config: ProgrammeConfig, date: IsoDate): { title: string; line: string } | undefined {
  const long = (d: IsoDate): string => `${weekdayName(d)} ${prettyDate(d).split(' ').slice(1).join(' ')}`;
  const meso = mesocycleOn(config, date);
  const [first, last] = [config.mesocycles[0]!, config.mesocycles.at(-1)!];
  if (meso) return meso.template === null ? { title: 'The intensive', line: `No gym sessions are planned in the app from ${long(meso.start)} to ${long(meso.end)}.` } : undefined;
  if (date > last.end) return { title: 'The programme has finished', line: `No gym sessions are planned in the app after ${long(last.end)}.` };
  return date < first.start ? { title: 'The programme has not started', line: `Gym sessions are planned in the app from ${long(first.start)}.` } : undefined;
}

/** §3: "Block 1 · week 4 of 8". */
export function blockWeekText(config: ProgrammeConfig, date: IsoDate): string {
  const meso = mesocycleOn(config, date);
  if (!meso) return '';
  const label = BLOCK_LABEL[meso.id].split(':')[0]!;
  const n = meso.weeks[1] - meso.weeks[0] + 1;
  return `${label} · week ${programmeWeek(config, date) - meso.weeks[0] + 1} of ${n}`;
}

// ---------------------------------------------------------------------
// History as a diary, and what is different today (ui_spec_v1_12.md §38, §39)
// ---------------------------------------------------------------------

/** "95 kg × 2, 3 left": a set in a list, where the heading already says it is the last one. */
export function shortDid(log: AnyLog, config: ProgrammeConfig): string {
  return didText(log, config).replace(' on the last set', '');
}

/** What the day's main lift was, for a History row: "Front squat 95 kg × 2, 3 left". */
export function mainLiftLine(view: RecordView, config: ProgrammeConfig): string {
  const parts: string[] = [];
  for (const row of view.rows) {
    if (row.item.slot !== 'front_squat' && row.item.slot !== 'deadlift') continue;
    const name = displayName(row.item.slot, config);
    if (!row.step) parts.push(`${name} not logged`);
    else if (row.status === 'skipped') parts.push(`${name} skipped`);
    else if (row.swapped && row.step.item.log.kind === 'swap') parts.push(`${row.step.item.log.to} instead of ${name.toLowerCase()}`);
    else parts.push(`${name} ${shortDid(row.step.item.log, config)}`);
  }
  return parts.join('. ');
}

export interface LiftPoint {
  step: ReplayStep;
  date: IsoDate;
  /** What the chart plots: the estimated max for the two main lifts, centimetres for the jump test, else the weight used. */
  value: number;
}

export interface LiftHistory {
  slot: string;
  /** Oldest first. */
  points: LiftPoint[];
}

const LIFT_KINDS = new Set(['barbell', 'rdl', 'slot', 'explosive', 'cmj', 'single', 'tm_override']);

/** Every exercise logged with a number, each with its numbers in date order. */
export function liftHistories(history: History): Map<string, LiftHistory> {
  const out = new Map<string, LiftHistory>();
  history.steps.forEach((step) => {
    const l = step.item.log;
    if (!LIFT_KINDS.has(l.kind)) return;
    const slot = slotOfLog(l);
    if (!slot) return;
    let value: number | undefined;
    if (l.kind === 'barbell') {
      const o = step.outcome as BarbellOutcome | null;
      value = o ? estimatedMax(o.tm_after) : undefined;
    } else if (l.kind === 'single') {
      const tm = numberFrom(step, 'tm_after');
      value = tm !== undefined ? estimatedMax(tm) : undefined;
    } else if (l.kind === 'tm_override') value = estimatedMax(l.tm);
    else if (l.kind === 'cmj') value = l.value;
    else if (l.kind === 'rdl' || l.kind === 'slot' || l.kind === 'explosive') value = l.load;
    if (value === undefined) return;
    const h = out.get(slot) ?? { slot, points: [] };
    h.points.push({ step, date: l.date, value });
    out.set(slot, h);
  });
  // Corrections can add an older entry late, so order by date; entries of one date keep their log order.
  for (const h of out.values()) h.points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}

/** The value at the end of each date, for a chart: several entries on one day are one point. */
export function dailyValues(h: LiftHistory): { date: IsoDate; value: number }[] {
  const byDate = new Map<IsoDate, number>();
  for (const p of h.points) byDate.set(p.date, p.value);
  return [...byDate.entries()].map(([date, value]) => ({ date, value }));
}

const isMain = (slot: string): boolean => slot === 'front_squat' || slot === 'deadlift';

/** "109.9 kg", "24 kg", "Bodyweight", "47.5 cm". */
export function liftValueText(slot: string, value: number): string {
  if (slot === 'cmj') return `${kg(value)} cm`;
  return isMain(slot) ? `${f1(value)} kg` : loadText(slot, value);
}

/**
 * Whether a lift is moving, in one line of plain fact: the change since it was
 * first logged, or how long it has stayed put. No judgement (ui_spec §1.5).
 */
export function trendText(h: LiftHistory): string {
  const days = dailyValues(h);
  const last = days[days.length - 1]!;
  const first = days[0]!;
  if (days.length === 1) return `First logged ${prettyDate(last.date)}`;
  let same = 1;
  while (same < days.length && Math.abs(days[days.length - 1 - same]!.value - last.value) < 0.05) same += 1;
  if (same === days.length) return days.length === 2 ? 'Same both times' : `Same all ${days.length} times`;
  if (same >= 3) return `Same for the last ${same}`;
  const d = last.value - first.value;
  const unit = h.slot === 'cmj' ? 'cm' : 'kg';
  if (Math.abs(d) < 0.05) return `Back where it was on ${prettyDate(first.date)}`;
  return `${d > 0 ? 'Up' : 'Down'} ${isMain(h.slot) ? f1(Math.abs(d)) : kg(Math.abs(d))} ${unit} since ${prettyDate(first.date)}`;
}

/** Tests and warm-up jumps are not variety; they come and go by rule. */
const NOT_VARIETY = new Set(['phase_test', 'cmj']);

/**
 * What is different between this plan and the last one of the same day:
 * exercises that are new or gone, main lifts with a new dose, weights that
 * changed. "Was" is what was lifted that day where it was logged, else its plan.
 * Facts only; at most `max` lines.
 */
export function differences(now: PlanSnapshot, last: RecordView, config: ProgrammeConfig, max = 4): string[] {
  return allDifferences(now, last, config).lines.slice(0, max);
}

/** Every difference in words, how many exercises differ, and which are new (design_scheme_v1_0.md §8). */
export function allDifferences(now: PlanSnapshot, last: RecordView, config: ProgrammeConfig): { lines: string[]; count: number; added: string[] } {
  if (!last.plan) return { lines: [], count: 0, added: [] };
  const before = last.plan.items.map((i): PlanItem => {
    const l = last.rows.find((r) => r.item.slot === i.slot)?.step?.item.log;
    if (l?.kind === 'barbell') return { ...i, load: l.prescribed.load, sets: l.prescribed.sets, reps: l.prescribed.reps };
    return l?.kind === 'slot' || l?.kind === 'rdl' || l?.kind === 'explosive' ? { ...i, load: l.load } : i;
  });
  const name = (slot: string, first: boolean): string => {
    const n = displayName(slot, config);
    return first ? n : n.charAt(0).toLowerCase() + n.slice(1);
  };
  const list = (items: PlanItem[]): string => items.map((i, k) => name(i.slot, k === 0)).join(', ');
  const was = new Map(before.map((i) => [i.slot, i] as const));
  const is = new Set(now.items.map((i) => i.slot));
  const lines: string[] = [];
  for (const i of now.items) {
    const w = was.get(i.slot);
    if (!w || !isMain(i.slot) || i.load == null || w.load == null) continue;
    if (i.reps !== w.reps || i.sets !== w.sets || i.load !== w.load) lines.push(`${name(i.slot, true)}: ${i.sets} × ${i.reps} at ${kg(i.load)} kg, was ${w.sets} × ${w.reps} at ${kg(w.load)} kg`);
  }
  const added = now.items.filter((i) => !was.has(i.slot) && !NOT_VARIETY.has(i.slot));
  if (added.length) lines.push(`New: ${list(added)}`);
  const heavier = now.items.filter((i) => !isMain(i.slot) && i.load != null && was.get(i.slot)?.load != null && i.load > was.get(i.slot)!.load!);
  if (heavier.length) lines.push(`Heavier: ${heavier.map((i, k) => `${name(i.slot, k === 0)} ${loadText(i.slot, i.load!)}`).join(', ')}`);
  const gone = before.filter((i) => !is.has(i.slot) && !NOT_VARIETY.has(i.slot));
  if (gone.length) lines.push(`Not today: ${list(gone)}`);
  const lighter = now.items.filter((i) => !isMain(i.slot) && i.load != null && was.get(i.slot)?.load != null && i.load < was.get(i.slot)!.load!);
  if (lighter.length) lines.push(`Lighter: ${lighter.map((i, k) => `${name(i.slot, k === 0)} ${loadText(i.slot, i.load!)}`).join(', ')}`);
  const count = lines.filter((l) => !/^(New|Heavier|Not today|Lighter): /.test(l)).length + added.length + heavier.length + gone.length + lighter.length;
  return { lines, count, added: added.map((i) => i.slot) };
}

/** "Front squat day", from the plan's one main lift; empty in the taper, which has both. */
export function dayName(plan: { items: PlanItem[] }, config: ProgrammeConfig): string {
  const mains = plan.items.filter((i) => isMain(i.slot));
  return mains.length === 1 ? `${displayName(mains[0]!.slot, config)} day` : '';
}
