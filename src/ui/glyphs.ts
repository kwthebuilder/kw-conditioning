/**
 * The line glyphs and which exercise gets which (design_scheme_v1_0.md §6, §7).
 * The glyph says what kind of work it is; its colour says done, doing or next up.
 */
export type Kind = 'warm' | 'test' | 'jump' | 'main' | 'strength' | 'pull' | 'hold';

/** [viewBox size, path data, filled]. Drawn with a 2 px round stroke unless filled. */
export const GLYPHS: Record<string, [number, string, boolean?]> = {
  warm: [24, 'M15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 0 1 7.2 0zM12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6'],
  test: [24, 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'],
  jump: [24, 'M13.2 2.5 5.5 13.3h5.3L9.8 21.5l8.7-11.3h-5.9z', true],
  main: [24, 'M2.5 12h19M6.5 7v10M17.5 7v10M3.8 9.5v5M20.2 9.5v5'],
  strength: [24, 'M8.5 12h7M7 8v8M17 8v8M4.3 10v4M19.7 10v4'],
  pull: [24, 'M3.5 4.5h17M8 4.5v5l4 3 4-3v-5M12 12.5v8'],
  hold: [24, 'M19 13.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM12 10v3.8l2.3 1.5M10 3.2h4'],
  dash: [24, 'M7 12h10'],
  tick: [16, 'M3.5 8.5l3 3 6-6.5'],
  clock: [16, 'M13.5 8a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0zM8 5v3.2l2 1.3'],
  last: [16, 'M2.5 8a5.5 5.5 0 1 0 1.8-4.1M2.5 2.5v2.8h2.8M8 5v3.2l2 1.3'],
  speech: [18, 'M3 4.5h12V12H8.5l-3 2.8V12H3z'],
  pair: [16, 'M3 5.5h9.5M10 3l2.5 2.5M13 10.5H3.5M6 13l-2.5-2.5'],
  warn: [18, 'M9 2.8 16 15H2zM9 7.3v3.4M9 12.9v.1'],
  undo: [18, 'M3.5 7.5h7.5a4 4 0 0 1 0 8H7M6.5 4.5l-3 3 3 3'],
  chev: [14, 'M4 1l6 6-6 6'],
  dots: [16, 'M4 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM9.5 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM15 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z', true],
  tabToday: [24, 'M7 3h10a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm1.2 5.2a1 1 0 0 0 0 2h7.6a1 1 0 0 0 0-2zm0 4a1 1 0 0 0 0 2h7.6a1 1 0 0 0 0-2zm0 4a1 1 0 0 0 0 2h4.6a1 1 0 0 0 0-2z', true],
  tabHistory: [24, 'M5 12h1a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 6 20H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 12zM11.5 7h1A1.5 1.5 0 0 1 14 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 11.5 7zM18 4h1a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 20h-1a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 18 4z', true],
  tabMore: [24, 'M7 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM21 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0z', true],
};

/** A slot with no entry gets the dumbbell. */
const KIND: Record<string, Kind> = {
  cmj: 'test',
  phase_test: 'test',
  depth_jump: 'jump',
  rsi_ladder: 'jump',
  depth_landing: 'jump',
  skater_bound: 'jump',
  trap_bar_jump: 'jump',
  kb_swing: 'jump',
  jump_shrug: 'jump',
  bss_jump: 'jump',
  db_pp_explosive: 'jump',
  landmine_cpp: 'jump',
  front_squat: 'main',
  deadlift: 'main',
  rdl: 'main',
  pull_up: 'pull',
  abd_iso: 'hold',
  pallof: 'hold',
  spanish_squat_iso: 'hold',
};

export const kindOf = (slot: string): Kind => (slot === '*warmup' ? 'warm' : (KIND[slot] ?? 'strength'));
