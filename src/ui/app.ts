/**
 * What the screens share: the app's own state, and everything a screen may ask
 * main.ts to do. Types only.
 */
import type { IsoDate, LiftId, ProgrammeConfig, State } from '../config/types';
import type { AnyLog, CorrectionAction, PlanItem, PlanSnapshot, ReplayStep, SessionDay, SessionResult, SkipReason } from '../engine';
import type { SyncSettings } from '../storage/sync';
import type { Answer, SessionDraft } from './draft';
import type { Focus, LiveItem } from './live';
import type { History, RecordRow, RecordView, SessionGroup } from './model';

/** Values typed into one item's form; kept across renders (ui_spec §5.7). */
export interface FormValues {
  load?: number | null;
  reps?: number | null;
  rir?: number | null;
  missed?: boolean;
  tempo?: boolean;
  /** The change sheet: what it showed when it opened. Only a field that differs from it was changed. A suggested first weight is no weight yet. */
  shown?: { load: number | null; reps: number | null };
  value?: number | null;
  sets?: number | null;
  cut?: boolean;
  single?: number | null;
  /** §14.9 */
  patellar?: number | null;
  gluteal?: number | null;
  shoulder?: number | null;
  /** §19 (v1.4): the phase-start test. */
  rsi?: number | null;
  trapCm?: number | null;
  /** ui §40: the typed name of a swap. */
  other?: string;
}

/** One pending change in Edit or Add a missed session, per item. */
export interface Draft {
  slot: string;
  actions: CorrectionAction[];
  /** What the item will read as once saved; null when removed. */
  after: AnyLog | null;
}

/** The draft key for Remove this session (§4.3). */
export const WHOLE_SESSION = '*session';

/** The three tabs (ui §38). */
export type Tab = 'today' | 'history' | 'more';

export type Screen =
  | { kind: Tab }
  /** `from`: the tab it sits in. `back`: where its back link goes, when that is not the tab itself. */
  | { kind: 'record'; id: string; from: Tab; back?: Screen }
  /** One exercise's whole history (ui §39). */
  | { kind: 'lift'; slot: string; back: Screen };

/** A session being changed or added. Its sheet waits under any other. */
export type Editing =
  | { kind: 'edit'; id: string; drafts: Draft[] }
  | { kind: 'add'; step: 1 | 2; date: IsoDate; day: SessionDay; separate: boolean; drafts: Draft[]; error?: string };

export type Sheet =
  | { kind: 'preview'; changes: string[]; effects: string[]; error?: string; removing?: boolean }
  /** A yes-or-no question that something waits on. */
  | { kind: 'ask'; title: string; text: string; yes: string; no: string; answer: (ok: boolean) => void }
  /** One thing to be told, such as a refused import. */
  | { kind: 'said'; title: string; text: string }
  /** The phone refused to keep a change; nothing moved. */
  | { kind: 'unsaved'; retry: () => void; /** It is about ticked sets, which stay on screen. */ draft?: boolean }
  | { kind: 'history' | 'recordoptions' | 'savecopy' | 'setupbackup' | 'everything' }
  | { kind: 'check'; date: IsoDate }
  | { kind: 'tm'; lift: LiftId }
  /** ui_spec_v1_13.md: what sits behind "...", one decision each. */
  | { kind: 'session' }
  | { kind: 'switch'; day: SessionDay }
  | { kind: 'outoftime'; drop: string[] }
  | { kind: 'close'; id: string }
  | { kind: 'differences' }
  | { kind: 'next' }
  | { kind: 'donelist' }
  | { kind: 'flare' }
  | { kind: 'changed' }
  | { kind: 'length' }
  | { kind: 'tendon'; date: IsoDate }
  /** `tick`: the set was tapped done before it had a weight, so saving ticks it. */
  | { kind: 'change'; slot: string; index: number; tick?: boolean }
  | { kind: 'swap'; slot: string; to?: string }
  | { kind: 'exercise' | 'howto' | 'skip' | 'reading' | 'buzz' | 'zero' | 'single' | 'item' | 'correct'; slot: string };

/** One step back: a capsule in the page for a few seconds, and the session sheet while it still applies. */
export interface Undo {
  label: string;
  /** False when the phone would not save it, so the step can still be taken back. */
  run: () => boolean;
  /** About one set (it sits beside the rest clock), or about anything else (beside "5 done"). */
  about: 'set' | 'other';
  /** When it was offered, so a redraw does not fade it in twice. */
  at: number;
  /** Its few seconds are over. */
  faded: boolean;
  /** It had no row to sit in, so it is a row of its own. That one stays until the screen changes: going by itself would move the page. */
  own: boolean;
  /** The state this undo belongs to; if anything else has changed it since, the undo is gone. */
  state: State;
}

