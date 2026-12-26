<!-- template: spec v4 -->
# Light: one builder, plus one Codex job (#1078)

Feature: Light hands the build to one builder agent, with one Codex job beside it when Codex is on
Goal: in Light the main conversation stays free to talk, and two builds still run side by side.
Concepts: problem hard-coded special case; code configuration default, single source of truth
What it is: Light now works like Normal with fewer places, so you keep your chat while the work runs.
Why: in Light the main conversation builds itself, so it is busy and little happens side by side.
How it works for you: you choose Light as before; one builder builds, and Codex takes a second job when it is on.
What changes: the chat stays free in Light, a stopped ship or a red pull request goes to its agent, and nothing new is set.
Who: every user of trickster who chooses the Light work profile.
Flow:
  1. The user sets Light in the chat (`trickster work light`) → the next ready story goes to one `trickster:builder`.
  2. The conversation offers a second ready story to Codex → `trickster codex run` starts it, when Codex takes its kind.
  3. A second builder is asked for → refused with `1 builder runs: <job> (<n> min). Start it when one is done.`
Who can do what: the conversation starts the agents; only the user changes `builders` (as today).
Created / changed: one shipped default and texts; no new file in a project, no new state.
Ends / cleanup: nothing new is created. Another profile ends it.
Settings: none new. `work.profiles.light.builders` ships as 1 (was 0).
Notifications: none new.
Reuse: extends `scripts/lib/config-work.js:DEFAULTS` (the value), `scripts/hooks/agent-slots.js:rulesOf` (the number holds), `scripts/codex/settings.js:settings` (Codex on), `scripts/codex/jobs.js` (one job at a time), `scripts/ship/auto-ship.js:decide` (already keyed on `builders`)
Not included: Normal, Turbo, Night; Light's `heavy`, `priority`, `stories`, check and review knobs; a Codex setting.
Open questions: see "Questions for the owner" under Status.

## Use cases
- A user on a busy computer wants the work to go on while they chat → Spec value 1
- A user with Codex wants a second build beside the builder → Spec value 2
- A user without Codex, or with it off, wants Light to work the same → Spec value 3
- A clone that saved its own number wants it kept → Spec value 4
- A user needs a small text fix or an urgent hotfix in Light → Spec value 6

## User journeys
First and daily:
- 1. The user sets Light 2. one builder starts on a ready story 3. a Codex job starts on a second one 4. the builder's head is shipped by trickster itself. → test: light-one-builder
Failure and recovery:
- 1. The ship stops or the pull request turns red 2. the call names `trickster:pr-shipper` or `trickster:ci-fixer`, not the conversation. → test: light-one-builder
Another person or machine:
- 1. A clone with `builders` saved as 0 updates 2. its conversation still builds, as before. → test: light-own-number
Leaving and off:
none: another profile ends it, nothing is stored

