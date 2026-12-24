<!-- template: spec v4 -->
# Auto look (#1328)

Feature: an owner switch `autoLook` that gives the Look OK of a screen story in advance, once the picture check approved the merging version.
Goal: a screen that matches its drawing merges without waiting for the owner, who sees the pictures afterwards.
Who: the owner of a clone with screen work; sets it rarely, reads its result at each screen merge.
Flow:
  1. Owner types `auto look on` in chat (or `trickster switch autoLook on` in their terminal) → `auto look: on` and the `looser:` line.
  2. The picture check approves the built screen → the main conversation saves the built shots on the story and asks no Look.
  3. `trickster merge` passes the Look gate → it prints the line of value 6; the owner gets the pictures in chat.
Who can do what: the owner sets the switch; a subagent may only print it; the merge alone applies it.
Created / changed: a `switches.json` entry at step 1; story pictures at step 2; a `look-standing` fact after the merge succeeded.
Ends / cleanup: `auto look off` or `trickster switch autoLook --clear`; pictures and facts follow their story.
Settings: `autoLook`, default `off`, per clone (`scripts/lib/switches.js:SWITCHES`).
Notifications: the owner gets each such merge with its pictures, and the night report lists them.
Reuse: `switches.js:SWITCHES` (one row); `hooks/switch-chat.js:PHRASES`; `asks.js:SWITCH` (branch of #1317); `ship/look-gate.js:lookRefusal`; `ship/design-gate.js:results` (the recorded approval); `ship/approval-carry.js:carryOf` (`onlyBase`); `lib/ui-targets.js:targetEntries`; `story/night-status.js:run`; new: none.
Not included: any other gate (card, security, design check, checks, risky and config PRs); the dashboard Look card; writing a `look-ok`.
Open questions: should an unanswered design proposal hold the merge? Recommended: yes (value 3, last line).

## Use cases

- The owner wants a new page that matches its drawing merged while away from it, with the picture afterwards → Spec value 3
- The owner wants to still be asked when the check did not approve this exact version → Spec value 5
- The owner wants to know which screens went in without their look → Spec value 6
- The owner wants every screen to wait again → Spec value 1

## User journeys

First and daily:
- 1. switch on 2. picture check approves head H 3. shots saved 4. merge passes, prints the line, the night report lists it → test: auto-look-merge
Failure and recovery:
- 1. a review fix moves the head 2. merge asks and names why 3. picture check at the new head 4. merge passes → test: auto-look-refused
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. switch off 2. the next screen merge needs a Look OK as today → test: auto-look-refused

## Parts

| Part | One concern | Build items |
|---|---|---|
| Switch | set, ask, hold in Away (values 1, 2) | 1 |
| Gate | when the standing yes counts (values 3-5) | 2 |
| Showing | line, fact, night report, texts (values 6, 7) | 3 |

## Spec values

1. Row in `SWITCHES`: `name: "autoLook"`, `type: "onoff"`, `default: "off"`, `owner: true`, no `awayOk` (turning it on is held in Away), reader `scripts/ship/look-gate.js`, line `auto look: <value>`, looser `a screen story merges without your Look OK when the picture check approved that exact version against its drawing`. Chat words `auto look on|off`. A subagent is refused, as for every switch.
2. Sentences in `asks.js:SWITCH`:
   - on: `Let trickster add screen work without waiting for your Look OK, when the picture check matched it to the drawing? You get the pictures afterwards. Undo: type "auto look off".`
   - off or `--clear`: `Make screen work wait for your Look OK again? Work already added stays. Undo: type "auto look on".`
3. The standing yes replaces the Look OK at `lookRefusal` only when no `look-ok` counts and all hold:
   - the switch is `on` in this clone, and the story has no `look-asked` fact (pictures already put before the owner: their answer decides);
   - `design-gate` is on (`ui`, `ui.uxReviewer` not false, `uxFindings.rounds` above 0);
   - the newest entry of `design-gate.js:results` is `APPROVED` (so: not forced, all four lenses), at sha A;
   - A is the PR head (value 4);
   - a spec at the head, found as `ui-targets.js:wordsOf` finds them (heading names the story, or the branch changed it), has a `Targets:` line with `(owner confirmed)` and a `<png>@<sha7>` for every entry;
   - the story has a saved picture, not a working one, whose label ends `: built <first 9 of A>`;
   - the story has no open `Design, <lens>: …` question.
4. "A is the PR head": the same sha, or carried by `carryOf` with `role: "card"`, `onlyBase: true` (clean merges of the base and version commits only; any edit, conflict or forced push is not carried). Switch `approvalCarry` off: the same sha, or only version commits on top (`merge-gate.js:versionParent`).
5. Otherwise the merge refuses as today. With the switch on the refusal ends ` (auto look did not apply: <reason>)`, one of: `pictures already shown`, `picture check off`, `no approving picture check`, `approved <sha9>, head <sha9>`, `no confirmed drawing`, `no built picture saved`, `design question open`. An unreadable switch, spec or git fact counts as not applying.
6. After the merge succeeded (single, `--auto`, queued, Away, train): one fact `look-standing` `{ by: "owner-switch", data: { pr, sha: A, pictures: [labels] } }` and the line `auto look: on. #<id> merged on your standing yes, not a look you gave. Pictures: <labels>`. Never a `look-ok`, never `data.standing` (that mark has no sha and would cover every later head).
7. `story night-status` gets a row `Your standing yes`: `#<id> <title>: <picture labels>` for each `look-standing` since the night began; no row when none. Texts (`orchestrate/notice.md`, `ux-built.md`, `modes.md`): with the switch on and an approval, save the built shots (`story picture <id> <png> --label "<screen> <width>: built <sha9>"`), run no `look-shown`, ask no Look; after the merge send those pictures and the drawing in chat, the return report too, with the words "your standing yes, not a look you gave".

Cases that follow from value 3, no own code:

| Case | Result |
|---|---|
| `ui.uxReviewer` off, or profile rounds 0 | asks as today |
| No drawing, tiny route, `Words:` spec, "Skip design check" | asks as today |
| No `ui.lookStep` | no Look gate exists; the switch changes nothing |
| Light mode | same rules; no picture check run means it asks |
| `autoMerge` off | the Look is lifted; who says yes to the merge is unchanged |

## Touches

**Files and callers** (`trickster map touches` run on `look-gate.js` and `switches.js`; `switches.js` has many importers, only a row is added):
- `scripts/lib/switches.js`, `scripts/hooks/switch-chat.js`, `scripts/lib/asks.js` (only on `fix/a-1317-allow-questions`; this story builds after it)
- `scripts/ship/look-gate.js:lookRefusal` (caller `merge.js:ready`, which every merge path uses; it now also needs the gate's config, root, base and files, and returns what applied)
- `scripts/ship/merge.js:mergePr` (the fact and line); `scripts/ship/train.js` calls `mergePr` without the `ready` result and must pass it
- `scripts/story/facts.js` (`KINDS`), `scripts/story/night-status.js`
- `skills/orchestrate/notice.md`, `ux-built.md`, `modes.md`; `docs/specs/trust-model.md`; `CHANGELOG.md`

**Gone or changed**: changed `lookRefusal` signature (look gate)
**Old tests**: `test/merge/look-ok-stale-merge.test.js` keep (switch off is today)
**Lanes**: not tried (the build reads them from `lanes`); the new test file goes into its lane in the same commit
**Build items**: 3
**In flight**: #1317 (`asks.js`) lands first; other open PRs on these files: not tried

## Alternatives and non-goals

| Option | Why not |
|---|---|
| The merge writes a `look-ok` with `data.standing` | reads as the owner's look, and `look-gate.js` exempts it at any head |
| Accept when only the screen files are unchanged since the approval (`design-gate.js`) | the owner asked for exactly the merging head |
| A new approval fact | the `verdict` fact of the ux-reviewer already holds role, sha and lens mark |

## Design probe

Uncovered: a project with screens and no drawings never benefits (Not included); saved pictures are trusted by their label, not compared with a new shot (accepted: sloppy-agent threat model)
General form: a standing yes of the owner counts only with a recorded proof at the merging head, and is shown as standing; another owner wait could reuse it
Wins: screen stories merge in a night run; the owner reviews pictures when it suits them
Cost: a head moved by a review fix needs one more picture check (one agent run); it costs no design round
Changeability: the conditions are one function beside `lookRefusal`; what would make it heavy is a second kind of proof
Loop: opened by the owner's `on`; closed by their `off`; noticed by `trickster doctor` (a switch off its default over 24 h), the line at every such merge and the night report row

## Rollout

Ships with `trickster update`; default off, so nothing changes until set. An older pinned copy reports `autoLook` in `switches.json` as an unknown switch and asks as today; no migration.

## Contract

- Added: switch `autoLook`; chat words `auto look on|off`; fact kind `look-standing`; the lines of values 5 and 6; the night-status row.
- Kept: every existing refusal text (value 5 only appends); `look-ok` facts; the merge gates other than the Look.

## Test plan

Journey auto-look-merge (`test/merge/auto-look-switch.test.js`):
  1. Switch on, approval at head, drawing, built picture → merge passes; one `look-standing` fact, the line, no `look-ok`.
  2. Base merged cleanly after the approval → passes; with `approvalCarry` off → refused.
  3. The same through `merge --train` → the fact and line.
  4. `night-status` shows the row.
Journey auto-look-refused (same file):
  1. Refused, each with its reason of value 5: a commit after the approval, a CHANGES newer, a forced verdict, `uxReviewer` off, no `Targets:`, unconfirmed `Targets:`, no built picture, open design question, `look-asked` present.
  2. Switch off → today's refusal, word for word.
  3. A subagent's `switch autoLook on` is refused; in Away the chat words set nothing.
  4. Race: the head moves between the gate and the merge → `--match-head-commit` refuses; no fact written.
Rules (unit tests): the `asks.js` sentences; the chat phrase; the registry audit of the new row.
Test files: `test/merge/auto-look-switch.test.js`, `test/unit/ask-gate.test.js`

## Status

- Done: spec drafted.
- Next: critic, Q&A, then build after #1317 merged.
- Open: the question in the head.
