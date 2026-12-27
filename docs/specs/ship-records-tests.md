<!-- template: spec v4 -->
# Ship records the tests-first commit of work no agent built (#1467)

Feature: ship records the tests-first commit itself
Targets: none (no screen changes).
Goal: work built without an agent stops at ship, although its failing test is committed first.
Concepts: design fail closed; implementation provenance check; code tests-written fact.
What it is: ship records the missing fact from git when nothing shows that an agent built the work.
Why: `recordTestsWritten` (`scripts/checks/tool-facts.js`) returns at once outside Light mode; elsewhere only an agent's report writes the fact, so `story fact ... --force` was the only way out.
How it works for you: you ship; one line says the fact was recorded, or why not.
What changes: no forced fact for this case; agent-built work is judged as today.
Who: a user whose main conversation built a fix in a mode other than Light.
Use case: a hotfix too big for the no-fact rule, built without an agent, ships.
Flow:
  1. The branch holds a `Tests first:` commit, then code; `trickster ship` → `ship: recorded tests-written for #<id> (<sha>): no building agent is recorded on it; the test was not run failing` and ship goes on.
Who can do what: only `ship` records it (run by anyone); `check`, `merge` and the end check never do outside Light.
Created / changed: one `tests-written` fact (`by: ship`, `failing: 0`, `counted: false`), only when every value holds.
Ends / cleanup: none new; it lives with the other facts.
Settings: none.
Notifications: the lines above and in value 6, in the ship's output.
Reuse: `recordTestsWritten`; `onlyUnrecorded`, `testsFirst`, `branchCommits` (`scripts/checks/feature-tests.js`); no second commit reader.
Not included: a change to Light mode; a change to the hotfix no-fact rule; telling apart agents nothing recorded.
Open questions: see the end.

## Use cases

- A hotfix built without an agent ships → Spec value 1
- An agent built part of it → Spec value 3
- The records cannot be read → Spec value 4

## User journeys

First and daily:
- 1. commit the test 2. commit the fix 3. ship → test: main built
Failure and recovery:
- 1. ship refuses 2. the line names the reason 3. the agent's report line or `story refact` records it, else the user's `story fact --force` → test: refused
Another person or machine: none: facts of another clone or PC are not seen, see Threat model
Leaving and off: none: nothing to switch off or leave behind

## Spec values

1. Outside Light mode, ship records the fact when its only tests-first problem is the missing fact (`onlyUnrecorded`): so the commit exists, is labelled `Tests first:`, adds or changes a test file (`isTestSource`) and comes before the first code commit (`testsFirst`).
2. Only a story of kind `fix` (or a project kind like it), never on the risky route. (Open question 1.)
3. No agent worked on it. Not recorded when any of these names a role outside `card-reviewer`, `security-reviewer`, `ux-reviewer`, `spec-reviewer`, `spec-writer`, `pr-shipper` (Open question 2), or names no role:
   - an `agent-started`, `agent-resumed` or `agent-stopped` fact of the story (any part, ref with or without the clone letter) or of this branch;
   - an `agents-active.json` entry of the story (`#<id>` job) or of this branch.
   Also not recorded with any `codex-*` or `cloud-done` fact, or a `built` or `tests-written` fact not written by `check`.
4. Every doubt means not recorded: `facts.jsonl` or `agents-active.json` unreadable or with a skipped line; no `added` fact of the story; a `hook-failed` fact of `agents-status` newer than that `added`. A missing `agents-active.json` is no doubt.
5. A story that fits the hotfix rule needs no fact and gets none (`hotfix-suggestion.md`): this rule acts only when the gate would refuse. Light mode keeps its own rule (`check` and ship, `light` as today).
6. Refused at ship: `#<id>: missing tests-written fact` (as today) plus `#<id>: ship did not record it: <reason>`, the reason one of `<role> worked on it`, `only a fix outside the risky route`, `<file> cannot be read`, `the facts hold no start of this story`, `an agent start was lost (hook failure <date>)`. A `check` with value 3 and 4 clean adds `trickster ship records it`.

## Threat model

A sloppy agent, not a hostile one.

