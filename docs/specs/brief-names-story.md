<!-- template: spec -->
# Fix spec: a start the hook cannot tie to a story is refused (story #707)

Bug: `storyIn` (`scripts/hooks/agents-status.js`) ties a brief to a story by its `card on story #<id>` text, else by
the brief's only `#<id>`. A second id anywhere (a parent story, a quoted `PR #1`) gives no story; the agent then runs
with no agent-started fact, and its stop records no verdict, approved or tests-written fact, with no word to anyone.
Seen on three test-writers and the reviewers of two PRs. Owner 06-12 (final): refuse the start, name the line.

## Spec values

1. Gated roles, one list in one place: `gatedRoles(config)` in `scripts/hooks/agent-gates.js`, beside `reviewersOf`:
   `reviewersOf(config)` (card-reviewer, security-reviewer, ux-reviewer, isolation-reviewer and the project's
   `review.reviewers`), plus `spec-reviewer`, `test-writer`, `builder` and `codex`. The hook's start reads this list
   only; a plugin prefix (`<plugin>:builder`) is cut first, as today.
2. A gated start whose brief resolves to no story is refused (exit 2, no entry on the agents' list, no fact):
   `Blocked: a <role> start <why>: start its brief with "Job card on story #<id>, branch <b>" (a builder's brief is`
   `` `trickster story card brief <id>`), so its facts land on that story``. `<why>` is one of:
   - `names no story` (no `#<id>` in the brief);
   - `names <n> stories (#<a>, #<b>, …)` (several distinct ids and no card line; at most 5 listed);
   - `names #<id>, which is not on the story list`;
   - `names #<id>, which is Done` (a builder, Codex, test-writer or spec-reviewer; a reviewer of `reviewersOf`
     still resolves a Done story, as today: its verdict counts rounds and approves nothing);
   - the main story's own text, as today: `#<id> is a main story; use its sub-stories: …`.
3. Kept: a brief with `card on story #<id>` resolves by that line, whatever other ids stand elsewhere in it.
   Two card lines naming different ids are refused as `names <n> stories` (never guess among several).
4. Kept: with no card line, the brief's only distinct `#<id>` resolves it (`PR #1` counts as an id; so a brief
   with one story id and a quoted `PR #1` is refused, and its text says which two it saw).
5. Each refusal also writes the `brief-refused` problem signal and the cause record, as the builder's does today.
   A story list that holds no story at all (the project does not use stories) gates nothing: every start passes
   as today. The gate applies once the list holds one story (Done ones count); only then, the builder's refusal
   no longer depends on `prGate.testsFirst` (a lost fact is lost with that gate off too).
6. Other roles (explore-cheap, the built-in Explore and general-purpose, researcher, tracker, qa-runner,
   module-reviewer, docs-checker, any unlisted role) are not gated: with no story they are listed by their
   description, as today, and never refused for it.
7. A resumed agent (a message to a stopped agent: no start event) keeps the story of its start: `storyOfAgent`
   reads it from the facts, as today. The message's text is never parsed; ids in it change nothing.
8. The story list cannot be used: the hook fails open (exit 0) and says so in the start's `additionalContext`:
   `trickster: the story list could not be read (<why>): this agent's facts will not be recorded; run trickster`
   `doctor`. Two cases, as the store reads today (`store.read`, `readJson`): a read error other than a missing
   file throws (a `hook-failed` fact, `<why>` its message); a list that does not parse is moved aside and reads
   as empty, so value 5 lets the start pass: the hook tells it from a project without stories by the list's
   `next` being past 1 (the facts still name stories), `<why>` then `empty, but the facts name stories`.
9. The stop side is unchanged: a malformed `fact:` or `verdict:` line is a finding on the story's log and a
   `fact-line` signal, never a fact; a reviewer stop with no valid verdict is a CHANGES fact.

## Touches

**Files and callers**: `scripts/hooks/agents-status.js` `storyIn` (one caller: `start`, same file; exported, no test
imports it) and `start`; `scripts/hooks/agent-gates.js` new `gatedRoles` (export). Texts naming the rule:
`skills/orchestrate/notice.md` line 17 ("no other `#<number>` in it"), `skills/orchestrate/job-card.md` line 6,
`docs/rules/team-playbook.md` "Agents and cost" (already asks for the line), the hook's header comment.
**Old tests**: the refusal text `names no story` is read by `test/phase4-review-fixes.test.js` (line 105),
`test/journeys/retro-intake-hooks.test.js` (54) and `test/journeys/retro-intake-run.test.js` (111): the no-id text
keeps `a builder start names no story` as its start. 29 test files drive this hook: see the Test plan's note.
**Lanes**: those selecting `scripts/hooks/**` and `skills/**`. **Build items**: 3 (resolver, gate, texts).
**In flight**: no open PR changes either file (`gh pr list`, 06-12).

