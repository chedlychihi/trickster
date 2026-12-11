<!-- template: spec v3 -->
# Which jobs Codex takes: a work-profile setting (#889)

Owner decisions, Q&A 10-12.

## Problem

Codex takes whatever card is saved `--for codex`. Some jobs fit it badly: screens (it cannot look at a picture),
safety gates and hooks (the risky route), and specs, rules and prompts (judgment, not code). The playbook line of PR 410
(closed) only said so in words; nothing refused it.

## Decision

A job has one **kind**, read from what already exists; the work profile lists the kinds Codex never takes. Codex takes
every other job: logic from failing tests, mechanical changes (renames, moves, file splits, config migrations with
their test), test-only jobs, bug fixes with a red regression test. No new story field: the kind is computed.

Reuse: the card's `## Files` paths (`pathsIn`), the route rule (`routeOf`, `scripts/story/route.js`), `isScreenChange`
and `readTargets` (`scripts/lib/ui-targets.js`), the clone's profile (`profileOf`, `scripts/lib/workflow-mode.js`) and
the one schema of the work profiles (`scripts/lib/config-work.js`).

## Spec values

1. **Kinds**, first match wins, from the saved card (or the card being saved):
   `screen`: a `## Files` path matches `ui.files` (when the project has `ui`), or the card text has a `Targets:` line;
   `prompts`: a Files path is at or below one of `codexPromptPaths`;
   `risky`: the card's route is risky (`routeOf`, with the route the owner picked);
   else `code` (logic, mechanical, test-only, bug fix: all taken). A card with no Files path is `code`.
2. **Settings**, under `work.profiles.<name>` (schema in `config-work.js`, optional, defaults not written into the
   profile table):
   - `codexNever`: array of `screen`, `prompts`, `risky`; default all three. `[]` lets Codex take every kind.
   - `codexPromptPaths`: array of paths; default `["docs/specs", "rules", "agents", "skills"]`.
   Both are read from the clone's current profile (`profileOf`), so light, normal, turbo and night may differ.
   An unknown kind or a non-array is a config error naming the key.
3. **Refusal.** `trickster story card save <id> <card> --for codex` and `trickster codex run <id>` refuse a job whose
   kind is in `codexNever`. The line names the kind, the story, the setting
   `work.profiles.<profile>.codexNever` and how to change it: remove the kind from that list in
   `trickster.config.json`, or save the card `--for builder`. Nothing is saved or started. `--for builder` and
   `--for either` are never refused by this rule; an `either` card is refused only when `codex run` is called on it.
4. **Offer.** `trickster codex kind <id>` prints `#<id> kind: <kind>; Codex: takes|never (work.profiles.<profile>.codexNever)`,
   exit 0 for both. Skill `orchestrate` (section "Codex jobs") tells the planner and the orchestrator to offer Codex
   only when it prints `takes`.
5. Nothing else changes: Codex off stays off; the tiny-route refusal and the tests-first gate keep their order
   (this refusal comes after them).

## Touches

- `scripts/codex/kinds.js` (new): kind of a job, refusal text, the `codex kind` line.
- `scripts/lib/config-work.js`: schema keys `codexNever`, `codexPromptPaths`.
- `scripts/story/cli-cards.js`: `card save --for codex` refusal.
- `scripts/codex/jobs.js`: `codex run` refusal.
- `scripts/codex/cli.js`: `codex kind <story>`.
- `skills/orchestrate/SKILL.md`, `docs/specs/work-profiles.md`: offer rule, one line naming the keys.

## Alternatives and non-goals

Non-goals: a stored story-kind field; a team-floor list in this change; judging a job by its words.

## Design probe
Uncovered: a card with no Files path counts as code; an either card is checked only at codex run; both stated above.
General form: reuses pathsIn, routeOf, isScreenChange and profileOf; the kind function is the one place any later rule reads.
Wins: refusals now stop bad Codex jobs; later the planner reads one `codex kind` line.
Cost: one small module, about 14 fast tests, no extra CI minutes, one owner decision already made.
Changeability: a new kind is one entry in kinds.js and the codexNever enum.

## Rollout

Ships with the next version; the keys are optional, so a config without them gets the defaults. An old pinned copy
rejects the unknown keys until it updates.

## Contract

`trickster codex kind <id>` prints `#<id> kind: <kind>; Codex: takes|never (work.profiles.<profile>.codexNever)`;
the refusals of `card save --for codex` and `codex run` exit non-zero and name the kind and the setting.

## Test plan

`test/codex-job-kinds.test.js` (fake Codex only; temp folders with spaces and non-ASCII; children stopped).
- config: the schema accepts `codexNever` and `codexPromptPaths`, and refuses an unknown kind naming the key.
- `card save --for codex` refuses a screen card (Files in `ui.files`), a prompts card (`skills/`), a risky card
  (`scripts/hooks/`), each naming the setting; nothing is saved.
- `card save --for codex` takes a `scripts/lib` code card; `--for builder` takes a screen card.
- `codexNever: []` takes a prompts card; `codexPromptPaths` is read (a custom path becomes prompts).
- the clone's profile decides: the same card is taken under light (`codexNever: []`) and refused under normal.
- `codex run` refuses an `either` card of a never-kind, starts no job (no job record, the fake Codex not called).
- `codex kind` prints the kind and takes/never for each kind.
- skill `orchestrate` names `trickster codex kind`.

## Status

Specced 10-12. Tests first: see the branch's first commit, "Tests first: Codex job kinds (#889)" (11 failing, 3 guards pass).
