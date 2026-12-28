# Design scheme for the Acro Base S&C app: amendment 1.1

Version 1.1 | 29 December 2026 | New file. It amends `design_scheme_v1_0.md` in exactly the values below and nothing else. No existing file is edited.

**Why.** In dark mode the Done button and the numbered circle stood out from the doing box at only 1.94 to 1. Shapes that carry meaning need 3 to 1.

| Dark mode only | v1.0 | v1.1 | Made from |
|---|---|---|---|
| Doing, deep (`--doing`: buttons, the numbered circle, a chosen answer) | `#2550C8` | `#456DD9` | The deep shade mixed 30% towards the doing glyph `#8FB0FF` |
| Doing, tint (`--doing-tint`: the box of the set being done) | deep mixed 30% into `--card` (`#1F2D59`) | `#1E2746` | v1.0's deep shade mixed 18% into `--card` |
| The chosen half of a two-way switch (`--chosen`: Sessions / Lifts) | `--card`, all but invisible on its track | ink at 16% (`rgb(243 241 236 / 0.16)`) | `--ink` |

Measured: button and circle on the box 3.10 to 1; white on the button 4.73 to 1; main text on the box 12.98 to 1; the doing glyph on the box 6.85 to 1.

Light mode, the done and next-up shades, and every rule of v1.0 stand.

In light mode the chosen half stays `--card`.
