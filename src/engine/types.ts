/**
 * Engine-only types. Config and state types live in src/config/types.
 */
import type { BarbellMode, IsoDate, LiftId, MesocycleId, Position, SlotClass, SlotId, State, TemplateId } from '../config/types';

/** What the athlete logged for one barbell lift in one session. */
export interface BarbellLog {
  lift: LiftId;
  date: IsoDate;
  /** Mode the session was prescribed in. */
  mode: BarbellMode;
  /** Wave position, wave mode only. */
  position?: Position;
  /** Ramp single at RIR 2, when the session opened with one (2.8). */
  single?: { load: number; rir: number };
  prescribed: { load: number; reps: number; sets: number };
  last_set: { load: number; reps: number; rir: number };
  /** §11 toggle: an earlier set fell short of the prescribed reps. */
  missed: boolean;
  /** Echo of a load override on the prescription, recorded into state.overrides. */
  override?: LoadOverride;
}

/** A.15: a big-gap flag, or entering M2, M3 or M4. */
export type SingleReason = 'boundary' | 'big_gap';

export interface RampSet {
  load: number;
  reps: number;
}

/** A manual load override applied to a prescription, echoed on the log (phase 2). */
export interface LoadOverride {
  from: number;
  note?: string;
}

export interface LiftPrescription {
  kind: 'lift';
  lift: LiftId;
  mode: BarbellMode;
  /** Unrounded TM the loads were computed from. */
  tm: number;
  /**
   * A ramp single at RIR 2 is suggested (2.8), never forced. `taken` is
   * true when the prescription was recomputed from a logged single.
   */
  single_suggested?: { reason: SingleReason; rir: 2; taken: boolean };
  /** Set when the athlete overrode the load. */
  override?: LoadOverride;
  /** Wave mode only. */
  position?: Position;
  pct: number;
  /** Rounded display load. */
  load: number;
  sets: number;
  /** A.25: top of the block's round range, when it has one. */
  sets_max?: number;
  reps: number;
  amrap: boolean;
  /** Reps at RIR 2 at which the raw estimate equals the TM (2.2). */
  par?: number;
  ramp: RampSet[];
  notes: string[];
}

/** A.13: anything the engine cannot compute is shown as "refer to project". */
export interface ReferPrescription {
  kind: 'refer';
  lift: LiftId;
  reason: string;
}

export type BarbellPrescription = LiftPrescription | ReferPrescription;

export type BarbellRule =
  | 'single'
  | 'failure'
  | 'position1'
  | 'calibration'
  | 'biggap'
  | 'matched'
  | 'hold';

/** Machine-readable outcome; the vectors assert against this. */
export interface BarbellOutcome {
  rule: BarbellRule;
  E?: number;
  T?: number;
  gap?: number;
  /** Change in TM from the work sets. Excludes any single's reset. */
  step: number;
  tm_before: number;
  tm_after: number;
  /** The logged position's β after the update; null if unset or not a wave position. */
  beta: number | null;
  single_scheduled: boolean;
  /** M2 band after the update. */
  band_pct?: number;
}

export interface ExplanationStep {
  rule: string;
  text: string;
  numbers: Record<string, number | boolean | null>;
}

export interface Explanation {
  summary: string;
  steps: ExplanationStep[];
}

export interface UpdateResult {
  state: State;
  outcome: BarbellOutcome;
  explanation: Explanation;
}

// ---------------------------------------------------------------------
// Phase 2: classes B and C (progression slots)
// ---------------------------------------------------------------------

/** How a slot steps: a kg figure, or text such as "one plate" shown to the athlete. */
export type Increment = { kind: 'kg'; kg: number; per_hand: boolean } | { kind: 'text'; text: string };

/** What the athlete logs on a class B or C slot. */
export interface SlotLog {
  slot: SlotId;
  date: IsoDate;
  /** Load as lifted: kg, or kg per hand on dumbbell slots. */
  load: number;
  sets_done: number;
  last_set: { reps: number; rir: number; tempo_break?: boolean };
  override?: LoadOverride;
  /**
   * A.33 (v1.9): the rep target the template item gave, carried from the
   * prescription. When present the streak rule reads it; absent, the
   * slot's own reps (every log before v1.9).
   */
  target_reps?: number;
}

