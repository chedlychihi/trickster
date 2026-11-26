# Feature spec: agree on behaviour before code

Every new feature or behaviour change starts with a short spec the user approves **before any code is written**.
Most rework comes from decisions nobody made up front (who may do it, what is created when, what cleans up, which
older feature touches the same state), not from bugs. A bug fix gets a short spec and one Q&A round.

The spec is built **with the user in a Q&A session** (Claude Code's question tool), never as a wall of text to read
and correct. The template below is Claude's own checklist; the user sees only the questions and a short summary.

## Q&A rules

- **First read what's there**: the code, notes and specs it touches, and where the same concept already exists.
- **Something a person uses** (an install, an update, a command, a page): the first round asks how comparable tools do
  it, and the spec follows that unless the user decides otherwise.
- **Short rounds of 3-4 questions** (fewer for a small change, more for a shared concept): goal and daily use; flow
  and screens; who may do what, abuse, races; lifecycle, settings, notifications; reuse and refactor; edge cases and
  failures; for a UI, a UX round (the drawing beside 3-5 references of the same use case) and a quality-of-life
  round. The spec review's picks come in the last round. Options: 2-4, the recommended first "(Recommended)", one
  sentence each on what it changes.
- **Anything users see**: one drawing, the recommended version, shown with that round's questions; never 2-3 options.
- **Never ask** what the project's rules already decide, technical choices or exact wording: pick the default and
  name it in the summary.
- After the rounds: a summary of one line per template section, one line on what the tests will check (the Test
  plan, decided from the answers, never asked), and one last question: build it / change something. The last round
  also asks "you'd accept when…" (multi-select): the picks become the job card's "You'd accept when".
- The same Q&A style outside a spec: two reasonable designs, before a risky action (live data, a migration, a
  deletion, someone else's branch), after each refine round, and to pick review findings (multi-select).

## Workflow

1. **Spec** from the Q&A rounds, saved as `docs/specs/<feature>.md` (`<!-- template: spec -->` first): the filled
   template, `## Spec values` (the exact values the user fixed, word for word), `## Test plan`, `## Status`.
2. **Checklist** (below) on the spec; `trickster:spec-reviewer` reads it before the tests, skipped on the light path.
3. **Tests first**: before any feature code the Test plan becomes failing journeys and rule tests, the branch's
   **first commit** ("Tests first: <feature> (failing)"). They fail because the feature is missing, never a typo.
   `trickster:test-writer` writes them and records `tests-written` with the failing count. On a light path card
   (`card save --path light`), the builder writes that commit and records the fact `--by builder`; its card and brief
   open before the fact. In Light mode the main conversation is that builder and writes both commits itself.
   All other cards and builder briefs still require the test-writer's fact; Codex jobs keep the test-writer.
4. **Build** until those tests pass; locally only the affected tests.
5. **Preview at the end**: Claude reads every screen or output itself first and fixes what reads wrong; then the
   user's look (a UI). Each refine change starts with its test. Something a person uses gets **one real run** done the
   way that person would (from the release, through Claude Code, in a fresh project for an install) before it counts
   as done: tests through a fake terminal never replace it.
6. **Status**: at the end of each session the spec's `## Status` says what is done, what is next and the open
   questions, so the next session continues from the spec alone.
7. **PR** only when the user says a feature is done ("How it was tested": the Test plan's journeys); a bug fix or a
   small change goes to a PR at once. One feature in flight; never a PR built on another open PR.

## Template

```
Feature: <name>
Goal: <one sentence, the user's problem>
Who: <who uses it, how often>
Flow:
  1. <who> does <what> in <where> → <exactly what they see>
Who can do what: <each action: who may do it; what anyone else gets>
Created / changed: <data, files, messages, and at which step (nothing before a confirmation?)>
Ends / cleanup: <when each thing created goes; jobs; the feature off>
Settings: <name, default, where>   (none = say none)
Notifications: <who is told, how often, never in which case>
Touches: <existing features using the same state, and how they interact>
Reuse: <per piece, the function it extends (file:function, the variant as data) or "new: none exists" + the search>
Not included: <what this deliberately does not do>
Open questions: <the 2-3 decisions for the user>
```

```
## Test plan
Journey <name> (<test file>):
  1. <who> <does what> → <effect to assert>
  2. Refused: <who / when> → <what they're told>, nothing created
  3. Race: <two at the same second> → <exactly one result>
  4. Cleanup: <time passes / the feature off> → <what is gone>
Rules (unit tests): <pure functions and their edge cases>
Test files: `<file>`, … (each in backticks)

## Status
<updated at the end of each session: done, next, open questions>
```

## Checklist (on every spec)

- **Abuse**: who can trigger it? What stops a false claim, spam, or an action on someone else's item?
- **Races**: two users, or the same one twice, at the same second; a scheduled job at the same time.
- **Lifecycle**: everything created has an end, and a sweep catches orphans.
- **Interactions**: what else edits, refreshes or sweeps the same state; search for its keys.
- **Permissions and settings**: refusals say why and where; defaults safe on a live system.
- **Failure**: an outside service or the database fails halfway: what is left, retried or cleaned?
- **Migration**: what happens to data that already exists when this deploys.
- **Tests**: every flow step, refusal, race and cleanup has its Test plan line; the test files named in backticks.
- **Docs**: the notes the change touches (`runtime.docsMap`).
