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
   The builder's refusal no longer depends on `prGate.testsFirst`: a lost fact is lost with the gate off too.
6. Other roles (explore-cheap, the built-in Explore and general-purpose, researcher, tracker, qa-runner,
   module-reviewer, docs-checker, any unlisted role) are not gated: with no story they are listed by their
   description, as today, and never refused for it.
7. A resumed agent (a message to a stopped agent: no start event) keeps the story of its start: `storyOfAgent`
   reads it from the facts, as today. The message's text is never parsed; ids in it change nothing.
8. The story list cannot be read (the store's read throws): the hook fails open, as today (exit 0, a `hook-failed`
   fact), and now also says so to the main conversation in the start's `additionalContext`:
   `trickster: the story list could not be read (<error>): this agent's facts will not be recorded; run trickster`
   `doctor`. Not silent, not blocking. (Decision of this spec, see Alternatives.)
9. The stop side is unchanged: a malformed `fact:` or `verdict:` line is a finding on the story's log and a
   `fact-line` signal, never a fact; a reviewer stop with no valid verdict is a CHANGES fact.

## Touches

**Files and callers**: `scripts/hooks/agents-status.js` `storyIn` (one caller: `start`, same file; exported, no test
imports it) and `start`; `scripts/hooks/agent-gates.js` new `gatedRoles` (export). Texts naming the rule:
`skills/orchestrate/notice.md` line 17 ("no other `#<number>` in it"), `skills/orchestrate/job-card.md` line 6,
`docs/rules/team-playbook.md` "Agents and cost" (already asks for the line), the hook's header comment.
**Old tests**: the refusal text `names no story` is read by `test/phase4-review-fixes.test.js` (line 105),
`test/journeys/retro-intake-hooks.test.js` (54) and `test/journeys/retro-intake-run.test.js` (111): the no-id text
keeps `a builder start names no story` as its start. 29 test files drive this hook; each start of a gated role with
no story or several ids in its brief now exits 2: the test-writer greps them and lists each by file and name.
**Lanes**: those selecting `scripts/hooks/**` and `skills/**`. **Build items**: 3 (resolver, gate, texts).
**In flight**: no open PR changes either file (`gh pr list`, 06-12).

## Alternatives and non-goals

- Guess the story among several ids (the first, or the branch's): refused by the owner; a wrong guess puts a
  verdict on another story, worse than a refusal.
- Story list unreadable, fail closed: rejected. The gate protects facts, not data; with the list unreadable no
  fact could be written anyway, and a broken state file must not stop every agent. The word to the main
  conversation covers "never silent".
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

Journey brief names story (`test/journeys/brief-names-story.test.js`), each start through the real hook script:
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
  11. The story list unreadable at a gated start → exit 0, a `hook-failed` fact, the `additionalContext` line.
Rules (unit tests): `gatedRoles` (core, configured, non-string entries dropped). Test files:
`test/journeys/brief-names-story.test.js`

## Known limits

- The stop hook still needs the hand-written report lines (`fact: tests-written …`, `verdict: APPROVED sha=…`). A
  malformed or misplaced one gives a finding on the story's log and a `fact-line` signal, no fact: this stays, it
  is loud already. A report with no line at all from a test-writer records nothing and says nothing: not in this fix.
- A gated role started in a project that keeps no stories is refused: such a project uses ungated roles.

## Status

06-12: spec written from the owner's decision; no tests, no code yet. Next: the failing tests (rows 1-11), then
the fix. The mark is `spec`: the commit lint (`scripts/checks/cheap-gates.js`) refuses `spec v2`. This spec's own
picks, for the owner: spec-reviewer and codex gated (1), two card lines (3), `testsFirst` (5), fail open (8).
