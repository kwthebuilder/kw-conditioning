/**
 * What one exercise asks for today, from a live prescription or a saved plan,
 * and the words that go with it. Pure: no DOM, no clock.
 */
import type { BarbellMode, IsoDate, Position, ProgrammeConfig } from '../config/types';
import { isCarrySlot, mesocycleOn, slotOfLog } from '../engine';
import type { AnyLog, PlanItem, RampSet, ReplayStep, Session, SessionSlotItem, SingleReason } from '../engine';
import { lightWeekText, numberWord, plannedText } from './model';

export type SpecType = 'barbell' | 'rdl' | 'slot' | 'fixed' | 'explosive' | 'cmj' | 'phase_test';

export interface Spec {
  slot: string;
  type: SpecType;
  date: IsoDate;
  load: number | null;
  sets?: number;
  sets_max?: number;
  reps?: number;
  rep_range?: [number, number];
  secs?: number;
  per_side?: boolean;
  contacts?: number;
  /** §5.5: the drop-jump box height. */
  box?: number;
  variant?: string;
  landings?: [number, number];
  inside_rest?: boolean;
  // barbell
  mode?: BarbellMode;
  position?: Position;
  pct?: number;
  amrap?: boolean;
  par?: number;
  ramp?: RampSet[];
  single?: { reason: SingleReason };
  singleTaken?: boolean;
  forced?: boolean;
  refer?: string;
  // progression
  rirCap?: number;
  /** Engine A.33: the template item's rep target, echoed on the log. */
  targetReps?: number;
  tempo?: boolean;
  hint?: number;
  pending?: 'up' | 'down';
  incText?: string;
  // explosive
  streakNote?: string;
  /** v1.4: a line from the template item (display only). */
  note?: string;
  /** v1.4: sets cut on the test-single day (engine A.34). */
  trimmedFrom?: number;
  /** v1.12 (engine A.46): the item's B-week version. */
  alternate?: boolean;
}

const LIFT_IDS = new Set(['front_squat', 'deadlift']);
export const PER_HAND = new Set(['db_pp_strength', 'bss', 'db_pp_explosive', 'db_rdl']);

export function specFromLive(item: SessionSlotItem, date: IsoDate, config: ProgrammeConfig, box?: number): Spec {
  const p = item.prescription;
  const t = item.template;
  const base: Spec = { slot: item.slot, type: 'fixed', date, load: null };
  if (t.per_side) base.per_side = true;
  if (t.secs !== undefined) base.secs = t.secs;
  if (t.variant !== undefined) base.variant = t.variant;
  if (t.inside_rest) base.inside_rest = true;
  if (t.note !== undefined) base.note = t.note;
  if (t.trimmed_from !== undefined) base.trimmedFrom = t.trimmed_from;
  if (t.alternate) base.alternate = true;
  const landings = config.slots[item.slot]?.landings;
  if (landings) base.landings = [landings[0], landings[1]];
  if (item.log_kind === 'phase_test') return { ...base, type: 'phase_test' };
  switch (p.kind) {
    case 'refer':
      return { ...base, type: 'barbell', refer: p.reason };
    case 'lift': {
      const s: Spec = { ...base, type: 'barbell', load: p.load, sets: p.sets, reps: p.reps, mode: p.mode, pct: p.pct, amrap: p.amrap, ramp: p.ramp };
      if (p.sets_max !== undefined) s.sets_max = p.sets_max;
      if (p.position !== undefined) s.position = p.position;
      if (p.par !== undefined) s.par = p.par;
      if (p.single_suggested) {
        s.single = { reason: p.single_suggested.reason };
        s.singleTaken = p.single_suggested.taken;
      }
      if (p.notes.some((n) => n.startsWith('Downward trigger'))) s.forced = true;
      return s;
    }
    case 'rdl':
      return { ...base, type: 'rdl', load: p.load, sets: t.sets ?? 3, rep_range: [p.rep_range[0], p.rep_range[1]], rirCap: p.rir_cap, tempo: true };
    case 'slot': {
      const s: Spec = { ...base, type: 'slot', load: p.load, sets: t.sets ?? 3, reps: p.reps, rirCap: p.rir_cap, tempo: p.cls === 'B' };
      if (p.target_reps !== undefined) s.targetReps = p.target_reps;
      if (t.sets_max !== undefined) s.sets_max = t.sets_max;
      if (p.start_hint_kg !== undefined) s.hint = p.start_hint_kg;
      if (p.pending) {
        s.pending = p.pending;
        s.incText = p.increment.kind === 'kg' ? `${p.increment.kg} kg${p.increment.per_hand ? ' per hand' : ''}` : p.increment.text;
      }
      return s;
    }
    case 'explosive': {
      const s: Spec = { ...base, type: 'explosive', load: p.load, sets: t.sets ?? 3 };
      if (t.sets_max !== undefined) s.sets_max = t.sets_max;
      if (t.reps !== undefined) s.reps = t.reps;
      if (p.load !== null && p.streak_needed !== undefined && p.increment_kg !== undefined) s.streakNote = `${numberWord(p.streak_needed - (p.clean_streak ?? 0))} more ${p.streak_needed - (p.clean_streak ?? 0) === 1 ? 'session' : 'sessions'} with no set cut short and it goes up ${p.increment_kg} kg.`;
      else if (p.load !== null && p.held) s.streakNote = 'Keep this weight: no more goes on this lift. If you use a different one, log it.';
      else if (p.load !== null) s.streakNote = 'Same weight all block. If you use a different one, log it.';
      return s;
    }
    case 'fixed': {
      const s: Spec = { ...base, type: 'fixed' };
      if (p.load_kg !== undefined) s.load = p.load_kg;
      if (t.secs !== undefined) s.secs = t.secs;
      if (t.sets !== undefined) s.sets = t.sets;
      if (t.sets_max !== undefined) s.sets_max = t.sets_max;
      if (t.reps !== undefined) s.reps = t.reps;
      if (p.contacts !== undefined) s.contacts = p.contacts;
      if (item.slot === 'depth_jump' && box !== undefined) s.box = box;
      return s;
    }
  }
  return base;
}