## Spec values
1. Owner's words, 26-12: "light mode : one builder . no main conversation build , + codex when codex is enabled in profile". For every user; it replaces the older wish (the conversation builds, plus one Codex job).
2. Light = 1 builder (a fix round counts) + 1 Codex job when Codex is on and `trickster codex kind <story>` says takes.
3. Codex on is the existing answer of `codex.enabled` (`true`, or `auto` with `codex` found on PATH), as setup saved it. No new setting, no Light switch. Off: one builder only.
4. A saved `work.profiles.light.builders` (clone, or the team's config) keeps winning; 0 stays a valid number and means the conversation builds. No migration, no repair.
5. What today hangs on the profile's name although it means "no builder agent" hangs on `builders: 0` instead.
6. The conversation still does what it does in every profile: the direct path (docs, rules and skill text only, `notice.md`), its own steps, and a small follow-up of no code. Hotfix: see Status, question 1.

## Per place
The number lives once, in `DEFAULTS`. The one sentence on Light lives in `skills/orchestrate/modes.md`; every other text drops its Light exception and repeats nothing.

| Place | Today | Becomes |
|---|---|---|
| `scripts/lib/config-work.js:32` | light `builders: 0` | 1 |
| `skills/orchestrate/modes.md`, Light bullet | no builder agent, you build, one Codex job | 1 builder, one Codex job beside it when Codex is on (value 3); you do not build; "Codex jobs at low priority" (question 2); no longer than today |
| `skills/orchestrate/SKILL.md:8` | "Light mode and the direct path: it does" | the direct path only |
| `skills/orchestrate/notice.md:5` | usage limits also before an item "you start yourself in Light" | "where `builders` is 0" |
| `notice.md:12` | "yourself in Light mode" | "where `builders` is 0: yourself" |
| `notice.md:45` | stopped ship to `pr-shipper` "outside Light" | no exception |
| `skills/orchestrate/plan.md:43` | "Normal's 2 slots, Turbo 3, Light 0" | "the profile's `builders`" |
| `skills/where/SKILL.md:22` | Light: built by the main conversation | Light: 1 builder, plus Codex when on |
| `skills/feature-build/SKILL.md:52` | "or the main conversation itself in Light mode" | that clause goes |
| `skills/ship-a-branch/SKILL.md:9`, `skills/ci-failure/SKILL.md:45` | "Outside Light ..." | no exception |
| `docs/rules/team-playbook.md:54` | "Outside Light, ... pr-shipper ... ci-fixer" | no exception |
| `rules/feature-spec.md:47` | "In Light mode the main conversation builds" | "Where `builders` is 0 ..."; no net growth |
| `scripts/story/workflow-map-kinds.js:4,10` | "built by the main conversation", "no builder agent" | "One topic, one builder agent.", "1 builder, 2 stories in flight; ..." |
| `scripts/checks/tool-facts.js:light` | the check records `tests-written` and `built` when the mode is Light | when `builders` is 0; lines say `no builder agent: recorded ...` |
| Comments: `tool-facts.js:1`, `ship/auto-ship.js:3,61`, `story/watch-results.js:133`, `story/workflow-map-events.js:45` | "Light" | "no builder agent" (code already reads `builders`) |
| `docs/specs/work-profiles.md:22,39` | 0; conversation builds | 1; the builder builds |
| `docs/specs/agents-per-profile.md` value 5 and its contents | Light's `builders` is 0 | one line: replaced by this spec |
| `docs/specs/spec-ready.md:84` | "In Light mode, where no agent starts" | "Where `builders` is 0" |
| `docs/changes/1078-light-one-builder.md` | none | new change note |

Unchanged, checked:
- `auto-ship.js`, `watch-results.js`, `workflow-map-events.js`, `steps-plan.js`, `agent-slots.js`, `planner.js` (idle-slot line): they read `builders`, so Light now ships and names agents by itself.
- `codex/jobs.js`, `codex/kinds.js`: one job at a time; screens, prompts and risky jobs stay with the builder unless `codexNever` says else.
- `lib/heavy-slot.js`: a Light session still runs one heavy job of its own; the builder's check and a ship take turns.
- `hooks/built-gate.js:46`: Light still asks no After picture at the builder's stop; ship asks.
- `settings/ready.js`: Light has its own number, as before; its texts speak of the project's and Turbo's numbers.
- `README.md`, `docs/onboarding.md`, `trickster.config.json`: nothing on who builds in Light.
- Session start texts: no Light wording found in `scripts/hooks`.

Stories in flight stay 2: one with the builder, one with Codex. A story the conversation is building when the update lands is finished by it; nothing stops it.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The number and the records that follow it | 1, 2 |
| B | The texts | 3 |

**Build items:** 1 the default · 2 `tool-facts` reads `builders` · 3 the texts and notes

## Touches
**Files and callers**:
- `config-work.js:DEFAULTS` → `withDefaults`, read by `workflow-mode.js:profileOf`.
- `tool-facts.js:recordTestsWritten` ← `checks/cheap-gates.js:32`; `recordBuilt` ← `lanes/check.js:191`.
- Texts: the table above.

**Gone or changed**: changed `light builders 0` (A); changed `Light mode: recorded ...` lines (A).

**Old tests** (read by search, none run: not tried):

| Test file | Do | What | Part |
|---|---|---|---|
| `test/unit/work-profiles.test.js` | update | light's default 1; a set 0 is still kept | A |
| `test/unit/agents-per-profile.test.js` | update | default 1; the map's line | A |
| `test/story/agents-per-profile.test.js` | update | in Light the second builder is refused, not the first | A |
| `test/story/story-facts-by-check.test.js` | update | its project sets `builders: 0` | A |
| `test/unit/work-profiles-cap.test.js` | update | the comment on Light's builder | A |
| `test/ship/next-step-local.test.js` | keep | sets 0 itself; name no longer says Light | A |
| `test/ship/ship-gates.test.js`, `test/story/review-release.test.js`, `test/story/spec-ready-light.test.js` | keep | run them: a Light project may now auto-ship or record less | A |
| `test/story/workflow-map.test.js`, `test/unit/workflow-map-events.test.js` | keep | set their own numbers | A |

**Lanes**: those the files select (not tried). **Build items**: 3.
**In flight**:
- #1406 (`feature/a-1406-first-round`, spec only so far) names `modes.md` "Prep", `preparation.md`, `list.md`, `feature-build` step 1 and `rules/feature-spec.md`. Shared files: `modes.md`, `feature-build`, `feature-spec.md`; other lines.
- #1415 (`feature/a-1415-night-by-the-hour`, no commit yet) is to change `modes.md` and `preparation.md`; `modes.md` shared, "Night run" bullet against "Light" bullet.
- Whichever merges first, the other takes main in; `modes.md` is over its size limit, so none may add length.

## Alternatives and non-goals
| Option | Verdict |
|---|---|
| Change the default, key leftovers on `builders` | taken: smallest, one source |
| A `codexSlot` knob (the older wish) | rejected: `codex.enabled` already says it, and one job at a time already holds |
| Refuse `builders: 0` in Light | rejected: drops a choice a user saved; 0 is valid in every profile |

## Design probe
Uncovered: a builder's own test runs on a busy computer are not lowered in priority: follow-up, question 2.
General form: the profile's `builders` says who builds; no code asks for the profile's name to learn it.
Wins: Light ships and fixes by the same path as Normal.
Cost: a builder start in Light costs more usage than building in the chat; one builder at a time keeps it bounded.
Changeability: the number in `DEFAULTS`; the sentence in `modes.md`.
Loop: none: no new thing is opened.

## Rollout
- No new key and no format change: an older pinned copy reads the config as before.
- A clone without its own value gets 1 at its next update. Undo: `trickster set work.profiles.light.builders 0`.

## Contract
| What | Change |
|---|---|
| `work.profiles.light.builders` | default 0 → 1 |
| `Light mode: recorded tests-written for #<id>`, `... built ...` | `no builder agent: recorded ...`; only where `builders` is 0 |
| Refusal of a builder start in Light | today `starts no builder agent`; now `1 builder runs: ...` |

## Test plan
Journey light-one-builder (`test/story/agents-per-profile.test.js`):
1. A user in Light starts a builder → it passes; a second one → refused and names the first; nothing added.
2. A green check in Light on committed code records no `built` fact of its own.
3. A stopped ship in Light → the call names `trickster:pr-shipper`.
Journey light-own-number (`test/story/story-facts-by-check.test.js`):
1. A clone with `builders: 0` in Light → the builder start is refused; the green check records `tests-written` and `built`.
Rules (unit tests): `withDefaults` gives light 1; a saved 0 stays 0; the map's Light line.
Test files: `test/story/agents-per-profile.test.js`, `test/story/story-facts-by-check.test.js`, `test/unit/agents-per-profile.test.js`, `test/unit/work-profiles.test.js`

## Status
- 26-12: drafted from the owner's answer. Next: critic, then the Q&A. Nothing run: not tried.

Questions for the owner:

| # | Question | Recommended |
|---|---|---|
| 1 | An urgent hotfix comes while Light's one builder is busy: may the conversation build it? | Yes, this is the one case it writes code; a broken live system does not wait. Otherwise the builder builds hotfixes too. |
| 2 | Light's text promises low priority for agents' work, but the code lowers only Codex jobs (`codex/jobs.js:112`), and now a builder runs in Light. | Say what is true here; lowering a builder's own runs is a follow-up story. |
