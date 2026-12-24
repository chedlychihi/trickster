<!-- template: spec v4 -->
# Auto look (#1328)

Feature: an owner switch `autoLook` that gives the Look OK of a screen story in advance, plus fixes to the waits for a yes.
Goal: a screen that matches its drawing merges without waiting for the owner, who sees the pictures afterwards.
Who: the owner of a clone with screen work; reads the result at each screen merge.
Flow:
  1. Owner types `auto look on` in chat (or `trickster switch autoLook on` in their terminal) → `auto look: on` and the `looser:` line.
  2. The picture check approves the built screen → no Look is asked.
  3. `trickster merge` passes the Look gate → the line of value 7; the owner gets the pictures in chat.
Who can do what: only the owner sets a switch; a subagent may only print it; the merge alone applies it.
Created / changed: a `switches.json` entry at step 1; facts `look-standing` (after a merge) and `offered` (at a tip).
Ends / cleanup: `auto look off` or `trickster switch autoLook --clear`; facts follow their story.
Settings: `autoLook`, default `off`, per clone (`scripts/lib/switches.js:SWITCHES`).
Notifications: each such merge with its pictures; the night report lists them; each tip once.
Reuse: `switches.js:SWITCHES`; the chat phrase list of the switch hook; `asks.js:SWITCH`; `ship/look-gate.js:lookRefusal`; `ship/design-gate.js:results`, `unchanged`; `ship/approval-carry.js:carryOf`; `lib/after-picture.js:lastChange`; `lib/ui-targets.js:targetEntries`; new: `scripts/lib/offers.js`.
Not included: any other gate (card, security, design check, checks, risky and config PRs); the dashboard Look card; more tips (#1314); #671 points 3-7.
Open questions: none.

## Use cases

- The owner wants a new page that matches its drawing merged while away, with the picture afterwards → Spec value 3
- The owner wants to still be asked when the check did not approve this version or the drawing changed → Spec value 5
- The owner wants to know which screens went in without their look → Spec value 7
- The owner types Look OK while the ship still runs and is not asked again → Spec value 10
- The owner thinks "auto merge on" covers risky work → Spec value 11
- A user who keeps being waited for learns that a switch exists → Spec value 13
- The owner wants every screen to wait again → Spec value 1

## User journeys

First and daily:
- 1. switch on 2. picture check approves head H 3. merge passes, prints the line, the night report lists it → test: auto-look-merge
- 1. pictures shown before the PR 2. "Look OK" 3. the PR opens 4. a test file changes 5. merge passes → test: look-early
Failure and recovery:
- 1. a review fix moves the head 2. `next` names the ux-reviewer, merge says why 3. it approves the new head 4. merge passes → test: auto-look-refused
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. switch off 2. the next screen merge needs a Look OK → test: auto-look-refused

## Parts

One branch and one PR each, in this order.

| Part | One concern | Build items |
|---|---|---|
| 1 Waits (#671, asks), for everyone | early Look OK (10); risky words (11); profile undo (12) | 3 |
| 2 Switch and gate | row, chat, question (1, 2); conditions (3-6); record at every merge (7) | 3 |
| 3 While on | nothing waits, reviewer named (8); shown and texts (9) | 2 |
| 4 Tips | table and `offered` fact; the two callers (13) | 2 |

## Spec values

1. Row in `SWITCHES`: `name: "autoLook"`, `type: "onoff"`, `default: "off"`, `owner: true`, no `awayOk` (on is held in Away), reader `scripts/ship/look-gate.js`, line `auto look: <value>`, looser `a screen story merges without your Look OK when the picture check approved that exact version against its drawing`. Chat words `auto look on|off`. A subagent is refused.
2. Sentences in `asks.js:SWITCH`:
   - on: `Let trickster add screen work without waiting for your Look OK, when the picture check matched it to the drawing? You get the pictures afterwards. Undo: type "auto look off".`
   - off or `--clear`: `Make screen work wait for your Look OK again? Work already added stays. Undo: type "auto look on".`
3. With no counting `look-ok`, the standing yes passes `lookRefusal` only when all hold:
   - the switch is `on`, and no `look-asked` of the story is newer than the switch entry's `at`;
   - `design-gate.js:on` is true;
   - the newest of `design-gate.js:results` is `APPROVED`, at sha A, and A is the PR head (value 4);
   - the drawing is agreed (value 6);
   - a saved `After:` picture for each `<screen> <width>: final` label (one at all without such a label), newer than `after-picture.js:lastChange`, its file present. A positive check: `afterPicture` returning null is not proof (also null when unreadable), and a `no picture:` line does not count.
4. "A is the PR head": the same sha, or `carryOf` with `role: "card"`, `onlyBase: true` (clean base merges and version commits). `approvalCarry` off: the same sha, or only version commits on top (`merge-gate.js:versionParent`).
5. Otherwise the merge refuses as today, the refusal ending ` (auto look did not apply: <reason>)`: `pictures already shown`, `picture check off`, `no approving picture check: start the ux-reviewer`, `approved <sha9>, head <sha9>: start the ux-reviewer`, `no confirmed drawing`, `drawing changed since your yes`, `no After picture`. Anything unreadable counts as not applying.
6. Drawing: a spec at the head, found as `ui-targets.js:wordsOf` finds them, has `Targets:` `(owner confirmed)` with `<png>@<sha7>` on every entry. Its entries equal those at `data.commit` of the story's newest `spec-agreed` fact for that spec, where the spec says `Owner: agreed` (`recommended answers` does not count). No `Targets:` or no such fact: `no confirmed drawing`; entries differ: `drawing changed since your yes`.
7. Record:
   - The switch is read again before the merge write: `review-refusal.js:stillClear` (`mergePr`, the train) and `train-github.js:land`. Off by then: refused (`auto look was turned off`).
   - After the merge succeeded (single, `--auto`, queued, Away, `merge --train`, `land`): fact `look-standing` `{ by: "owner-switch", data: { pr, sha: A, pictures: [labels] } }` and the line `auto look: on. #<id> merged on your standing yes, not a look you gave. Pictures: <labels>`. `train.js` must pass the `ready` result to `mergePr`.
   - Never a `look-ok`, never `data.standing` (no sha: it would cover every later head).
8. While the switch is on:
   - open `Design, <lens>:` questions hold nothing, by day or night: `verdict-lens.js:ask` adds the step without a `needs` line (so `steps-merge.js:keysOf` shows no wait), `picture-hold.js:answers` returns null. They stay open for the owner's next question round.
   - `steps-review.js:reviewersFor` names the `ux-reviewer` also when its `APPROVED` does not carry to the head (value 4).
9. Shown:
   - `story status --night` gets a row `Your standing yes`: `#<id> <title>: <labels>` per `look-standing` since the night began; no row when none.
   - `dashboard/plain-words.js:FACTS` and `story-data.js:HISTORY` get `look-standing`: `Merged on your standing yes`.
   - The recap marks such a story `merged on your standing yes`.
   - Texts (`ship-a-branch`, `feature-build` step 7, `questions` Look row, `orchestrate` block (b), `notice.md`, `ux-built.md`, `modes.md`): switch on and approval at the head: run no `look-shown`, ask no Look, ask no proposal; after the merge send the pictures and the open proposals, also in the return report, with `your standing yes, not a look you gave`.
10. Early Look OK, switch on or off:
    - `look-shown` without a PR records `data.head` = the story branch's head (`refs/heads/<link.branch>`), `pr: null`; with a PR, the PR head as today. No branch: refused.
    - At merge the ask is old only when a screen file changed: `design-gate.js:unchanged` from `data.head` to the PR head (the picture check's own rule). Unreadable: old.
    - Refusal words: `a screen file changed after the pictures were shown`. A newer ask still makes an older Look OK old.
11. Risky words, only while `riskyMerge` is off:
    - `auto-merge.js:mayMerge` risky refusal, `autoMerge` on, adds: `Risky work is a second switch that only you can allow: type "risky merge on".`
    - The answer to `auto merge on` (chat and `trickster switch`) adds once: `Risky PRs still wait for you: type "risky merge on" to allow those too.`
12. `asks.js` profile sentence: every call with `--clear` that drops choices adds, when it has an undo: `The undo brings back the profile only, not your proof and parallel-run choices.`
13. Tips, one table `scripts/lib/offers.js` (`switch`, moment, count, sentence; #1314 adds rows):

    | Switch | Printed by | When | Sentence |
    |---|---|---|---|
    | `autoLook` | `look-shown`, after its output | 2 stories with `look-asked`; `ui.lookStep` and `design-gate.js:on` | `Tip: "auto look on" lets a screen whose picture check matched the drawing merge without your Look OK; you get the pictures afterwards.` |
    | `autoMerge` | `merge` without `--auto`, after success | 2 stories with `merged` | `Tip: "auto merge on" lets trickster add approved, green work to the main version without asking you; risky work still waits.` |

    - Only while that switch is off, never set before (`switch-set` fact) and not yet offered.
    - Count: read from `facts.jsonl` of this clone, stored nowhere else. A "no": the fact `offered` `{ data: { switch } }`, written by the code that prints the tip, so each tip comes once and a no or silence needs no writer.
    - The main conversation passes it on as one sentence after the result, never a question; only the owner switches (`orchestrate/notice.md`).

| Case | Result |
|---|---|
| `ui.uxReviewer` off, or profile rounds 0 | asks as today |
| No drawing, tiny route, `Words:` spec, "Skip design check" | asks as today |
| No `ui.lookStep` | no Look gate; the switch changes nothing |
| Light mode | same rules; no picture check means it asks |
| `autoMerge` off | the Look is lifted; who says yes to the merge is unchanged |

## Touches

**Files and callers** (`trickster map touches` run on `look-gate.js` and `switches.js`; other callers read by grep):

| Part | Files |
|---|---|
| 1 | `story/look-shown.js`; `ship/look-gate.js` (caller `merge.js:ready`, now passes root, config, base); `ship/design-gate.js` (export `unchanged`); `ship/auto-merge.js`; the switch hook and `switch/cli.js`; `lib/asks.js`; `docs/specs/look-ok-in-chat.md` (values 5, 6), `allow-questions.md` |
| 2 | `lib/switches.js`, the switch hook, `lib/asks.js`, `ship/look-gate.js`, `ship/review-refusal.js:stillClear`, `ship/merge.js:mergePr`, `ship/train.js`, `ship/train-github.js:land`, `story/facts.js` |
| 3 | `story/verdict-lens.js`, `hooks/picture-hold.js`, `story/steps-review.js`, `story/night-status.js`, `dashboard/plain-words.js`, `dashboard/story-data.js`, the skill texts of value 9, `recap` skill, `docs/specs/trust-model.md` |
| 4 | `lib/offers.js` (new), `story/look-shown.js`, `ship/merge.js`, `story/facts.js`, `orchestrate/notice.md` |

**Gone or changed**: changed `lookRefusal` signature (1); changed "a push came after the pictures were shown" (1)
**Old tests**:

| Test file | Do | What | Part |
|---|---|---|---|
| `test/merge/look-ok-stale-merge.test.js` | update | only a screen file makes a look old | 1 |
| `test/unit/ask-gate.test.js` | update | profile `--clear` sentence; new switch row | 1, 2 |

**Lanes**: not tried; each new test file goes into its lane in the same commit
**Build items**: 10, at most 3 a part
**In flight**: #1322 edits `orchestrate/ux-built.md` (part 3); open PRs: not tried

## Alternatives and non-goals

| Option | Why not |
|---|---|
| The merge writes a `look-ok` with `data.standing` | reads as the owner's look, and covers any head |
| Auto look accepts unchanged screen files, as value 10 does | the owner asked for exactly the merging head; value 10 is for their own yes |
| A counter or a "no" command for tips | facts already count; an offer made once needs no answer |

Threat model: a sloppy agent (guesses, takes shortcuts, does not forge): it may redraw a target or skip a picture or a question (values 3, 6); hand-written facts or state files are out of scope

## Design probe

Uncovered: screens without drawings never benefit (Not included); an `After:` picture is trusted by label and time (see the threat model above)
General form: a standing yes counts only with a recorded proof at the merging head and is shown as standing; tips are rows of one table
Wins: screen work merges at night; one Look OK is enough
Cost: a head moved by a review fix needs one more picture check run, no design round
Changeability: conditions beside `lookRefusal`; a new tip is one row
Loop: opened by the owner's `on`; closed by `off`; noticed by `trickster doctor` (off its default over 24 h), each merge line and the night row

## Rollout

Ships with `trickster update`; default off. An older pinned copy reports `autoLook` as an unknown switch and asks as today. No migration: all fact fields are new or optional.

## Contract

- Added: switch `autoLook`, words `auto look on|off`, facts `look-standing`, `offered`, lines of values 5, 7, 11, 13, the night row.
- Changed: value 10 (when a look is old, `look-shown` before a PR, `pr` may be null); value 12.

## Test plan

Journey look-early (`test/merge/look-ok-stale-merge.test.js`): 1. `look-shown` with no PR, "Look OK", PR opens, non-screen commit → passes. 2. Screen file changed → refused. 3. No branch → refused.
Journey auto-look-merge (`test/merge/auto-look-switch.test.js`):
  1. Approval at head, agreed drawing, After picture → passes; one `look-standing`, the line, no `look-ok`.
  2. Clean base merge after the approval → passes; `approvalCarry` off → refused.
  3. `merge --train` and `land` → the fact and line; night row.
Journey auto-look-refused (same file):
  1. Each reason of value 5; a forced verdict; a `look-asked` after the switch refuses, one before it does not.
  2. Switch off → today's refusal. Turned off between gate and write → refused, no fact.
  3. Subagent `switch autoLook on` refused; Away holds the chat words.
  4. Head moves before the write → `--match-head-commit` refuses; no fact.
  5. Open design question: no `needs`, no reviewer hold; switch off → as today.
Rules (unit tests): `asks.js` sentences (values 2, 12); risky words (value 11); `reviewersFor` after a moved head; tips: at the 2nd story once, never when on, set before or already offered.
Test files: `test/merge/look-ok-stale-merge.test.js`, `test/merge/auto-look-switch.test.js`, `test/unit/ask-gate.test.js`, `test/story/open-steps.test.js`, `test/unit/offers.test.js`

## Critique

Critic at 1a4a1e10, all taken.

1. An open design proposal holds nothing, also not the card review → Spec value 8, 9
2. Only a `look-asked` newer than the switch still asks; the texts that order `look-shown` → Spec value 3, 9
3. `ux-reviewer` named when its approval does not count; a fresh `After:` picture, checked to exist → Spec value 3, 5, 8
4. `train-github.js:land`; the switch read again → Spec value 7
5. Drawing equals the agreed one; threat model line → Spec value 6, Alternatives (threat model)
6. `story status --night`, recap mark, dashboard lists → Spec value 9
7. No wait on #1317; #1322 in flight → Touches
8. Contextual tips → owner: yes (25-12) → Spec value 13

Owner additions (25-12): tips (13), early Look OK (10), risky words (11), profile undo (12).

## Status

- Done: spec revised after the critic; origin/main merged.
- Next: last read by a new `trickster:spec-reviewer` (values added), Q&A, part 1.
- Open: none.
