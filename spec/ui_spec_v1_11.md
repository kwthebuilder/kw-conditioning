# Interface Specification v1.11

**Version 1.11 | 25 December 2026 | Supersedes v1.10.** Everything in v1.10 stands, with §37 below added; read "config v1.13" as "config v1.14" and "engine spec v1.13" as "engine spec v1.14".

**v1.11 change note: release 3.8, the explosive work and the hip abduction in weeks 16 to 19 (athlete-approved 25 Dec 2026, design rationale v3.12, SPEC_QUESTIONS Q66).**

## 37. Weeks 16 to 19: the explosive work and the hip abduction (v1.11)

- **Day 2 opens with three items, in this order, before the deadlift.** "Jump shrug" 2 × 3, "Bulgarian split squat jump" 2 × 3 each side, "Dumbbell push press, fast" 3 × 3.
- **Jump shrug.** The item note reads "2 sets in weeks 16 to 19. Use the same weight as last time: none is added, so do not work up to a heavier one. Lower the bar only to just above the kneecaps, bring it back to mid-thigh, then jump as high as you can. The shrug is the follow-through."
- **Held weight (engine A.49).** From week 16 on, Block 4 and later included, a held lift with a load reads "Weight held: no more is added to this lift. Log a different weight if you change it." in place of the clean-session count. Once logged at that weight it reads "Holding 60 kg. No more weight is added to this lift.", with its own load.
- **Bulgarian split squat jump.** Logged with Done or Skip, like every fixed item. Its cue opens "Bodyweight, shoes on, back foot on the bench." and gives the dead stop, the still landing, and when to end the set or drop the exercise. One swap: "Split squat jump, back foot on the floor".
- **Dumbbell push press, fast.** Its Day 2 note reads "Moved here from Day 1 for weeks 16 to 19. First time: pick a light pair you can drive fast, then keep that pair every week." It keeps one load record whichever day it is on. It is not on Day 1 in these weeks and returns there in week 20.
- **Seated hip abduction.** On Day 1, straight after the front squat: a block headed "Superset: alternate the two" with "Romanian deadlift, dumbbells" 2 × 6, then "Seated hip abduction" 2 sets. Its item note reads "Moved here from Day 2 for weeks 16 to 19. Alternate it with the Romanian deadlift." It keeps its one load record. On Day 2 "Bulgarian split squat, 3 s lowering" is a plain block and there is no abduction.
- **Minutes.** "about 65 min, 80 max" on Day 1 and "about 73 min, 80 max" on Day 2; "about 68 min, 80 max" on both days in week 15 and in Block 4.
- **Running-long and short-session lines.** Block 3 has its own four (§36). The keys are per block, so week 15 shows them too; Block 4 reads the shared lines.
  - `text.session_note_day1_M3`: "Running long? First drop the pull-up to 2 sets, then leave it out. The push press never drops below 1 set. Never cut the jumps, the front squat, the Romanian deadlift or the abduction."
  - `text.session_note_day2_M3`: "Running long? First drop the row to 2 sets, then leave it out. Then swap the split squat for the hack squat. Never cut the jump shrug, the deadlift or the press."
  - `text.short_day1_M3`: "Only 45 to 50 minutes? Keep the jump test, drop jumps, trap-bar jumps, front squat, the dumbbell Romanian deadlift with the seated abduction, and 1 set of the push press. Everything else goes this time; skip it with Time as the reason."
  - `text.short_day2_M3`: "Only 45 to 50 minutes? Keep the jump shrug, the light push press at 2 sets, the deadlift, the split squat, and the strict press at 2 sets. The split squat jump and the row go this time; skip them with Time as the reason."
- **Unchanged.** The items, sets, pairings and minutes of week 15, Block 4, the taper and Blocks 1 and 2. No new controls.
- **Test.** `e2e/release38.e2e.ts`.
