/**
 * App bootstrap and actions. The clock lives here and nowhere else.
 * Live logging goes through update(); corrections, added and removed
 * sessions through amend(), previewed first (engine A.23, A.28;
 * ui_spec_v1_3.md).
 */
import { INITIAL_STATE, PROGRAMME_CONFIG } from '../config/load';
import type { IsoDate, LiftId, State } from '../config/types';
import { amend, AmendError, defaultDay, isCarrySlot, planSnapshot, prescribe, programmeWeek, roundLoad, sameTarget, slotOfLog, update } from '../engine';
import type { AnyLog, BarbellOutcome, CorrectionAction, CorrectionLog, ReplayStep, SessionDay, SessionResult } from '../engine';
import type { AddView, App, Ctx, Draft, Editing, FinishView, FormValues, LiveView, Screen, TodayState, Undo } from './app';
import { exportMarkdown, importMarkdown, localStorageStore, memoryStore, type Store } from '../storage';
import { checkRepo, pullLatest, pushExport, SyncError, type SyncSettings } from '../storage/sync';
import { browserDeps, lastBackup, loadSettings, pending, saveSettings, whenText } from './backup';
import {
  allTicked, buildLog, changeSet, endEarly, exerciseOf, hasLoad, loadAt, needsAnswer, newDraft, parseDraft, pendingWork, singleKey, tickedCount, tickTo, totalSets, withExercise, withoutExercise,
  type Answer, type SessionDraft,
} from './draft';
import { liveItems, type LiveItem } from './live';
import { APP_VERSION } from '../version';
import { readTextFile, shareOrDownload } from './io';
import {
  addDays,
  allDifferences,
  buildHistory,
  clockText,
  contextFor,
  dayName,
  didText,
  displayName,
  isOpen,
  kg,
  LONGEST_CLOCK_MIN,
  lastSessionOfDay,
  loadRange,
  midName,
  minutesSince,
  openSession,
  outcomeLine,
  planLiftText,
  plannedText,
  prettyDate,
  rangeText,
  recordOf,
  sessionCheckDue,
  sessionRemoval,
  sessionsFrom,
  stateAtInsert,
  stateBeforeSession,
  stateDiff,
  weekdayName,
  type History,
  type RecordView,
  type SessionGroup,
} from './model';
import { fitUndo } from './undo';
import { renderApp } from './view';

const cfg = PROGRAMME_CONFIG;
const BASE = INITIAL_STATE;
/** §11A: the first day a session can be added. */
const FIRST_DATE: IsoDate = cfg.mesocycles[0]!.start;
/** §5.5: the one drop-jump box (SPEC_QUESTIONS Q32). */
const BOX_CM = 51;

function isoToday(): IsoDate {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pickStore(): Store {
  try {
    const s = window.localStorage;
    s.getItem('probe');
    return localStorageStore(s);
  } catch {
    return memoryStore();
  }
}

const store = pickStore();

// ---------------------------------------------------------------------
// preferences kept on the phone; not engine state
// ---------------------------------------------------------------------

function pref(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function setPref(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* preference only */
  }
}

/** The sets ticked so far (draft.ts). A key of its own: never in the state, the log, an export or the backup. */
const DRAFT_KEY = 'acro-base-sc/draft';
setPref('acro-base-sc/ticks', null); // kept by releases before 4.0

/** The next session's day as switched, so a reload shows the same day. */
function rememberDay(date: string, day: SessionDay | undefined): void {
  setPref(`acro-base-sc/day/${date}`, day === undefined ? null : String(day));
}
function recallDay(date: string): SessionDay | undefined {
  const v = pref(`acro-base-sc/day/${date}`);
  return v === '1' ? 1 : v === '2' ? 2 : undefined;
}

/** §9: the earlier session made live by Carry on, as "<session id>@<date>". */
const CARRY_KEY = 'acro-base-sc/carry';
function carryKey(g: SessionGroup): string {
  return `${g.id}@${g.date}`;
}

const root = document.getElementById('app');
if (!root) throw new Error('#app missing');

const app: App = {
  state: store.load() ?? INITIAL_STATE,
  today: isoToday(),
  screen: { kind: 'today' },
  edit: null,
  carry: pref(CARRY_KEY),
  startToday: false,
  historyView: 'sessions',
  restReason: undefined,
  showEarlier: false,
  draft: parseDraft(pref(DRAFT_KEY)),
  unsaved: null,
  undo: null,
  closing: null,
  lost: null,
  focus: null,
  open: new Set(),
  forms: new Map(),
  errors: new Map(),
  sheet: null,
  offlineReady: false,
  banner: null,
  lastExport: null,
  backup: { settings: loadSettings(), status: '' },
};

function setCarry(g: SessionGroup | null): void {
  app.carry = g ? carryKey(g) : null;
  setPref(CARRY_KEY, app.carry);
}

// ---------------------------------------------------------------------
// history and sessions, cached per state object
// ---------------------------------------------------------------------

interface Cached { h: History; sessions: SessionGroup[]; records: Map<string, RecordView> }
const caches = new WeakMap<State, Cached>();
function cachedFor(state: State): Cached {
  let c = caches.get(state);
  if (!c) {
    const h = buildHistory(BASE, state, cfg);
    c = { h, sessions: sessionsFrom(h, cfg), records: new Map() };
    caches.set(state, c);
  }
  return c;
}
const history = (): History => cachedFor(app.state).h;
const sessions = (): SessionGroup[] => cachedFor(app.state).sessions;
function recordIn(state: State, g: SessionGroup): RecordView {
  const c = cachedFor(state);
  let v = c.records.get(g.id);
  if (!v) {
    v = recordOf(c.h, BASE, state, cfg, g);
    c.records.set(g.id, v);
  }
  return v;
}
const recordOfGroup = (g: SessionGroup): RecordView => recordIn(app.state, g);
const findSession = (id: string): SessionGroup | undefined => sessions().find((g) => g.id === id);

// ---------------------------------------------------------------------
// what Today shows (ui_spec §3, §4.4, §9)
// ---------------------------------------------------------------------

/** The session being logged: today's open session, or an earlier one carried on. */
function liveGroup(): SessionGroup | undefined {
  const g = openSession(sessions(), app.today);
  if (!g) return undefined;
  if (g.date === app.today || app.carry === carryKey(g)) return g;
  return undefined;
}

/** §9: an earlier session still open and not carried on. */
function unfinishedGroup(): SessionGroup | undefined {
  const g = openSession(sessions(), app.today);
  return g && g.date < app.today && app.carry !== carryKey(g) ? g : undefined;
}

function doneTodayGroup(): SessionGroup | undefined {
  return sessions().filter((g) => g.date === app.today && g.end !== undefined).at(-1);
}

/** Ticks, forms and focus key: the date and the session's place among that date's sessions. */
function sessionKey(date: IsoDate, g?: SessionGroup): string {
  const ofDate = sessions().filter((x) => x.date === date);
  const i = g ? ofDate.indexOf(g) : ofDate.length;
  return `${date}#${i}`;
}

function nextDay(): SessionDay {
  return app.day ?? recallDay(app.today) ?? defaultDay(app.state);
}

/** When a session was started: its own entry, else the draft's. */
function startOf(g: SessionGroup | undefined): string | undefined {
  const start = g?.start?.item.log;
  const at = start && start.kind === 'session_start' ? start.at : undefined;
  return at && Number.isFinite(Date.parse(at)) ? at : undefined;
}
const minutesOpen = (at: string | undefined): number => (at ? (Date.now() - Date.parse(at)) / 60_000 : 0);

/** The draft of a session started with nothing in the log yet: today's, or one still running past midnight. */
function begunDraft(): SessionDraft | undefined {
  const d = app.draft;
  if (!d || d.begunAt === undefined || sessions().some((g) => sessionKey(g.date, g) === d.key)) return undefined;
  return d.date === app.today || (d.date < app.today && minutesOpen(d.begunAt) <= LONGEST_CLOCK_MIN) ? d : undefined;
}

function computeLive(): { todayState: TodayState; live: LiveView } {
  const g = liveGroup();
  if (g) {
    const day = g.day ?? 1;
    const at = startOf(g);
    return { todayState: 'live', live: { date: g.date, day, session: prescribe(app.state, cfg, g.date, day), group: g, begun: false, ...(at ? { startedAt: at } : {}), steps: g.steps, carried: g.date !== app.today, stale: minutesOpen(at) > LONGEST_CLOCK_MIN, key: sessionKey(g.date, g) } };
  }
  const blocked = unfinishedGroup() !== undefined;
  const begun = blocked ? undefined : begunDraft();
  if (begun) return { todayState: 'next', live: { date: begun.date, day: begun.day, session: prescribe(app.state, cfg, begun.date, begun.day), begun: true, startedAt: begun.begunAt, steps: [], carried: begun.date !== app.today, stale: minutesOpen(begun.begunAt) > LONGEST_CLOCK_MIN, key: begun.key } };
  const done = !blocked && !app.startToday && (app.closing !== null || doneTodayGroup() !== undefined);
  const day = done ? defaultDay(app.state) : nextDay();
  const live: LiveView = { date: app.today, day, session: prescribe(app.state, cfg, app.today, day), begun: false, steps: [], carried: false, stale: false, key: sessionKey(app.today) };
  return { todayState: blocked ? 'blocked' : done ? 'done' : 'next', live };
}

/** Today's exercises in order, with their specs. */
function itemsOf(live: LiveView): LiveItem[] {
  if (live.session.kind !== 'session') return [];
  return liveItems(live.session, live.steps, app.draft?.key === live.key ? app.draft : null, live.date, cfg, app.state.depth_jump.height_cm ?? undefined);
}

// ---------------------------------------------------------------------
// the draft (design_scheme_v1_0.md §9)
// ---------------------------------------------------------------------

function setDraft(d: SessionDraft | null): void {
  const kept = app.draft;
  app.draft = d;
  if (keepDraft() || app.unsaved) return;
  app.unsaved = { kept };
  // Said once per failure. The step being taken draws the screen first; if it does not, this does.
  tellUnsaved = true;
  queueMicrotask(() => { if (tellUnsaved) render(); });
}
let tellUnsaved = false;

/** Puts the draft on screen on the phone, all of it. True when the phone has it. */
function keepDraft(): boolean {
  try {
    if (app.draft) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(app.draft));
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    return false;
  }
  app.unsaved = null;
  tellUnsaved = false;
  return true;
}
function retryDraft(): void {
  app.sheet = keepDraft() ? null : { kind: 'unsaved', retry: retryDraft, draft: true };
  render();
}

