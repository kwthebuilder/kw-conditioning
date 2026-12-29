# Interface Specification v1.13

**Version 1.13 | 29 December 2026 | Supersedes v1.12.** A short delta. The look and the layout are governed by `design_scheme_v1_0.md` as amended by `design_scheme_v1_1.md`; where it and v1.12 or earlier describe how a screen looks, the scheme wins. What those files say the app records, and when, stands except where §42 to §48 below say otherwise. Engine spec v1.14 and config v1.15 are unchanged: no rule, load, log format, coaching word or export format changes.

**v1.13 change note: interface release 4.0 (SPEC_QUESTIONS Q68 to Q83).** Today, History, records, corrections, Edit, Add a missed session and More are rebuilt.

## 42. Starting a session

- Before a session starts nothing is open and there is no map. One main button, **Start**, opens the first exercise. Ticking a set without it starts the session too. Changing a weight does not.
- `session_start` is still written with the first logged entry, never before. **Changed meaning:** its `at` is when the session was started, by Start or by the first tick. Until v1.12 it was when the first item was logged. The format is the same. `session_end` minutes are counted from it, so they now include the warm-up when Start is tapped first.
- **The warm-up** has a row, a dot and a Done button, but no log entry exists for it: its tick lives only in the draft. It counts among "5 done" while the session is live, never in the finished counts, History or the log. Passed over, it becomes a neutral dash. It never blocks finishing.
- A session started with nothing logged keeps its own date past midnight, for up to 150 minutes. Ticks that never reached the log by then are let go, and one line says so.

## 43. Ticking sets

- Each set is one row. A tick is a draft kept on the phone in a storage key of its own (`acro-base-sc/draft`), outside the state, the log, the export and the backup. It survives leaving the screen and reloading. The one log entry is written when the exercise is complete.
- An exercise that is only done or not done has one row per set too. The last tick logs it.
- **Tapping the hollow circle of a later set ticks every set before it as well**; on a last set that needs an answer it opens the question. "Done, all sets" in the exercise's "..." sheet does the same. Undo takes the whole step back. These replace the Done button on a closed line (v1.12 §40).
- "That was my last set" stops early. Class B, C and explosive entries record the sets really done; until v1.12 class B and C entries always held the planned number. No rule reads it.
- A weight changed on a set holds for the sets after it. The log keeps the last set's weight, as before.
- **An earlier set that fell short** (replaces the question about an unticked set, v1.5 §14.2). Sets are ticked in order, so none is left unticked. If the athlete lowers the reps of an earlier set on a main lift, the last set's question says "Set 1 was 2, not 3. That counts as falling short." with "Count it as done" beside it. After stopping a main lift early, the app asks "Did you do every earlier set as planned?" It never records a short set without one of those on screen.

## 44. The last set

- Fixed-rep sets are filled in with the planned reps. Sets taken to as many reps as you can (every class B and C slot, and the rep-outs of Block 1) start blank.
- On accessories, tapping the reps left logs the exercise. On the two main lifts it shows what logging would do to the max, and **Log it** logs.
- The interface's own line on a last set is "Last one. Tell me how many reps were left." It says nothing about effort. The config's effort and stop rules are always shown in full, unaltered. An item's note shows until its first tick, then in "How to do it".
- Warm-up sets for a main lift show as words before set 1, and in the "..." sheet. They are no longer ticked.

## 45. What opens next

- As in v1.12: the next unfinished exercise after the one just logged. After the last one, the session comes back round to what was passed over, which is listed under "Still to do".
- Exactly one exercise, or one pair, is open. It can no longer be closed by hand.
- A pair takes turns by itself. A finished half stays, quiet, until the other is done. A skipped or swapped half leaves the pair.
- After a log the page is shown from its top, map included, when the set to do is in view there; otherwise the open exercise comes to the top of the screen.

## 46. Finishing

