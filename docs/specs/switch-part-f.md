<!-- template: spec -->
# Feature spec: switch must part F, agents (story #380)

The agent rows of the owner's switch triage (30-11, `docs/parity.md` "Switch triage"). Owner picks 30-11, taken as
decisions (cloud session, Away style; open questions are listed in the Status).

## Reuse

- `agents/security-reviewer.md` (#310, #381): the two-pass shape (spec pass, then build pass), the verdict line
  `verdict: APPROVED|CHANGES|BLOCKED sha=<sha>`, the read-only tools of the card-reviewer. The isolation-reviewer copies it.
- `agents/ux-reviewer.md`, rules `ux-references`, `screens`, skill `references` (the owner picks, the CLI writes picks).
- `agents/builder.md` ("Never run `trickster check` or `npm test`") and `agents/pr-shipper.md` (step 2 runs tests).
- `skills/orchestrate/notice.md` "Agent rules" (chain, risky route, screen change); `trickster shot` (screens-checker).
- Tests that read these files: `test/phase4b-docs.test.js` (AGENTS and SKILLS lists, 40 lines per agent, 90 per skill
  file, every named command, rule and skill exists), `test/docs-neutral.test.js` (neutral words, security-reviewer
  shape, notice routes), `test/agent-effort.test.js` (model and effort named; only security-reviewer is high).
- Comparable: a CI summary that shows only the failed steps (GitHub Actions); a design review that screenshots before and
  after (Chromatic, Percy).

## Spec values

1. isolation-reviewer (`agents/isolation-reviewer.md`, read-only like the card-reviewer, `model: sonnet`, `effort:
   medium`). Sits next to the security-reviewer on the risky route and reviews twice: a spec pass (writes an isolation
   list of shared state the job touches to `<handoff-dir>/<id>-isolation-list.md`; it goes into the spec's Test plan
   before the test-writer) and a build pass (the diff against that list). Checks, each as file:line, problem and fix:
   worktrees, temp folders, ports, global git config, the user's home, other clones. Question: does the change reach
   outside its checkout, or leak between parallel agents? A finding that reaches outside the checkout is must-fix. Report
   shape as the security-reviewer's (8 lines, "Processes left: none", last line `verdict: … sha=<sha>`).
2. qa-runner (`agents/qa-runner.md`, `model: haiku`, `effort: low`). Runs the long checks it is briefed with (test
   files, `npm test`, `trickster check`) in the named worktree, writes the full output to `<handoff-dir>/<job>-qa.log`
   and reports the failing lines only (30 at most, each `file:line` or test name plus its message), with counts
   (`pass/fail/skipped`) and "Processes left: none". It changes no file and never approves a lane. The main
   conversation starts it: `trickster:builder` runs no long check itself but names it in its hand-off; the qa-runner
   runs after the builder's report and the builder does not wait (a red result goes back as a fix round).
   `trickster:pr-shipper` asks for none: its ship check (step 3) is the only full suite run and covers the conflicted
   files' tests.
3. module-reviewer (`agents/module-reviewer.md`, `model: sonnet`, `effort: medium`) with skill `module-review` (three
   steps: map, prove, rank). Map: the module's files, entry points, who calls it, who it calls. Prove: for each claim of
   trouble a command run or a line quoted (no claim without proof). Rank: findings by cost to fix and risk, the top 5
   as story ideas (`story idea`), never steps. The orchestrator suggests it in conversation when a module looks worth
   it (large, churned, many fixes); the owner decides. There is no schedule, no automatic start.
4. screens-checker (`agents/screens-checker.md`, `model: sonnet`, `effort: medium`). Before pictures at spec time: for each
   state and width on the spec's picture list, `trickster shot` of the current screen to `<scratchpad>/pictures/<id>/before-<screen>-<width>.png`.
   After pictures at the end of the build, the same list to `after-…`. It lists both sets in its hand-off, pairs them,
   and never judges (the ux-reviewer does). It starts no server of its own: the URL comes from the brief.
5. ux-reviewer names the screen kind of each changed screen and looks it up in rule `ux-references`. It has no web
   tools and no question tool, so a kind with no section stops it: `BLOCKED: kind <x> has no ux-references section`.
   The main conversation then runs skill `ux-research` (new): 2-3 comparable products found, the owner picks (one
   question-tool round), one `trickster:researcher` per pick (as skill `references`), and the patterns written from
   each pick's `docs/references/<name>.md`, never from memory, a section line each
   (`- pattern · tool · link · YYYY-MM-DD · where it is used`) in the project's override of `ux-references`; then the
   ux-reviewer is started again. The skill never invents a product or link and
   never edits the pinned copy.
6. `skills/orchestrate/notice.md` routes: the risky route names `trickster:isolation-reviewer` beside the security-reviewer
   (both passes); a screen change starts `trickster:screens-checker` at spec time (before) and before the ux-reviewer's
   picture check (after); a builder's long check goes to `trickster:qa-runner` started by the main conversation (the builder does not wait),
   the full suite runs only in the pr-shipper's ship check; the
   module-reviewer is suggested in conversation, never scheduled.

## Who can do what

Agents read and write only their hand-off, log and picture files in the scratchpad. The owner decides every module
review and every research pick. Only the main conversation starts a qa-runner.

## Created / changed

Agents `isolation-reviewer`, `qa-runner`, `module-reviewer`, `screens-checker`; skills `module-review`, `ux-research`;
changed `agents/ux-reviewer.md`, `agents/builder.md`, `agents/pr-shipper.md`, `skills/orchestrate/notice.md`, README,
this spec's Status, `docs/parity.md`.

## Ends / cleanup

Scratchpad files only (logs, pictures, hand-offs); each agent states "Processes left: none".

## Settings

None. Models and efforts are fixed in the agent files.

## Not included

A schedule for module reviews; a config key for the agents; a change to the card-reviewer.

## Test plan

- Agents: each new file exists with name, a "Use when" description, tools, model, effort (below high), 40 lines at most,
  neutral words, only commands, rules and skills that exist; the AGENTS and SKILLS lists in `phase4b-docs` carry them.
- isolation-reviewer: read-only tools as the card-reviewer; names the six shared-state groups; two passes with the
  isolation list; must-fix for reaching outside the checkout; report shape; named in the risky route beside the
  security-reviewer.
- qa-runner: haiku, failing lines only, 30 lines, the log file, counts, no file change, no approval; the builder
  names it and does not wait; the pr-shipper names no qa-runner, its ship check is the only full suite run.
- module-reviewer and skill module-review: map, prove, rank in order; suggested in conversation, owner decides, no
  schedule; top findings go to `story idea`.
- screens-checker: before at spec time, after at the end, `trickster shot`, file names, no judging; named in the screen
  change route.
- ux-reviewer and skill ux-research: names the screen kind, checks `ux-references`, a missing kind is reported
  BLOCKED to the main conversation, which runs `ux-research`; 2-3 products, the owner picks, one researcher per pick,
  patterns never from memory, no invention.
- Efforts: the existing "only security-reviewer is high" test stays true.

## Test files

`test/switch-part-f.test.js` (new, in the `docs` lane's command and files in `trickster.config.json`, trap `new test file`).

## Status

Spec written 30-11 (story #380), cloud session. Tests first: `test/switch-part-f.test.js` (9 tests; 9 failing at the
commit) and the AGENTS and SKILLS lists of `phase4b-docs`. Built: Spec values 1-6 (one commit each). Efforts are
sonnet medium and haiku low, so the "only security-reviewer is high" test stays true. Not run here: the Windows checks,
the independent review, the real run of each agent through Claude Code. Fix round 1 (card review): H1 the
ux-reviewer hands a missing kind back as BLOCKED; M1 one researcher per pick; M2 the ship check is the only suite run,
the builder does not wait for the qa-runner; M3 the parity rows; tests first in `test/switch-part-f.test.js` (11 tests).
