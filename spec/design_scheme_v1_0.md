# Design scheme for the Acro Base S&C app

Version 1.0 | 29 December 2026 | New file. It edits no existing spec file. It governs how every screen looks and behaves from interface release 4.0. Where it conflicts with the look described in `ui_spec_v1_12.md` and earlier, this file wins; what those files say about what the app records, and when, still stands.

All numbers in the examples are invented.

## 1. What the athlete decided

These are the programme owner's decisions and are not open to reinterpretation.

1. Calm. This is strength work, not interval training: no poster-size digits, no blocks of saturated colour.
2. The exercise being done is open; every other exercise of the session stays on the same screen. Scrolling is fine. Sections are separate cards with space between them.
3. A soft personality: a warm companion, never a hype coach. It lives in the wording.
4. Colour means time and nothing else: done, doing, next up.
5. Shapes carry navigation. Words and numbers alone are not enough.
6. Inside an exercise, every set row uses the same text size. The set being done is marked by its box and colour, never by bigger text.

## 2. Eight principles

1. Every element earns its place. If nobody can say what a line, box, colour or word is for, remove it.
2. One item leads: the set being done. Everything else steps back.
3. Colour is information about time (section 3). Most of the screen is neutral. Colour is never the only signal; a shape says the same thing.
4. Group with space and surface. No outlined boxes.
5. Importance is visible without reading: doing is strongest, next up is normal, done is quietest.
6. The common case costs one tap; rare actions sit behind a "..." button.
7. The body sets the sizes: every tap target at least 44 x 44 px; no text under 13 px except tab labels at 11 px.
8. Say only what is true. Show minutes since the session started. Never show minutes left or a rest target: the programme holds neither.

## 3. Colour

### 3.1 Neutrals

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--bg` | `#F7F3EC` | `#111219` | The page |
| `--card` | `#FFFFFF` | `#1C1E29` | Cards, sheets, the tab bar |
| `--text` | `#1C2033` | `#F3F1EC` | Main text |
| `--text-2` | `#666B7A` | `#A4A8B6` | Supporting text, finished work |
| `--ink` | `28 32 51` | `243 241 236` | The RGB triple the next four are mixed from |
| `--line` | ink at 9% | ink at 10% | Hairline between rows inside one card |
| `--fill` | ink at 5% | ink at 7% | Quiet boxes: a set still to do, chips, icon buttons |
| `--fill-2` | ink at 9% | ink at 12% | Selected tab, tracks |
| `--faint` | ink at 30% | ink at 34% | Hollow rings, chevrons |

### 3.2 The three time colours

Each has a deep shade, a tint, and a lighter shade for glyphs in dark mode.

| State | Deep | Tint (light) | Glyph in dark | Tint (dark) |
|---|---|---|---|---|
| Done | `#0E7A6E` | `#D5F2EC` | `#5FD3C3` | deep mixed 30% into `--card` |
| Doing | `#2550C8` | `#DDE7FF` | `#8FB0FF` | deep mixed 30% into `--card` |
| Next up | `#9A6A00` | `#FFF0C2` | `#F2C94C` | deep mixed 30% into `--card` |

Rules:
- Nothing on any screen uses a colour outside 3.1 and 3.2. There is no red, no fourth accent. Warnings and destructive actions use `--text`, a warning glyph and plain words.
- White text sits only on a deep shade. Measured contrast of white on deep: doing 6.86, done 5.21, next up 4.73 to 1 (4.5 is the minimum for text).
- Text in a time colour sits only on `--card` or `--bg`, never on its own tint (deep on its own tint is as low as 4.17 to 1). Glyphs on a tint are fine (3 to 1 is the minimum for graphics).
- `--text-2` on `--card` is 5.32 and on `--bg` 4.81 to 1.
- In History everything is in the past, so the only time colour is done. A skipped item is neutral: a dash glyph in `--text-2`.
- A faint wash of the doing tint sits behind the title while a session is live (a radial gradient from the top right, fading out within 300 px). No wash when no session is live.

## 4. Type

System font only: `-apple-system, system-ui, "SF Pro Text", sans-serif`. No web fonts. Numbers use `font-variant-numeric: tabular-nums`.

| Role | Size / line | Weight |
|---|---|---|
| Day title | 28 / 34 | 700 |
| Exercise title in an open card | 20 / 25 | 700 |
| Row text, set text, buttons | 17 / 22 | 400, or 600 for the weight in a set row and for values |
| Supporting text | 15 / 20 | 400, or 600 for the rest time and button labels |
| Section label, small label | 13 / 18 | 400 |
| Tab label | 11 / 13 | 600 |

Six sizes and three weights. Nothing else. Every set row is 17 px whatever its state (decision 6).

## 5. Space and shape

- Page side margin 20 px. Top of page clears the safe area; bottom of the scroll area clears the tab bar by 24 px.
- Card: radius 24 px, no outline, no shadow, padding 16 to 18 px.
- Between a card and the next card of the same section 8 px; before a section label 26 px; label to its card 10 px.
- Set row: height 56 px (44 px when done), radius 16 px, 8 px apart.
- Badge: 40 x 40 px, radius 12 px (small: 24 x 24 px, radius 8 px).
- Buttons and chips are capsules (fully rounded). The main button is 44 px tall.
- Only the tab bar, sheets and the undo pill float; they carry one soft shadow. Nothing else has a shadow.
- State changes ease over 150 to 200 ms. With `prefers-reduced-motion`, no animation.