/** The live session's draft. `begin` starts the session now if nothing has yet. */
function draftFor(live: LiveView, begin = true): SessionDraft {
  const d = app.draft?.key === live.key ? app.draft : newDraft(live.key, live.date, live.day);
  return d.begunAt === undefined && begin ? { ...d, begunAt: live.startedAt ?? new Date().toISOString() } : d;
}

/** Lets go of a draft whose session can no longer take it, and says so if sets were ticked. */
function tidyDraft(): void {
  const d = app.draft;
  if (!d) return;
  const g = sessions().find((x) => sessionKey(x.date, x) === d.key);
  if (g ? isOpen(g, app.today) : begunDraft() !== undefined || (d.begunAt === undefined && d.date === app.today)) return;
  const n = tickedCount(d);
  if (n && !g?.end) app.lost = `You ticked ${n} ${n === 1 ? 'set' : 'sets'} on ${weekdayName(d.date)} that never reached the log, and that session is closed now. If you did the work, add it from History.`;
  setDraft(null);
}

// ---------------------------------------------------------------------
// state changes
// ---------------------------------------------------------------------

/**
 * Every change to the state goes through here. It is saved first: if the
 * phone refuses, the state on screen stays the stored one, the athlete is
 * told, and trying again starts from the same place, so nothing can be
 * logged twice (ui_spec_v1_13.md §54). Callers go on only when it says true.
 */
function setState(next: State, retry: () => void): boolean {
  if (!trySave(next)) {
    app.sheet = { kind: 'unsaved', retry };
    render();
    return false;
  }
  app.state = next;
  app.banner = null;
  requestBackup();
  return true;
}
function trySave(next: State): boolean {
  try {
    store.save(next);
    return true;
  } catch {
    return false;
  }
}

/**
 * §5.5 and §13A: one drop-jump box. If the stored height is not 51 cm,
 * log it once as a depth-jump height entry (engine A.23); the export
 * shows it like any other entry.
 */
function ensureBox(): void {
  if (app.state.depth_jump.height_cm === BOX_CM) return;
  try {
    const next = update(app.state, { kind: 'depth_jump_height', date: app.today, height_cm: BOX_CM }, cfg).state;
    // The app put this in, not the athlete: a phone that will not save is told of at the first thing they log.
    if (!trySave(next)) return;
    app.state = next;
    requestBackup();
  } catch {
    /* a state the engine refuses is shown as it is; the box text falls back to none */
  }
}

/** Says aloud what can be undone; the capsule itself is drawn with the page (undo.ts). */
const spoken = document.createElement('div');
spoken.className = 'vh';
spoken.setAttribute('role', 'status');
document.body.append(spoken);
let undoTimer: ReturnType<typeof setTimeout> | undefined;
const UNDO_MS = 6_000;

const canUndo = (): boolean => app.undo !== null && app.undo.state === app.state;

/** Offers one step back, with the next redraw: in the page for 6 seconds, then in the session sheet for as long as nothing else has changed. */
function offerUndo(label: string, run: () => boolean, about: 'set' | 'other' = 'other'): void {
  const u: Undo = { label, run, about, at: Date.now(), faded: false, own: false, state: app.state };
  app.undo = u;
  spoken.textContent = `You can undo: ${label}`;
  if (undoTimer) clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    u.faded = true;
    // It fades where it is and keeps its place, so nothing beside it moves.
    if (app.undo === u) for (const e of document.querySelectorAll('button.undo-cap')) e.classList.add('gone');
  }, UNDO_MS);
}

function undo(): void {
  const u = app.undo;
  app.undo = null;
  app.sheet = null;
  if (u && u.state === app.state && !u.run()) {
    app.undo = u;
    return;
  }
  render();
}

/** Everything one tap on Today can move, so one undo puts all of it back. */
function snapshot(): () => boolean {
  const { state, draft, focus, day, startToday, carry, closing } = app;
  const today = app.today;
  return () => {
    if (app.state !== state && !setState(state, undo)) return false;
    setDraft(draft);
    app.focus = focus;
    app.startToday = startToday;
    app.closing = closing;
    app.carry = carry;
    setPref(CARRY_KEY, carry);
    if (day === undefined) delete app.day;
    else app.day = day;
    rememberDay(today, day);
    return true;
  };
}
const lower = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);

/**
 * Live logging (ui_spec §4.1): logging the first item of the next session
 * starts it, saving the plan as shown (A.27) and the time it was started.
 * Entries carry the session's date, so a session carried on from yesterday
 * keeps its own (§9). When nothing is left the session finishes itself
 * (ui_spec_v1_13.md §46), in the same step, so one undo takes back both.
 */
function logLive(logs: AnyLog[], label: string, back = snapshot()): boolean {
  const { todayState, live } = computeLive();
  if (todayState !== 'live' && todayState !== 'next') return false;
  const draft = draftFor(live);
  let s = app.state;
  try {
    if (!live.group && live.session.kind === 'session') {
      s = update(s, { kind: 'session_start', date: live.date, day: live.session.day, at: draft.begunAt!, plan: planSnapshot(live.session, cfg) }, cfg).state;
    }
    for (const l of logs) s = update(s, l, cfg).state;
    s = endIfComplete(s, live.date, live.key);
  } catch (e) {
    app.banner = `Not logged: ${errorText(e)}`;
    app.sheet = null;
    render();
    return false;
  }
  if (!trySave(s)) {
    // Back to before the tap, so the same tap can be made again.
    back();
    app.sheet = { kind: 'unsaved', retry: () => void logLive(logs, label, back) };
    render();
    return false;
  }
  closeForms();
  let next = draft;
  for (const l of logs) {
    const slot = slotOfLog(l);
    if (slot !== undefined && l.kind !== 'single' && l.kind !== 'single_skipped') next = withoutExercise(next, slot);
    if (l.kind === 'single') next = withoutSingle(next, l.lift);
  }
  const slot = logs.map(slotOfLog).filter((x) => x !== undefined).at(-1);
  app.focus = slot !== undefined ? { key: live.key, after: slot } : null;
  app.startToday = false;
  // The session's day is fixed by its start; a later session today offers the rotation's day again.
  if (!live.group) {
    delete app.day;
    rememberDay(app.today, undefined);
  }
  app.state = s;
  app.banner = null;
  requestBackup();
  const g = sessions().find((x) => sessionKey(x.date, x) === live.key);
  if (g?.end) finished(g);
  else {
    setDraft(next);
    // A session that ran past midnight before its first entry stays the live one.
    if (g && g.date < app.today) setCarry(g);
  }
  app.sheet = null;
  offerUndo(label, back);
  render();
  showNext();
  return true;
}
function withoutSingle(d: SessionDraft, lift: string): SessionDraft {
  const { [singleKey(lift)]: _gone, ...exercises } = d.exercises;
  void _gone;
  return { ...d, exercises };
}

/** Adds the one session_end when every planned item is logged or skipped. */
function endIfComplete(s: State, date: IsoDate, key: string): State {
  const ofDate = cachedFor(s).sessions.filter((x) => x.date === date);
  const g = ofDate[Number(key.split('#')[1])];
  if (!g || g.end || recordIn(s, g).rows.some((r) => r.status === 'not_logged')) return s;
  return update(s, endEntry(g), cfg).state;
}

