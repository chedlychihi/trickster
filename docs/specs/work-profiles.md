<!-- template: spec v3 -->
# Feature spec: work profiles, with away as a switch (#813)

Goal: the owner says how to work in one word, without one "mode" meaning both pace and permissions.
Who: the owner, at session start, before gaming, before sleeping.

## Spec values

1. Two choices, per clone:
   - **work profile**: how much runs at once;
   - **away**: off, or on until a time. It works on top of any profile.
2. Built-in profiles, each knob editable in the project config (`work.profiles`), the project naming its default
   (`normal`), as check profiles do:

   | Profile | Builders  | Heavy jobs        | Priority | Away           |
   |---------|-----------|-------------------|----------|----------------|
   | light   | 1         | 1                 | low      | as set         |
   | normal  | 2         | up to `heavySlots` | normal  | as set         |
   | turbo   | all free  | up to `heavySlots` | normal  | as set         |
   | night   | 2         | up to `heavySlots` | normal  | on until `modes.morning` |

3. "Keep working, I'm gaming" is `light`. "Night" is the `night` profile. "Away until 12" keeps the profile and turns
   away on.
4. Away changes only who answers: questions are saved as proposals (a choice the spec covers takes the recommended
   option and is logged), and it ends at its time, at 24 h at the latest, or on "back".
5. **Merging while away** (owner 09-12): any ready PR, one by one or as a train, when auto-merge is on and every
   merge gate passes. Setting `work.awayMerge`: `any` (default), `train`, `none`.
6. Always the owner's, away or not: lane approvals, switches, round-cap answers, restarting their dashboard.
7. One command: `trickster work [<profile>] [--away <hours|HH:MM|off>]`; alone it prints both. Claude sets it from the
   owner's words and says the result in one line. The check profiles keep their own command (`trickster profile`).
8. Old words keep working: `trickster.mode` light, normal, turbo, away, night read as the matching choices; the
   dashboard shows "normal, away until 12:00".

## Touches

**Files and callers**: `scripts/lib/workflow-mode.js` (22 readers of `currentMode`/`awayHold`), `config.js`
(`modes`, `heavySlots`), `migrations.js`, `scripts/hooks/welcome.js`, `guided-collab.js`,
`skills/orchestrate/modes.md`, `notice.md`, `SKILL.md`, the dashboard band, docs.
**Old tests**: `test/attended-away*.test.js`, `test/one-away-mode.test.js`, `test/phase2-config.test.js`.
**Lanes**: unit, lib, merge, dashboard, docs. **Build items**: 8. **In flight**: #706 changes `heavy` use in
`check.js`; the dashboard PRs change the band.
**Reuse**: the away timer and its end marker, `heavySlots`, `modes.awayPriority`, the check profiles' config shape.

## Alternatives and non-goals

Only renaming the four modes: keeps pace and permissions tied. Putting work knobs into the check profiles: they
answer a different question (what must be green). User-defined profile names: not built.

## Design probe

Uncovered: two sessions of one clone share the choice; a worktree cannot differ.
General form: a profile is data; away is one switch with an end.
Wins: gaming, sleeping and being out stop needing their own mode rules.
Cost: a migration and the readers of the mode.
Changeability: a knob is one config row.

## Rollout

New optional keys with a migration step; the old git config keys are still read. Away's merge hold is a safety gate:
it loosens only through `work.awayMerge`, by the owner's config PR.

## Contract

"back", "stop away" and "normal mode" still end away. Merge gates, ship gates and approvals do not change.

Threat model: a sloppy agent. Classes: an agent turning away off or widening `awayMerge` to get a merge through, away
never ending, a merge while away without a gate.

## Test plan

- Rules: each profile's knobs and a config override; `night` sets away until morning; old `trickster.mode` values read
  right.
- Journey: away on: a ready PR merges with `any`, is held with `none`, a single merge is held with `train`; lane
  approval is held in all three; "back" ends it.
- Skill text: the owner's words map to value 3.

## Status

09-12: specced from the owner's answers. Next: spec review (risky: it touches the away merge hold), then tests first.
