# Interface Specification v1.10

**Version 1.10 | 14 December 2026 | Supersedes v1.9.** Everything in v1.9 stands, with §36 below added; read "config v1.12" as "config v1.13" and "engine spec v1.12" as "engine spec v1.13".

**v1.10 change note: release 3.7, Blocks 3 and 4 and the taper (athlete-approved 14 Dec 2026, design rationale v3.10, SPEC_QUESTIONS Q65).**

## 36. Blocks 3 and 4 and the taper (v1.10)

- **Day 2 press.** On A weeks the last upper block reads "Dumbbell strict press, standing" with the row; the item note reads "A week: dumbbells. Next week the one-arm landmine press; each keeps its own load." On B weeks (programme weeks 16, 18, 20, 22, 24) the same place reads "1-arm landmine press, no leg drive", with its own load (or "pick a load, try 25 kg" before it is first logged) and the note "B week: one-arm landmine press, no leg drive, 6 to 8 reps each side. …". Logging it records the landmine slot. No new controls.
- **Gone from the screen in Blocks 3 and 4 and the taper.** The one-arm landmine clean and push press and the one-arm overhead carry.
- **Day 1.** The Spanish squat hold is the last block; its cue reads "4 hard holds of about 10 seconds, at the end of the session."
- **B weeks.** Main lifts, pull-up and row read as §35 on weeks 16, 18, 20, 22 and 24.
- **Running-long and short-session lines.** A block may carry its own line: the interface reads `text.session_note_day1_M2` (and the same for Day 2 and `short_day1`, `short_day2`, any mesocycle id) before the shared line. Config v1.13 gives Blocks 1 and 2 their v1.12 lines unchanged; Blocks 3 and 4 and the taper read the new shared lines, which follow the cut order approved on 14 Dec (pull first; the presses stay). Display only (A.39).
- **Day 2 minutes.** "about 68 min, 80 max" in Blocks 3 and 4.
- **Test.** `e2e/release37.e2e.ts`.
