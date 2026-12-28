# Design scheme for the Acro Base S&C app: amendment 1.1

Version 1.1 | 29 December 2026 | New file. It amends `design_scheme_v1_0.md` in exactly the values and the one component below, and nothing else. No existing file is edited.

**Why.** In dark mode the Done button and the numbered circle stood out from the doing box at only 1.94 to 1. Shapes that carry meaning need 3 to 1.

| Dark mode only | v1.0 | v1.1 | Made from |
|---|---|---|---|
| Doing, deep (`--doing`: buttons, the numbered circle, a chosen answer) | `#2550C8` | `#456DD9` | The deep shade mixed 30% towards the doing glyph `#8FB0FF` |
| Doing, tint (`--doing-tint`: the box of the set being done) | deep mixed 30% into `--card` (`#1F2D59`) | `#1E2746` | v1.0's deep shade mixed 18% into `--card` |
| The chosen half of a two-way switch (`--chosen`: Sessions / Lifts) | `--card`, all but invisible on its track | ink at 16% (`rgb(243 241 236 / 0.16)`) | `--ink` |

Measured: button and circle on the box 3.10 to 1; white on the button 4.73 to 1; main text on the box 12.98 to 1; the doing glyph on the box 6.85 to 1.

Light mode, the done and next-up shades, and every other rule of v1.0 stand.

In light mode the chosen half stays `--card`.

## Undo is part of the page

This replaces the "Undo pill" component of v1.0 §7. The list of what floats in v1.0 is now: the tab bar and sheets, and nothing else.

**Why.** A capsule floating above the tab bar covered buttons. Keeping room for it held only while the words were as wide as on the machine that measured them; another phone, font or text size broke it. Something inside the page's own rows can cover nothing.

**Undo capsule.** 44 px tall, `--fill`, the undo glyph and "Undo" at 15 px, 600. It fades in, stays 6 seconds and fades out, inside a row that keeps its height and its place.

| After | Where |
|---|---|
| A set is ticked or changed, or a main lift is stopped early | The rest row of the open exercise: 44 px tall, undo at its left end, "Resting 0:05" in its centre. The row also stands above the last set's question |
| Anything else: an exercise logged, skipped, swapped or dropped, the warm-up, the tendon check, closing | The right of the done row ("6 done"), before the chevron. It names what it undoes ("Undo: Front squat") where that fits on one line, else says "Undo" |
| Either, when its row is not on the screen | The other of the two rows. With neither, a list row at the top of the content |

The list row does not go by itself, because the page would move under the thumb: it stays until the screen changes or undo no longer applies.
