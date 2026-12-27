<!-- template: spec v4 -->
# Ship records the tests-first commit of work no agent built (#1467)

Feature: ship records the tests-first commit itself
Targets: none (no screen changes).
Goal: work built without an agent stops at ship, although its failing test is committed first.
Concepts: design fail closed; implementation provenance check; code tests-written fact.
What it is: ship records the missing fact from git when no story fact shows that an agent built the work.
Why: outside Light mode only an agent's report writes the fact (`scripts/checks/tool-facts.js`), so `story fact ... --force` was the only way out.
How it works for you: you ship; one line says the fact was recorded, or why not.
What changes: no forced fact for this case; agent-built work is judged as today.
Who: a user whose main conversation built the work in a mode other than Light.
Use case: work built without an agent, committed test first, ships.
Flow:
  1. `trickster ship` → `ship: recorded tests-written for #<id> (<sha>): no building agent is recorded on it; the test was not run failing`, and ship goes on.
Who can do what: only `ship` records it (run by anyone); `check`, `merge` and the end check never do outside Light.
Created / changed: one `tests-written` fact (`by: ship`, `failing: 0`, `counted: false`).
Ends / cleanup: none new. Settings: none. Notifications: the two ship lines.
Reuse: `recordTestsWritten`; `onlyUnrecorded` and `testsFirst` (`scripts/checks/feature-tests.js`).
Not included: Light mode and the hotfix no-fact rule stay as they are.
Open questions: see the end.

## Use cases
- A hotfix, feature or chore built without an agent ships → Spec value 1
- An agent built part of it → Spec value 3

## User journeys
First and daily:
- 1. commit the test 2. commit the code 3. ship → test: main built
Failure and recovery:
- 1. ship refuses 2. the line names why 3. the agent's report records the fact, else the user's `story fact --force` → test: refused
Another person or machine: none: another clone's facts are not seen
Leaving and off: none: nothing to switch off or leave behind

## Spec values
1. Outside Light mode, ship records the fact when `onlyUnrecorded` holds: a `Tests first:` commit exists, adds or changes a test file and comes before the first code commit. Every story kind.
2. Never when the stored route is risky (`story.route?.path === "risky"`); the risky file list does not count.
3. Never when an `agent-started`, `agent-resumed` or `agent-stopped` fact of the story (any part, with or without the clone letter) has a role outside the allowed list or none, or any `codex-*` or `cloud-done` fact exists.
4. Never when `facts.jsonl` cannot be read or has a skipped line.
5. Allowed roles, core names only: `card-reviewer`, `security-reviewer`, `ux-reviewer`, `spec-reviewer` (they judge, they build nothing), `pr-shipper` (it ships a finished branch), `spec-writer` (its brief edits specs only). Not `ci-fixer`: it writes product code, and its role does not say whether it built this work.
6. A refusal keeps `#<id>: missing tests-written fact` and adds `#<id>: ship did not record it: <reason>` (`<role> worked on it`, `the story is on the risky route`, `the facts cannot be read`).

## Threat part
A sloppy agent, not a hostile one.
- Stays open: a `general-purpose` agent or a `ci-fixer` whose brief names no story still gets the record: its start leaves a list entry, no story fact. The same holds with hooks off, another plugin's unnamed agent, or another clone or PC.
- `pr-shipper` and `spec-writer` can edit files, so code they commit is not seen.
- Accepted: a builder held only by the in-flight cap is stored as `capped` (`scripts/story/store.js`), which does not count. If a slot frees between the hook's two reads, `agent-started` stays and ship says `builder worked on it`.
- What an open case skips: only the report of a failing count. Commit order from git, reviews and the merge gate stay; merge judges with the base's config.

## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 Safety gate | ship records, or says why not | 3 |

## Touches
**Files and callers**:
- `scripts/checks/tool-facts.js`: values 2-5; caller `cheap-gates.js`.
- `scripts/checks/cheap-gates.js`: on `ship` and `onlyUnrecorded`, record and judge again; its other callers pass no `ship`.
- `scripts/ship/ship.js` (259 of 260 lines): `ship: true` in the two existing calls.
- `rules/feature-spec.md` step 3 and the `tests-written` row of `docs/specs/hotfix-suggestion.md`: one sentence each.

**Gone or changed**: changed `missing tests-written fact` output of ship (one added line).
**Old tests**: none change. **Lanes**: not tried. **Build items**: 3. **In flight**: not checked.

## Alternatives and non-goals
Ship only, from the story's facts: taken (the user's yes of 27-12). Recording from `check` too: rejected, a builder's own check would write it.

## Design probe
Uncovered: none found.
General form: one reading of "did an agent build this".
Wins: no forced fact.
Cost: one local file read, only when ship would refuse.
Changeability: the role list is one constant.
Loop: opens at a `Tests first:` commit with no fact; closes when ship records it; a refusing ship names it each time.

## Rollout
No config or state format change. An older pinned copy refuses as before. Undo: revert the part.

## Contract
New: `tests-written` with `by: ship`, the recorded line, the reason line. Kept: `missing tests-written fact`.

## Test plan
Journey main built (`test/ship/ship-records-tests.test.js`):
  1. A fix, a feature and a chore, test then code, no agent → recorded, the PR opens; a second ship adds none.
  2. The #1466 case: a risky file, no card, `card-reviewer` and `security-reviewer` already ran, a second ship → recorded.

Journey refused (same file), each → no fact, the reason line:
  1. A builder, test-writer, ci-fixer or `general-purpose` fact on the story; `codex-started`; `cloud-done`.
  2. A skipped facts line; the stored risky route.
  3. No test file, or the test after the code → today's lines only.
  4. `trickster check` in Normal mode → nothing recorded.

Test files: `test/ship/ship-records-tests.test.js`.

## Open questions
1. A general-purpose agent or ci-fixer whose brief names no story reads as "no agent". Recommendation: accept, since commit order, reviews and the merge gate stay.

## Status
Done: draft, revised after the critic. Not tried: no code or test run. Needs: the user's Q&A, security review of the build.
