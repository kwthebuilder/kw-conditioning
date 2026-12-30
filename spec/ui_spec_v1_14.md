# Interface Specification v1.14

**Version 1.14 | 31 December 2026 | Supersedes v1.13.** A short delta. Everything in v1.13 stands, with §55 below added; read "config v1.15" as "config v1.16". Engine spec v1.14 is unchanged: no rule, load record, step rule, log format or export format changes. The look and the layout are still governed by `design_scheme_v1_0.md` as amended by `design_scheme_v1_1.md`.

**v1.14 change note: release 4.1, the three overhead presses in weeks 17 to 19 (athlete-approved 31 Dec 2026, design rationale v3.13, SPEC_QUESTIONS Q92 to Q97).** In programme weeks 17 to 19 (Mon 4 Jan to Sun 24 Jan 2027) the light push press goes back to the front squat day, the strict press moves to the front squat day with the pull-up, and the heavy push press moves to the deadlift day, before the deadlift. Week 16 and everything outside weeks 17 to 19 read exactly as they did. One interface rule is new (a running-long or short-session line for a span of weeks) and one is completed (which day a lone logged item belongs to, for a B-week stand-in).

On screen the three presses keep their names: the light push press is "Dumbbell push press, fast" (slot `db_pp_explosive`), the heavy push press is "Dumbbell push press" (slot `db_pp_strength`), and the strict press is "Dumbbell strict press, standing" (slot `db_strict_press`) or, on a B week, "1-arm landmine press, no leg drive" (slot `landmine_strict_press`).

## 55. Weeks 17 to 19: the three presses (v1.14)

### The front squat day (Day 1)

- **Order.** The warm-up and the jump test; "Drop jump", "Skater bound", "Trap-bar jump", then "Dumbbell push press, fast" 3 × 3 in the same group as the jumps; "Front squat"; "Romanian deadlift, dumbbells" 2 × 6 alternated with "Seated hip abduction" 2 sets; the upper pair; "Spanish squat hold".
- **The light push press.** Its item note reads "Back on Day 1 for weeks 17 to 19. Use the same light pair every week; about 20 kg per hand is a sensible start. Every rep fast." It keeps its one load record whichever day it is on. It is not on Day 2 in these weeks.
- **The upper pair.** A pair, "alternate these two": the strict press, 3 sets, then "Weighted pull-up", 3 sets. In weeks 17 and 19 the press is "Dumbbell strict press, standing" and its note reads "On Day 1 for weeks 17 to 19, alternated with the pull-up. A week: dumbbells. Next week the one-arm landmine press; each keeps its own load." In week 18, the B week, the same place reads "1-arm landmine press, no leg drive", with its own load, and the note "On Day 1 for weeks 17 to 19, alternated with the pull-up. B week: one-arm landmine press, no leg drive, 6 to 8 reps each side. It keeps its own load, so log it here as usual. Dumbbells come back next week." Logging it records the landmine slot, as on Day 2 before (v1.10 §36). The pull-up is neutral grip in week 18, as on every B week.
- **Not on Day 1 in these weeks:** "Dumbbell push press". It is back with the pull-up from week 20.
- **Minutes.** "About 73 min, 80 at most" in weeks 17 and 19; "About 76 min, 80 at most" in week 18.

### The deadlift day (Day 2)

- **Order.** The warm-up; "Jump shrug" 2 × 3, held, and "Bulgarian split squat jump" 2 × 3 each side, in one group; then "Dumbbell push press" 2 sets in a group of its own; "Deadlift"; "Bulgarian split squat, 3 s lowering" 2 sets each side, alone; "Chest-supported row" 3 sets, alone.
- **The heavy push press.** Not a pair. Its item note reads "On Day 2 for weeks 17 to 19, before the deadlift. Rest 2 to 3 minutes between the two sets. First set with 1 to 2 left; last set to the last good rep." The same slot, load record and step rule as on Day 1.
- **The row.** Not a pair: no "alternate these two" on its group and no pair tag when it is open. In week 18 it carries its B-week note, pointing to the split-stance one-arm cable row, as before.
- **Not on Day 2 in these weeks:** "Dumbbell push press, fast", the strict press in either form, and "Seated hip abduction". The strict press is back with the row from week 20.
- **Minutes.** "About 68 min, 80 at most" in weeks 17 and 19; "About 70 min, 80 at most" in week 18.

### Week 16 and the other weeks