- The session finishes itself when its last exercise is logged or skipped: one `session_end`, written in the same step, so one undo takes back both. There is no Finish button.
- "Close the session" in the session's "..." sheet, or on the card of a session left open, asks about what is not logged as Finish did.
- The closing card has the length, what was done and skipped, the backup status and **Back up now**. Beside it: "What changed" (with next time's weights), "How long were you there?" (v1.5 §24), and the next session, undated.
- The length shown is the athlete's own figure, else the clock's when it holds one, else none.

## 47. The end of a session left open

`session_end` leaves out its optional `minutes` when the session has been open for more than 150 minutes or was carried on from another day. `at` is still the moment it was closed. This replaces "The log and the export keep the clock as before" in v1.12 §40.

## 48. Undo, the rest clock, the backup and More

- **Undo** sits in the page, never over it: in the rest row after a tick, in the done row after anything else, for 6 seconds (`design_scheme_v1_1.md`, "Undo is part of the page"). After that it stays in the session's "..." sheet until the next change. One step only; it does not survive a reload.
- **The rest clock** shows no target. The athlete's own reminder per exercise ("Buzz after a rest": off, 1:30, 2:00, 3:00) is in the exercise's "..." sheet and works as before.
- **The backup status** leaves Today. Before a session starts, one line speaks of it only when an automatic backup is set up and failing.
- **Plan is now More**, with the same content.

## 49. Today, two small rules

- In the open card the last-time chip makes the comparison, so its supporting line leaves out "up from 24 kg". Rows still to come keep it.
- The tendon question is a card before a session starts. Once live and unanswered it is one row under the done row, "Tendon check not answered". It still never blocks logging.

## 50. History, Sessions

- A row reads: day name; the date and what the main lift was; one mark per planned exercise, a done dot or a neutral dash; the length at the right only where the log holds a believable one (v1.12 §40). A dash is skipped or not logged; "9 not logged" says which.
- "Still open" while a session can still be added to; "Left open" for one that was started and never ended.
- Add a missed session is behind History's "...".

## 51. Records and corrections

- A record is Today's finished layout, read only. A row, or its dot, opens what was logged, the plan, what it changed, and the maths.
- One sheet corrects or adds an entry, from Today, a record, Edit or Add. What it does not show is carried over from the entry (the plan's reps and sets, the position, the rep target), as before. Everything still goes through the preview.
- Edit and Add are sheets that hold several changes until "Check changes". Leaving with any asks "Discard the changes?".
- Remove the session goes straight to its preview, which is the confirmation. It replaces the pending "This session will be removed" in Edit.
- Browser confirm boxes are gone; the same questions are asked in sheets.

## 52. History, Lifts

- A row has the latest value, a small line and the change in words. "Held on purpose" replaces those words only where the config holds the weight (`hold_from_week` reached).
- A lift's page has its line over the weeks with the last point marked, and each time it was done, which opens that session's record.
- A main lift's page opens before anything is logged, with the current max.

## 53. More

- Four cards. **Your numbers:** the two estimated maxes, each opening the lift's page, where changing the max is one row. **The programme:** the 25 weeks as marks (past done, this week doing, the rest next up), then the blocks with their dates. **Backup:** the status, back up now, set up, restore from GitHub, export, import, everything in the log, remove the token. **About:** the version.
- The backup page is gone; its parts are rows and sheets. A refused import says so in a sheet and changes nothing.

## 54. After the independent review

Where this section and §42 to §53 differ, this section holds.

- **Whether an earlier set fell short** is worked out from the sets as they stand when the exercise is logged. The athlete's answer counts only while the question still applies: changing an earlier set's reps discards it, and the question is asked again if it applies again. Whenever a short set will be recorded, the question says so with a way to change it.
- **Working values of a sheet never outlive it.** Every sheet opens on what the draft or the log holds. Closing it without saving keeps nothing.
- **Following the plan, or chosen.** A set's weight, and its reps, each either follow the plan or are the athlete's choice. In the change sheet only a field the athlete changed becomes chosen, where changed means different from what the sheet showed for that field when it opened. A changed field is kept as saved, also when it equals the plan. An unchanged one is left as it was. Saving with nothing changed does nothing: no draft change, no undo. When the plan moves, after a test single or a max set by hand, what follows the plan moves with it and what was chosen stays. A set already ticked keeps the weight it was done with. A chosen weight holds for the sets after it, in place of any chosen earlier for them. A suggested weight for a first-ever set is not a plan: saving it chooses it.
- **A correction is different** when the entry it would write differs from the entry logged now, in kind or in contents, whatever was touched in the sheet. A skip or a swap turned into a done entry is always different, also with every number as planned. The same kind with the same contents is not: the sheet says "Nothing is different yet." and records nothing. This holds from Today, a record and Edit. An exercise with nothing logged, there or in Add, always has something to save.
- **A change the phone will not save** changes nothing. The state is stored first and only then used. A sheet, "Not saved", says what happened, to free space and try again, and offers a copy. It covers logging, skipping, closing, undo, corrections, a max set by hand, the tendon check, the length, import and restore. A second try makes one entry.
- **Ticked sets the phone will not save** stay on screen, each marked "Not saved yet", with a "Try again" above the open exercise. "Not saved" is said once per failure, not once per tap. The app keeps trying by itself and saves everything pending as soon as the phone allows.
- **Only the tab bar and sheets float.** No strip of the screen is reserved for undo. After a tick the app scrolls the set being done, or its question, clear of the tab bar, with the rest row above it where both fit; after a log the done row stays in view where it can. No layout depends on words being a certain width: every state of Today is tested with wider text, larger text and another font.
- **The done row and the warm-up's dot** open "So far" from the first tick, before anything is in the log.
- **A pain score above 3:** the flare text shows in full before starting. Once the session is live, and on the finished screen, it is one row under the done row, "You reported tendon pain above 3", which opens the same text, unaltered, in a sheet.
- **Groups follow their count:** "Pair, alternate these two"; "Group of three, alternate these three".
- **Closing a session** names ticked sets that never reached the log ("1 Romanian deadlift set was ticked but never logged. Closing drops it.") and offers to log them first.
- **Dates with no gym session:** a title and one line, nothing else: "The intensive", "The programme has finished", or "The programme has not started". No week past the last planned one is ever numbered, on any tab. The engine's reason is not shown.
- **The session's "..."** is shown only while its sheet has a row.
- **Names** keep their capital after a colon and in a sheet's title. Inside a sentence they are lower case, except words that always have a capital (Romanian, Spanish, Nordic, Bulgarian, Pallof).
- **An item done in one step** is "Ticked, not logged yet", never "1 of 1 sets done", and has no "That was my last set".
- Long unbroken words wrap inside their row.
- **Switching day** asks first when a set is ticked or a weight, reps or reading was changed, and says what goes.
- "Open since" gives the time and the day: "since 18:00 on Monday".
- **A missing answer** is a darker field with a warning glyph and words. No box is drawn round it.
- The page's frame colour follows light and dark. The manifest keeps the light value.
- **A test single logged with the exercise on screen** moves the sets still to do to the new weights. Logging them as shown is not a change from the plan. Until 3.9 the form kept the old weight and the entry recorded a change.

### Tests
Unit: `tests/draft.test.ts`, `tests/correct.test.ts`, `tests/tokens.test.ts`. Phone screen: `e2e/release40.e2e.ts`, `release40b`, `release40c` (the reviews' findings) and `release40d` (other text); the earlier files take the new steps.