| Way an agent could reach it | What stops it, or what stays open |
|---|---|
| Builder or test-writer runs `check` | only ship records (value 1) |
| Builder, ci-fixer or Codex runs `ship` | its start fact and entry (value 3) |
| Start not recorded, unread list or hook failure | hook-failed doubt (value 4); **open** when the hook never ran (hooks off, another tool) |
| Unrecorded agent: brief names no story (`general-purpose`, another plugin's) | **open**: looks like the main conversation; a builder or Codex start without a story is already refused |
| `pr-shipper` or `spec-writer` writes the commits | **open**: both can edit files |
| Another clone, PC or cloud built it | `cloud-done` and cloud entries stop it; the rest is **open** |
| An agent deletes the start facts | subagent writes to trickster's own folders are refused (`hooks/agent-verbs.js`); shell limits as documented there |
| A code file passed off as a test by the branch's lane patterns | merge judges again with the base's config (`scripts/ship/merge.js`) |

What an open case gains: only the report of a failing count. The commit order is read from git; card review, green check and merge gate stay.

Must not get looser: no fact from `check`, `merge` or a refused commit; risky stories; agent-built branches; the unready-spec warning (printed before recording, as in Light).

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 Safety gate | ship records, or says why not | 4 |

## Touches

**Files and callers** (read; lines now):

| File | Change | Callers |
|---|---|---|
| `scripts/checks/tool-facts.js` (43) | the agent reading (values 3, 4) and the ship way of `recordTestsWritten` | `cheap-gates.js` |
| `scripts/checks/cheap-gates.js` (86) | on `ship` and `onlyUnrecorded`: record, judge again, print | `ship.js`, `check.js` (passes its options), `end-check.js`, `check-github.js`, `plan-line.js` |
| `scripts/ship/ship.js` (259 of 260) | `ship: true` in the two existing calls, no new line | |
| `rules/feature-spec.md` (step 3) | one sentence: ship records it | agents, skills |
| `docs/specs/hotfix-suggestion.md` (Contract) | the `tests-written` row points here | |

**Gone or changed**: changed `missing tests-written fact` output of ship (one added line).
**Old tests**: none change; `test/story/story-facts-by-check.test.js` "another mode" uses `check`, stays green.
**Lanes**: not tried.
**Build items**: 4.
**In flight**: not checked.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| Ship records when nothing shows an agent | taken: the user's yes of 27-12 |
| Record in every mode from `check` too | rejected: a builder's own check would write it |
| Refuse by who calls ship (`callerAgent`) | rejected: `pr-shipper` ships; the log holds 200 calls and says nothing of who built |
| Read authorship from commits or the call log | rejected: same git user; the log is cut |
| Widen the hotfix no-fact rule | rejected: it judges size, not who built |

## Design probe

Uncovered: a feature built without an agent → Not included (open question 1).
General form: one reading of "did an agent build this" in `tool-facts.js`; other gates could ask it.
Wins: no forced fact for this case.
Cost: two local file reads, only when ship would refuse.
Changeability: the role list is one constant.
Loop: opens at a `Tests first:` commit with no fact; closes when ship records it; a ship that refuses names it each time.

## Rollout

No config or state format change. An older pinned copy refuses as before. Undo: revert the part.

## Contract

| Item | State |
|---|---|
| `tests-written` with `by: ship` | new |
| The recorded line, `ship did not record it: <reason>`, `trickster ship records it` | new |
| `missing tests-written fact` | kept |

## Test plan

Journey main built (`test/ship/ship-records-tests.test.js`):
  1. Normal mode, fix story too big for a hotfix, test then code, no agent → ship records `by: ship` and opens the PR; a second ship adds none.
  2. Only `card-reviewer` and `pr-shipper` facts on it → recorded.

Journey refused (same file), each: no fact, the reason line:
  1. `agent-started` builder; `agent-resumed` test-writer; `general-purpose` with the story; `codex-started`; `cloud-done`.
  2. A builder entry in `agents-active.json` without a fact; a builder fact of another story on this branch.
  3. A part story with a builder on one part; a fact ref with the clone letter.
  4. Broken `facts.jsonl` line; broken `agents-active.json`; no `added` fact; newer `hook-failed`.
  5. A feature; the risky route.
  6. No test file in the commit; the test after the code → today's lines only.
  7. `trickster check` in Normal mode → nothing recorded, says ship records it.

Rules: a fitting hotfix ships with no fact; Light tests stay as they are.

Test files: `test/ship/ship-records-tests.test.js`, `test/story/story-facts-by-check.test.js`.

## Open questions

| Question | Recommendation |
|---|---|
| 1. Only fixes, or features built without an agent too? | only fixes: a feature goes through a test-writer or builder; Light already covers features |
| 2. May `pr-shipper` and `spec-writer` have worked on the story? | yes: without them it rarely records, since `pr-shipper` ships and fixes get short specs |
| 3. Accept that an agent nothing names on the story reads as "no agent"? | accept: review and gates stay; closing it needs a proof of the main conversation, which does not exist today |

## Status

- Done: draft. Not tried: no code or test run. Needs: critic, the user's Q&A, security review of the build.