/** ui_spec_v1_13.md §47: the end. Minutes only when they can be a session's length: not past 150, and not carried on from another day. */
function endEntry(g: SessionGroup): AnyLog {
  const at = new Date();
  const minutes = g.date === app.today && minutesOpen(startOf(g)) <= LONGEST_CLOCK_MIN ? minutesSince(startOf(g), at.getTime()) : undefined;
  return { kind: 'session_end', date: g.date, day: g.day ?? 1, at: at.toISOString(), ...(minutes !== undefined ? { minutes } : {}) };
}

/** What the screen lets go of once a session has ended. */
function finished(g: SessionGroup): void {
  if (app.carry === carryKey(g)) setCarry(null);
  setDraft(null);
  app.focus = null;
  app.closing = g.id;
  app.startToday = false;
}

/** Half-typed sheets and messages belong to the step just taken. */
function closeForms(): void {
  app.forms.clear();
  app.errors.clear();
  app.lost = null;
}

/**
 * After a log, or when an exercise is opened: the whole page from its top, map
 * included, when the set being done is in view there; else the open exercise
 * comes to the top of the screen (ui_spec_v1_13.md §45).
 */
function showNext(): void {
  if (app.screen.kind !== 'today') return;
  window.scrollTo({ top: 0 });
  const now = document.querySelector(DOING);
  if (!now) return;
  // The row of what is done stays in view if it can: undo sits in it.
  for (const row of ['.done-row', '.live']) {
    if (now.getBoundingClientRect().bottom <= clearView()[1]) return;
    document.querySelector(row)?.scrollIntoView({ block: 'start' });
  }
  showDoing();
}
const DOING = '.live .answer, .live .set.now';
/** The part of the screen nothing floats over, from below the status bar to above the tab bar, wherever they are on this phone. */
function clearView(): [number, number] {
  return [parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0, (document.querySelector('.tabs')?.getBoundingClientRect().top ?? window.innerHeight) - 12];
}
/** After a tick only as much scrolling as it takes to see the next set, with the rest row above it if both fit. */
function showDoing(): void {
  const now = document.querySelector(DOING);
  if (!now) return;
  const [from, to] = clearView();
  const { top, bottom } = now.getBoundingClientRect();
  const rest = now.previousElementSibling?.matches('.restrow') ? now.previousElementSibling.getBoundingClientRect().top : top;
  const start = bottom - rest <= to - from ? rest : top;
  if (start < from || bottom - start > to - from) window.scrollBy({ top: start - from });
  else if (bottom > to) window.scrollBy({ top: bottom - to });
}

// ---------------------------------------------------------------------
// ticking sets (design_scheme_v1_0.md §7, §9)
// ---------------------------------------------------------------------

function itemNow(slot: string): { live: LiveView; item: LiveItem } | undefined {
  const { todayState, live } = computeLive();
  if (todayState !== 'live' && todayState !== 'next') return undefined;
  const item = itemsOf(live).find((i) => i.slot === slot);
  return item ? { live, item } : undefined;
}

function rested(d: SessionDraft, slot: string, at: string): SessionDraft {
  const out: SessionDraft = { ...d, lastTickAt: at, lastTickSlot: slot };
  delete out.lead;
  return out;
}

/** Tick every set up to `index` (ui_spec_v1_13.md §43). The last one logs the exercise, or opens its question. */
function tickSets(slot: string, index: number): void {
  const now = itemNow(slot);
  const spec = now?.item.spec;
  if (!now || !spec || now.item.state !== 'todo') return;
  const { live, item } = now;
  const back = snapshot();
  const draft = draftFor(live);
  const ex = exerciseOf(draft, slot);
  if (hasLoad(spec) && loadAt(spec, ex, ex.sets.length) === null) {
    app.sheet = { kind: 'change', slot, index: ex.sets.length, tick: true };
    pendingTick = index;
    render();
    return;
  }
  const at = new Date().toISOString();
  const next = tickTo(spec, ex, index, at);
  const n = next.sets.length;
  const from = ex.sets.length + 1;
  if (n < from) return;
  const all = totalSets(spec, next);
  const which = all === 1 ? '' : n > from ? ` sets ${from} to ${n}` : ` set ${n}`;
  const label = `${item.name}${which}`;
  setDraft(rested(withExercise(draft, slot, next), slot, at));
  app.focus = { key: live.key, open: slot };
  app.errors.delete(`answer|${slot}`);
  app.sheet = null;
  app.lost = null;
  if (allTicked(spec, next) && !needsAnswer(spec)) {
    const b = buildLog(spec, next);
    if (b.ok) {
      const rest = { at, slot };
      if (logLive([b.log], label, back) && app.draft) setDraft(rested(app.draft, rest.slot, rest.at));
      else return;
      render();
      showNext();
    }
    return;
  }
  offerUndo(label, back, 'set');
  render();
  showDoing();
}
/** The set to tick up to once a first weight has been chosen. */
let pendingTick: number | null = null;

function changeDraftSet(slot: string, index: number, v: FormValues, tick: boolean): void {
  const now = itemNow(slot);
  const spec = now?.item.spec;
  if (!now || !spec) return;
  const fk = `change|${slot}|${index}`;
  const range = loadRange(slot, cfg);
  if (v.load == null) app.errors.set(fk, 'Enter the weight.');
  else if (range && (v.load < range[0] || v.load > range[1])) app.errors.set(fk, rangeText(range));
  else if (v.reps == null && v.shown?.reps != null) app.errors.set(fk, 'Enter the reps.');
  else {
    // Changing a weight before Start is not starting: it waits with the screen.
    const draft = draftFor(now.live, false);
    const ex = exerciseOf(draft, slot);
    app.errors.delete(fk);
    const back = snapshot();
    app.sheet = null;
    // Only a field the athlete changed becomes their choice; the others go on as they were, following the plan if they did.
    const chosen = { ...(v.load !== v.shown?.load ? { load: v.load } : {}), ...(v.reps != null && v.reps !== v.shown?.reps ? { reps: v.reps } : {}) };
    const any = Object.keys(chosen).length > 0;
    if (!any && !tick) return render();
    if (any) setDraft(withExercise(draft, slot, changeSet(spec, ex, index, chosen)));
    if (!tick) {
      app.focus = { key: now.live.key, open: slot };
      offerUndo(`${now.item.name} set ${index + 1} change`, back, 'set');
      render();
      return showDoing();
    }
    app.focus = { key: now.live.key, open: slot };
    if (tick) return tickSets(slot, pendingTick ?? index);
  }
  render();
}

function setAnswer(slot: string, patch: Answer, redraw: boolean): void {
  const { live } = computeLive();
  const d = draftFor(live, false);
  const ex = exerciseOf(d, slot);
  setDraft(withExercise(d, slot, { answer: { ...ex.answer, ...patch } }));
  app.errors.delete(`answer|${slot}`);
  if (redraw) {
    render();
    showDoing();
  }
}

/** Write the exercise from its draft. */
function logIt(slot: string, patch: Answer = {}, zeroOk = false): void {
  const now = itemNow(slot);
  const spec = now?.item.spec;
  if (!now || !spec) return;
  const back = snapshot();
  const ex = exerciseOf(app.draft, slot);
  const given = { ...ex, answer: { ...ex.answer, ...patch } };
  const b = buildLog(spec, given);
  if (!b.ok) {
    app.errors.set(`answer|${slot}`, b.error);
    render();
    showDoing();
    return;
  }
  if ('last_set' in b.log && b.log.last_set?.reps === 0 && !zeroOk) {
    setAnswer(slot, patch, false);
    app.sheet = { kind: 'zero', slot };
    render();
    return;
  }
  logLive([b.log], now.item.name, back);
}

/** What the entry being answered would do to the max, or null while it is not complete. */
function previewAnswer(slot: string): string | null {
  const spec = itemNow(slot)?.item.spec;
  const b = spec ? buildLog(spec, exerciseOf(app.draft, slot)) : undefined;
  return b?.ok ? previewLift(b.log) : null;
}

let pendingCorrection: { correction: CorrectionLog } | null = null;

