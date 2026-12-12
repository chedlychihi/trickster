<!-- template: spec v3 -->
# Feature spec: root cause first (#893)

Goal: a problem that holds work up is fixed at its cause, not only in today's case. Owner 11-12.
Who: the orchestrator and every agent, in every project that installs trickster.

## Spec values

1. A workflow problem, bug or redundant step that holds work up states its root cause first: why it happened.
2. The story's first goal is improving that cause (the rule, gate, prompt or code that let it happen); the fix of
   today's case comes second.
3. Where it lives: values 6-10 in full only in rule `playbook-loop`; skill `orchestrate` ("The playbook loop") and
   rule `story-writing` keep one pointer line each to rule `playbook-loop`, naming scope, order, lesson home and the
   Q&A round (owner 12-12; fewer-tokens allows no 8+ word sentence in two product files).
4. A story or note for such a problem starts its details with `Root cause:`, then `Improve:`, then `Fix:`.
5. Once the root cause is fixed, the lesson goes where agents read it: a line in the project's team playbook (or the
   owner playbook), or a trap that stops the mistake (`rule:agent-traps`), in the same PR as the fix.
6. Scope (owner Q&A 11-12): anything that held work up: a gate refusal, a review round, a failed or stuck agent, a
   redundant step, a bug met while working. A plain feature request is not in scope.
7. Order: a blocker gets the smallest unblock now (fix blockers now); its story stays open until the root cause is
   found, improved and the lesson recorded.
8. Lesson home: a mistake a script can detect becomes a trap that stops it; anything else is one playbook line. The
   orchestrator proposes the home, the owner says yes, and it lands in the fix's PR.
9. Story shape: the headings `Root cause`, `Improve`, `Fix` in that order; `Improve` names the rule, gate, prompt or
   code changed and the lesson's home. The story does not close while `Root cause` is empty.
10. Every new story or behaviour change, an owner-dictated rule included, gets one Q&A round before its test-writer.

## Touches

**Files**: `skills/orchestrate/SKILL.md`, `rules/playbook-loop.md`, `rules/story-writing.md`,
`docs/rules/team-playbook.md` (one line points at the rule), `test/unit/root-cause-first.test.js`.
**Lanes**: unit, docs. **Reuse**: the existing rule texts; no new code.

## Alternatives and non-goals

A code template in `story idea`: not built, the text is free and the rule is what agents read. No hook refuses a
story without the line.

## Design probe

Uncovered: a problem with no knowable cause: `Root cause: unknown, find it` is the first goal.
General form: every fix names the thing that let the problem happen.
Wins: the same problem stops coming back.
Cost: one line per problem story.
Changeability: three text lines.

## Rollout

Text only; takes effect on the next `trickster update`.

## Contract

No behaviour of a command changes; safety gates are untouched.

## Test plan

- Text test: skill, `playbook-loop` and `story-writing` each say root cause first and the Root cause, Improve, Fix
  order; the team playbook line points at the rule.
- Text test: rule `playbook-loop` holds the scope (anything that held work up), unblock-then-root-cause, the lesson
  home (trap if a script can detect it, else a playbook line, owner's yes) and the one Q&A round before a test-writer;
  the skill and `story-writing` each have one pointer line naming those four topics and rule `playbook-loop`.
- Close test: `story resolve <id> done` on a story whose problem shape has an empty `Root cause` is refused, naming
  the heading.

## Status

12-12: values 1-10 built on PR 414; owner chose the pointer form for values 6-10 (full text only in rule
`playbook-loop`, one pointer line each elsewhere). Tests: `test/unit/root-cause-first.test.js`.
