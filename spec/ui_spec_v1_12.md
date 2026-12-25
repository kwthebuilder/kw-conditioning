# Interface Specification v1.12

**Version 1.12 | 25 December 2026 | Supersedes v1.11.** Everything in v1.11 stands except where §38 to §41 below say otherwise; read "config v1.14" as "config v1.15". Engine spec v1.14 is unchanged: nothing here changes a rule, a load, a log entry or the export.

**v1.12 change note: release 3.9, the interface (asked for by the athlete 25 Dec 2026, SPEC_QUESTIONS Q67; built for his review).** His brief: "a better way to view history, view whats happening today, record items done, more naturalistic copywriting."

## 38. Three tabs, and Today as one list (v1.12)

Replaces the layout of §3, the one-block-open rule of §14.1, and the place of the max tiles (§3, §33).

- **Tabs.** Today, History and Plan, on a bar at the bottom. A record or a lift opens inside its tab with a back link ("‹ Today", "‹ History"). Edit and Add a missed session keep their own two buttons in place of the tabs.
- **Page top.** The date ("Mon 28 Dec") or the tab's name, the week line, and the backup status ("Backup off", "Backup waiting", "Backed up"), which is also the button to the backup page. The app's name is at the foot of Plan.
- **Next session.** "Next session · Front squat day", "Day 1" with the day switch beside it, "10 exercises · about 65 min, 80 max", then "Day 1 is next. Last session: Day 2 on Thu 24 Dec." After switching: "You've picked Day 2. Day 1 was next."
- **Different from last time.** Under it, before the session starts: up to four lines comparing this plan with the last session of the same day: a main lift whose sets, reps or weight changed ("Front squat: 2 × 3 at 92.5 kg, was 2 × 2 at 95 kg"), then New, Heavier, Not today and Lighter. "Was" is what was lifted that day, or its plan where nothing was logged. Tests are left out. Nothing is shown when nothing differs.
- **Live session.** "Today's session", "Day 1", "4 of 10 logged · started 18:00", and a bar with one segment per exercise: done, skipped, left.
- **The list.** Every exercise in the order it is done, one line each: a mark, the name, the dose. Logged lines show what was done and, for a weighted exercise, what it changed. The numbered "Block 2" headings are gone; a superset keeps "Superset: alternate the two".
- **One open at a time.** The first exercise with nothing logged is open. Tapping a line opens it. After a log the next exercise opens, counted from the one just logged, and comes to the top of the screen. A superset opens as its pair, because its sets are ticked in turn.
- **The open exercise.** The weight at 40 px, the dose beside it, the coach's note, how hard to go, then "Last time". "How to do it" folds the app's own technique help once the exercise has been logged before. **A stop rule, a rest rule and every line from the config stay in view**, with one exception: the jump shrug's cue is folded, because its item note already carries what to do.
- **Short on time?** folds the running-long and short-session lines (§28, §36).
- **The tendon question** gives No and Yes equal weight. It still never blocks logging.
- **Plan** shows each main lift's estimated max with its next session (tapping opens the sheet of §33), the blocks, and the way to the backup page.

## 39. History: sessions and lifts (v1.12)

Replaces the row of §11 and the history list inside the max sheet (§8).

- **Sessions.** As §11, by programme week. A row reads: the date and day; the main lift ("Front squat 92.5 kg × 3, 3 left"; "Front squat skipped"; "Belt squat instead of front squat"); then "7 done · 1 skipped · 74 min". All done reads "All 11 done".
- **Lifts.** Every exercise logged with a weight, and the jump test: name, a small line, the latest value, and the change in words: "Up 8 kg since Thu 24 Sep", "Same for the last 3", "Same both times", "First logged Tue 22 Dec". The two main lifts show the estimated max. Exercises in this week's plan come first; the rest sit under "From earlier blocks". No verdicts and no targets.
- **One lift.** Its latest value, a line with its highest, lowest and two end dates, and every time it was done, newest first. What an entry said about next time shows on the newest only; the main lifts show what each entry did to the max.
- **Last time** on an open exercise is a button to the same page. Going there and back keeps what was typed.
- **A record** shows what was done, the plan, what it changed, and "Show the maths". At its foot: Edit session, and "The Day 1 before this: Tue 8 Dec".

## 40. Recording (v1.12)

- **Done on the line.** An exercise that is only done or not done has a Done button on its line, with Undo as for any log.
- **Sets** are small buttons side by side. Weight and reps sit side by side; Log is one full-width button; Skip and Swap are under it. Reps left is still never filled in (§5.3).
- **Undo** and the rest clock sit in a strip above the tabs, never over the form; at the top of the screen while a sheet is open.
- **Swap** (was "Swapped to…") is on every exercise except the tests. It lists the config's alternatives, then "Something else", which takes a typed name. The entry is the swap entry of engine A.32 with that name; it changes no weight, and on a main lift it turns the rotation as any swap does.
- **Finish** sits at the end of the list, and becomes the green button when everything is logged. The sheet lists what is not logged, with Done or Log on each line, one optional reason for everything skipped, and "Skip the rest and finish".
- **Left open.** More than 150 minutes after the first log, Finish comes to the top with "This has been open since 18:00", and the clock reads "Open since 18:00". A logging clock over 150 minutes is not shown as a session length anywhere; the athlete's own figure always is. The log and the export keep the clock as before.
- **Catching up.** In Edit and Add a missed session, a done / not-done item has Done, and "Skip the 8 left" skips everything still blank. Both still go through the preview.

## 41. Words (v1.12)

The voice: a training partner reading from the notebook. Says the number, says what happens next, stops. No praise, no lecture, and never softens a stop rule. This replaces the matching words of §2, §6, §7, §10 and §12.

| Now | Before |
|---|---|
| Your weights don't change. | Nothing moves. |
| not logged | not recorded |
| Weight | Load |
| Stay at 22 kg per hand. One more session like this and it goes up to 24 kg per hand. | Holding 22 kg per hand · 1 of 2 towards 24 kg. |
| Stay at 22 kg per hand. That was short; one more session like this and it goes down. | Holding 22 kg per hand · 1 of 2 short sessions. |
| Stay at 50 kg. One more session with no set cut short and it goes up. | Holding 50 kg · 1 clean session banked. |
| Estimated max up 1.1 kg to 103.3 kg. | Estimated max 102.2 → 103.3 kg (+1.1). |
| 80 kg × 8 on the last set, 1 left | 80 kg · last set 8, 1 left |
| Did Chest-supported row instead, 30 kg | Swapped to Chest-supported row · 30 kg |
| Out of time, Sore or in pain, No equipment, Too tired, Another reason | Time, Tissue, Equipment, Fatigue, Other |
| Check changes, Save changes | Review changes, Save correction |
| What changed, Next time | What moved, What's next |

- A line stops promising a step up from programme week 22, when no weight goes up (engine A.10).
- **Config v1.15** changes words only: the eight short-session lines end "skip it (or them) and pick Out of time.", and the three B-week swap notes say "Log it with Swap, then …", so the text names the buttons as they now read.
- The log, the export and "Show the maths" keep the engine's own words.

### Tests
Phone screen: `e2e/release39.e2e.ts`; the earlier files read the new words and structure. Unit: `tests/release39.test.ts` (an existing log replays to the same numbers and exports word for word as under config v1.14; the config differs only in those strings).
