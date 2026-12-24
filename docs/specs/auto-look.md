<!-- template: spec v4 -->
# Auto look (#1328)

Feature: an owner switch `autoLook` that gives the Look OK of a screen story in advance, plus fixes to the waits for a yes.
Goal: a screen that matches its drawing merges without waiting for the owner, who sees the pictures afterwards.
Who: the owner of a clone with screen work; reads the result at each screen merge.
Flow:
  1. Owner types `auto look on` in chat → `auto look: on` and the `looser:` line.
  2. The picture check approves the built screen; `trickster merge` passes → the line of value 7, the pictures in chat.
Who can do what: only the owner sets a switch; a subagent may only print it; the merge alone applies it.
Created / changed: a `switches.json` entry; facts `look-standing` (after a merge), `offered` (at a tip).
Ends / cleanup: `auto look off` or `--clear`; facts follow their story.
Settings: `autoLook`, default `off`, per clone (`scripts/lib/switches.js:SWITCHES`).
Notifications: each such merge with its pictures, the night report; each tip once.
Reuse: the functions named in the values (`switches.js`, `asks.js`, `look-gate.js`, `design-gate.js`, `approval-carry.js:carryOf`, `after-picture.js`, `ui-targets.js`); new: `scripts/lib/offers.js`.
Not included: any other gate; the dashboard Look card; more tips (#1314); #671 points 3-7.
Open questions: none.

## Use cases

- The owner wants a new page that matches its drawing merged while away, with the picture afterwards → Spec value 3
- The owner is still asked when this version or drawing was not approved → Spec value 5
- The owner sees which screens went in without their look → Spec value 7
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

Four commits of one branch and one pull request, in this order.

| Part | One concern | Build items |
|---|---|---|
| 1 Waits, for everyone | values 10, 11, 12 | 3 |
| 2 Switch and gate | values 1-7 | 3 |
| 3 While on | values 8, 9 | 2 |
| 4 Tips | value 13 | 2 |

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
6. Drawing: the story's specs at the head are the `docs/specs/*.md` that the branch changed or whose heading names the story (`ui-targets.js:heads`) and that have a `Targets:` line; a new `targetSpecs` in `ui-targets.js` finds them.
   - At least one, and every one has `targetEntries` with a picture and sha on each entry.
   - For each, the story's newest `spec-agreed` fact with that spec path: at its `data.commit` the spec has a line starting `Owner: agreed` and the same picture and sha list.
   - None, or no such fact or line: `no confirmed drawing`; lists differ: `drawing changed since your yes`.
7. Record:
   - `lookRefusal` returns `{ refusal, standing }`, `standing = { sha, pictures }` only when no `look-ok` counted and value 3 passed; `ready` returns it as `standing`.
   - The switch is read again only for a PR with `standing`: in `stillClear` (`mergePr`, and `stillMay` for both trains) and in `land` before its `gh pr merge`. Off by then: refused (`auto look was turned off`); in a local train only that PR leaves.
   - One function in `look-gate.js` writes the fact and the line; it is called after `mergePr` in `merge.js`, and beside the `merged` fact in `train.js` and in `land` (landed members only). `merge.js` (259 lines) and `train.js` (260) take no more: new code goes into `look-gate.js` and `offers.js`.
   - The fact: `look-standing` `{ by: "owner-switch", data: { pr, sha: A, pictures: [labels] } }`. The line: `auto look: on. #<id> merged on your standing yes, not a look you gave. Pictures: <labels>`.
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
    - `look-shown` without a PR records `data.head` = the story branch's head (`refs/heads/<link.branch>`), `pr: null`; with a PR, the PR head as today. No branch: refused. GitHub not readable is not "no PR": refused, nothing recorded.
    - The needs line without a PR is `your look: branch <branch>, then a "Look OK" step` (`sync.js:factTarget`), so a `look-ok` clears it as today.
    - At merge the ask is old only when a screen file changed: `design-gate.js:unchanged` from `data.head` to the PR head (the picture check's own rule). Unreadable: old.
    - `ui.files` unset or empty: which files are screens is not known, so a moved head makes the ask old, as today.
    - Refusal words: `a screen file changed after the pictures were shown`. A newer ask still makes an older Look OK old.
11. Risky words, only while `riskyMerge` is off, no night run is on and the mode is not Away:
    - `auto-merge.js:mayMerge` risky refusal, `autoMerge` on, adds: `Risky work is a second switch that only you can allow: type "risky merge on".`
    - The answer to `auto merge on` (chat and `trickster switch`) adds, on every such answer that leaves `autoMerge` on, as its last line: `Risky PRs still wait for you: type "risky merge on" to allow those too.`
12. `asks.js` profile sentence: only the branch that says `It also drops your own proof and parallel-run choices` and has an undo (not `--clear --proof` or `--clear --ci-parallel`) adds: `The undo brings back the profile only, not your proof and parallel-run choices.`
13. Tips, one table `scripts/lib/offers.js` (`switch`, moment, count, sentence; #1314 adds rows):

    | Switch | Printed by | When | Sentence |
    |---|---|---|---|
    | `autoLook` | `look-shown`, after its output | 2 stories with `look-asked`; `ui.lookStep` and `design-gate.js:on` | `Tip: type "auto look on" and screen work that was checked against the drawing you agreed is added without waiting for your Look OK; you get the pictures afterwards. Screens without a drawing still ask.` |
    | `autoMerge` | `merge` without `--auto`, after the watcher tick | 2 stories with `merged` | `Tip: type "auto merge on" and checked, reviewed work is added to the main version without asking you. Risky work still waits for you.` |

    - Printed and recorded only for the main conversation (no agent caller). `offered` is a `STORYLESS` kind and needs `data.switch`. The `autoLook` count takes only stories that also have a `spec-agreed` fact.
    - Only while that switch is off, never set before (`switch-set` fact) and not yet offered.
    - Count: read from `facts.jsonl` of this clone, stored nowhere else. A "no": the fact `offered` `{ data: { switch } }`, written by the code that prints the tip, so each tip comes once and a no or silence needs no writer.
    - The main conversation passes it on as one sentence after the result, never a question; only the owner switches (`orchestrate/notice.md`).

| Case | Result |
|---|---|
| `ui.uxReviewer` off, rounds 0, no drawing, tiny route, `Words:` spec, "Skip design check", no picture check | asks as today |
| No `ui.lookStep` | no Look gate; the switch changes nothing |
| `autoMerge` off | the Look is lifted; who says yes to the merge is unchanged |

## Touches

**Files and callers** (mapped on the look gate and switches; the rest by grep):

| Part | Files |
|---|---|
| 1 | `story/look-shown.js`, `story/sync.js`; `ship/look-gate.js` (caller `merge.js:ready`, now passes root, config, base); `ship/design-gate.js` (export `unchanged`); `ship/auto-merge.js`; the switch hook and `switch/cli.js`; `lib/asks.js`; `docs/specs/look-ok-in-chat.md` (values 5, 6), `allow-questions.md` |
| 2 | `lib/switches.js`, the switch hook, `lib/asks.js`, `ship/look-gate.js`, `ship/review-refusal.js:stillClear`, `ship/merge.js:mergePr`, `ship/train.js`, `ship/train-github.js:land`, `story/facts.js`, `lib/ui-targets.js`, `lib/after-picture.js` (export `lastChange`, `baseOf`) |
| 3 | `story/verdict-lens.js`, `hooks/picture-hold.js`, `story/steps-review.js`, `story/night-status.js`, `dashboard/plain-words.js`, `dashboard/story-data.js`, the skill texts of value 9, `skills/recap`, `skills/where/SKILL.md`, `docs/specs/trust-model.md` |
| 4 | `lib/offers.js` (new), `story/look-shown.js`, `ship/merge.js`, `story/facts.js`, `orchestrate/notice.md`, `skills/settings/SKILL.md` |

**Gone or changed**: changed `lookRefusal` result and the "a push came after" words (1)
**Old tests**:

| Test file | Do | What | Part |
|---|---|---|---|
| `test/merge/look-ok-stale-merge.test.js` | update | value 10 | 1 |
| `test/story/story-look-shown.test.js` | update | no PR: records the branch head; no branch or `gh` unreadable: refused | 1 |
| `test/unit/ask-gate.test.js` | update | profile `--clear` sentence; new switch row | 1, 2 |

**Lanes**: not tried; a new test file joins its lane in the same commit
**Build items**: 10, at most 3 a part
**In flight**: #1322 edits `orchestrate/ux-built.md` (part 3); open PRs: not tried

## Alternatives and non-goals

| Option | Why not |
|---|---|
| A `look-ok` with `data.standing` | reads as the owner's look, and covers any head |
| Auto look accepts unchanged screen files (value 10's rule) | the owner asked for exactly the merging head |
| A counter or a "no" command for tips | facts already count; an offer made once needs no answer |

Threat model: a sloppy agent (guesses, takes shortcuts, does not forge): it may redraw a target or skip a picture or a question (values 3, 6); hand-written facts or state files are out of scope; a second `spec-ready --agreed` without a question is not caught, the merge line names the pictures, so the owner sees it

## Design probe

Uncovered: screens without drawings never benefit (Not included); an `After:` picture is trusted by label and time (threat model above)
General form: a standing yes needs a recorded proof at the merging head; tips are table rows
Wins: screen work merges at night; one Look OK is enough
Cost: a head moved by a review fix needs one more picture check run
Changeability: conditions beside `lookRefusal`; a new tip is one row
Loop: opened by `on`, closed by `off`; noticed by `trickster doctor` (over 24 h), each merge line and the night row

## Rollout

Ships with `trickster update`, default off. An older pinned copy reports `autoLook` as an unknown switch and asks. No migration.

## Contract

Added: switch `autoLook`, its chat words, facts `look-standing` and `offered`, the night row. Changed: values 10, 12.

## Test plan

Journey look-early (`test/merge/look-ok-stale-merge.test.js`):
  1. `look-shown` with no PR, "Look OK", PR opens, non-screen commit → passes.
  2. Refused: a screen file changed; `ui.files` unset and the head moved; no branch or `gh` unreadable.
Journey auto-look-merge (`test/merge/auto-look-switch.test.js`):
  1. Approval at head, agreed drawing, After picture → one `look-standing`, the line, no `look-ok`.
  2. Clean base merge → passes; `approvalCarry` off → refused. `merge --train` and `land` → fact, line, night row.
Journey auto-look-refused (same file):
  1. Each reason of value 5; a forced verdict; only a `look-asked` newer than the switch.
  2. Off, or turned off before the write, or the head moved → refused, no fact. Subagent and Away cannot set it.
  3. Open design question: no `needs`, no reviewer hold.
Rules (unit tests): values 2, 11, 12; `targetSpecs`; `reviewersFor` after a moved head; tips once, never when on, set before, offered, or for an agent.
Test files: `test/merge/look-ok-stale-merge.test.js`, `test/merge/auto-look-switch.test.js`, `test/unit/ask-gate.test.js`, `test/story/open-steps.test.js`, `test/unit/offers.test.js`, `test/story/story-look-shown.test.js`

## Critique

Critic: spec-reviewer 25-12 at 1a4a1e10, 8 findings

- An open design proposal holds nothing, also not the card review → taken, Spec value 8, 9
- Only a `look-asked` newer than the switch still asks; the texts that order `look-shown` → taken, Spec value 3, 9
- `ux-reviewer` named when its approval does not count; a fresh `After:` picture, checked to exist → taken, Spec value 3, 5, 8
- `train-github.js:land`; the switch read again → taken, Spec value 7
- Drawing equals the agreed one; threat model line → taken, Spec value 6, Alternatives (threat model)
- `story status --night`, recap mark, dashboard lists → taken, Spec value 9
- No wait on #1317; #1322 in flight → taken, Touches
- Contextual tips → owner: yes (25-12) → taken, Spec value 13

Owner additions (25-12): tips (13), early Look OK (10), risky words (11), profile undo (12).

Critic: spec-reviewer 25-12 at d1e180d3, 6 findings

- Needs line without a PR; `gh` unreadable is not "no PR" → taken, Spec value 10
- What `lookRefusal` returns, where the switch is read again and the fact written; full files → taken, Spec value 7
- `ui.files` unset → taken, Spec value 10
- Which specs carry the drawing → taken, Spec value 6
- When the risky words and the profile undo sentence show → taken, Spec value 11, 12
- Tip sentences, who prints and records them → Spec value 13; threat model line → taken, Alternatives
Owner: recommended answers, unattended 25-12, values 71461add, main 9e9a59351

## Status

- Done: spec revised after both critic reads; origin/main merged; tests first: this branch's `Tests first: auto look` commit.
- Next: part 1.
- Open: none.