/** Plain lines for what a correction changes (ui_spec §7). */
function changeLines(actions: CorrectionAction[]): string[] {
  const h = history();
  const name = (log: AnyLog): string => {
    const slot = 'slot' in log ? log.slot : 'lift' in log ? log.lift : log.kind === 'cmj' ? 'cmj' : log.kind === 'phase_test' ? 'phase_test' : '';
    return slot ? displayName(String(slot), cfg) : didText(log, cfg);
  };
  const out: string[] = [];
  for (const a of actions) {
    if (a.op === 'insert') {
      if (a.entry.kind === 'session_start' || a.entry.kind === 'session_end') continue;
      out.push(`${prettyDate(a.entry.date)} · ${name(a.entry)}: add ${didText(a.entry, cfg)}`);
      continue;
    }
    const before = h.steps.find((s) => sameTarget(s.item.origin, a.target))?.item.log;
    if (!before) {
      out.push('An entry that no longer exists');
      continue;
    }
    if (a.op === 'remove') out.push(`${prettyDate(before.date)} · ${name(before)}: remove ${didText(before, cfg)}`);
    else out.push(`${prettyDate(before.date)} · ${name(before)}: ${didText(before, cfg)} → ${didText(a.entry, cfg)}`);
  }
  return out;
}

function previewCorrection(on: IsoDate, actions: CorrectionAction[], changes?: string[], removing = false): void {
  const correction: CorrectionLog = { kind: 'correction', date: app.today, on, actions };
  try {
    const r = amend(BASE, app.state, correction, cfg);
    pendingCorrection = { correction };
    app.sheet = { kind: 'preview', changes: changes ?? changeLines(actions), effects: stateDiff(app.state, r.state, cfg, app.today), ...(removing ? { removing } : {}) };
  } catch (e) {
    pendingCorrection = null;
    app.sheet = { kind: 'preview', changes: [], effects: [], error: e instanceof AmendError || e instanceof Error ? e.message : String(e) };
  }
  render();
}

function saveCorrection(note: string): void {
  if (!pendingCorrection) return;
  const correction: CorrectionLog = { ...pendingCorrection.correction, ...(note ? { note } : {}) };
  const prev = app.state;
  const prevScreen = app.screen;
  const editing = app.edit;
  try {
    const r = amend(BASE, app.state, correction, cfg);
    if (!setState(r.state, () => saveCorrection(note))) return;
    pendingCorrection = null;
    app.sheet = null;
    app.edit = null;
    closeForms();
    // Back to the record after an edit; to History when the session was removed (render finds it gone) or a missed one was added.
    if (editing?.kind === 'add') app.screen = { kind: 'history' };
    offerUndo('the change', () => {
      if (!setState(prev, undo)) return false;
      app.screen = prevScreen;
      return true;
    });
    render();
    if (prevScreen.kind !== 'today') window.scrollTo({ top: 0 });
  } catch (e) {
    app.sheet = { kind: 'preview', changes: [], effects: [], error: e instanceof Error ? e.message : String(e) };
    render();
  }
}

// ---------------------------------------------------------------------
// Add a missed session (ui_spec §11A)
// ---------------------------------------------------------------------

function rotationDayOn(date: IsoDate): SessionDay {
  try {
    return defaultDay(stateAtInsert(BASE, app.state.log, cfg, date));
  } catch {
    return defaultDay(app.state);
  }
}

