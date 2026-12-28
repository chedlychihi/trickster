<!-- template: spec -->
# Orchestrator guardrails: behaviour and tests per part (story #84)

The detail of `docs/specs/orchestrator-guardrails.md` (that file wins: owner answers, config keys, failure modes,
writer's choices, Touches, build order). Journeys run through the CLI and the hooks in a temp project
`Prøjekt tëst ü`, every child stopped, removal retried; a fake node `codex` and a fake `gh`, never the real ones.
Each part's tests are its PR's first commit (`Tests first: …`), verified failing.

## Spec values

### Part 0, work-router Part 3 (built here)

- Verdict line: `verdict: APPROVED|CHANGES|BLOCKED sha=<full sha> [lens=<name>]` (`fact-lines.js`); the report's
  role is `<agent>` or `<agent>/<lens>`. Rules `lens-windows-process` and `lens-performance` hold the lens
  checklists of `../features/reviews-and-building.md`; the orchestrate skill starts the risky route's two lens briefs. The
  agent-started fact keeps the brief's `Lens: <name>` line; a verdict whose `[lens=]` is not that brief's lens (or
  has a lens its brief lacked) is not valid and falls under fail closed below.
- Reviewer roles, a listed set: `card-reviewer`, `security-reviewer`, `ux-reviewer`, `isolation-reviewer`, and the
  project's own reviewer agents in `review.reviewers` (config). Only these stops give verdict facts or fail-closed
  rounds; any other role's verdict line is a finding.
- Fail closed (decision 17): a reviewer-role stop whose report has no valid verdict fact (missing, malformed, a
  short sha, a sha that is not the branch's full head) writes a `verdict` fact `{ role, verdict: "CHANGES", sha:
  <the full head, or "unknown" when the branch does not resolve>, why: "no valid verdict line" }`. It counts as a
  CHANGES round on that sha and can never approve (`verdictAt` reads only a 40-64 hex sha). The bare "APPROVED"
  first line (`agents-status.js:218`) no longer approves anything.
- `rounds(facts, steps)` in `route.js`: verdict facts grouped by sha in order; a round is CHANGES when any of its
  verdicts is CHANGES, or is BLOCKED with findings (its report names at least one `file:line`); BLOCKED with no
  finding is not counted; else APPROVED. Each `sha: "unknown"` fact is a round of its own (never grouped).
- Resets, fail closed: counting starts after the story's latest `merged` fact written by the hook or the merge
  command (a `via: forced` fact, e.g. `story fact … merged --force`, never resets; forced verdict facts are ignored),
  or after a round-cap question step written by the hook and answered through `story answer` with one of the four
  words plus its `decision` entry `source: owner…`, whichever is later. A hand-added question step, a re-route or a
  card save resets nothing.
- The question: after `review.fixRounds` (default 2) fix rounds, the next CHANGES round makes the agent-stop hook
  add the `question` step of `../features/reviews-and-building.md` Spec values (its text, the 2000-code-point cut, `more: <hand-off>`),
  one per story while open; later findings on its sha join it.
- The answers, by `trickster story answer <id>.<step> "more|accept|split|drop[: <reason>]"` (refused under
  `TRICKSTER_AGENT`; the step stored `by: owner`, a `decision` entry `source: owner`): more = one more fix round;
  accept = each open finding one Inbox idea, `approved` `via: forced`; split = the findings to a new story, then as
  accept; drop = the step resolved, `gh pr close <n> --comment <reason>` (an argument array), the story resolved
  `wont-do` (reason required, at most 200 characters), the branch kept. Each answer resolves the step first.
- No agent answers, fail closed: `story answer` on a round-cap question is refused under `TRICKSTER_AGENT`; the
  fact-guard hook refuses (exit 2) a Bash or PowerShell input that carries an `agent_id` and runs `story answer`;
  the call log's agent check (`call-log.js` `caller()`) covers `story answer` as it covers `story fact|set`.
- Only `story answer` closes it: `step-done`, `tick`, `untick` and `resolve` of a round-cap question are refused:
  `#<id>.<step> is a round-cap question: answer it (trickster story answer <id>.<step> "more|accept|split|drop")`.
- After accept or split: the forced `approved` never starts auto-ship and the merge train skips the story; it merges
  only by the owner's own `trickster merge <pr>`.
- The dashboard's answer button (`scripts/dashboard/actions.js` `answer`): on a story whose open needs-you line is
  a round-cap question, the text must be one of the four answers (else 400 naming them) and goes through the same
  step answer, `source: owner (dashboard <at>)`; it is the ruling, as in chat. Other questions keep today's path.
  The answer route gets the Look OK and Undo bar in `server.js` (same-origin `Origin` and `Sec-Fetch-Site`): 403
  otherwise, the question left open.
- Away: `awayPlan` skips a story with an open round-cap question (stage stays Review) and plans the next one; Away
  never auto-ships such a story.
Test contract (the tests at 6b163c2 hold the build to it; it wins over the lines above where they differ):
- `rounds(facts, steps, log)` in `route.js` (the story's facts, steps and log entries).
- The round-cap question step the hook writes carries `by: "hook"`; any other question step never resets.
- A reset: that step done by the owner with an answer whose first word is more, accept, split or drop, plus a
  `decision` log entry with source owner and `at` equal to the step's `doneAt`; or a `merged` fact not `via:
  forced`. A verdict at exactly `doneAt` counts after the reset.
- A BLOCKED whose report lists `file:line` findings counts as CHANGES; a bare BLOCKED does not count.
- A lens verdict counts only when its `[lens=]` equals the brief's `Lens:` line; a lens on one side only (the
  verdict or the brief) fails closed.
- `story answer` from a subagent (fact-guard on an `agent_id` input, the call log) is refused for every question,
  not only a round-cap one.
- Only the dashboard answer to a round-cap question needs the same-origin bar; other dashboard answers keep
  today's token check.
Tests (`test/journeys/guardrails-rounds.test.js`, `test/work-router.test.js` unit):
- CHANGES rounds on three shas → one question step and a needs-you line; two roles' CHANGES on one sha → one round;
  BLOCKED (no finding), CHANGES, BLOCKED (no finding), CHANGES → no question; one more CHANGES → the question.
- A reviewer report with no verdict line, a short sha, or an old sha → a CHANGES verdict fact on the head, counted;
  a bare "APPROVED" first line → no `approved`.
- `[lens=performance]` → role `card-reviewer/performance`; a bad lens name → a finding, the fail-closed fact.
- `answer more` → the next CHANGES asks again; `accept` → Inbox ideas, `approved via: forced`; `split` → a new
  story; `drop: <reason>` → PR closed (fake `gh`), `wont-do`, branch kept; `drop` with no reason, and any answer
  under `TRICKSTER_AGENT` → refused.
- Dashboard answer `more` on a round-cap question → the step answered, `source: owner (dashboard …)`; `maybe` →
  400 naming the four answers. Away: the story is skipped. Unit: `rounds()` grouping and both resets.
- Threat rows (security pre-check 01-12): fact-guard on an `agent_id` Bash input running `story answer` → exit 2;
  a CLI `story answer` after a logged agent call → refused; tick, untick, step-done and resolve of the question →
  refused; a hand-added answered question and a forced `merged` → no reset; BLOCKED with a `file:line` finding →
  counted, without → not; two `sha=unknown` stops → two rounds; a non-listed role's verdict line → a finding, no
  fact; a `[lens=]` not matching its brief → the fail-closed fact; the dashboard answer with no `Sec-Fetch-Site` →
  403, question open; accept → no auto-ship, the train skips it; Away with an open question → no auto-ship.

### Part 1, the cap in code

- `scripts/hooks/agent-gates.js` (called by `agents-status.js`' start and by a new PreToolUse `SendMessage`
  handler), past the cap with no ruling since: refused (exit 2) a builder, test-writer or Codex start naming the
  story, and a `SendMessage` whose `to` is the `agentId` of an active entry or `built` fact of such a role on it.
  `trickster ship --story <id>` refuses the same. Text: `Blocked: #<id> reached the round cap (<n> fix rounds): the
  owner rules first (trickster story answer <id>.<step> "more|accept|split|drop")`. Reviewer starts go on, and so does
  `trickster codex review` (Part 3): a CLI the main conversation runs, not an agent start, so the gate never sees it.
- `budget.perStoryAgentRuns` (off until set): `agent-started` facts on the story since its latest `merged` fact or
  runs ruling. At 80% one step; at the cap any agent start on the story is refused with a `question` step "Runs
  cap: #<id> started <n> agents" (answers more: one more run each time, or drop), the same needs-you line.
- Fail closed: a gate that cannot read the facts or the store, or whose `rounds()` throws, refuses with the
  failure-modes text; everything else the hook does stays fail open.
Tests (`test/journeys/guardrails-rounds.test.js`): past the cap a builder, test-writer, Codex start and a
`SendMessage` to the builder's id → exit 2; `ship --story` → refused; a card-reviewer start → allowed; after
`more` → one start; `review.fixRounds: 1`; `perStoryAgentRuns: 3` → the 4th start refused with the question,
`more` → one more; past the cap `trickster codex review <story>` runs (fake `codex`), not refused; an unreadable
facts file → refused with the doctor line, while a non-story agent start goes on.

### Part 2, parallel reviewers, no approver

- Required roles: tiny `card-reviewer`; normal `card-reviewer` (+ `ux-reviewer` on a screen change when
  `ui.uxReviewer`); risky `card-reviewer`, `security-reviewer`, `card-reviewer/windows-process`,
  `card-reviewer/performance` (+ `ux-reviewer` on a screen change). Codex is never one. All start at once on the
  same head (after the Codex run when it is on, Part 3).
- `approved` (and auto-ship) once every required role has APPROVED on the same full head sha (#392's `both`
  generalised). A CHANGES round is a fix round (Parts 0, 8). The train and `merge <pr>` read the same list; the
  not-ready line names the missing roles.
Tests (`test/journeys/risky-approval.test.js` extended): risky, three of four APPROVED → no `approved`, the fourth →
once; normal with a screen change waits for the ux-reviewer; the merge gate names the missing roles.

### Part 3, the second opinion (opt-in)

- `review.secondOpinion: "codex"`: right after a risky-route story's build (the builder's DONE), the main
  conversation runs `trickster codex review <story>`, then starts the reviewers. It is never run by a hook
  and is a CLI run, not an agent start: the start gate (which counts `codex` as a build role) never refuses it.
- The command: one read-only Codex run (`--sandbox read-only`) in a clone at the branch's head, given the card, the
  spec and the diff, stopped at `codex.timeoutMinutes` (45). Its findings go to the story log as a `report` (role
  `codex`, no verdict, no verdict fact) and to `<state>/codex/<id>-review.md`; the card-reviewer's brief names that
  file and its verdict judges each finding.
- At the round cap: once the round-cap question is written, the orchestrate skill runs `codex review` on that head
  before asking the owner; its findings join the open question as late findings.
- Off, not installed, `codex.enabled: false`, the usage-limit line in the newest log, or a timeout: one log line
  `second opinion skipped: <reason>`; the reviews go on.
Tests (`test/journeys/second-opinion.test.js`): default off → `codex review` refuses with "off"; on → the fake records
read-only arguments, a `report` with no verdict fact, the findings file; usage-limit log, `enabled: false`, a
timeout → the skip line; past the cap → it still runs (no gate refusal); docs test: notice.md runs it before the
reviewers and the brief names the file.

### Part 4, model and effort per role

- Resolved model: the card's `## Model` (first word haiku|sonnet|opus, an optional second word an effort) for the
  card's builder, else `models.<role>` (a lens role falls back to its agent), else the agent file's `model:`;
  effort the same with `efforts.<role>` and `effort:`.
- The start gate refuses a start whose `model` (with none, the agent file's) or `effort` is not the resolved one:
  `Blocked: #<id> <role> runs on <model> <effort> (<source>): start it with model: <model>, effort: <effort>`.
- BLOCKED escalation: `models.escalate`, each step once per story (a `question` step past the last).
Tests (`test/journeys/role-models.test.js`): no config → the agent file's model goes on; `models.builder: "opus"` and
a sonnet start → refused naming opus and the key; a card `## Model: haiku low` wins over both; escalate used once.

### Part 5, threats before tests (#398)

- A risky card adds `## Threats` (core five: hooks, process starts, allow lists, secrets, paths, plus
  `security.threatClasses`); `card save` refuses a risky card without it, as `## First real run`.
- Every risky card: after the `tests-written` fact, the security-reviewer (brief `Threats pre-check`, role
  `security-reviewer/threats`) reads the spec, the Threats and the failing tests and reports a missing test per
  class; `card brief` for the builder waits for that report (`card-guards.js`).
- After the build it judges only against those classes and the spec's Known limits; a finding the spec's Decision
  routes to Known limits goes there (a spec edit), not into a fix round.
Tests (`test/journeys/work-router.test.js` extended): no `## Threats` → refused, nothing saved; `card brief` before the
pre-check report → refused, after → the brief; docs test: the security-reviewer names the pre-check and the rule.

### Part 6, router tiers

- Tier 1: rules and saved state, no model (status, priorities, where: the CLI's read commands). Tier 2: a haiku
  agent (summaries, notices). Tier 3: a full session, a Codex job, or a skill in the background.
- `orchestrator.tiers.rules` first; no match → the orchestrate skill runs a haiku classifier agent (the request and
  the tier list in, one digit out). `classifier: "off"` → tier 3. No hook starts a process.
- `trickster story tier "<request>"` prints the rule's tier or `classify`, so the skill and the tests share one rule.
Tests (`test/router-tiers.test.js`): a matching rule → its tier; no match → `classify`; `classifier: off` → 3; a bad
regular expression → config refused naming the key; docs test: orchestrate names the classifier, no hook does.

### Part 7, spend and per-job caps (WAITING FOR #26)

`budget.perStoryUsd`, `budget.awayTotalUsd`, `budget.perJob` from #26's run log (Codex runs count): at 80% one step
(or one Away line); at 100% no new agent on the story, Needs you with what it spent and where it stopped; Away
stops with a morning line; a job over a per-job cap stops BLOCKED with a fact. Never a retry. Tests: a fake run
log at 80% and 100%, Away, a Codex run, a per-job cap, all off by default.

### Part 8, fix rounds resume the same builder

- The `built` fact keeps `agentId` and `sessionId` (the stop hook's input `session_id`). A fix round is a
  `SendMessage` to that `agentId` with the findings word for word.
- A fresh builder or Codex start on a story with a CHANGES round since its `built` fact is refused: `Blocked: #<id>
  has review findings: resume its builder (SendMessage to <agentId>), never a fresh one`, unless it cannot be
  resumed (another session, or its hand-off handed off): then it goes on with the log line `fresh builder:
  <agentId> could not be resumed (<reason>)`.
- `skills/orchestrate/notice.md`: completion step 3's "Findings go back to `trickster:builder` with card and
  hand-off" becomes "Findings go to the same builder by `SendMessage` (its agent id is on the `built` fact)"; step
  1's "a fresh `trickster:builder` from the hand-off" stays, for BLOCKED and a builder that cannot be resumed.
Tests (`test/journeys/guardrails-rounds.test.js`): the built fact carries both ids; after CHANGES a fresh start → exit
2 naming the id; `SendMessage` to it → allowed; another session or a handed-off builder → allowed with the line.

### Part 9, the direct path for small code fixes

- At most `review.directMaxLines` (5) changed code lines plus their test, no config, agent, skill or rule file, no
  safety gate key, `runtime.protected`, `LIGHT_EXCLUDED` or risky path: the main conversation commits the failing
  test (`Tests first: …`), then the fix, on a `fix/` branch, runs `check --light`, ships, starts one
  `trickster:card-reviewer` with `model: haiku` and the direct-path brief; then the train. No card, no builder.
- `trickster ship --story <id>` with no saved card and a code change refuses over the limit, on such a file, or
  without a tests-first commit before the fix: `Refused: the direct path takes fixes of at most <n> code lines
  (<reason>): save a card (trickster story card save)`.
- `skills/orchestrate/notice.md`: "Direct path" (today "never code") adds "or a code fix of at most
  `review.directMaxLines` lines: its failing test commit first, then the fix"; the tiny-route bullet sends such
  fixes there, not to a builder.
Tests (`test/journeys/direct-fix.test.js`): a test commit then a 5-line fix → ship goes on; 6 lines, a `.json`, an
`agents/` file, a `scripts/hooks/` path, or the fix first → refused; docs test: notice.md names the path and key.

### Part 10, queue watching on scripts and a small model (28-11)

- On a completion notice the bookkeeping is tier 1: `story log`, `story orchestrate` and the facts, no agent. A
  report or hand-off over 40 lines is summarised by a tier 2 haiku agent before the main conversation reads it;
  spec Q&A, rulings and the reviews' findings stay with the main conversation's model.
- Agents start with their resolved model and effort (Part 4); `modes.md` and `notice.md` say so in one line each.
Tests (`test/router-tiers.test.js` docs part): notice.md names the tier 1 commands and the haiku summary; no skill
text starts an agent without its role's model and effort (`test/agent-effort.test.js` extended).

## Test plan

The "Tests" lines of each part above, one PR per part in the main spec's build order. Lanes: `guardrails-rounds`
and `direct-fix` in `story`, `risky-approval` in `ship`, `second-opinion` in `codex`, `role-models`,
`router-tiers` and `agent-effort` in `unit`, `work-router` in `story`; the config and update tests as the main spec.

## Status

Specced 01-12 with the main spec; nothing built.
