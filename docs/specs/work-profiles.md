<!-- template: spec v3 -->
# Feature spec: work profiles, with away as a switch (#813)

> Superseded for the night run by [night-run-stays-normal-not-away.md](night-run-stays-normal-not-away.md) (#934): a night run is
> not Away; it is the `nightRun` switch on the clone's own profile.

Goal: the owner says how to work in one word, without one "mode" meaning both pace and permissions.
Who: the owner, at session start, before gaming, before sleeping.

## Spec values

### Profiles and away

1. Two choices, per clone: the **work profile** (how much runs) and **away** (off, or on until a time). Away works on
   top of any profile.
2. Built-in profiles; each knob editable under `work.profiles.<name>`: `builders` (0 to 8), `heavy` (1 to 8 or
   `"heavySlots"`), `priority` (`low` or `normal`), `stories` (1 to 20: the most stories in flight). `work.default` is
   `normal`; it replaces `modes.default` (migrated) and may not be `night`.

   | Profile | builders | heavy        | priority | stories | builderCheck |
   |---------|----------|--------------|----------|---------|--------------|
   | light   | 0        | 1            | low      | 2       | new          |
   | normal  | 2        | `heavySlots` | normal   | 6       | new          |
   | turbo   | 3        | `heavySlots` | normal   | 8       | new          |
   | night   | 2        | `heavySlots` | normal   | 8       | related      |

   `builderCheck` (#863, #973 A, `docs/specs/builder-check-profile.md`; `new` | `none` | `related` | `touched` | `all`) is the builder's own check before DONE. `new` runs branch-added or changed tests; `none` needs only the head commit. Both act as `touched` unless the base's `prGate.ci` is `github`.
   `builderCheckOn` (#956) chooses its place: `pc` by default, or `github` when the base uses `prGate.ci: "github"`.
   `trickster work --checks github|pc|default` overrides it for this clone and prints its source; affected tests run on the PC first.
   `specReady` (#857, `docs/specs/spec-ready.md`; `block` | `warn`; light `warn`, the others `block`) decides whether a spec without a critic's round and the owner's yes stops a job card or an agent start, and `refinement` (`always` | `ask` | `never`; `ask`, night `never`) whether the second readers of a spec are offered (the builder's read holds a big or risky start; `never` warns, #1189).
   `staleSpecs` (#894, `docs/specs/stale-specs.md`; `block` | `warn`; every profile `block`, light too since #1189) holds a story whose agreed spec fell behind main in its area until it is compared.
   `uxFindings` (#892, #1181, `docs/specs/design-polish.md`) is `{ proposals, rounds }`: `proposals` 1 to 10 is the most better forms one screen is offered, `rounds` 0 to 3 the rounds after the build (3 and 1 in all four profiles; `rounds` 0 turns off the round, the reviewers' hold and the merge gate). A key left out takes its default. Format 21 rewrites the old `{ big, small }`.
   `codexNever` and `codexPromptPaths` (#889, `docs/specs/codex-job-kinds.md`) are optional per profile: the job kinds Codex never takes and the prompt paths.
   `lessonMin` (#891, `docs/specs/gate-lessons.md`) is optional per profile: 0 (off) or 2 to 20 (default 2), the repeats `story lessons` shows.
   `handoffDir` (#873) is an optional repository-relative folder per profile, default `.trickster/handoffs`.
   Agent job cards and the Board's Status reports use it. Existing ancestors resolve by real path; a path leading
   outside the repository is a config error naming `work.profiles.<name>.handoffDir`. Changing it moves no files.

   `light` starts no builder agent: the main conversation builds, one Codex job beside it (#1101). `low` lowers agents' own work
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

13. **Story cap** (owner 09-12: "the story cap should be a setting in the profile"). The start check's overall limit of
    stories in flight is the active profile's `stories`. The values follow `builders` (3 stories per builder: 6, 9
    capped at 8 as the repo's own value; light has one builder and low priority, so 2). Precedence, first that applies:
    (a) `work.profiles.<active>.stories` set in the config; (b) for `normal` only, an explicit `stories.caps.inFlight`,
    read as `normal`'s value; (c) the built-in value. This is a read fallback, not a migration, the smaller of the two:
    no file is rewritten, an older pinned copy and a downgrade still read the key, and a migration would have to choose
    between the key and an edited profile knob and could lose one. `stories.caps.inFlight` never reaches another
    profile. `stories.caps.inFlightPerMain` stays a config key, read under every profile. `trickster work <profile>`
    changes the cap for the next start at once (the profile is read at every start, nothing is cached). The refusal
    names both: `held by inFlight (n/m in flight ...; profile <name>: work.profiles.<name>.stories)`; when the legacy
    key decided, it names `stories.caps.inFlight`. Stories already in flight are never stopped by a lower cap.

14. `modes.awayPriority` has no use any more: the migration removes it (the profile's `priority` replaces it).

## Touches

**Files and callers**: `scripts/story/mains.js` (`capOf`, `heldBy`: the profile's cap), `scripts/hooks/agents-status.js`
and `scripts/story/store.js` (the refusal text), `scripts/lib/workflow-mode.js` (and every reader of `currentMode`/`awayHold`), `away-back.js`,
`machine.js`, `heavy-slot.js`, `config.js`, `migrations.js`, `scripts/ship/merge.js`, `train.js`, `train-github.js`,
`scripts/hooks/fact-guard.js`, `welcome.js`, `guided-collab.js`, `scripts/codex/jobs.js`, setup's permission rules,
`skills/orchestrate/{SKILL,modes,notice,batch}.md`, `skills/where/SKILL.md`, `docs/specs/one-away-mode.md`, docs.
**Built files** (every file the branch changes): `bin/trickster.js`, `docs/changes/813-work-profiles.md`, `docs/specs/work-profiles.md`,
`scripts/codex/jobs.js`, `scripts/hooks/agents-status.js`, `scripts/hooks/fact-guard.js`, `scripts/install/plugin-settings.js`,
`scripts/lanes/runner.js`, `scripts/lib/config-work.js`, `scripts/lib/config.js`, `scripts/lib/migrations.js`,
`scripts/lib/priority.js`, `scripts/lib/workflow-mode.js`, `scripts/ship/away-merge.js`, `scripts/ship/merge.js`,
`scripts/ship/train-github.js`, `scripts/ship/train.js`, `scripts/story/mains.js`, `scripts/story/store.js`,
`scripts/work/cli.js`, `skills/orchestrate/modes.md`, `skills/where/SKILL.md`, `trickster.config.json`.
**Shared test file**: `test/setup-install-deny.test.js` (also declared by #846; the edits are in different tests).
**Old tests**: `test/attended-away*.test.js`, `test/one-away-mode.test.js`, `test/phase2-config.test.js`,
`test/github-merge-train-frame*.test.js`.
**Lanes**: unit, lib, merge, docs. **Build items**: 11. **In flight**: #706 uses heavy slots in `check.js`.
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
- Story cap (`test/unit/work-profiles-cap.test.js`): each profile's `stories` default and range; the cap read from the
  active profile; a profile switch changes the next start decision; an explicit `stories.caps.inFlight` is `normal`'s
  value and no other profile's, an explicit profile `stories` beats it; the refusal names the profile and
  `work.profiles.<name>.stories`; `inFlightPerMain` still holds under every profile.
- Guard: a subagent's `trickster work <change>` and key writes are refused.
- Skill text: the owner's words map to value 4.

## Status

09-12: specced; spec and security passes: 10 findings folded in. Tests first: the commit "Tests first: work profiles
(failing)" on this branch. Owner 09-12: the story cap is a profile knob (value 13; tests commit "Tests first: #813 story cap as a profile
knob (failing)"). Built: config keys and format 14, `trickster work`, away merge, the story cap and the profile's priority knob. The `heavy` knob
is read by the heavy-slot ceiling (`machine.js`); not yet read: `builders` (notice.md slots), `welcome.js` and `guided-collab.js` text.
