/**
 * The frame round every screen: which screen, which sheet, and the tab bar.
 * The screens are today.ts, history.ts, record.ts and more.ts; the sheets are
 * sheets.ts, correct-sheets.ts and more.ts. design_scheme_v1_0.md governs the look.
 *
 * Builds DOM only. Every change goes back through ctx: live logging
 * through update(), corrections through amend() (engine A.23, A.28).
 */
import type { App, Ctx, Tab } from './app';
import { tabBar } from './components';
import { placeUndo } from './undo';
import { addSheet, editSheet } from './correct-sheets';
import { h, type Child } from './dom';
import { historyScreen, liftScreen } from './history';
import { moreScreen } from './more';
import { recordScreen } from './record';
import { anySheet } from './sheets';
import { todayScreen } from './today';

const TABS: [Tab, string, string][] = [
  ['today', 'Today', 'tabToday'],
  ['history', 'History', 'tabHistory'],
  ['more', 'More', 'tabMore'],
];
const BACK: Record<Tab, string> = { today: '‹ Today', history: '‹ History', more: '‹ More' };

export function renderApp(app: App, ctx: Ctx, appVersion: string): HTMLElement {
  const sc = app.screen;
  let body: Child[];
  let tab: Tab;
  if (sc.kind === 'record' && ctx.record) [body, tab] = [recordScreen(app, ctx), sc.from];
  else if (sc.kind === 'lift') {
    tab = sc.back.kind === 'today' || sc.back.kind === 'more' ? sc.back.kind : 'history';
    body = liftScreen(app, ctx, sc.slot, BACK[tab]);
  } else if (sc.kind === 'history') [body, tab] = [historyScreen(app, ctx), 'history'];
  else if (sc.kind === 'more') [body, tab] = [moreScreen(app, ctx, appVersion), 'more'];
  else [body, tab] = [todayScreen(app, ctx), 'today'];
  body = placeUndo(app, ctx, body);
  // A session being edited or added waits under whatever sheet is on top of it.
  const under = app.edit === null ? null : app.edit.kind === 'add' && app.edit.step === 1 ? addSheet : editSheet;
  const sheet = (app.sheet ? anySheet(app, ctx, app.sheet) : null) ?? under?.(app, ctx) ?? null;
  return h('div', { class: `screen-${sc.kind}` }, ...body, tabBar(TABS, tab, ctx.go), sheet);
}