## 6. The shape vocabulary

The same shapes mean the same thing everywhere.

| State | Shape |
|---|---|
| Done | A tick; a solid dot; a faded line of text with no box round it |
| Doing | A solid numbered circle in a tinted box with a "Done" button; a long pill on the session map |
| Next up | A hollow circle in a plain grey box; a hollow dot |
| Skipped | A dash, neutral |

## 7. Components

**Session map.** Directly under the day title: one dot per exercise in plan order, grouped by section with a wider gap between groups. Done: solid 10 px dot in the done colour. Doing: a 26 x 10 px pill in the doing colour. Next up: hollow 10 px dot in the next-up colour. Skipped: a short neutral dash. At the right end, minutes since the session started ("31 min", 15 px, 600). Tapping a dot scrolls to that exercise and opens it. The row's tap area is 44 px tall.

**Badge.** A rounded tile holding a simple line glyph for the kind of exercise: warm-up, test, jump or explosive, barbell, dumbbell or machine, bodyweight pull, hold. The glyph says what kind it is; the tile's colour says done, doing or next up. Glyphs are inline SVG in the page, drawn with a 2 px round stroke. A slot with no mapping gets the dumbbell glyph. The mapping from slot to glyph lives in the interface code, not in the programme config.

**Section label.** 13 px, `--text-2`, above a card: "Next · alternate these two", "Then", "Warm-up". Plain words.

**Done row.** One card row summarising finished exercises: their small badges in the done colour, then "5 done", then a chevron. Tapping it opens the list of finished exercises, each of which opens its record for correction.

**Exercise card (open).** Top to bottom:
1. Header: badge (doing), exercise title, one supporting line (for example "2 sets of 3 · 85% of your max"), and a 32 px "..." icon button (44 px tap area).
2. Last-time chip: a quiet capsule, "Last time 95 kg × 2 · 3 left". Shown once here, never repeated in the rows. Absent when there is no last time.
3. Set rows, one per set:
   - Done: tick in a done-tint circle, the weight and reps in `--text-2` at weight 400, "Set 1" at the right. No box.
   - Doing: doing-tint box, solid doing circle with the set number in white, weight and reps, and the "Done" button (doing deep, white text, a tick glyph).
   - Next up: `--fill` box, hollow circle with the set number, weight and reps.
   Tapping the weight or reps in a doing or next-up row opens the change sheet.
4. Rest pill: appears between the last finished row and the doing row once a set has been done. A quiet capsule: a small clock glyph, "Resting", and the time counting up. No progress ring and no target.
5. Cue line: one line of the coaching words for this moment, 15 px `--text-2`, with a small speech glyph in the doing colour.

**The last set.** Where the log needs more than "done" (reps achieved and reps left on the last set of a lift; whether a set slowed on an explosive lift; a reading for a test), tapping "Done" on the last set turns that row into the answer step inside the same tinted box: the question in plain words, the answer as equal capsules (for reps left: 0, 1, 2, 3, 4+), a stepper where a number is needed, pre-filled with the prescribed value. The exercise is logged when the answer is given. No separate page.

**Done-or-not exercises.** One doing row with the "Done" button.

**Pairs.** Two exercises done alternately share one card while either is open, with a small label at the top in the doing colour ("Pair · alternate these two") and a hairline between them. The doing row moves A1, B1, A2, B2 by itself; either exercise's rows can be tapped out of turn. In the next-up list the pair is one card with two rows whose badges are joined by a 2 px line.

**Next-up row.** Badge (next up), exercise name, one supporting line ("2 sets of 6 · up from 24 kg"), and at the right the weight (600) with one small hollow dot per set beneath it. 68 px tall. Tapping it opens that exercise.

**Buttons.** Main: capsule, 44 px, doing deep with white text; at most one per screen region. Quiet: capsule, `--fill`, `--text`. Icon button: 32 or 36 px circle on `--fill` with a 44 px tap area.

**Sheet.** Slides up from the bottom over a dimmed page: `--card`, top corners 28 px, a grabber, a title, then list rows or controls. Used for everything rare: exercise options, change weight or reps, something else, skip, out of time, session options, confirmations. A sheet never holds more than one decision.

**Undo pill.** After every logged action a capsule appears above the tab bar for 6 seconds: "Undo: front squat set 1". Also available in the session "..." sheet while it applies.

**Tab bar.** A floating capsule, 62 px tall, 24 px from the sides and 22 px from the bottom, `--card` at 95% with a soft shadow. Three tabs: Today, History, More. The selected tab is `--text` on a `--fill-2` pill; the others `--text-2`. No time colour in the tab bar.

**Segmented control.** A `--fill` capsule holding two or three options; the selected one is a `--card` capsule. Used for Sessions and Lifts in History.

