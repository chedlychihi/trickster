<!-- template: spec v3 -->
# Feature spec: root cause first (#893)

Goal: a problem that holds work up is fixed at its cause, not only in today's case. Owner 11-12.
Who: the orchestrator and every agent, in every project that installs trickster.

## Spec values

1. A workflow problem, bug or redundant step that holds work up states its root cause first: why it happened.
2. The story's first goal is improving that cause (the rule, gate, prompt or code that let it happen); the fix of
   today's case comes second.
3. Where it lives: skill `orchestrate` ("The playbook loop"), rule `playbook-loop` and rule `story-writing`.
4. A story or note for such a problem starts its details with `Root cause:`, then `Improve:`, then `Fix:`.
5. Once the root cause is fixed, the lesson goes where agents read it: a line in the project's team playbook (or the
   owner playbook), or a trap that stops the mistake (`rule:agent-traps`), in the same PR as the fix.

## Touches

**Files**: `skills/orchestrate/SKILL.md`, `rules/playbook-loop.md`, `rules/story-writing.md`,
`docs/rules/team-playbook.md` (one line points at the rule), `test/root-cause-first.test.js`.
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

## Status

11-12: specced; tests first, then the text.