/** §10 and §14.6: what the finish sheet shows. */
export interface FinishView {
  /** Planned items with neither a log nor a skip, each with its plan. */
  unrecorded: { slot: string; name: string; plan: string; /** A done / not-done item, ticked from the sheet (ui §40). */ quick: boolean }[];
  finished: boolean;
  /** Minutes from the start to the end, where the log holds them. */
  minutes?: number;
  /** A.42 (ui §24): the length the athlete saved for this session, if any. */
  length?: number;
  moved: string[];
  next: string[];
  /** Sets ticked in this session that never reached the log. Closing drops them. */
  ticked: { slot: string; name: string; sets: number }[];
}

export interface App {
  state: State;
  /** The phone's local date (§9). */
  today: IsoDate;
  screen: Screen;
  edit: Editing | null;
  /** The day switch for the next session, while nothing is logged (§4.4). */
  day?: SessionDay;
  /** An earlier open session made live: Carry on, or a live session that ran past midnight (§9). */
  carry: string | null;
  /** §4.4: Start it today, after a session has finished today. */
  startToday: boolean;
  /** ui §39: which of History's two lists is showing. */
  historyView: 'sessions' | 'lifts';
  /** ui §40: the one reason given for everything skipped at Finish. */
  restReason: SkipReason | undefined;
  /** §11: History shows every week, not the last four. */
  showEarlier: boolean;
  /** The sets ticked and not yet in the log, and when the session was started. */
  draft: SessionDraft | null;
  /** The draft as the phone last kept it, while the one on screen could not be saved. */
  unsaved: { kept: SessionDraft | null } | null;
  undo: Undo | null;
  /** The session just finished, so its closing card shows even when it was carried on from yesterday. */
  closing: string | null;
  /** One plain line when ticks from an earlier day could not be kept. */
  lost: string | null;
  focus: Focus;
  /** Keys of expanded explanations and open forms. */
  open: Set<string>;
  forms: Map<string, FormValues>;
  /** Inline validation message per item key. */
  errors: Map<string, string>;
  sheet: Sheet | null;
  offlineReady: boolean;
  banner: string | null;
  lastExport: string | null;
  backup: { settings: SyncSettings | null; status: string };
}

/** The session being logged on Today, or the next one ready to start (§4.1, §4.4). */
export interface LiveView {
  /** The date its entries carry: the session's own date, or today for the next session. */
  date: IsoDate;
  day: SessionDay;
  session: SessionResult;
  /** Started, by Start or by a tick, with nothing in the log yet. */
  begun: boolean;
  /** When it was started, if known. */
  startedAt?: string;
  /** Set once the first item is logged. */
  group?: SessionGroup;
  /** Entries logged into it so far. */
  steps: ReplayStep[];
  carried: boolean;
  /** ui §40: started this long ago; past LONGEST_CLOCK_MIN it reads as left open. */
  stale: boolean;
  /** Key for ticks, focus and forms. */
  key: string;
}

/** What Today shows under the status line (§3, §4.4). */
export type TodayState = 'live' | 'next' | 'blocked' | 'done';

/** Add a missed session (§11A). */
export interface AddView {
  /** The plan for the chosen date and day, from the log up to where it will be inserted. */
  plan?: PlanSnapshot;
  rotationDay: SessionDay;
  dayTitles: Record<SessionDay, string>;
  dayLines: Record<SessionDay, string>;
  /** Sessions already on the chosen date. */
  existing: SessionGroup[];
  firstDate: IsoDate;
}