**List row.** Inside a card: 52 px minimum, title at 17 px, optional supporting line at 15 px, optional value at the right, optional chevron. Hairline between rows, inset to the text.

## 8. Screens

**Today, before starting.** Eyebrow ("Mon 28 Dec · Week 16 of 25"), day title, one line ("About 65 min · 2 changes from last week"). The check-in the app already asks before a session, as one card with the question and its answers as capsules. Then the whole session as next-up cards grouped by section, every exercise in the next-up colour. No session map yet.

**Today, session live.** Eyebrow, title, session map, done row (once anything is done), the open exercise card, then everything still to come as next-up cards under section labels. Exactly one exercise (or one pair) is open. When an exercise is logged the next unfinished one in plan order opens. Any exercise can be opened at any time from its row or its dot.

**Today, finished.** The open card is replaced by a closing card: a warm line with the true duration ("That's the session. 62 minutes."), what was done and what was skipped, one main button "Back up now", and the next session named without a date. The session finishes itself when the last item is logged or skipped. A session left unfinished can be closed from the session "..." sheet at any later time; the screen says plainly that it was left open and never invents an end time.

**Session "..." sheet.** Out of time; switch day; close the session; undo. "Out of time" opens a choosing sheet: the programme's own short-session words for this day at the top, shown as they are; then the unfinished exercises, each toggling between keep and drop, all starting as keep; one button confirms ("Drop 3, keep 2") and logs the dropped ones as skipped for time; a second, quiet button drops everything left. The app does not work out for itself what to drop: the config holds that guidance as words only, and the athlete chooses.

**Exercise "..." sheet.** How to do it (the cue and note the config holds), warm-up sets where the app already computes them, change weight or reps, do something else, skip with a reason.

**History.** Segmented control: Sessions, Lifts.
- Sessions: cards by programme week, newest first. Each row: day name, date in words, a small strip of dots (done or dash) for that session, and the duration only where the log holds a believable one. A session left open says so.
- Session record: the Today layout in its finished state, read only, with corrections behind "...".
- Lifts: one row per lift with its badge, the latest value and a small neutral line of its history. Tapping opens the lift page: the latest number, a line chart across the weeks in `--text` with the last point marked, and the sessions listed beneath. A lift whose weight is held on purpose says so. Any word about a trend must be true of the numbers shown.

**More.** Backup, export and import, settings and the version, as grouped list rows.

Every function the app has today keeps working. Nothing is removed; things move into the components above.

## 9. Behaviour that the look depends on

1. Ticking a set is a draft held by the interface. The log entry for the exercise is written once, in the existing format, when the exercise is completed (after the last-set answer where one is needed). The log format, the engine and storage of state do not change.
2. Drafts survive leaving the screen, switching tabs and reloading the app, and are cleared when the exercise is logged, skipped or the session is closed.
3. The rest time counts up from the last tick and stops at the next. It is not stored in the log.
4. Undo reverses the last tick or the last logged exercise.
5. The session clock shows whole minutes since the session started. It is never shown for a session whose start is unknown.
6. Nothing on screen is computed that the engine or config does not provide. If a figure is not known, the element is absent, not estimated.

## 10. Words

Tone: a calm friend who knows the programme. Short sentences. First person singular for the app is allowed ("tell me how many"). No exclamation marks, no praise for ordinary things, no commands in capitals, no jargon the athlete would not say. Dates in words.

Interface words introduced here: "Done", "Resting", "Last time", "Next · alternate these two", "Then", "Pair · alternate these two", "5 done", "Before we start:", "Back up now", "That's the session.", "Out of time", "Drop 3, keep 2", "Undo: front squat set 1", "How many reps were left?".

The coaching words held in the programme config (cues, notes, stop rules, short-session and running-long lines, swap notes) are not reworded in this release. They are shown as they are.

## 11. Platform

- Phone first, 390 x 844 as the reference, usable from 360 x 640.
- Light and dark follow the phone. Both are first-class.
- `viewport-fit=cover` with safe-area padding; the status bar style must leave the clock readable on `--bg` in both themes.
- No new dependencies. Styles in `index.html`, interface code in `src/ui/`.
- Works offline exactly as now.

## 12. Acceptance

A screen is accepted only if every answer is yes.

1. Can every element be justified in one sentence?
2. Is exactly one thing strongest, and is it the set being done?
3. Are the only colours those of section 3, with the three time colours meaning done, doing and next up, each backed by its shape?
4. Are sections cards separated by space, with no outlined boxes?
5. Is finished work the quietest thing on screen?
6. Is the text size identical in every set row?
7. Is a set done as written logged in one tap?
8. Are last time's numbers shown once, by the exercise title?
9. Are skip, swap, change and "out of time" available but behind "..."?
10. Is every tap target at least 44 x 44 px and no text under 13 px (tab labels 11 px)?
11. Does the screen claim only what the app knows?
12. Is every exercise of the session on the one screen, with the current one open?
13. Do the words sound like a warm companion?
14. Do the unit tests, the phone-screen tests and the typecheck all pass, with the engine, storage and log format untouched?

Evidence for acceptance: phone-size screenshots in light and dark of each screen and state in section 8, taken from the built app with synthetic data.