export interface SlotPrescription {
  kind: 'slot';
  slot: SlotId;
  cls: 'B' | 'C';
  name: string;
  /** null on the first session: the athlete sets it (A.11). */
  load: number | null;
  start_hint_kg?: number;
  reps: number;
  rir_cap: number;
  increment: Increment;
  /** A text-increment step is owed: "go up one plate" until a heavier load is logged. */
  pending?: 'up' | 'down';
  notes: string[];
  override?: LoadOverride;
  /** A.33: the template item's rep target, echoed onto the log. Absent when the item gives none. */
  target_reps?: number;
}

export type SlotDirection = 'set' | 'up' | 'down' | 'hold';

export interface SlotOutcome {
  direction: SlotDirection;
  load_before: number | null;
  load_after: number | null;
  /** Numeric step applied this session, if any. */
  delta_kg?: number;
  increment: Increment;
  streak_up: number;
  streak_down: number;
  pending?: 'up' | 'down';
  /** An earned upward step was withheld by the week-22 freeze. */
  withheld?: 'freeze';
}

export interface SlotUpdateResult {
  state: State;
  outcome: SlotOutcome;
  explanation: Explanation;
}

// ---------------------------------------------------------------------
// Phase 2: RDL (class B table)
// ---------------------------------------------------------------------

export interface RdlLog {
  slot: 'rdl';
  date: IsoDate;
  load: number;
  sets_done: number;
  last_set: { reps: number; rir: number; tempo_break?: boolean };
  override?: LoadOverride;
}

export interface RdlPrescription {
  kind: 'rdl';
  slot: 'rdl';
  name: string;
  load: number;
  rep_range: [number, number];
  rir_cap: number;
  /** Last set to RIR 2 or tempo break, always. */
  amrap: true;
  /** 1-based number of the session about to be logged. */
  session_number: number;
  /** The +10 kg row is still available (L10: first three sessions). */
  wide_window: boolean;
  notes: string[];
  override?: LoadOverride;
}

export interface RdlOutcome {
  delta_kg: number;
  load_before: number;
  load_after: number;
  session_number: number;
  /** Table row that fired: [reps_at_or_above, delta, note?]. */
  row: (number | string)[] | null;
  withheld?: 'freeze';
}

export interface RdlUpdateResult {
  state: State;
  outcome: RdlOutcome;
  explanation: Explanation;
}

// ---------------------------------------------------------------------
// Phase 2: classes D, E, F (fixed prescriptions, no logic)
// ---------------------------------------------------------------------

export interface FixedPrescription {
  kind: 'fixed';
  slot: SlotId;
  cls: 'D' | 'E' | 'F';
  name: string;
  /** What to do, read from the config. */
  text: string;
  /** Trap-bar jump: the bar. */
  load_kg?: number;
  /** Class E: contacts for this mesocycle and week. */
  contacts?: number;
  notes: string[];
}

export interface FixedLog {
  slot: SlotId;
  date: IsoDate;
  done: boolean;
  /** Optional reading: height, reps, distance. Stored, not interpreted. */
  value?: number;
  note?: string;
}

// ---------------------------------------------------------------------
// A.24: explosive slots that carry a load
// ---------------------------------------------------------------------

export interface ExplosivePrescription {
  kind: 'explosive';
  slot: SlotId;
  name: string;
  /** Stored load; null before the first log (the athlete sets it). */
  load: number | null;
  /** kg per step, absent when the engine never steps (explosive DB). */
  increment_kg?: number;
  /** Clean sessions needed for a step, and how many are banked. */
  streak_needed?: number;
  clean_streak: number;
  /** v1.14 (A.49): the slot's load is held this week, so no step is offered. */
  held?: true;
  notes: string[];
}

export interface ExplosiveLog {
  slot: SlotId;
  date: IsoDate;
  load: number;
  sets_done: number;
  /** The stop rule (first visibly slower rep) ended a set before its last rep. */
  cut: boolean;
}

export interface ExplosiveOutcome {
  rule: 'first' | 'changed' | 'clean' | 'cut' | 'step' | 'withheld' | 'fixed' | 'held';
  load_before: number | null;
  load_after: number;
  clean_streak: number;
}

export interface ExplosiveUpdateResult {
  state: State;
  outcome: ExplosiveOutcome;
  explanation: Explanation;
}

