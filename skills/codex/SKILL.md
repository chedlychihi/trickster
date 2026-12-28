---
name: codex
description: Use when a story's job card should run with Codex or a finished job needs collection and review.
user-invocable: false
---
# Codex jobs

Save a complete card for `codex` or `either` after the spec and `trickster:test-writer`'s tests-written fact.
Run `trickster codex run <story>` in the background; the card goes over stdin to a full clone outside the repository.
Codex is optional: auto uses the same PATH detection as setup; off commands say so and do nothing.

First review the Changes view (the job's actual diff, dashboard Codex inbox) and the report against the card with
`trickster:card-reviewer`. Only then `trickster codex collect <story> --yes`: collect runs the job's tests and code on this machine
(no sandbox, with the network and the `env.pass` names), so code you have not read never runs here. Collection
verifies the job's own test files fail before implementation, checks the final tree byte for byte, runs the job tree's approved lanes and commits
in the job clone, then fast-forwards only the story's branch to it (a branch that got other commits meanwhile is taken when
both changed different files; a refusal names the way out). The Codex inbox shows available cards, running, done, red and collected
jobs. A red job, or one whose runner died, is replaced by the next `run` (the old clone and report kept with a suffix).
A job's final report keeps the cap of rule `agent-reports`; details stay in its hand-off.
Address every Open after this job item, then use the normal ship gate.
The sandbox settings and patch contract are in [codex-prompt-rules.md](codex-prompt-rules.md).

## Codex reviews

The main conversation or the owner at a terminal can run `trickster codex review <story>` after collection/build.
It reviews the branch head once per required role: card on normal/tiny routes; card and security on risky.
Use `--role card|security` for one role. Sub-review lenses (windows-process, performance) stay Claude.
No reviewer agent is needed for these verdicts. A subagent cannot run this command or supply an answer to it.

Set `work.profiles.<name>.codexReviews` to the allowed roles, for example `["card", "security"]`.
It defaults to `[]` for every profile; a clone's local config edit works like `codexNever`. The script checks the
effective profile again when recording. With every role on, one model family builds and reviews: the owner accepts
the risk of a shared blind spot. A branch touching reviewer, prompt or gate code cannot review itself.

Each role runs read-only in a fresh full clone at the pinned sha, without project instructions or network access.
The prompt uses the verified pinned reviewer text and the saved story card. Only the script records the answer,
through the same judge as `trickster verdict`, with `by: codex`. Findings, fix rounds, repeat classes and lows use
the normal gates, but a low or risk in the story's own files is recorded, never refused; approval waits for a green check. Merge output names the verdicts from Codex.

The answer must be exactly one JSON object with `verdict` (`APPROVED` or `CHANGES`), `findings` (file:line strings),
`lows` and `risks` (file: text strings; `risks` may be left out), `classes` (short names), and `design-fix` (a file/function string or null).
CHANGES needs findings; APPROVED has none. Empty, malformed, contradictory, failed or timed-out answers record
nothing, as do a moved head or a disabled role. The review clone and answer file are removed after every run.
Retry the command after a failure: roles already recorded at the same sha are kept and skipped.