type Adding = Extract<Editing, { kind: 'add' }>;
function addView(sc: Adding): AddView {
  const rotationDay = rotationDayOn(sc.date);
  const dayLines = { 1: '', 2: '' } as Record<SessionDay, string>;
  for (const d of [1, 2] as SessionDay[]) {
    if (d === rotationDay) dayLines[d] = `Next in your rotation on ${prettyDate(sc.date)}`;
    else {
      const last = lastSessionOfDay(sessions(), d, sc.date);
      dayLines[d] = last ? `Your last was ${prettyDate(last.date)}` : 'None logged before this date';
    }
  }
  const at = (d: SessionDay): string => {
    const s = prescribe(app.state, cfg, sc.date, d);
    return (s.kind === 'session' && dayName(planSnapshot(s, cfg), cfg)) || `Day ${d}`;
  };
  const v: AddView = { rotationDay, dayTitles: { 1: at(1), 2: at(2) }, dayLines, existing: sessions().filter((g) => g.date === sc.date), firstDate: FIRST_DATE };
  if (sc.step === 2) {
    try {
      const s = prescribe(stateAtInsert(BASE, app.state.log, cfg, sc.date), cfg, sc.date, sc.day);
      if (s.kind === 'session') v.plan = planSnapshot(s, cfg);
    } catch (e) {
      app.banner = `Can't rebuild the plan for that date: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  return v;
}

function setDrafts(drafts: Draft[]): void {
  if (app.edit) app.edit = { ...app.edit, drafts };
}
const currentDrafts = (): Draft[] => app.edit?.drafts ?? [];

/** The rows of the session being changed or added. */
function editView(add: AddView | undefined): Ctx['edit'] {
  const e = app.edit;
  if (!e) return undefined;
  if (e.kind === 'edit') {
    const g = findSession(e.id);
    if (!g) return undefined;
    const v = recordOfGroup(g);
    return { title: titleOf(v), date: g.date, rows: v.rows, drafts: e.drafts };
  }
  const plan = add?.plan;
  const items = plan ? [...(plan.pre.includes('cmj') ? [{ slot: 'cmj', name: 'Jump test', block: 0 }] : []), ...plan.items] : [];
  return { title: add?.dayTitles[e.day] ?? `Day ${e.day}`, date: e.date, rows: items.map((item) => ({ item, status: 'not_logged' as const, twice: false })), drafts: e.drafts };
}

/** Asks in a sheet, and waits. Closing the sheet is a no. */
function ask(title: string, text: string, yes: string, no = 'Cancel'): Promise<boolean> {
  return new Promise((resolve) => {
    app.sheet = { kind: 'ask', title, text, yes, no, answer: (ok) => {
      app.sheet = null;
      render();
      resolve(ok);
    } };
    render();
  });
}

/**
 * Closes the sheet on top. What is under it, a session being edited or added,
 * shows again; closing that one asks first if anything would be lost.
 */
function closeSheet(): void {
  const s = app.sheet;
  if (s?.kind === 'ask') return s.answer(false);
  pendingCorrection = null;
  if (s) {
    app.errors.clear();
    app.sheet = null;
    return render();
  }
  if (!app.edit) return render();
  if (!app.edit.drafts.length) {
    app.edit = null;
    return render();
  }
  void ask('Discard the changes?', app.edit.kind === 'add' ? 'What you have entered is not saved.' : 'The changes you have not saved go. The log stays as it is.', 'Discard', 'Keep editing').then((ok) => {
    if (!ok) return;
    app.edit = null;
    closeForms();
    render();
  });
}

const titleOf = (v: RecordView): string => (v.plan && dayName(v.plan, cfg)) || (v.day !== undefined ? `Day ${v.day}` : 'Session');

// ---------------------------------------------------------------------
// render
// ---------------------------------------------------------------------

/** Move to a screen, from its top. */
function goTo(screen: Screen): void {
  app.screen = screen;
  app.edit = null;
  app.sheet = null;
  app.lastExport = null;
  app.banner = null;
  if (app.undo?.faded) app.undo.own = false;
  render();
  window.scrollTo({ top: 0 });
}

/** What a sheet is about. The 0 reps question belongs to the correction it came from. */
function sheetKey(s: App['sheet']): string {
  if (!s) return '';
  const about = s as { slot?: string; index?: number; to?: string; lift?: string; date?: string; id?: string };
  return [s.kind === 'zero' ? 'correct' : s.kind, about.slot, about.index, about.to, about.lift, about.date, about.id].join('|');
}
let formsOf = '';
/** What is typed in a sheet never outlives it: every sheet opens on what the draft or the log holds (ui_spec_v1_13.md §54). */
function dropWorkingValues(): void {
  const key = sheetKey(app.sheet);
  if (key === formsOf) return;
  formsOf = key;
  app.forms.clear();
  app.restReason = undefined;
}

function render(): void {
  tidyDraft();
  if (app.sheet?.kind === 'unsaved') tellUnsaved = false;
  else if (tellUnsaved && !app.sheet) {
    tellUnsaved = false;
    app.sheet = { kind: 'unsaved', retry: retryDraft, draft: true };
  }
  dropWorkingValues();
  const h = history();
  const groups = sessions();
  const { todayState, live } = computeLive();
  const unf = unfinishedGroup();
  const running = todayState === 'live' || live.begun;
  const done = todayState === 'done' ? (app.closing !== null ? findSession(app.closing) : undefined) ?? doneTodayGroup() : undefined;
  const items = todayState === 'live' || todayState === 'next' ? itemsOf(live) : [];
  const cmp = live.session.kind === 'session' && !running ? compared(live) : undefined;
  let record: Ctx['record'];
  const sc = app.screen;
  if (sc.kind === 'record') {
    const g = findSession(sc.id);
    if (g) record = { group: g, view: recordOfGroup(g), open: isOpen(g, app.today), from: sc.from };
    else app.screen = { kind: 'history' };
  }
  const add = app.edit?.kind === 'add' ? addView(app.edit) : undefined;
  const edit = editView(add);
  if (!edit) app.edit = null;
  // §20 (ui_spec_v1_4): the tendon question is asked at the start of every session, not the morning after.
  const sessionCheck = (todayState === 'live' || todayState === 'next') && live.session.kind === 'session' && sessionCheckDue(h, live.date) ? live.date : undefined;
  const finishFor = app.sheet?.kind === 'close' ? findSession(app.sheet.id) : done;
  const ctx: Ctx = {
    config: cfg,
    base: BASE,
    history: h,
    sessions: groups,
    todayState,
    live,
    ...(unf ? { unfinished: { group: unf, view: recordOfGroup(unf) } } : {}),
    ...(done ? { finished: { group: done, view: recordOfGroup(done) } } : {}),
    running,
    items: app.screen.kind === 'today' ? items : [],
    ...(record ? { shown: record.view } : done ? { shown: recordOfGroup(done) } : live.group ? { shown: recordOfGroup(live.group) } : {}),
    newSlots: new Set((cmp ?? (live.session.kind === 'session' ? compared(live) : undefined))?.added ?? []),
    ...(cmp && cmp.count ? { changes: cmp } : {}),
    ...(todayState === 'done' ? nextPlanOf(live) : {}),
    dayTitle,
    titleOf,
    leftOpen: (g) => (isOpen(g, app.today) ? 'Still open' : g.start && !g.end ? 'Left open' : ''),
    held: (slot) => { const from = cfg.slots[slot]?.hold_from_week; return from !== undefined && programmeWeek(cfg, app.today) >= from; },
    dayFacts: dayFacts(),
    eyebrow: (d) => { const c = contextFor(cfg, d); return `${prettyDate(d)}${c.week >= 1 && c.week <= c.total ? ` · Week ${c.week} of ${c.total}` : ''}`; },
    now: () => Date.now(),
    ...(record ? { record } : {}),
    ...(add ? { add } : {}),
    ...(edit ? { edit } : {}),
    ...(app.state.depth_jump.height_cm != null ? { boxCm: app.state.depth_jump.height_cm } : {}),
    ...(finishFor ? { finishView: finishView(finishFor) } : {}),
    ...(sessionCheck !== undefined ? { sessionCheck } : {}),
    tissueProtocol: !unf && (h.byDate.get(app.today) ?? []).some((st) => st.item.log.kind === 'tissue_check' && Object.values(st.item.log.scores).some((v) => (v ?? 0) > 3)),
    recordOf: recordOfGroup,
    isOpen: (g) => isOpen(g, app.today),
    rerender: render,
    setDay: (day) => {
      const back = snapshot();
      const { ticked, changed } = pendingWork(app.draft);
      const d = app.draft;
      app.day = day;
      rememberDay(app.today, day);
      app.focus = null;
      // A started session stays started; its ticks belong to the other day.
      if (d && d.key === live.key) setDraft(d.begunAt === undefined ? null : { v: 1, key: d.key, date: d.date, day, begunAt: d.begunAt, ...(d.warmup ? { warmup: d.warmup } : {}), exercises: {} });
      app.sheet = null;
      if (ticked.length || changed.length) offerUndo('switching day', back);
      render();
    },
    openSheet: (sheet) => {
      if (sheet.kind !== app.sheet?.kind) app.errors.clear();
      app.sheet = sheet;
      render();
    },
    start: () => {
      const back = snapshot();
      setDraft(draftFor(live));
      app.focus = null;
      app.lost = null;
      offerUndo('start', back);
      render();
      window.scrollTo({ top: 0 });
    },
    tickWarmup: () => {
      const back = snapshot();
      setDraft({ ...draftFor(live), warmup: new Date().toISOString() });
      app.focus = null;
      offerUndo('warm-up', back);
      render();
      showNext();
    },
    tickTo: tickSets,
    tickSingle: (slot) => {
      const back = snapshot();
      const at = new Date().toISOString();
      const d = draftFor(live);
      const k = singleKey(slot);
      setDraft(rested(withExercise(d, k, { sets: [{ at, load: null, reps: 1 }] }), slot, at));
      app.focus = { key: live.key, open: slot };
      offerUndo(`${displayName(slot, cfg)} test single`, back, 'set');
      render();
      showDoing();
    },
    logSingle: (slot) => {
      const k = singleKey(slot);
      const a = exerciseOf(app.draft, k).answer;
      if (a.value == null || a.rir === undefined) {
        app.errors.set(`answer|${k}`, a.value == null ? 'Enter the weight of the single.' : 'Choose how many reps you had left.');
        render();
        showDoing();
        return;
      }
      logLive([{ kind: 'single', lift: slot as LiftId, date: live.date, load: a.value, rir: a.rir }], `${displayName(slot, cfg)} test single`);
    },
    skipSingle: (slot) => void logLive([{ kind: 'single_skipped', date: live.date, lift: slot as LiftId }], 'skipping the test single'),
    setAnswer,
    changeSet: changeDraftSet,
    endEarly: (slot) => {
      const spec = items.find((i) => i.slot === slot)?.spec;
      if (!spec) return;
      const back = snapshot();
      const next = endEarly(spec, exerciseOf(app.draft, slot));
      setDraft(withExercise(draftFor(live), slot, next));
      app.focus = { key: live.key, open: slot };
      app.sheet = null;
      const b = needsAnswer(spec) ? undefined : buildLog(spec, next);
      if (b?.ok) return void logLive([b.log], displayName(slot, cfg), back);
      offerUndo('stopping there', back, 'set');
      render();
      showDoing();
    },
    oneMore: (slot) => {
      const d = draftFor(live);
      const ex = exerciseOf(d, slot);
      setDraft(withExercise(d, slot, { extra: (ex.extra ?? 0) + 1, answer: {} }));
      render();
      showDoing();
    },
    logIt,
    previewAnswer,
    skip: (slot, reason) => void logLive([{ kind: 'skip', slot, date: live.date, ...(reason ? { reason } : {}) }], `skipping ${midName(slot === 'cmj' ? 'Jump test' : displayName(slot, cfg))}`),
    swap: (log) => void logLive([log], `${displayName((log as { slot: string }).slot, cfg)} swap`),
    dropForTime: (slots) => {
      if (slots.length) logLive(slots.map((slot): AnyLog => ({ kind: 'skip', slot, date: live.date, reason: 'time' })), slots.length === 1 ? 'dropping 1' : `dropping ${slots.length}`);
    },
    buzz: restTarget,
    setBuzz: (slot, secs) => {
      setRestTarget(slot, secs);
      app.sheet = { kind: 'exercise', slot };
      render();
    },
    canUndo: canUndo(),
    undo,
    backUp: () => {
      if (!app.backup.settings) {
        app.sheet = { kind: 'savecopy' };
        render();
        return;
      }
      pending.set(true);
      void runBackup();
    },
    previewCorrection,
    saveCorrection,
    closeSheet,
    go: (tab) => goTo({ kind: tab }),
    setHistoryView: (v) => {
      app.historyView = v;
      goTo({ kind: 'history' });
    },
    openLift: (slot) => {
      const back = app.screen;
      goTo({ kind: 'lift', slot, back });
    },
    openRecord: (id) => {
      const s = app.screen;
      goTo({ kind: 'record', id, from: s.kind === 'today' ? 'today' : s.kind === 'record' ? s.from : 'history', ...(s.kind === 'lift' ? { back: s } : {}) });
    },
    back: () => {
      const s = app.screen;
      if (s.kind === 'lift') goTo(s.back);
      else if (s.kind === 'record') goTo(s.back ?? { kind: s.from });
    },
    startEdit: () => {
      if (app.screen.kind !== 'record') return;
      app.edit = { kind: 'edit', id: app.screen.id, drafts: [] };
      app.sheet = null;
      render();
    },
    setDraft: (d) => {
      setDrafts([...currentDrafts().filter((x) => x.slot !== d.slot), d]);
      closeForms();
      app.sheet = null;
      render();
    },
    dropDraft: (slot) => {
      setDrafts(currentDrafts().filter((x) => x.slot !== slot));
      app.sheet = null;
      render();
    },
    skipLeftInEdit: () => {
      if (!edit) return;
      const more = edit.rows.filter((x) => !x.step && !edit.drafts.some((d) => d.slot === x.item.slot)).map((x): Draft => {
        const entry: AnyLog = { kind: 'skip', slot: x.item.slot, date: edit.date };
        return { slot: x.item.slot, actions: [{ op: 'insert', entry }], after: entry };
      });
      setDrafts([...edit.drafts, ...more]);
      render();
    },
    removeSession: () => {
      const g = record?.group;
      if (g) previewCorrection(g.date, sessionRemoval(g), [`${prettyDate(g.date)} · ${titleOf(recordOfGroup(g))}, with everything logged in it`], true);
    },
    reviewEdit: () => {
      if (edit?.drafts.length) previewCorrection(edit.date, edit.drafts.flatMap((d) => d.actions));
    },
    openAdd: () => {
      const date = addDays(app.today, -1) < FIRST_DATE ? app.today : addDays(app.today, -1);
      app.edit = { kind: 'add', step: 1, date, day: rotationDayOn(date), separate: false, drafts: [] };
      app.sheet = null;
      render();
    },
    addDate: (date) => {
      const s = app.edit;
      if (s?.kind !== 'add') return;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < FIRST_DATE || date > app.today) {
        app.edit = { ...s, error: `Choose a day from ${prettyDate(FIRST_DATE)} up to today.` };
      } else {
        const { error: _drop, ...rest } = s;
        void _drop;
        app.edit = { ...rest, date, day: rotationDayOn(date), separate: false };
      }
      render();
    },
    addDay: (day) => {
      const s = app.edit;
      if (s?.kind === 'add') app.edit = { ...s, day };
      render();
    },
    addNext: () => {
      const s = app.edit;
      if (s?.kind !== 'add') return;
      app.edit = { ...s, step: 2, drafts: [] };
      render();
    },
    addToExisting: (id) => {
      app.screen = { kind: 'record', id, from: 'history' };
      app.edit = { kind: 'edit', id, drafts: [] };
      render();
    },
    addSeparate: () => {
      const s = app.edit;
      if (s?.kind === 'add') app.edit = { ...s, separate: true };
      render();
    },
    addBack: () => {
      const s = app.edit;
      if (s?.kind !== 'add') return;
      const back = (): void => {
        app.edit = { ...s, step: 1, drafts: [] };
        closeForms();
        render();
      };
      if (!s.drafts.length) return back();
      void ask('Discard the changes?', 'What you have entered is not saved.', 'Discard', 'Keep editing').then((ok) => ok && back());
    },
    reviewAdd: () => {
      const s = app.edit;
      if (s?.kind !== 'add') return;
      const v = addView(s);
      if (!v.plan) return;
      if (!s.drafts.length) return;
      // §11A: one correction: the start with the plan as shown, the entries in plan order, then the end.
      const order = ['cmj', ...v.plan.items.map((i) => i.slot)];
      const drafts = [...s.drafts].sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
      const actions: CorrectionAction[] = [
        { op: 'insert', entry: { kind: 'session_start', date: s.date, day: s.day, plan: v.plan } },
        ...drafts.flatMap((d) => d.actions),
        { op: 'insert', entry: { kind: 'session_end', date: s.date, day: s.day } },
      ];
      const skipped = drafts.filter((d) => d.after?.kind === 'skip').length;
      const doneN = drafts.length - skipped;
      const counts = [doneN ? `${doneN} done` : '', skipped ? `${skipped} skipped` : ''].filter(Boolean).join(', ');
      previewCorrection(s.date, actions, [`${prettyDate(s.date)} · ${lower(v.dayTitles[s.day])} added · ${counts}`]);
    },
    carryOn: () => {
      const g = unfinishedGroup();
      if (g) setCarry(g);
      render();
    },
    closeIt: () => {
      const g = unfinishedGroup();
      if (g) askToFinish(g);
    },
    retryDraft,
    startToday: () => {
      app.startToday = true;
      app.closing = null;
      app.sheet = null;
      app.day = undefined;
      render();
    },
    showEarlier: () => {
      app.showEarlier = true;
      render();
    },
    saveLength: (minutes) => {
      if (!done) return;
      const back = snapshot();
      try {
        if (!setState(update(app.state, { kind: 'session_length', date: done.date, day: done.day ?? 1, minutes }, cfg).state, () => ctx.saveLength(minutes))) return;
      } catch (e) {
        app.banner = `Not logged: ${errorText(e)}`;
      }
      app.sheet = null;
      offerUndo('the length', back);
      render();
    },
    skipRest: (slots, reason) => {
      const g = app.sheet?.kind === 'close' ? findSession(app.sheet.id) : undefined;
      if (!g) return;
      const back = snapshot();
      let s = app.state;
      try {
        for (const slot of slots) s = update(s, { kind: 'skip', slot, date: g.date, ...(reason ? { reason } : {}) }, cfg).state;
      } catch (e) {
        app.banner = `Not logged: ${errorText(e)}`;
        app.sheet = null;
        render();
        return;
      }
      finishSession(g, back, s);
    },
    doneFromSheet: (slot) => {
      const g = app.sheet?.kind === 'close' ? findSession(app.sheet.id) : undefined;
      if (!g) return;
      const back = snapshot();
      let s: State;
      try {
        s = update(app.state, { kind: 'fixed', slot, date: g.date, done: true }, cfg).state;
      } catch (e) {
        app.banner = `Not logged: ${errorText(e)}`;
        app.sheet = null;
        render();
        return;
      }
      const again = cachedFor(s).sessions.find((x) => x.id === g.id);
      if (again && !recordIn(s, again).rows.some((x) => x.status === 'not_logged')) return finishSession(g, back, s);
      if (!setState(s, () => { app.sheet = { kind: 'close', id: g.id }; ctx.doneFromSheet(slot); })) return;
      if (app.draft) setDraft(withoutExercise(app.draft, slot));
      offerUndo(displayName(slot, cfg), back);
      render();
    },
    backToSession: (slot) => {
      const g = app.sheet?.kind === 'close' ? findSession(app.sheet.id) : undefined;
      app.sheet = null;
      // The session left open becomes live again (Carry on).
      if (g && g.date < app.today) setCarry(g);
      app.screen = { kind: 'today' };
      const { live: now } = computeLive();
      app.focus = { key: now.key, open: slot };
      // In a pair, the one asked for takes the next turn.
      if (itemsOf(now).find((i) => i.slot === slot)?.pair) setDraft({ ...draftFor(now, false), lead: slot });
      render();
      showNext();
    },
    focusSlot: (slot) => {
      const it = items.find((i) => i.slot === slot);
      // In a pair, the one tapped takes the next turn.
      if (it?.pair) setDraft({ ...draftFor(live, false), lead: slot });
      app.focus = { key: live.key, open: slot };
      render();
      showNext();
    },
    saveSessionCheck: (forDate, above, scores) => {
      const prev = app.state;
      try {
        if (!setState(update(app.state, { kind: 'tissue_check', date: forDate, for_date: forDate, above_3: above, scores: scores ?? {} }, cfg).state, () => ctx.saveSessionCheck(forDate, above, scores))) return;
      } catch (e) {
        app.banner = `Not saved: ${e instanceof Error ? e.message : String(e)}`;
        render();
        return;
      }
      app.sheet = null;
      offerUndo('tendon check', () => setState(prev, undo));
      render();
    },
    openTm: (lift) => {
      app.sheet = { kind: 'tm', lift };
      render();
    },
    saveTm: (lift: LiftId, tm: number, note: string) => {
      const prev = app.state;
      try {
        const s = update(app.state, { kind: 'tm_override', date: app.today, lift, tm, ...(note ? { note } : {}) }, cfg).state;
        if (!setState(s, () => ctx.saveTm(lift, tm, note))) return;
        app.sheet = null;
        offerUndo(`${displayName(lift, cfg)} estimated max`, () => setState(prev, undo));
        render();
      } catch (e) {
        app.banner = `Not saved: ${e instanceof Error ? e.message : String(e)}`;
        render();
      }
    },
    finish: () => {
      const g = liveGroup();
      if (g) return askToFinish(g);
      // Started, with nothing in the log: there is nothing to close, so it goes back to before the start.
      const back = snapshot();
      setDraft(null);
      app.focus = null;
      app.sheet = null;
      offerUndo('closing', back);
      render();
    },
    exportNow: () => {
      void (async () => {
        try {
          const file = exportMarkdown(app.state, cfg, isoToday());
          const how = await shareOrDownload(file);
          app.lastExport = `${file.filename} ${how === 'shared' ? 'shared' : 'downloaded'}.`;
        } catch (e) {
          app.sheet = { kind: 'said', title: 'The export failed', text: errorText(e) };
        }
        render();
      })();
    },
    importFile: (file) => {
      void (async () => {
        const text = await readTextFile(file);
        const r = importMarkdown(text);
        if (!r.ok) {
          app.sheet = { kind: 'said', title: 'Nothing was changed', text: `Import refused, nothing changed: ${r.reason}.` };
          return render();
        }
        if (await ask('Replace what is on this phone?', `${file.name} takes the place of everything here. This cannot be undone except by importing another file.`, 'Replace it')) replaceState(r.state);
        render();
      })();
    },
    saveBackup: (settings: SyncSettings) => {
      void (async () => {
        setBackupStatus('Checking the repo…');
        try {
          await checkRepo(deps, settings);
        } catch (e) {
          setBackupStatus(errorText(e));
          return;
        }
        // Never let a blank or older phone overwrite a fuller backup (a wiped phone being set up again).
        let remote: string | null;
        try {
          remote = await pullLatest(deps, settings);
        } catch (e) {
          setBackupStatus(errorText(e));
          return;
        }
        const r = remote === null ? null : importMarkdown(remote);
        const here = app.state.log.length;
        if (r?.ok && r.state.log.length > here) {
          const there = r.state.log.length;
          if (await ask('Restore the backup?', `GitHub already has a backup with ${there} log entries; this phone has ${here}. Restore the backup onto this phone?`, 'Restore it', 'Do not restore')) {
            if (!replaceState(r.state, false)) return setBackupStatus('Nothing was changed on GitHub or on this phone.');
            saveSettings(settings);
            app.backup.settings = settings;
            backupError = null;
            pending.set(false);
            lastBackup.set(new Date().toISOString());
            render();
            return;
          }
          if (!(await ask('Overwrite the backup?', `The GitHub backup has ${there} entries and this phone ${here}. Older versions stay in the repo's history.`, 'Overwrite it'))) {
            setBackupStatus('Backup not set up. Nothing was changed on GitHub or on this phone.');
            return;
          }
        }
        saveSettings(settings);
        app.backup.settings = settings;
        backupError = null;
        pending.set(true);
        app.sheet = null;
        render();
        await runBackup();
      })();
    },
    backupNow: () => {
      pending.set(true);
      void runBackup();
    },
    restoreFromGitHub: () => {
      const s = app.backup.settings;
      if (!s) return;
      void (async () => {
        setBackupStatus('Fetching the backup…');
        let text: string | null;
        try {
          text = await pullLatest(deps, s);
        } catch (e) {
          setBackupStatus(errorText(e));
          return;
        }
        if (text === null) {
          setBackupStatus('Nothing backed up on GitHub yet.');
          return;
        }
        const r = importMarkdown(text);
        if (!r.ok) {
          app.sheet = { kind: 'said', title: 'Nothing was changed', text: `Restore refused, nothing changed: ${r.reason}.` };
        } else if (await ask('Replace what is on this phone?', `The backup on GitHub has ${r.state.log.length} log entries. It takes the place of everything here.`, 'Replace it')) {
          if (replaceState(r.state, false)) {
            pending.set(false);
            lastBackup.set(new Date().toISOString());
          }
        }
        render();
        refreshBackupStatus();
      })();
    },
    forgetBackup: () => {
      void ask('Remove the token?', 'Automatic backup stops on this phone until you paste a token again.', 'Remove it', 'Keep it').then((ok) => {
        if (!ok) return;
        saveSettings(null);
        app.backup.settings = null;
        backupError = null;
        render();
      });
    },
  };
  paint(renderApp(app, ctx, APP_VERSION));
  refreshBackupStatus();
  tickClocks();
  void syncWakeLock();
}