- **Week 16 is unchanged**, to the word: Day 1 has "Dumbbell push press" with the pull-up and no light push press, "About 65 min"; Day 2 has "Dumbbell push press, fast" with the jumps (its note still opens "Moved here from Day 1 for weeks 16 to 19.", SPEC_QUESTIONS Q95) and the strict press with the row, "About 73 min".
- **Week 15, Block 4, the taper and Blocks 1 and 2 are unchanged.** From week 20 both days read "About 68 min, 80 at most" and the pairs are as in v1.11 §37.

### A running-long or short-session line for a span of weeks (new rule)

- v1.10 §36 lets a block carry its own line (`text.session_note_day1_M3`). **A span of programme weeks may now carry its own too:** the key is the line's name, then `_w`, then the span as first week, a hyphen, last week: `text["session_note_day1_w17-19"]`. One week is written as a span of one, "18-18".
- **Reading order**, for each of the four lines (`session_note_day1`, `session_note_day2`, `short_day1`, `short_day2`): the first week-span line whose span covers the session's programme week; then the block's line; then the shared line. A span that does not cover the week is passed over. The taper still has no short-session line.
- Display only, as every `text` line is (engine A.39): no rule reads it. An older version of the app, which does not know these keys, shows the block's line.
- Config v1.16 carries four, for weeks 17 to 19. **Week 16 keeps the four `_M3` lines** it shows today, and week 15 with it. Block 4 reads the shared lines.
  - `text["session_note_day1_w17-19"]`: "Running long? First drop the pull-up to 2 sets, then leave it out. The strict press never drops below 2 sets. Never cut the jumps, the light push press, the front squat, the Romanian deadlift or the abduction."
  - `text["session_note_day2_w17-19"]`: "Running long? First drop the row to 2 sets, then leave it out. Then swap the split squat for the hack squat. The heavy push press never drops below 1 set. Never cut the jump shrug or the deadlift."
  - `text["short_day1_w17-19"]`: "Only 45 to 50 minutes? Keep the jump test, drop jumps, trap-bar jumps, front squat, the dumbbell Romanian deadlift with the seated abduction, and the strict press at 2 sets. Everything else goes this time; skip it and pick Out of time."
  - `text["short_day2_w17-19"]`: "Only 45 to 50 minutes? Keep the jump shrug, 1 set of the heavy push press, the deadlift and the split squat. The split squat jump and the row go this time; skip them and pick Out of time."

### Which day a lone logged item belongs to (completes engine A.48)

- A session normally says which day it was: by its start, its main lift, or its end. Only when a date has none of those does the interface work the day out from the items logged (engine A.48). That happens in a log with no session start around the item.
- **A B-week stand-in counts as the item it stands in for.** Until now the lookup compared the logged slot with the item's own slot only, so "1-arm landmine press, no leg drive", which is logged under its own slot (engine A.47), matched nothing and such a session was titled "Session", with no day. This was so in release 3.7 to 4.0 for every B week, week 16 included.
- **The order now**, for each logged item until one gives a day: (1) the items in force that week, each read as the slot it is that week (the stand-in on its B weeks, the item's own slot otherwise); (2) the items in force that week, under either of their two slots, so a dumbbell strict press logged on a B week still finds its day; (3) every week's items, under either slot. In each step the day is given only when exactly one of the two days has the slot.
- **In weeks 17 to 19** this reads the heavy push press as Day 2, both strict presses and the light push press as Day 1; in week 16 and from week 20, the heavy push press and the light push press as Day 1 (the light one as Day 2 in week 16) and both strict presses as Day 2.
- A session with a saved start, a main lift or an end is not touched by this, and none of it changes what was logged.

### The test-single day (engine A.34), unchanged rule

- In weeks 15, 16 and from week 20 the caps fall exactly where they did. If a lift first enters Block 3 in weeks 17 to 19 (it was not trained in weeks 15 and 16), the last upper block is the strict press with the pull-up on Day 1 and the row on Day 2, each capped at 2 sets; the heavy push press is already 2.

### Unchanged

- Every control, every other word, the look, History's layout, the log, the export and the backup. No slot, load record or step rule changes: a past session reads as it did, and every log replays to the same state under config v1.15 and v1.16.
- "From last time" on Today compares with the last session of the same day, as before (v1.13); in week 17 it therefore lists the press that has arrived under "New" and the one that has left under "Not today".

### Tests
Unit: `tests/release41.test.ts`. Phone screen: `e2e/release41.e2e.ts`. Vectors: `engine_test_vectors_v1_16.json` `templates`, `audit_trims`, `alternate_weeks.items`.
