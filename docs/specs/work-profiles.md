<!-- template: spec v3 -->
# Feature spec: work profiles, with away as a switch (#813)

Goal: the owner says how to work in one word, without one "mode" meaning both pace and permissions.
Who: the owner, at session start, before gaming, before sleeping.

## Spec values

### Profiles and away

1. Two choices, per clone: the **work profile** (how much runs) and **away** (off, or on until a time). Away works on
   top of any profile.
2. Built-in profiles; each knob editable under `work.profiles.<name>`: `builders` (0 to 8), `heavy` (1 to 8 or
   `"heavySlots"`), `priority` (`low` or `normal`). `work.default` is `normal`; it replaces `modes.default` (migrated)
   and may not be `night`.

   | Profile | builders | heavy        | priority |
   |---------|----------|--------------|----------|
   | light   | 1        | 1            | low      |
   | normal  | 2        | `heavySlots` | normal   |
   | turbo   | 3        | `heavySlots` | normal   |
   | night   | 2        | `heavySlots` | normal   |

   `light` here builds with one builder (today's Light builds in the main conversation). `low` lowers agents' own work
   only, never a check, ship or merge lane.
3. Choosing `night` turns away on until `modes.morning`. Another profile never ends away; "back" ends away and, from
   `night`, returns to `work.default`.
4. "Keep working, I'm gaming" is `light`. "Away until 12" keeps the profile and turns away on. "Away" or "brb" with no
   time is open-ended (24 h at the latest). More than 24 h is refused.
5. Away changes only who answers: questions are saved as proposals; a choice the spec covers takes the recommended
   option and is logged. It adds no pace limit of its own (the profile decides).
6. One command: `trickster work [<profile>] [--away <hours|HH:MM|open|off>]`; alone it prints both. The check profiles
   keep `trickster profile`.
7. Storage: the profile in a new git config key `trickster.work`; away stays in today's keys
   (`trickster.mode=away`, `awayStarted`, `awayUntil`), so an older pinned copy still holds merges. A profile change
   never touches away or the "time is up" marker. Old `trickster.mode` light, normal, turbo or night are read when
   `trickster.work` is unset.

### Merging while away

8. Setting `work.awayMerge`: `any` (default, owner 09-12), `train`, `none`. Read only from the base branch's config;
   an unknown value counts as `none`. It applies to `merge <pr>` and both trains.
9. While away a merge also needs: an approved fact at the PR head (as the train needs), `trickster.autoMerge` true
   (read in code), a PR that changes neither `trickster.config.json` nor `.github/**`, and the main conversation (a
   subagent's merge is refused).
10. After away's time ran out, merges wait for the owner's next message, whatever `awayMerge` says.

### Who may change it

11. `trickster work` with a change asks through Claude Code's Allow prompt, as `profile` and `switch` do; a subagent may
    only print. Subagents may not write `trickster.work` or `trickster.autoMerge`.
12. Always the owner's, away or not: lane approvals, switches, round-cap answers, restarting their dashboard.

13. `modes.awayPriority` has no use any more: the migration removes it (the profile's `priority` replaces it).

## Touches

**Files and callers**: `scripts/lib/workflow-mode.js` (and every reader of `currentMode`/`awayHold`), `away-back.js`,
`machine.js`, `heavy-slot.js`, `config.js`, `migrations.js`, `scripts/ship/merge.js`, `train.js`, `train-github.js`,
`scripts/hooks/fact-guard.js`, `welcome.js`, `guided-collab.js`, `scripts/codex/jobs.js`, setup's permission rules,
`skills/orchestrate/{SKILL,modes,notice,batch}.md`, `skills/where/SKILL.md`, `docs/specs/one-away-mode.md`, docs.
**Old tests**: `test/attended-away*.test.js`, `test/one-away-mode.test.js`, `test/phase2-config.test.js`,
`test/github-merge-train-frame*.test.js`.
**Lanes**: unit, lib, merge, docs. **Build items**: 10. **In flight**: #706 uses heavy slots in `check.js`.
**Reuse**: the away timer and end marker, the train's ready rule, `baseGate`, the config-touching check of the GitHub
train, the Allow rules of `profile` and `switch`.

## Alternatives and non-goals

Only renaming the four modes: keeps pace and permissions tied. Work knobs inside the check profiles: a different
question. User-defined profile names: not built. Showing profile and away on the dashboard, or switching there: a
follow-up with its own drawing.

## Design probe

Uncovered: two sessions of one clone share the choice; the dashboard (follow-up); a second clone chooses its own.
General form: a profile is data; away is one switch with an end.
Wins: gaming, sleeping and being out stop needing their own mode rules.
Cost: a migration, and one Allow tap per change.
Changeability: a knob is one config row.

## Rollout

New optional keys with a migration step. **The update itself loosens today's hold**: with the default `any`, a ready,
approved PR may merge while away. `work.awayMerge: "train"` restores today's behaviour.

## Contract

"back", "stop away" and "normal mode" still end away. Lane approvals and ship gates do not change. The away merge hold
changes as values 8 to 10 say.

Threat model: a sloppy agent. Classes: an agent ending or starting away, widening `awayMerge` from its branch or an
uncommitted edit, an older copy not seeing away, away never ending, a merge while away without a review.

## Test plan

- Rules: each profile's knobs and an override; `night` sets away until morning; old values read right; a profile change
  keeps away and the marker.
- Journey, away: `any` merges an approved PR; refused without approval, without `autoMerge`, for a config or workflow
  PR, for a subagent; `train` holds a single merge; `none` holds both trains; a branch or uncommitted config saying
  `any` over a base `none` is held; the expired marker holds all.
- Guard: a subagent's `trickster work <change>` and key writes are refused.
- Skill text: the owner's words map to value 4.

## Status

09-12: specced; spec and security passes: 10 findings folded in. Tests first: the commit "Tests first: work profiles
(failing)" on this branch. Next: the build.