export function specFromPlan(item: PlanItem, date: IsoDate, config: ProgrammeConfig): Spec {
  const s: Spec = { slot: item.slot, type: 'fixed', date, load: item.load ?? null };
  if (item.sets !== undefined) s.sets = item.sets;
  if (item.sets_max !== undefined) s.sets_max = item.sets_max;
  if (item.reps !== undefined) s.reps = item.reps;
  if (item.rep_range) s.rep_range = item.rep_range;
  if (item.secs !== undefined) s.secs = item.secs;
  if (item.per_side) s.per_side = true;
  if (item.contacts !== undefined) s.contacts = item.contacts;
  if (item.variant !== undefined) s.variant = item.variant;
  if (item.landings) s.landings = item.landings;
  if (item.inside_rest) s.inside_rest = true;
  if (item.slot === 'cmj') return { ...s, type: 'cmj' };
  if (item.slot === 'phase_test') return { ...s, type: 'phase_test' };
  if (LIFT_IDS.has(item.slot)) {
    const mode = mesocycleOn(config, date)?.barbell_mode ?? 'wave';
    const out: Spec = { ...s, type: 'barbell', mode, amrap: item.amrap ?? false };
    if (item.position !== undefined) out.position = item.position;
    if (item.pct !== undefined) out.pct = item.pct;
    return out;
  }
  const slot = config.slots[item.slot];
  if (item.slot === 'rdl') return { ...s, type: 'rdl', rirCap: slot?.rir_cap ?? 2, tempo: true };
  if (slot && (slot.cls === 'B' || slot.cls === 'C')) {
    const out: Spec = { ...s, type: 'slot', rirCap: slot.rir_cap ?? 2, tempo: slot.cls === 'B' };
    if (item.target_reps !== undefined) out.targetReps = item.target_reps;
    return out;
  }
  if (isCarrySlot(slot)) return { ...s, type: 'explosive' };
  return s;
}

/** A plan line, with the drop-jump box on live and next sessions (§5.5). */
export function planLine(item: PlanItem, box?: number): string {
  const t = plannedText(item);
  return item.slot === 'depth_jump' && box !== undefined ? `${t} · ${box} cm box` : t;
}

// ---------------------------------------------------------------------
// help text
// ---------------------------------------------------------------------

const REACTIVE = 'reactive strength: time in the air divided by time on the floor, the method My Jump Lab uses; quick and high wins';

