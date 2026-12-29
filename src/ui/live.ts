/**
 * The session in progress as one ordered list, and which exercise is open
 * (design_scheme_v1_0.md §8; ui_spec_v1_13.md §42). Pure.
 */
import type { IsoDate, ProgrammeConfig } from '../config/types';
import { slotOfLog } from '../engine';
import type { AnyLog, ReplayStep, Session, SingleLog } from '../engine';
import { allTicked, exerciseOf, tickedCount, turnOf, WARMUP, type SessionDraft } from './draft';
import { displayName } from './model';
import { sessionGroups, slotOfEntry, specFromLive, WARMUP_NAMES, type Spec } from './spec';

export type ItemState = 'done' | 'skipped' | 'swapped' | 'todo';

export interface LiveItem {
  slot: string;
  name: string;
  /** Absent for the warm-up, which is not an entry. */
  spec?: Spec;
  group: number;
  pair: boolean;
  state: ItemState;
  /** The warm-up was passed over: it reads as a dash and is never opened by itself. */
  passed?: boolean;
  /** Minutes the template gives the warm-up. */
  min?: number;
  step?: ReplayStep;
  /** The test single logged today. */
  single?: ReplayStep;
  singlePending: boolean;
}

export const ROW_KINDS = new Set(['barbell', 'rdl', 'slot', 'fixed', 'explosive', 'skip', 'cmj', 'swap', 'phase_test']);

export function logState(log: AnyLog): ItemState {
  if (log.kind === 'skip' || (log.kind === 'fixed' && !log.done)) return 'skipped';
  return log.kind === 'swap' ? 'swapped' : 'done';
}

export function liveItems(s: Session, steps: readonly ReplayStep[], draft: SessionDraft | null, date: IsoDate, config: ProgrammeConfig, box?: number): LiveItem[] {
  const begunWork = steps.some((x) => ROW_KINDS.has(x.item.log.kind)) || tickedCount(draft) > 0;
  return sessionGroups(s).flatMap((g, group) =>
    g.entries.map((e): LiveItem => {
      if (e.kind === 'warmup') {
        const done = draft?.warmup !== undefined;
        return { slot: WARMUP, name: WARMUP_NAMES[e.name] ?? e.name.replace(/_/g, ' '), group, pair: false, state: done ? 'done' : 'todo', ...(!done && begunWork ? { passed: true } : {}), ...(e.min !== undefined ? { min: e.min } : {}), singlePending: false };
      }
      const slot = slotOfEntry(e)!;
      const spec: Spec = e.kind === 'cmj' ? { slot: 'cmj', type: 'cmj', date, load: null } : specFromLive(e.item, date, config, box);
      const step = steps.filter((x) => ROW_KINDS.has(x.item.log.kind) && slotOfLog(x.item.log) === slot).pop();
      const single = steps.filter((x) => x.item.log.kind === 'single' && (x.item.log as SingleLog).lift === slot).pop();
      const skipped = steps.some((x) => x.item.log.kind === 'single_skipped' && x.item.log.lift === slot);
      const it: LiveItem = { slot, name: e.kind === 'cmj' ? 'Jump test' : displayName(slot, config), spec, group, pair: g.pair, state: step ? logState(step.item.log) : 'todo', singlePending: spec.single !== undefined && !spec.singleTaken && !skipped && !single };
      if (step) it.step = step;
      if (single) it.single = single;
      return it;
    }),
  );
}

const todo = (i: LiveItem): boolean => i.state === 'todo' && !i.passed;

export type Focus = { key: string; open: string | null } | { key: string; after: string } | null;

/**
 * The open exercise: the one the athlete tapped; else the one after the last
 * logged, then back round to what was passed over; else one with sets already
 * ticked; else the first left. A pair opens together until both are done.
 */
export function openItems(items: LiveItem[], focus: Focus, key: string, draft: SessionDraft | null): LiveItem[] {
  const left = items.filter(todo);
  const f = focus && focus.key === key ? focus : null;
  let target: LiveItem | undefined;
  if (f && 'open' in f) {
    if (f.open === null) return [];
    target = items.find((i) => i.slot === f.open && i.state === 'todo');
  } else if (f) {
    const at = items.findIndex((i) => i.slot === f.after);
    target = left.find((i) => i.slot === f.after) ?? items.slice(at + 1).find(todo);
  }
  target ??= f ? undefined : left.filter((i) => i.spec && exerciseOf(draft, i.slot).sets.length > 0).sort((a, b) => lastAt(draft, b.slot).localeCompare(lastAt(draft, a.slot)))[0];
  target ??= left[0];
  if (!target) return [];
  // A half that was skipped or swapped leaves the pair; one that is done stays until the other is.
  return target.pair ? items.filter((i) => i.group === target!.group && i.spec && (i.state === 'todo' || i.state === 'done')) : [target];
}
const lastAt = (d: SessionDraft | null, slot: string): string => exerciseOf(d, slot).sets.at(-1)?.at ?? '';

/** The exercise whose next set is the one being done. */
export function doingSlot(open: LiveItem[], draft: SessionDraft | null): string | undefined {
  const left = open.filter((i) => i.state === 'todo');
  if (left.length <= 1) return left[0]?.slot;
  return turnOf(left.map((i) => i.slot), new Map(left.map((i) => [i.slot, i.spec!])), draft);
}

export const isComplete = (i: LiveItem, draft: SessionDraft | null): boolean => i.spec !== undefined && allTicked(i.spec, exerciseOf(draft, i.slot));