## Alternatives and non-goals

- Guess the story among several ids (the first, or the branch's): refused by the owner; a wrong guess puts a
  verdict on another story, worse than a refusal.
- Story list unusable, fail closed: rejected. The gate protects facts, not data, and a broken state file must
  not stop every agent; the word to the main conversation covers "never silent".
- Not included: a story read from the branch name or worktree; gating read-only roles; a new brief format.

## Rollout

No config or state format change, no migration; a pinned copy without the fix stays silent. Undo: revert.
A project's own reviewer role is gated once listed in `review.reviewers`.

## Contract

- Changed: the hook's refusal line for a builder (longer; still starts `Blocked: a builder start names no story`).
- New: the same refusal for the other gated roles; the `additionalContext` line of value 8.
- Kept: `Job card on story #<id>, branch <b>` (`trickster story card brief`), the `brief-refused` signal, exit 2;
  the report lines the stop reads (`fact: tests-written …`, `fact: built …`, `verdict: … sha=<full sha>`).

## Test plan

Journey brief names story, each start through the real hook script, the list holding stories unless said:
  1. Each gated role (card-reviewer, security-reviewer, ux-reviewer, isolation-reviewer, a `review.reviewers`
     role, spec-reviewer, test-writer, builder, codex) with a card line on an open story → exit 0, agent-started.
  2. Refused: each of those roles, two story ids, no card line → exit 2, `names 2 stories (#a, #b)` and the line
     to add; no entry, no agent-started fact; a `brief-refused` signal. Two card lines, different ids: the same.
  3. A card line plus other ids elsewhere (a parent story, `PR #1`) → resolves by the card line, exit 0.
  4. Refused: one story id plus a quoted `PR #1`, no card line → exit 2, both ids named.
  5. Refused: no id, each gated role → `a <role> start names no story`; a builder with `testsFirst: []` too.
  6. Refused: a Done story, test-writer and builder → `which is Done`; a card-reviewer on it → exit 0 (kept).
  7. Refused: a main story → its sub-stories named; an id not on the list → `not on the story list`.
  8. Resumed: a reviewer started on #a, stopped, then a tool use with its agent id and no start → agent-resumed
     on #a; its stop with a valid verdict line records the verdict on #a.
  9. Not gated: explore-cheap, general-purpose (no `subagent_type`) and module-reviewer with no id and with two
     ids → exit 0, listed by description, no refusal.
  10. Regression (the 05-12 case): a test-writer brief with the card line and a parent id, then its stop with
      `fact: tests-written …` → the tests-written fact is on the story.
  11. A list file that does not parse, facts naming stories, a gated start → exit 0, the file moved aside, the
      `additionalContext` line (`empty, but the facts name stories`). A read that throws (the list's path is a
      folder) → exit 0, a `hook-failed` fact, the same line with the error.
  12. A list with no story and no facts: each gated role, no id and two ids → exit 0, no refusal, no context line.
Rules (unit tests): `gatedRoles` (core, configured, non-string entries dropped).
Test-writer: grep the test files that start a gated role with no story or several ids, and list each (file,
test name) in the report: the builder fixes those fixtures in the same PR. Extend an existing test file where
one fits (each new test file edits the lane command line in the config and conflicts with parallel PRs).
Test files: `test/phase4-tests-first.test.js` (the hook's own; a new file only if it would pass 260 lines)

## Known limits

- The stop hook still needs the hand-written report lines (`fact: tests-written …`, `verdict: APPROVED sha=…`). A
  malformed or misplaced one gives a finding on the story's log and a `fact-line` signal, no fact: this stays.
- A test-writer report with no fact line at all still records nothing and says nothing: its own story.

## Status

06-12: spec written from the owner's decision; no tests, no code yet. Next: the failing tests (rows 1-12), then
the fix. The mark is `spec`: the commit lint (`scripts/checks/cheap-gates.js`) refuses `spec v2`. Decided at
night by the orchestrator, for the owner to confirm: spec-reviewer and codex gated, module-reviewer not (1, 6);
two card lines and a Done story refused (2, 3); no gate without stories, `testsFirst` (5); fail open (8).