// ---------------------------------------------------------------------
// Phase 2: CMJ, stored only
// ---------------------------------------------------------------------

export interface CmjSummary {
  count: number;
  last: number | null;
  mean: number | null;
}

// ---------------------------------------------------------------------
// Phase 3: session and the one-door update
// ---------------------------------------------------------------------

export type SessionDay = 1 | 2;

/** A ramp single logged on its own before the work sets (A.23). */
export interface SingleLog {
  lift: LiftId;
  date: IsoDate;
  load: number;
  rir: number;
}

/** How a session item is logged. */
export type LogKind = 'barbell' | 'rdl' | 'slot' | 'fixed' | 'explosive' | 'phase_test';

/** Fields carried from the template item; the engine's own numbers live on the prescription. */
export interface SessionTemplateFields {
  sets?: number;
  /** A.25: top of the block's round range. */
  sets_max?: number;
  reps?: number;
  secs?: number;
  per_side?: boolean;
  variant?: string;
  contacts?: number;
  inside_rest?: boolean;
  /** v1.9: a line shown on the item (display only). */
  note?: string;
  /** A.34: the sets the template gave before an audit-day cap. */
  trimmed_from?: number;
  /** v1.12 (A.46): this is the item's B-week version. */
  alternate?: true;
}

export interface SessionSlotItem {
  kind: 'slot';
  slot: SlotId;
  cls: SlotClass;
  name: string;
  log_kind: LogKind;
  template: SessionTemplateFields;
  prescription: BarbellPrescription | RdlPrescription | SlotPrescription | FixedPrescription | ExplosivePrescription;
}

export interface SessionWarmupItem {
  kind: 'warmup';
  name: string;
}

export type SessionItem = SessionSlotItem | SessionWarmupItem;

export interface SessionBlock {
  min?: number;
  superset?: boolean;
  contrast?: boolean;
  rounds?: number | [number, number];
  /** v1.9: an upper-body block (A.34). */
  upper?: boolean;
  items: SessionItem[];
}

export interface Session {
  kind: 'session';
  date: IsoDate;
  mesocycle: MesocycleId;
  programme_week: number;
  day: SessionDay;
  template: TemplateId;
  target_min: number;
  /** Pre-session measurements from the template, e.g. ["cmj"]. */
  pre: string[];
  blocks: SessionBlock[];
  /** Lifts whose prescription carries an untaken single suggestion. */
  singles_suggested: { lift: LiftId; reason: SingleReason }[];
  /** A.21: the rsi_ladder item stands in for the reactive item today. */
  ladder_day: boolean;
  /** A.34: today is the first session of the block for the day's main lift. */
  opens_block?: boolean;
  /** A.34: the audit-day set caps were applied. */
  audit_trims?: boolean;
  notes: string[];
}

export interface SessionRefer {
  kind: 'refer';
  date: IsoDate;
  reason: string;
}

export type SessionResult = Session | SessionRefer;

// ---------------------------------------------------------------------
// v1.8: skips, session start, tissue check, corrections (A.26 to A.29)
// ---------------------------------------------------------------------

/** A.26: optional reason on a skip. */
export type SkipReason = 'time' | 'tissue' | 'equipment' | 'fatigue' | 'other';
export const SKIP_REASONS: readonly SkipReason[] = ['time', 'tissue', 'equipment', 'fatigue', 'other'];

/** A.26: the item was not done. Moves nothing. `slot` is a config slot id, or "cmj". */
export interface SkipLog {
  slot: SlotId;
  date: IsoDate;
  reason?: SkipReason;
  note?: string;
}

/** A.27: one item of the plan as displayed when the session started. */
export interface PlanItem {
  slot: SlotId;
  name: string;
  /** 1-based block number in the template. */
  block: number;
  superset?: boolean;
  sets?: number;
  sets_max?: number;
  reps?: number;
  rep_range?: [number, number];
  secs?: number;
  per_side?: boolean;
  /** Displayed load (rounded), or null when the athlete sets it. */
  load?: number | null;
  /** Barbell only. */
  pct?: number;
  position?: Position;
  amrap?: boolean;
  contacts?: number;
  /** Template variant, e.g. "stuck landing". */
  variant?: string;
  /** Class E landings range from the slot, e.g. [4, 6]. */
  landings?: [number, number];
  /** Done inside the rest of the block's main pair. */
  inside_rest?: boolean;
  single_suggested?: boolean;
  /** A.33: the template item's rep target on a class B or C slot. */
  target_reps?: number;
}