/** Puts a new page up. A sheet that was already open keeps its place and does not slide in again. */
let sheetShown: string | null = null;
function paint(page: HTMLElement): void {
  const was = document.querySelector<HTMLElement>('.sheet');
  const top = was?.scrollTop ?? 0;
  root!.replaceChildren(page);
  const sheet = root!.querySelector<HTMLElement>('.sheet');
  const name = sheet?.getAttribute('aria-label') ?? null;
  if (sheet) {
    if (was && sheetShown === name) sheet.scrollTop = top;
    else {
      if (!was) sheet.parentElement!.classList.add('enter');
      sheet.focus({ preventScroll: true });
    }
  }
  sheetShown = name;
  fitUndo();
}
window.addEventListener('resize', fitUndo);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (app.sheet || app.edit)) closeSheet();
});

/** What differs from the last session of the same day. */
function compared(live: LiveView): { date: IsoDate; lines: string[]; count: number; added: string[] } | undefined {
  if (live.session.kind !== 'session') return undefined;
  const last = lastSessionOfDay(sessions(), live.day, live.date);
  return last ? { date: last.date, ...allDifferences(planSnapshot(live.session, cfg), recordOfGroup(last), cfg) } : undefined;
}

/** "Front squat day", or "Day 1" when the plan has no single main lift. */
function dayTitle(day: SessionDay, date: IsoDate = app.today): string {
  const s = prescribe(app.state, cfg, date, day);
  return (s.kind === 'session' && dayName(planSnapshot(s, cfg), cfg)) || `Day ${day}`;
}

