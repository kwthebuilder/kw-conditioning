# Interface Specification v1.11

**Version 1.11 | 25 December 2026 | Supersedes v1.10.** Everything in v1.10 stands, with §37 below added; read "config v1.13" as "config v1.14" and "engine spec v1.13" as "engine spec v1.14".

**v1.11 change note: release 3.8, the explosive work in weeks 16 to 19 (athlete-approved 25 Dec 2026, design rationale v3.12, SPEC_QUESTIONS Q66).**

## 37. Weeks 16 to 19: the explosive work (v1.11)

- **Day 2 opens with three items, in this order, before the deadlift.** "Jump shrug" 2 × 3, "Bulgarian split squat jump" 2 × 3 each side, "Dumbbell push press, fast" 3 × 3.
- **Jump shrug.** The item note reads "2 sets in weeks 16 to 19. Use the same weight as last time: none is added, so do not work up to a heavier one. Lower the bar only to just above the kneecaps, bring it back to mid-thigh, then jump as high as you can. The shrug is the follow-through."
- **Held weight (engine A.49).** From week 16 on, Block 4 and later included, a held lift with a load reads "Weight held: no more is added to this lift. Log a different weight if you change it." in place of the clean-session count. Once logged at that weight it reads "Holding 60 kg. No more weight is added to this lift.", with its own load.
- **Bulgarian split squat jump.** Logged with Done or Skip, like every fixed item. Its cue opens "Bodyweight, shoes on, back foot on the bench." and gives the dead stop, the still landing, and when to end the set or drop the exercise. One swap: "Split squat jump, back foot on the floor".
- **Dumbbell push press, fast.** Its Day 2 note reads "Moved here from Day 1 for weeks 16 to 19. First time: pick a light pair you can drive fast, then keep that pair every week." It keeps one load record whichever day it is on. It is not on Day 1 in these weeks and returns there in week 20.
- **Minutes.** "about 61 min, 80 max" on Day 1 and "about 77 min, 80 max" on Day 2; "about 68 min, 80 max" on both days in week 15 and in Block 4.
- **Short-session line.** Block 3 has its own Day 2 line (`text.short_day2_M3`, §36): "Only 45 to 50 minutes? Keep the jump shrug, the light push press at 2 sets, the deadlift, the split squat with the seated abduction, and the strict press at 2 sets. The split squat jump and the row go this time; skip them with Time as the reason." The key is per block, so a Day 2 in week 15 shows it too.
- **Unchanged.** The items, sets and minutes of week 15, Block 4, the taper and Blocks 1 and 2. No new controls.
- **Test.** `e2e/release38.e2e.ts`.