/** A.27: the session as displayed when its first item was logged. */
export interface PlanSnapshot {
  mesocycle: MesocycleId;
  programme_week: number;
  day: SessionDay;
  target_min: number;
  /** "cmj" when the template asks for the jump test first. */
  pre: string[];
  items: PlanItem[];
}

export interface SessionStartLog {
  date: IsoDate;
  day: SessionDay;
  /** Clock time, from the interface. Read by nothing in the engine. */
  at?: string;
  plan: PlanSnapshot;
}

/** A.29: record only. */
export interface TissueCheckLog {
  date: IsoDate;
  for_date?: IsoDate;
  scores: { patellar?: number; gluteal?: number; shoulder?: number };
  /** A.36 (v1.9): the answer to the session-start question; absent on older check-ins. */
  above_3?: boolean;
  note?: string;
}

/**
 * A.32 (v1.9): the item was done as one of its swaps. Moves nothing, as a
 * skip does, except that a swapped main lift counts for day selection.
 */
export interface SwapLog {
  slot: SlotId;
  date: IsoDate;
  /** The exercise done instead, from the slot's swaps. */
  to: string;
  load?: number;
  sets_done?: number;
  last_set?: { reps: number; rir: number };
  note?: string;
}

/** A.35 (v1.9): the phase-start test. Record only. */
export interface PhaseTestLog {
  date: IsoDate;
  /** Best reactive strength index, two decimals. */
  rsi?: number;
  /** Best trap-bar jump height, cm. */
  trap_bar_cm?: number;
  note?: string;
}

/** A.28: an original entry's index in state.log, or [correction index, action index] for an inserted entry. */
export type CorrectionTarget = number | [number, number];

export type CorrectionAction =
  | { op: 'replace'; target: CorrectionTarget; entry: AnyLog }
  | { op: 'remove'; target: CorrectionTarget }
  | { op: 'insert'; entry: AnyLog };

/** A.28: a correction. `date` is the day it is made; `on` is the session date it corrects. */
export interface CorrectionLog {
  kind: 'correction';
  date: IsoDate;
  on: IsoDate;
  actions: CorrectionAction[];
  note?: string;
}

/** A.23: every change to state comes through update() as one of these. */
export type AnyLog =
  | ({ kind: 'barbell' } & BarbellLog)
  | ({ kind: 'single' } & SingleLog)
  | { kind: 'single_skipped'; date: IsoDate; lift: LiftId }
  | ({ kind: 'rdl' } & RdlLog)
  | ({ kind: 'slot' } & SlotLog)
  | ({ kind: 'fixed' } & FixedLog)
  | ({ kind: 'explosive' } & ExplosiveLog)
  | { kind: 'cmj'; date: IsoDate; value: number }
  | { kind: 'depth_jump_height'; date: IsoDate; height_cm: number }
  | { kind: 'tm_override'; date: IsoDate; lift: LiftId; tm: number; note?: string }
  | { kind: 'session_end'; date: IsoDate; day: SessionDay; minutes?: number; at?: string; note?: string }
  | ({ kind: 'skip' } & SkipLog)
  | ({ kind: 'session_start' } & SessionStartLog)
  | ({ kind: 'tissue_check' } & TissueCheckLog)
  | ({ kind: 'swap' } & SwapLog)
  | ({ kind: 'phase_test' } & PhaseTestLog)
  /** A.42 (v1.10): the session's length as the athlete gives it, door to door. Record only. */
  | { kind: 'session_length'; date: IsoDate; day: SessionDay; minutes: number };

/** Anything that can sit in state.log: an update() log, or a correction (A.28). */
export type RecordLog = AnyLog | CorrectionLog;

/** What update() and amend() append to state.log. */
export interface LogEntry {
  kind: RecordLog['kind'];
  date: IsoDate;
  summary: string;
  log: RecordLog;
}

export interface EngineUpdateResult {
  state: State;
  explanation: Explanation;
  outcome: BarbellOutcome | RdlOutcome | SlotOutcome | ExplosiveOutcome | null;
}