const SLOT_HELP: Record<string, string> = {
  phase_test: 'Film 3 drop jumps and 1 trap-bar jump set in slow motion, then enter your best numbers.',
  depth_jump: 'Step off the box, do not jump off. Land and rebound as fast and as high as you can, with the least time on the floor. Full rest between jumps.',
  depth_landing: 'Step off a box a little higher than your usual drop height. Land soft, quiet and balanced, and hold it. No rebound.',
  skater_bound: 'Push off one leg sideways, land on the other and stick the landing before the next bound.',
  trap_bar_jump: 'Hold the empty bar, dip and jump as high as you can. Land soft, reset, and go again. Stop the set at the first slower jump.',
  kb_swing: 'Heavy bell. Hinge at the hips and snap it to chest height. Stop the set at the first slower swing.',
  jump_shrug: 'Barbell from the hang. Jump and shrug hard, no pull under. Stop the set at the first slower rep.',
  db_pp_explosive: 'Light dumbbells. Dip and drive them overhead as fast as you can. Stop the set at the first slower rep.',
  landmine_cpp: 'One arm. Clean the bar to the shoulder, then dip and press it overhead in one fast movement. Stop the set at the first slower rep.',
  rdl: 'Bar in the hands, soft knees. Lower for 3 seconds with a flat back until the hamstrings pull, then stand up.',
  db_rdl: 'A dumbbell in each hand, soft knees. Lower for 3 seconds with a flat back until the hamstrings pull, then stand up. Load is per hand.',
  seated_abduction: 'Heavy. Push the pads out, then let them back in over 3 seconds.',
  hack_squat: 'Lower for 3 seconds on every rep, drive up without pause.',
  abductor_hsr: 'Stand on the working leg with the cable on the other ankle. Move the free leg out slowly, 3 seconds each way.',
  db_pp_strength: 'Hammer grip. Small dip, press both dumbbells overhead, lower under control.',
  pull_up: 'Add weight on a belt. Full hang to chin over the bar, no kicking.',
  landmine_press: 'One arm. Press the end of the bar up and forward, keep the ribs down.',
  cs_row: 'Chest on the bench. Pull the handles to the ribs, pause, lower slowly.',
  bss: 'Back foot on the bench, dumbbells in the hands. Lower for 3 seconds until the back knee nearly touches, drive up.',
  nordic: 'Knees down, ankles held. Lower the body forward as slowly as you can, catch with the hands, push back up.',
  abd_iso: 'Lie on your side, top leg straight. Lift it a little and hold still for the time.',
  y_raise: 'Face down on an incline bench, light dumbbells. Raise the arms to a Y, thumbs up, and lower slowly.',
  pallof: 'Cable at chest height, stand side on. Press the handle straight out and hold it there against the pull.',
  spanish_squat_iso: 'Strap behind the knees anchored in front. Sit back into a squat with a vertical shin and hold.',
  oh_carry: 'One dumbbell locked out overhead. Walk tall for the distance, then swap arms.',
  cmj: 'Average of three jumps.',
};

export const WARMUP_NAMES: Record<string, string> = {
  warmup: 'Warm-up',
  warmup_glute_shoulder: 'Warm-up: glutes and shoulders',
};

/** v1.4 (config v1.6 `text.warmup`): the warm-up as one line, the same in every session. */
export function warmupText(config: ProgrammeConfig): string | undefined {
  return config.text?.warmup;
}

export const RIR_OPTIONS = [0, 1, 2, 3, 4].map((v) => ({ value: v, text: v === 4 ? '4+' : String(v) }));

/** Cues that only say how to do the lift; its item note carries the rules (ui §38). */
const TECHNIQUE_CUES = new Set(['jump_shrug']);

/**
 * ui §38: what to read before the set, in two parts. `rule` is always in
 * view: how hard to go, when to stop, and every line the coach wrote. `how`
 * is the app's own technique help, folded away once the exercise is known.
 */