export interface Ctx {
  config: ProgrammeConfig;
  base: State;
  history: History;
  sessions: SessionGroup[];
  todayState: TodayState;
  live?: LiveView;
  /** §9: an earlier session still open and not carried on. */
  unfinished?: { group: SessionGroup; view: RecordView };
  /** The session just finished, or finished earlier today. */
  finished?: { group: SessionGroup; view: RecordView };
  /** A session is on: started, or with something logged. */
  running: boolean;
  /** Today's exercises in order; empty when no session is showing. */
  items: LiveItem[];
  /** The record behind "5 done": the live session's, or the finished one's. */
  shown?: RecordView;
  /** Exercises not in the last session of the same day. */
  newSlots: Set<string>;
  /** What differs from the last session of the same day. */
  changes?: { date: IsoDate; lines: string[]; count: number };
  /** The next session, on the finished screen. */
  nextPlan?: { title: string; line: string; slot: string; items: PlanItem[] };
  dayTitle: (day: SessionDay, date?: IsoDate) => string;
  titleOf: (view: RecordView) => string;
  /** "Day 1 was next. Last session: Thu 24 Dec." */
  dayFacts: string;
  eyebrow: (date: IsoDate) => string;
  now: () => number;  /** The record screen's session. */
  record?: { group: SessionGroup; view: RecordView; open: boolean; from: Tab };
  add?: AddView;
  /** The session being changed or added, as rows. */
  edit?: { title: string; date: IsoDate; rows: RecordRow[]; drafts: Draft[] };
  /** "Left open", "Still open", or nothing. */
  leftOpen: (g: SessionGroup) => string;
  /** The config holds this exercise's weight on purpose this week. */
  held: (slot: string) => boolean;
  /** §5.5: the one drop-jump box, from the stored height. */
  boxCm?: number;
  recordOf: (g: SessionGroup) => RecordView;
  isOpen: (g: SessionGroup) => boolean;
  rerender: () => void;
  setDay: (day: SessionDay) => void;
  openSheet: (s: Sheet) => void;
  start: () => void;
  tickWarmup: () => void;
  /** Tick every set up to this one; the last one logs the exercise or opens its question. */
  tickTo: (slot: string, index: number) => void;
  tickSingle: (slot: string) => void;
  logSingle: (slot: string) => void;
  skipSingle: (slot: string) => void;
  setAnswer: (slot: string, patch: Answer, redraw: boolean) => void;
  changeSet: (slot: string, index: number, v: FormValues, tick: boolean) => void;
  endEarly: (slot: string) => void;
  oneMore: (slot: string) => void;
  logIt: (slot: string, patch?: Answer, zeroOk?: boolean) => void;
  previewAnswer: (slot: string) => string | null;
  skip: (slot: string, reason?: SkipReason) => void;
  swap: (log: AnyLog) => void;
  dropForTime: (slots: string[]) => void;
  /** The athlete's own rest reminder for an exercise, in seconds; 0 is off. */
  buzz: (slot: string) => number;
  setBuzz: (slot: string, secs: number) => void;
  canUndo: boolean;
  undo: () => void;
  backUp: () => void;
  previewCorrection: (on: IsoDate, actions: CorrectionAction[], changes?: string[]) => void;
  saveCorrection: (note: string) => void;
  closeSheet: () => void;
  go: (tab: Tab) => void;
  setHistoryView: (v: 'sessions' | 'lifts') => void;
  openLift: (slot: string) => void;
  openRecord: (id: string) => void;
  /** The back link of a record or a lift. */
  back: () => void;
  startEdit: () => void;
  setDraft: (draft: Draft) => void;
  dropDraft: (slot: string) => void;
  /** ui §40: skip every item of the edited session with nothing logged and no draft. */
  skipLeftInEdit: () => void;
  reviewEdit: () => void;
  removeSession: () => void;
  openAdd: () => void;
  addDate: (date: string) => void;
  addDay: (day: SessionDay) => void;
  addNext: () => void;
  addToExisting: (id: string) => void;
  addSeparate: () => void;
  addBack: () => void;
  reviewAdd: () => void;
  carryOn: () => void;
  closeIt: () => void;
  /** Try once more to keep the ticked sets. */
  retryDraft: () => void;
  startToday: () => void;
  showEarlier: () => void;
  openTm: (lift: LiftId) => void;
  saveTm: (lift: LiftId, tm: number, note: string) => void;
  finish: () => void;
  /** §10, §14.6 */
  finishView?: FinishView;
  /** ui §24: save the session's length, door to door. */
  saveLength: (minutes: number) => void;
  skipRest: (slots: string[], reason?: SkipReason) => void;
  /** ui §40: tick a done / not-done item from the Finish sheet. */
  doneFromSheet: (slot: string) => void;
  backToSession: (slot: string) => void;
  /** Open an exercise in the list. */
  focusSlot: (slot: string) => void;
  /** §14.9: a score above 3 today shows the flare protocol. */
  tissueProtocol?: boolean;
  /** §20 (v1.4): the session-start question is unanswered for the live session. */
  sessionCheck?: IsoDate;
  saveSessionCheck: (forDate: IsoDate, above: boolean, scores?: { patellar: number; gluteal: number; shoulder: number }) => void;
  exportNow: () => void;
  importFile: (file: File) => void;
  saveBackup: (settings: SyncSettings) => void;
  backupNow: () => void;
  restoreFromGitHub: () => void;
  forgetBackup: () => void;
}