function dayFacts(): string {
  const last = [...sessions()].filter((g) => g.date <= app.today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).at(-1);
  return `${dayTitle(defaultDay(app.state))} is next in turn. ${last ? `Last session: ${last.day !== undefined ? `${lower(dayTitle(last.day))}, ` : ''}${prettyDate(last.date)}.` : 'No sessions yet.'}`;
}

function nextPlanOf(live: LiveView): Pick<Ctx, 'nextPlan'> {
  const s: SessionResult = live.session;
  if (s.kind !== 'session') return {};
  const plan = planSnapshot(s, cfg);
  const main = plan.items.find((i) => i.slot === 'front_squat' || i.slot === 'deadlift') ?? plan.items[0]!;
  return { nextPlan: { title: dayTitle(live.day), line: `About ${s.target_min} min, ${plan.items.length + (plan.pre.includes('cmj') ? 1 : 0)} exercises`, slot: main.slot, items: [...(plan.pre.includes('cmj') ? [{ slot: 'cmj', name: 'Jump test', block: 0 }] : []), ...plan.items] } };
}

// ---------------------------------------------------------------------
// live preview, finish (ui_spec §10, §14.3, §14.6)
// ---------------------------------------------------------------------

/** What logging this barbell set would do, computed by the engine without saving. */
function previewLift(log: AnyLog): string {
  try {
    const r = update(app.state, log, cfg);
    const o = r.outcome as BarbellOutcome | null;
    if (!o) return '';
    const step = { item: { origin: -1, log, corrections: [] }, entry: r.state.log[r.state.log.length - 1], explanation: r.explanation, outcome: o } as unknown as ReplayStep;
    const said = outcomeLine(step, cfg);
    let line = `If you log this: ${said.charAt(0).toLowerCase()}${said.slice(1)}`;
    if (log.kind === 'barbell' && log.mode === 'wave' && o.rule !== 'position1') {
      line += ` Next heavy week: ${kg(roundLoad(o.tm_after * cfg.wave.positions['3'].pct, cfg.equipment.barbell_round_kg))} kg.`;
    }
    return line;
  } catch (e) {
    return `Can't preview: ${e instanceof Error ? e.message : String(e)}`;
  }
}

/** A live session is open on Today (for the rest bar and the screen staying awake). */
function sessionOpen(): boolean {
  return app.screen.kind === 'today' && (liveGroup() !== undefined || begunDraft() !== undefined);
}

/** The date a lift is likely next done, for which block its next load comes from. */
function nextDateFor(lift: 'front_squat' | 'deadlift', day: SessionDay | undefined): string {
  const own = lift === 'front_squat' ? 1 : 2;
  if (day === undefined) return addDays(app.today, 1);
  if (day === own) return addDays(app.today, 7);
  return addDays(app.today, own === 2 ? 3 : 4);
}

/** Logged as done or not done, with no number needed: the engine's fixed items, without the tests. */
function isDoneOrNot(slot: string): boolean {
  const c = cfg.slots[slot];
  return slot !== 'cmj' && slot !== 'phase_test' && c !== undefined && !['A', 'B', 'C'].includes(c.cls) && !isCarrySlot(c);
}

function finishView(g: SessionGroup): FinishView {
  const rec = recordOfGroup(g);
  const unrecorded = rec.rows.filter((r) => r.status === 'not_logged').map((r) => ({ slot: r.item.slot, name: displayName(r.item.slot, cfg), plan: r.item.slot === 'cmj' ? (cfg.text?.cmj_when ?? 'Before the warm-up') : plannedText(r.item), quick: isDoneOrNot(r.item.slot) }));
  const end = g.end?.item.log;
  let minutes: number | undefined;
  if (end && end.kind === 'session_end') minutes = end.minutes;
  let moved: string[] = [];
  try {
    moved = stateDiff(stateBeforeSession(BASE, app.state.log, cfg, g), app.state, cfg, app.today).filter((l) => !/next session|good sessions|short sessions|no count running|no set cut short|Jump test|Drop height/.test(l));
  } catch {
    moved = [];
  }
  const next = (['front_squat', 'deadlift'] as const).map((lift) => `${displayName(lift, cfg)}: ${planLiftText(app.state, lift, cfg, nextDateFor(lift, g.day))}`);
  const mine = app.draft?.key === sessionKey(g.date, g) ? pendingWork(app.draft).ticked : [];
  const ticked = mine.map(([k, sets]) => ({ slot: k.replace('single:', ''), name: `${displayName(k.replace('single:', ''), cfg).split(',')[0]}${k.startsWith('single:') ? ' test single' : ''}`, sets })).filter((t) => unrecorded.some((u) => u.slot === t.slot));
  const v: FinishView = { unrecorded, finished: g.end !== undefined, moved, next, ticked };
  if (minutes !== undefined) v.minutes = minutes;
  const length = [...g.steps].reverse().find((s) => s.item.log.kind === 'session_length')?.item.log;
  if (length && length.kind === 'session_length') v.length = length.minutes;
  return v;
}

