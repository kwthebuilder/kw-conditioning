/**
 * Engine public surface.
 *
 * Pure module by contract (CLAUDE.md rule 4): nothing in src/engine may
 * import from src/ui, src/storage, the DOM, Date.now, Math.random, or
 * the network. Dates are passed in.
 *
 * prescribe(state, config, date, day?) and update(state, log, config)
 * are the surface; bindConfig(config) gives the two-argument forms.
 * The per-slot functions below are what they compose.
 */
export { alternateOn, prescribe, defaultDay, isLadderDay, mainLiftDate, templateFor } from './session';
export { update, bindConfig } from './update';
export { roundLoad } from './rounding';
export { daysBetween, mesocycleOn, programmeWeek } from './calendar';
// Class A
export { prescribeLift, updateLift, updateSingle, applySingle, rampSets, tmFromSingle, rawEstimate, failureSignal, opensBlock, SEED_FACTOR, DOUBLES_PCT, SINGLE_FACTORS } from './barbell';
// Class B
export { prescribeRdl, updateRdl, rdlRow, rowBand, WIDE_WINDOW_SESSIONS } from './rdl';
export { prescribeTempo, updateTempo, ruleForClassB } from './tempo';
// Class C (and the shared streak engine)
export {
  prescribeAccessory,
  updateAccessory,
  prescribeProgression,
  updateProgression,
  parseIncrement,
  incrementText,
  ruleForClassC,
  withRepTarget,
  type ProgressionRule,
} from './accessory';
// Classes D, E, F: fixed prescriptions
export { prescribeFixed, contactsFor, weekSpanValue } from './fixed';
// A.24: explosive slots that carry a load
export { prescribeExplosive, updateExplosive, isCarrySlot } from './explosive';
// CMJ, stored only
export { recordCmj, cmjSummary } from './cmj';
// Manual overrides
export { overrideLoad, overrideTm } from './overrides';
// Jump metrics from frame counts (calculator helper; no video handling)
export { flightTime, jumpHeightCm, rsi, jumpFromFrames, roundHeight, roundRsi, mean, type JumpFrames, type JumpMetrics } from './jump';
// v1.8: plan snapshot, corrections and replay (A.27, A.28), one-line descriptions
export { planSnapshot } from './snapshot';
export { amend, AmendError, effectiveLog, replay, replayMatches, stateBefore, derivedEqual, sameTarget, isLogEntry, type EffectiveItem, type Replay, type ReplayStep, type AmendResult } from './replay';
export { describeLog, describeAction, slotOfLog, skipReasonText } from './describe';
export { SKIP_REASONS } from './types';
export type * from './types';
