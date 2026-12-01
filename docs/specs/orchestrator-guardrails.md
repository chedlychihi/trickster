<!-- template: spec -->
# Feature spec: orchestrator guardrails (story #84, with #398 folded in; #333 a duplicate)

Feature: the orchestrator's limits move from prose into code. A fix loop stops at a hard round cap that holds for
  hand-sent rounds too; all reviewers of a route run in parallel and the story ships only when all approve; a
  second opinion from another model family reviews risky and capped work; each role runs on a resolved model that
  a card can override; a risky card names its threat classes before its tests; a small classifier sends each
  orchestrator request to the cheapest tier that can answer it; spend caps (after #26) stop a story or an Away run.
Goal: no story runs five fix rounds because the main conversation drove them by hand (#391, 01-12), and no work
  runs on a larger model or a longer loop than its risk needs.
Who: the main conversation (starts agents, answers notices), the owner (rulings at the cap, route and model
  picks), the agent-start and agent-stop hooks, the reviewers, Codex (read-only second opinion).
Source: the 26-11 Q&A (story details), the owner's re-spec of 01-12 and the 'Spec questions 01-12' answers (story
  log, `decision`). Later answers win. The draft steps 5, 7, 8 and 10 of the story are replaced by this spec.

## Owner answers

26-11 (kept where 01-12 does not replace them): BLOCKED goes to a stronger model in a named order, each step once;
  over a cap the job stops BLOCKED with a needs-you line, never a retry; usage is recorded on the story.
01-12 re-spec: (1) round cap hard in code, the builder hook refuses a third fix brief without an owner ruling,
  hand-sent and automatic rounds alike; (2) spend caps wait for #26 (USD per story, per Away run); (3) reviewers in
  parallel on the same head, all APPROVED = ship, any CHANGES = a fix round, no approver step; (4) router tiers, a
  small classifier picks tier 1/2/3, config can override; (5) model per role in config with a card Model line
  override; (6) Codex read-only second opinion on every risky-route story and any story at the round cap, config
  `review.secondOpinion: codex|off`; (7) #398 threats-before-tests folds in.
01-12 'all now': (a) a fix round resumes the builder that built the story, with its context, never a fresh one;
  (b) a direct path for small code fixes in the main conversation; never a safety gate, `runtime.protected` or
  risky path; it replaces the tiny route's builder for those.
Owner answers 01-12 (the spec questions):
1. One round per head sha: a round is the verdicts on one head; CHANGES from any of them makes it a CHANGES round.
2. The ruling is the answered round-cap question (`story answer`), logged with source owner.
3. Past the cap: builder, test-writer and Codex starts, `SendMessage` to the builder, and `trickster ship` are
   refused; re-reviews are allowed.
4. Codex findings go through the card-reviewer; Codex has no verdict of its own and is not a required role.
5. `review.secondOpinion` defaults to `off`; Codex unavailable = skip with a log line.
6. The hook refuses a start on the wrong model and names the right one.
7. Model order: the agent file's `model:` is the default, `models.<role>` overrides it, a card's Model line both.
8. All per-job caps (turns, minutes, tokens per job) wait for #26: they join Part 7.
9. The classifier is a haiku agent the orchestrate skill runs; no hook starts a process.
10. The threat pre-check runs on every risky card.
11. Spend caps are off until set; Codex runs count.
12. Key names as proposed below.
13. A builder that cannot be resumed: a fresh builder from its hand-off, with a log line.
14. The direct path takes up to 5 changed lines in code files plus their test; config and agent files never
    (`review.directMaxLines` default 5).
15. `ship` enforces the direct path's limits.

## Behaviour per part

Part 1, round cap in code.
- Count: a round is the set of `verdict` facts on one head sha (lens roles included); it is a CHANGES round when
  any of them is CHANGES. Rounds count from the story's latest `merged` fact or answered round-cap question,
  whichever is later. A BLOCKED-only round neither counts nor resets; a re-route or card save does not reset. A
  pure `rounds(facts, steps)` in `scripts/story/route.js`.
- After `review.fixRounds` (default 2) fix rounds, the next CHANGES round makes the agent-stop hook add the
  round-cap `question` step of `work-router.md` (text, 2000-code-point cut, answers more|accept|split|drop and
  their effects, unchanged). One question per story while one is open; late findings on its sha join it.
- The ruling: that question answered by `trickster story answer <id>.<step> "<answer>"`, recorded with source owner
  (refused under `TRICKSTER_AGENT`). `more` allows exactly one more fix round; its next CHANGES round asks again.
- Past the cap with no ruling since, refused (exit 2 in the agent-start hook, a refusal in `ship`): a builder,
  test-writer or Codex start naming the story; a `SendMessage` to an agent whose active entry is such a role on
  it; `trickster ship --story <id>`. Text: `Blocked: #<id> reached the round cap (<n> fix rounds): the owner rules
  first (trickster story answer <id>.<step> "more|accept|split|drop")`. Reviewer starts stay allowed.
- Away: the same question; the Away plan skips the story (stage stays Review) and moves on.

Part 2, parallel reviewers, no approver.
- Required roles per route (`work-router.md` Spec values): tiny `card-reviewer`; normal `card-reviewer` (+
  `ux-reviewer` on a screen change when `ui.uxReviewer`); risky `card-reviewer`, `security-reviewer`,
  `card-reviewer/windows-process`, `card-reviewer/performance` (+ `ux-reviewer` on a screen change). Codex is never
  one (Part 3). The orchestrate skill starts them all at once on the same head.
- The `approved` fact (and auto-ship) is written once, when every required role has a verdict fact APPROVED on the
  same full head sha. It generalises #392's card + security rule (`agents-status.js` `both`) to the list.
- A CHANGES round is a fix round (Parts 1 and 8). No approver.
- The merge train and `merge <pr>` read the same list at the PR head; the not-ready line names the missing roles.

Part 3, second opinion (`review.secondOpinion: "off"|"codex"`, default off).
- `trickster codex review <story>`: one read-only Codex run (`--sandbox read-only`) in a clone at the branch's
  head, given the card, the spec and the diff. Its findings go to the story log as a `report` with no verdict and
  to a findings file; the card-reviewer's brief names that file and the card-reviewer judges each finding in its
  own verdict. No verdict fact is written for Codex.
- When (on): every risky-route story's review round, and any story whose round-cap question is about to be written
  (the review runs first, so the question carries its findings).
- Codex not installed, `codex.enabled: false`, its usage-limit line in the newest log, or a timeout
  (`codex.timeoutMinutes`, the run stopped): one log line `second opinion skipped: <reason>`; the review goes on.

Part 4, model per role and the card's Model line.
- The resolved model: a card's optional `## Model` section (one word: haiku, sonnet or opus) for that card's
  builder, else `models.<role>`, else the agent file's `model:`.
- The agent-start hook refuses a start whose `model` (or, with none given, its agent file's) is not the resolved
  one: `Blocked: #<id> <role> runs on <model> (<card Model line|models.<role>>): start it with model: <model>`.
- BLOCKED escalation: `models.escalate: ["sonnet", "opus", "second-opinion"]`, each step once per story.

Part 5, threats before tests (#398).
- A risky card adds `## Threats`: the threat classes it can touch, from the core five (hooks, process starts, allow
  lists, secrets, paths) and `security.threatClasses`. `card save` refuses a risky card without it, as
  `## First real run`.
- Every risky card, before the build: the security-reviewer reads the spec, the card's Threats and the failing
  tests, and reports a missing test per class; `card brief` for the builder waits for that report (a `report` from
  `security-reviewer/threats` after the `tests-written` fact).
- After the build: the security-reviewer judges only against those classes and the spec's Known limits; a finding
  the spec's Decision routes to Known limits goes there (a spec edit), not into a fix round.

Part 6, router tiers.
- Tier 1: answered from rules and saved state without a model (status, priorities, where: the CLI's read commands).
  Tier 2: a small fast model (summaries, notices). Tier 3: a full session, a Codex job, or a skill in the background.
- `orchestrator.tiers.rules` (pattern → tier) are tried first; no match → the orchestrate skill runs a haiku
  classifier agent with the request and the tier list, and follows its one-word answer. `classifier: "off"` → no
  match is tier 3. No hook starts a process.

Part 7, spend and per-job caps (waits for #26's run log with USD, turns, minutes and tokens per agent run).
- `budget.perStoryUsd`, `budget.awayTotalUsd`, `budget.perJob: { turns, minutes, tokens }`, all null (off) until
  set. Codex runs count. At 80% of a story or Away cap: one step on the story (or one Away line). At 100%: the
  agent-start hook refuses a new agent on that story, the story goes to Needs you with what it spent and where it
  stopped; in Away the plan stops and the morning line says so. A job over a per-job cap stops BLOCKED with a
  needs-you line and a fact. Never a retry.

Part 8, fix rounds resume the same builder.
- The `built` fact keeps the builder's `agentId` and `sessionId`. A fix round is a `SendMessage` to that agent with
  the findings word for word; the card and hand-off are already in its context.
- The agent-start hook refuses a fresh builder or Codex start on a story with a CHANGES round since its `built`
  fact: `Blocked: #<id> has review findings: resume its builder (SendMessage to <agentId>), never a fresh one`,
  unless that builder cannot be resumed: its session is not the current one, or its hand-off says it handed off
  (~150 turns or 40 minutes). Then the fresh start from the hand-off goes on and one log line says
  `fresh builder: <agentId> could not be resumed (<reason>)`.
- `skills/orchestrate/notice.md`: "On every completion notice" 3, "Findings go back to `trickster:builder` with card
  and hand-off", becomes "Findings go to the same builder by `SendMessage` (its agent id is on the `built` fact)";
  step 1's "a fresh `trickster:builder` from the hand-off" stays, for BLOCKED and a builder that cannot be resumed.

Part 9, the direct path for small code fixes.
- A fix of at most `review.directMaxLines` (default 5) changed lines in code files, plus its test, touching no
  config file, agent, skill or rule file, safety gate key, `runtime.protected`, `LIGHT_EXCLUDED` or risky path
  (`routeOf`'s risky list): the main conversation commits the failing test (`Tests first: …`), then the fix, on a
  `fix/` branch, runs `check --light`, ships, then starts one `trickster:card-reviewer` with `model: haiku` and the
  direct-path brief; then the train. No card, no builder: it replaces the tiny route's builder for such fixes.
- `trickster ship --story <id>` on a story with no saved card and a code change refuses when the code lines are
  over `review.directMaxLines`, a changed path is a config, agent or risky file, or no tests-first commit comes
  before the fix: `Refused: the direct path takes fixes of at most <n> code lines (<reason>): save a card
  (trickster story card save)`.
- `skills/orchestrate/notice.md`: "Direct path" (today "never code") adds "or a code fix of at most
  `review.directMaxLines` lines: its failing test commit first, then the fix"; the tiny-route bullet says such
  fixes take the direct path, not a builder.

Decided by the spec writer (owner, check): changed lines = per file the larger of added and removed in
  `git diff --numstat`, summed over code files (test files, under the lanes' test globs, not counted); a config
  file is `trickster.config.json`, `package.json`, `.claude-plugin/**` and any `*.json`, `*.yml`, `*.yaml`,
  `*.toml` file; "cannot be resumed" is read from the `built` fact's session id and the hand-off's status.

## Config keys, defaults and the migration

- `review: { fixRounds: 2, secondOpinion: "off", directMaxLines: 5 }` (`fixRounds` 1..5, `directMaxLines` 0..20;
  0 turns Part 9 off).
- `models: { escalate: ["sonnet", "opus", "second-opinion"] }` plus optional `<role>: "haiku"|"sonnet"|"opus"`.
- `orchestrator: { tiers: { classifier: "haiku", rules: [] } }` (`classifier`: "haiku"|"off").
- `budget: { perStoryUsd: null, awayTotalUsd: null, perJob: { turns: null, minutes: null, tokens: null } }`.
- `security: { threatClasses: [] }`: the project's own classes, added to the core five.
- New keys live in a new `scripts/lib/config-guardrails.js` (schema + defaults, like `config-router.js`);
  `config.js` takes them. FORMAT 8, MIGRATIONS step `to: 8`: no key is rewritten; its notice names the new keys and
  their defaults. The format moves so an older pinned package refuses a file that uses them with "update trickster".

## Failure modes

- Two reviewers' reports in the same second: one round per sha, at most one question (the store lock).
- A crash between the verdict fact and the question: the next stop or start recomputes `rounds()` and writes it.
- A resumed builder (SendMessage, no start event): the refusal checks `SendMessage` too.
- A stale head: verdicts on an older sha count as their own round but never toward `approved`.
- Codex hangs: stopped at `codex.timeoutMinutes`, the skip line, the review goes on.
- A manual config edit with a bad role or model name: validation refuses it naming the key.

## Known limits

- The hook cannot tell the owner's hand from the main conversation's: `story answer` is refused under
  `TRICKSTER_AGENT`, but the main conversation can type it. Its source and time appear in the hand-off.
- A fix typed by the main conversation on a carded story is not a fix brief; past the cap `ship` still refuses it.
- The classifier can mis-tier; a wrong tier 1 or 2 answer is redone at tier 3 by hand.
- Spend numbers are as good as #26's estimates.

## Tests plan (failing first, per part)

Journeys through the CLI and the hooks, temp project `Prøjekt tëst ü`, every child stopped, removal retried; a
fake node `codex` script, never the real one.
- Part 1 (`test/journeys/guardrails-rounds.test.js`): CHANGES rounds on three shas → one question step and a
  needs-you line; then a builder start, a test-writer start, a Codex start, a `SendMessage` to the builder → exit 2
  with the refusal; `ship --story` → refused; a card-reviewer start → allowed; `story answer <id>.<n> more` →
  recorded with source owner, one start allowed, the next CHANGES round asks again; two roles' CHANGES on one sha
  count one round; BLOCKED-only rounds do not count; Away skips the story; `review.fixRounds: 1`.
  Unit (`test/work-router.test.js`): `rounds()` grouped by sha, reset by `merged` and by an answered question.
- Part 2 (`test/journeys/risky-approval.test.js` extended): risky, three of four roles APPROVED → no `approved`;
  the fourth → once; normal with a screen change waits for the ux-reviewer; merge gate names the missing roles.
- Part 3 (`test/journeys/second-opinion.test.js`): default off → no run; on, risky story → `codex review` runs
  read-only (the fake records its arguments), a `report` with no verdict fact, the card-reviewer brief names the
  findings file; fake usage-limit log, `codex.enabled: false`, a timeout → the skip line; the round-cap question
  carries its findings.
- Part 4 (`test/journeys/role-models.test.js`): agent file sonnet, no config → a sonnet start goes on;
  `models.builder: "opus"` and a sonnet start → refused naming opus and the key; a card `## Model: haiku` wins over
  both; escalate order used once each.
- Part 5 (`test/journeys/work-router.test.js` extended): risky card without `## Threats` → refused, nothing saved;
  with it → saved; `card brief` waits for the `security-reviewer/threats` report; docs test: the security-reviewer
  text names the pre-check and the Known-limits rule.
- Part 6 (`test/router-tiers.test.js`): a rule match picks its tier with no classifier run; `classifier: off` →
  tier 3; docs test: orchestrate names the haiku classifier agent; no hook file starts a classifier.
- Part 7 (waits for #26): a fake run log at 80% → one step; at 100% → start refused, Needs you line; Away stops; a
  Codex run counts; a job over `perJob.turns` → BLOCKED and a fact; all off by default.
- Part 8 (`test/journeys/guardrails-rounds.test.js`): the built fact carries agent and session id; after a CHANGES
  round a fresh builder start → exit 2 naming the id; a `SendMessage` to that id → allowed; another session or a
  handed-off builder → the fresh start goes on with the log line; docs test: notice.md says `SendMessage`.
- Part 9 (`test/journeys/direct-fix.test.js`, fake `gh`): no card, a tests-first commit then a 5-line fix → ship
  goes on; 6 lines, a `.json` or `agents/` file, a `scripts/hooks/` path, or the fix before its test → the refusal;
  docs test: notice.md's direct path names code fixes and `review.directMaxLines`.
- Config (`test/phase5c-checks.test.js`) and update (`test/journeys/update.test.js`): each key validated; format
  7 → 8 notice once, a second update changes nothing.

## Touches

`scripts/hooks/agents-status.js` (259 lines: the start refusals and the required-role rule move to a new
`scripts/hooks/agent-gates.js`), `hooks/hooks.json` (PreToolUse `SendMessage`), `scripts/story/route.js`
(`rounds()`, required roles), `scripts/story/facts.js` (`verdictAt` per role list), `scripts/story/cards.js`
(`## Model`, `## Threats`, the brief's wait), `scripts/story/needs-you.js` (`awayPlan` skip), `scripts/ship/`
(auto-ship, train, the ship command's cap and direct-path refusals), `scripts/codex/` (new `review.js`, `cli.js`),
`scripts/lib/config.js`, new `scripts/lib/config-guardrails.js`, `scripts/lib/migrations.js`; agents
`security-reviewer`, `card-reviewer`, `builder`; skills `orchestrate` (`notice.md`, `job-card.md`, `modes.md`,
`SKILL.md` for the classifier), `codex`, `feature-build`; `docs/specs/work-router.md` (Part 3 note: built here),
`docs/specs/trickster.md` Status, `README.md`. Every file under 260 lines.

## First real run

Through Claude Code in this repository, on a throwaway story: two forced CHANGES rounds, then a hand-sent third
fix message and a `ship` → both refused; the owner's `more` → one round. One risky story: its threat pre-check,
then all four reviewers in parallel, `approved` only after the last; with `secondOpinion: codex` its findings in
the card-reviewer's brief. One direct-path fix of a few lines. The hooks' own first ship: a stale-branch test (a
branch behind its base) before they run on the real store.

## Build order in parts (one PR each, tests first)

1. Part 1, round cap (with the FORMAT 8 step and `config-guardrails.js`).
2. Part 8, same-builder fix rounds (the same hook as Part 1).
3. Part 9, the direct path for small code fixes.
4. Part 2, parallel reviewers, required roles.
5. Part 5, threats before tests.
6. Part 3, second opinion.
7. Part 4, model per role.
8. Part 6, router tiers.
9. Part 7, spend and per-job caps: WAITING FOR #26 (its run log with USD, turns, minutes and tokens per run).

## Status

Specced 01-12 from the 26-11 answers, the 01-12 re-spec and the owner's answers to the 15 spec questions. Next:
`trickster:spec-reviewer`, then the Part 1 tests first.