/** Closing asks about what is not logged first; with nothing left, it closes. */
function askToFinish(g: SessionGroup): void {
  if (recordOfGroup(g).rows.some((r) => r.status === 'not_logged') && !g.end) {
    app.sheet = { kind: 'close', id: g.id };
    render();
    return;
  }
  finishSession(g, snapshot());
}

/** One session_end per session; then the closing card, which asks for a copy (CLAUDE.md rule 7). */
function finishSession(g: SessionGroup, back: () => boolean, from: State = app.state): void {
  if (!g.end) {
    try {
      // What was skipped and the end are saved in one step, or not at all.
      if (!setState(update(from, endEntry(g), cfg).state, () => finishSession(g, back, from))) return;
    } catch (e) {
      app.banner = `Not logged: ${errorText(e)}`;
      app.sheet = null;
      render();
      return;
    }
  }
  closeForms();
  finished(findSession(g.id) ?? g);
  app.sheet = null;
  app.screen = { kind: 'today' };
  offerUndo('closing the session', back);
  render();
  window.scrollTo({ top: 0 });
}

// ---------------------------------------------------------------------
// rest timer, session clock, screen awake (ui_spec §14.5)
// ---------------------------------------------------------------------

/** The athlete's own reminder per exercise, in seconds; the programme sets no rests. The clock never shows it. */
function restTarget(slot: string): number {
  return Number(pref(`acro-base-sc/rest/${slot}`) ?? 0) || 0;
}
function setRestTarget(slot: string, secs: number): void {
  setPref(`acro-base-sc/rest/${slot}`, secs ? String(secs) : null);
}

/** The tick a buzz has already been given for. */
let buzzedFor: string | null = null;

/** Updates the times on screen in place, once a second. */
function tickClocks(): void {
  // Ticks the phone would not keep are saved as soon as it will. While something is being typed the marks go in place, so none of it is lost.
  if (app.unsaved && keepDraft()) {
    if (app.sheet?.kind === 'unsaved' && app.sheet.draft) app.sheet = null;
    if (!app.sheet && !(document.activeElement instanceof HTMLInputElement)) return render();
    for (const e of document.querySelectorAll('.unsaved, .unsaved-mark')) e.remove();
  }
  const now = Date.now();
  const d = app.draft;
  const el = d?.lastTickAt ? now - Date.parse(d.lastTickAt) : 0;
  const rest = document.querySelector('.rest-time');
  if (rest) rest.textContent = clockText(el);
  if (d?.lastTickAt && d.lastTickSlot && buzzedFor !== d.lastTickAt && rest) {
    const target = restTarget(d.lastTickSlot);
    if (target > 0 && el >= target * 1000) {
      buzzedFor = d.lastTickAt;
      // Reopened long after: too late to be a reminder.
      if (el < target * 1000 + 60_000) {
        try {
          navigator.vibrate?.([200, 100, 200]);
        } catch {
          /* not supported */
        }
      }
    }
  }
  const min = document.querySelector('.map-min');
  const at = min ? computeLive().live.startedAt : undefined;
  if (min) min.textContent = at ? `${Math.max(0, Math.floor((now - Date.parse(at)) / 60_000))} min` : '';
}
setInterval(tickClocks, 1000);

type WakeLockSentinelLike = { release: () => Promise<void>; addEventListener: (t: 'release', f: () => void) => void };
let wakeLock: WakeLockSentinelLike | null = null;
async function syncWakeLock(): Promise<void> {
  const want = sessionOpen() && document.visibilityState === 'visible';
  const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
  if (!wl) return;
  try {
    if (want && !wakeLock) {
      wakeLock = await wl.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } else if (!want && wakeLock) {
      const w = wakeLock;
      wakeLock = null;
      await w.release();
    }
  } catch {
    /* the browser said no; the session runs as normal */
  }
}

/** A whole new state from a file or the backup: reset everything on screen. */
function replaceState(s: State, backup = true): boolean {
  if (!trySave(s)) {
    app.sheet = { kind: 'unsaved', retry: () => { if (replaceState(s, backup)) render(); } };
    render();
    return false;
  }
  app.state = s;
  app.banner = null;
  app.screen = { kind: 'today' };
  app.focus = null;
  app.sheet = null;
  setDraft(null);
  app.undo = null;
  app.closing = null;
  closeForms();
  app.open.clear();
  app.day = undefined;
  app.startToday = false;
  setCarry(null);
  if (backup) requestBackup();
  return true;
}

// ---------------------------------------------------------------------
// the date moves on (ui_spec §9)
// ---------------------------------------------------------------------

/**
 * Today is the phone's date when the app opens and whenever it comes back
 * to the screen. A live session on screen when the date turns stays live
 * and keeps its own date; opening the app later shows the card instead.
 */
function refreshClock(): void {
  const t = isoToday();
  if (t === app.today) return;
  const live = liveGroup();
  app.today = t;
  app.day = undefined;
  app.startToday = false;
  app.closing = null;
  if (live && isOpen(live, t) && live.date < t) setCarry(live);
  render();
}

// ---------------------------------------------------------------------
// GitHub backup (engine_spec_v1_8.md §12)
// ---------------------------------------------------------------------

const deps = browserDeps();
let backupTimer: ReturnType<typeof setTimeout> | undefined;
let backupRunning = false;
let backupAgain = false;
let backupError: string | null = null;

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * The status line is patched in place, never by a full render, so a
 * backup finishing in the background cannot wipe a half-typed set.
 */
function setBackupStatus(text: string): void {
  app.backup.status = text;
  for (const el of document.querySelectorAll('.backup-status')) el.textContent = text;
  const line = document.querySelector<HTMLElement>('.backup-line');
  // ui_spec_v1_13.md §48: Today speaks of the backup only when one is set up and failing.
  const failing = app.backup.settings !== null && backupError !== null;
  if (line) line.hidden = !failing;
  for (const el of document.querySelectorAll<HTMLElement>('.backup-warn')) el.hidden = !failing;
}

/** One place that decides the status line from the facts. */
function refreshBackupStatus(): void {
  if (!app.backup.settings) return setBackupStatus('Automatic backup is off.');
  if (backupRunning) return setBackupStatus('Backing up…');
  if (backupError) return setBackupStatus(backupError);
  const last = lastBackup.get();
  const lastText = last ? `Last backed up ${whenText(last)}.` : 'Nothing sent yet.';
  setBackupStatus(pending.get() ? `Backup waiting to send. ${lastText}` : `Backed up to GitHub. ${lastText}`);
}

/** Called after every change to state: mark it unsent and back up a few seconds later. */
function requestBackup(): void {
  pending.set(true);
  if (!app.backup.settings) return;
  if (backupTimer) clearTimeout(backupTimer);
  backupTimer = setTimeout(() => void runBackup(), 3000);
}

async function runBackup(): Promise<void> {
  const s = app.backup.settings;
  if (!s) return;
  if (backupRunning) {
    backupAgain = true;
    return;
  }
  backupRunning = true;
  refreshBackupStatus();
  try {
    // Named by today's date, not the date being viewed.
    await pushExport(deps, s, exportMarkdown(app.state, cfg, isoToday()));
    pending.set(false);
    lastBackup.set(new Date().toISOString());
    backupError = null;
  } catch (e) {
    const retry = e instanceof SyncError ? e.retryable : true;
    backupError = retry ? `Backup waiting: ${errorText(e)}` : `Backup failed: ${errorText(e)}`;
  } finally {
    backupRunning = false;
    refreshBackupStatus();
    if (backupAgain) {
      backupAgain = false;
      void runBackup();
    }
  }
}

// After the backup state above exists: logging the box asks for a backup.
ensureBox();
render();

// Anything left unsent from last time goes now, and again whenever signal returns.
if (app.backup.settings && pending.get()) void runBackup();
window.addEventListener('online', () => {
  if (pending.get()) void runBackup();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  refreshClock();
  void syncWakeLock();
  if (pending.get()) void runBackup();
});
window.addEventListener('focus', refreshClock);
setInterval(refreshClock, 60_000);

// Ask the browser not to evict saved state. WebKit grants this on
// heuristics such as running as a Home Screen web app; a refusal changes
// nothing, and the export stays the record of truth (CLAUDE.md rule 7).
void navigator.storage?.persist?.().catch(() => false);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      app.offlineReady = navigator.serviceWorker.controller !== null;
      render();
    })
    .catch(() => {
      /* no offline support in this context; the app still runs */
    });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    app.offlineReady = true;
    render();
  });
}