export function guidance(spec: Spec, config: ProgrammeConfig): { rule: string; how: string } {
  const cue = config.slots[spec.slot]?.cue;
  const own = SLOT_HELP[spec.slot] ?? '';
  // The stop or rest rule is the last sentence of the app's own jump and speed help: it is never folded.
  const at = own.search(/Stop the set at|Full rest between/);
  const stop = at >= 0 ? own.slice(at) : '';
  const how = cue !== undefined ? (TECHNIQUE_CUES.has(spec.slot) ? cue : '') : at >= 0 ? own.slice(0, at).trim() : own;
  const seen = cue !== undefined ? (TECHNIQUE_CUES.has(spec.slot) ? 'Stop the set at the first slower rep.' : cue) : stop;
  const join = (...parts: (string | undefined)[]): string => parts.filter(Boolean).join(' ');
  switch (spec.type) {
    case 'barbell': {
      const rule = ((): string => {
      if (spec.amrap) return `Last set: as many clean reps as you can, stop with 2 left.${spec.par !== undefined ? ` About ${spec.par} reps keeps your max where it is; more raises it, fewer lowers it.` : ''}`;
      if (spec.position === 1) return lightWeekText(config, spec.sets ?? 3, spec.reps ?? 4);
      // v1.8 §34 (rationale v3.7): the heavy-doubles effort rule.
      if (spec.mode === 'heavy_doubles') {
        // v1.12 (engine A.46): a B-week main lift reads the triples line.
        if (spec.alternate && config.text?.triples) return config.text.triples;
        return (spec.sets ?? 0) <= 1
          ? config.text?.double_one ?? 'One double with 2 to 3 left. Log the reps you really had left.'
          : config.text?.doubles ?? 'Earlier doubles: stop with 2 to 3 left. The last double may go to 1 left, never to 0. Log the reps you really had left.';
      }
      return 'Every set at the planned reps, with 2 or more left in the tank.';
      })();
      return { rule, how };
    }
    case 'rdl':
    case 'slot': {
      // v1.8 §34: a cap of 0 means the last set may go to the last rep with good form.
      const effort = spec.rirCap === 0
        ? `${config.text?.accessory_effort ?? 'Earlier sets with 1 to 2 left. Last set: as many clean reps as you can, up to the last one with good form.'}${spec.tempo ? ' Stop as soon as the 3-second lowering speeds up.' : ''}`
        : `Last set: as many clean reps as you can, stop with ${spec.rirCap ?? 2} left${spec.tempo ? ', or as soon as the 3-second lowering speeds up' : ''}.`;
      return { rule: join(seen, effort), how };
    }
    case 'explosive':
      return { rule: join(seen, spec.load === null ? 'Work up in small jumps until a rep slows down. Log the heaviest weight that stayed fast; the app keeps it from here.' : spec.streakNote), how };
    case 'fixed':
      return { rule: seen, how: join(how, spec.slot === 'depth_jump' ? `Scored on ${REACTIVE}.` : '') };
    case 'cmj':
      return { rule: join(own, config.text?.cmj), how: '' };
    case 'phase_test':
      return { rule: join(cue ?? own, 'It changes none of your weights; it is kept in your log and export.'), how: '' };
  }
}

/** One line of the session list. */
export type Entry = { kind: 'warmup'; name: string; min?: number } | { kind: 'cmj' } | { kind: 'slot'; item: SessionSlotItem; group: number };

/** A run of lines shown together: one template block. */
export interface Group {
  label: string;
  /** Items meant to be alternated, so they open together. */
  pair: boolean;
  entries: Entry[];
}

/** ui §38: the session as groups of lines, in the order it is done; the jump test straight after the warm-up (§30). */
export function sessionGroups(s: Session): Group[] {
  const groups: Group[] = [];
  const hasCmj = s.pre.includes('cmj');
  const warmIdx = s.blocks.findIndex((b) => b.items.some((it) => it.kind === 'warmup'));
  if (hasCmj && warmIdx < 0) groups.push({ label: '', pair: false, entries: [{ kind: 'cmj' }] });
  s.blocks.forEach((b, i) => {
    const slots = b.items.filter((it) => it.kind === 'slot').length;
    // After week 22 a superset can be left with one item (config v1.6): then it is a plain group.
    const pair = (b.superset === true || b.contrast === true) && slots > 1;
    const entries: Entry[] = b.items.map((it) => (it.kind === 'warmup' ? { kind: 'warmup', name: it.name, ...(b.min !== undefined && slots === 0 ? { min: b.min } : {}) } : { kind: 'slot', item: it, group: groups.length }));
    if (hasCmj && i === warmIdx) entries.push({ kind: 'cmj' });
    groups.push({ label: pair ? 'Superset: alternate the two' : '', pair, entries });
  });
  return groups;
}

export const slotOfEntry = (e: Entry): string | undefined => (e.kind === 'slot' ? e.item.slot : e.kind === 'cmj' ? 'cmj' : undefined);
