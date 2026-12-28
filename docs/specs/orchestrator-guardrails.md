<!-- template: spec -->
# Feature spec: orchestrator guardrails (story #84, with #398 folded in; #333 a duplicate)

Feature: the orchestrator's limits move from prose into code. A fix loop stops at a hard round cap that holds for
  hand-sent rounds too; all reviewers of a route run in parallel and the story ships only when all approve; an
  opt-in second opinion from another model family looks at risky and capped work; each role runs on a resolved
  model and effort that a card can override; a risky card names its threat classes before its tests; a small
  classifier sends each orchestrator request to the cheapest tier that can answer it; the queue watching runs on
  scripts and a small model; a cap on agent runs per story now, spend caps after #26.
Goal: no story runs five fix rounds because the main conversation drove them by hand (#391, 01-12), and no work
  runs on a larger model or a longer loop than its risk needs.
Who: the main conversation (starts agents, runs `codex review`, answers notices), the owner (rulings at the cap,
  route and model picks), the agent-start and agent-stop hooks, the reviewers, Codex (read-only second opinion).
Source: the 26-11 Q&A (story details, #83 merged in), the 28-11 moved-in notes, the owner's re-spec of 01-12, the
  'all now' and 'Spec questions 01-12' answers and the 01-12 decisions after the spec review (story log,
  `decision`). Later answers win. The draft steps 5, 7, 8 and 10 of the story are replaced by this spec.
Detail per part: `docs/specs/orchestrator-guardrails-parts.md` (behaviour and tests; this file wins).

## Owner answers

26-11 (kept where later answers do not replace them): BLOCKED goes to a stronger model in a named order, each step
  once; over a cap the job stops BLOCKED with a needs-you line, never a retry; usage is recorded on the story.
28-11 (moved in): the orchestrator's queue watching (notices, status, facts) runs on a cheaper model or scripts; the
  largest model for spec Q&A, rulings and reviews; agents start with their own effort and model settings.
01-12 re-spec: (1) round cap hard in code, the builder hook refuses a third fix brief without an owner ruling,
  hand-sent and automatic rounds alike; (2) spend caps wait for #26 (USD per story, per Away run); (3) reviewers in
  parallel on the same head, all APPROVED = ship, any CHANGES = a fix round, no approver step; (4) router tiers, a
  small classifier picks tier 1/2/3, config can override; (5) model per role in config with a card Model line
  override; (6) Codex read-only second opinion on every risky-route story and any story at the round cap, config
  `review.secondOpinion: codex|off`; (7) #398 threats-before-tests folds in.
01-12 'all now': (a) a fix round resumes the builder that built the story, with its context, never a fresh one;
  (b) a direct path for small code fixes in the main conversation; never a safety gate, `runtime.protected` or
  risky path; it replaces the tiny route's builder for those.
01-12 spec questions:
1. One round per head sha: a round is the verdicts on one head; CHANGES from any of them makes it a CHANGES round.
2. The ruling is the answered round-cap question, logged with source owner, in chat or by the dashboard's button.
3. Past the cap: builder, test-writer and Codex starts, `SendMessage` to the builder, and `trickster ship` are
   refused; re-reviews are allowed.
4. Codex findings go through the card-reviewer; Codex has no verdict of its own and is not a required role.
5. `review.secondOpinion` defaults to `off`; Codex unavailable = skip with a log line.
6. The hook refuses a start on the wrong model and names the right one.
7. Model order: the agent file's `model:` is the default, `models.<role>` overrides it, a card's Model line both.
8. All per-job caps (turns, minutes, tokens per job) wait for #26.
9. The classifier is a haiku agent the orchestrate skill runs; no hook starts a process.
10. The threat pre-check runs on every risky card.
11. Spend caps are off until set; Codex runs count.
12. Key names as below.
13. A builder that cannot be resumed: a fresh builder from its hand-off, with a log line.
14. The direct path takes up to 5 changed lines in code files plus their test; config and agent files never.
15. `ship` enforces the direct path's limits.
01-12 after the spec review:
16. This spec builds work-router Part 3 (its Part 0).
17. A CHANGES report without a valid verdict line still counts as a round (fail closed).
18. Codex runs from the main conversation (`trickster codex review <story>`) right after the build and before the
    reviews, opt-in, `codex.timeoutMinutes` default 45; never from a hook.
19. `budget.perStoryAgentRuns` now: off until set, counts `agent-started` facts; past it no new agent without the
    owner's ruling.
20. The 28-11 notes are a part of #84 (Part 10). The guardrail gates fail closed.

## Parts (behaviour and tests: the parts file)

- Part 0: work-router Part 3: `rounds()`, the round-cap question and its answers, lens roles, the `[lens=]` parse.
- Part 1: the cap in code: start, `SendMessage` and ship refusals; `budget.perStoryAgentRuns`; fail closed.
- Part 2: parallel reviewers, the required roles per route, no approver.
- Part 3: the Codex second opinion, run by the main conversation, opt-in.
- Part 4: model and effort per role and the card's Model line.
- Part 5: threats before tests (#398).
- Part 6: router tiers with the haiku classifier agent.
- Part 7: spend and per-job caps (WAITING FOR #26).
- Part 8: fix rounds resume the same builder.
- Part 9: the direct path for small code fixes.
- Part 10: queue watching on scripts and a small model (28-11).

## Spec values

Config keys, their defaults and the migration (the behaviour per part: the parts file's Spec values):

- `review: { fixRounds: 2, secondOpinion: "off", directMaxLines: 5, reviewers: [] }` (`fixRounds` 1..5,
  `secondOpinion` "off"|"codex", `directMaxLines` 0..20, 0 turns Part 9 off; `reviewers`: the project's own
  reviewer agent names, added to the core reviewer roles of Part 0).
- `codex.timeoutMinutes`: default 45 (today's fallback in `scripts/codex/settings.js`, now named in the spec and
  read by `codex review` too).
- `models: { escalate: ["sonnet", "opus", "second-opinion"] }` plus optional `<role>: "haiku"|"sonnet"|"opus"`
  and `efforts: { <role>: "low"|"medium"|"high" }`; `<role>` is an agent name or `<agent>/<lens>` (a lens role
  falls back to its agent's entry).
- `orchestrator: { tiers: { classifier: "haiku", rules: [] } }`; a rule is `{ "match": "<regular expression, case
  insensitive>", "tier": 1|2|3 }`, first match wins; `classifier` "haiku"|"off".
- `budget: { perStoryAgentRuns: null, perStoryUsd: null, awayTotalUsd: null, perJob: { turns: null, minutes: null,
  tokens: null } }` (integers or numbers above 0, null = off).
- `security: { threatClasses: [] }`: the project's own classes, added to the core five.
- New keys live in a new `scripts/lib/config-guardrails.js` (schema + defaults + `withDefaults`, like
  `config-router.js`). `config.js` (259 lines) gains no line: the require joins line 14's list, the schema spreads
  in line 94 beside `...TOOLS.SCHEMA`, the defaults fill in line 231's line.
- The next config FORMAT (8 today; another story's format step merged first takes the next number at rebase),
  MIGRATIONS step: no key is rewritten; its notice names the new keys and their defaults. The format moves so an
  older pinned package refuses a file that uses them with "update trickster".
- Stories already past the cap at deploy: no migration of the store; the next agent stop or start on the story
  computes `rounds()` and writes the question, and the refusals hold until it is answered.

## Failure modes

- Two reviewers' reports in the same second: one round per sha, at most one question (the store lock).
- A crash between a verdict fact and the question: the next stop or start recomputes `rounds()` and writes it.
- A resumed builder (`SendMessage`, no start event): the refusal checks `SendMessage` too.
- A reviewer report with a missing, malformed, short-sha or old-sha verdict line, or none: a CHANGES round on the
  branch's head (Part 0); it can never approve.
- The facts or the store unreadable, or `rounds()` throws, in a gate (Parts 1, 4, 8, 9): refused, fail closed:
  `Blocked: #<id>: the guardrails cannot read the story's facts (<error>): run trickster doctor`. The hook's other
  work (the agents list, the status facts) stays fail open, as today.
- Codex hangs: stopped at `codex.timeoutMinutes`, the skip line, the reviews start.
- A manual config edit with a bad role, model, effort or rule: validation refuses it naming the key.

## Known limits

- The hook cannot tell the owner's hand from the main conversation's: `story answer` is refused under
  `TRICKSTER_AGENT`, but the main conversation can type it. Its source and time appear in the hand-off.
- A fix typed by the main conversation on a carded story is not a fix brief; past the cap `ship` still refuses it.
- The classifier can mis-tier; a wrong tier 1 or 2 answer is redone at tier 3 by hand.
- `SendMessage` names its agent by name or agent id (`to`); a send by another name for the same agent is not
  matched. Builders are started without a name, so their id is the address the orchestrate skill uses.
- Spend numbers (Part 7) are as good as #26's estimates.
- A script that edits the story store or the facts file directly (not through the CLI) can fake an answer or a
  reset; the gates read what the store says.
- Part 0 has no test row yet for an extension's own review agent, for HTML escaping of findings, or for clipping
  findings in Inbox titles; they go to a later part.
- The agent-stop hook stays fail open: when it fails, no verdict fact and no question are written for that stop
  (a `hook-failed` fact is); the next stop or start recomputes `rounds()` from the facts that exist.

## Decided by the spec writer (owner, check)

- The direct path's reviewer is one `trickster:card-reviewer` with `model: haiku` (the owner said "one quick card
  review"; haiku is today's direct-path and tiny-route choice).
- 26-11's "a story BLOCKED twice" trigger for the second opinion is dropped: 01-12 names only the risky route and
  the round cap. The 26-11 "migration, shared code, 150+ line diff" triggers are dropped the same way.
- Spend caps warn at 80% (#83's text) with one step; the per-story runs cap warns the same way.
- Changed lines = per file the larger of added and removed in `git diff --numstat origin/<base>...<branch>`,
  summed over code files; test files (under any lane's test globs or `test/**`) not counted. A config file is
  `trickster.config.json`, `package.json`, `.claude-plugin/**` and any `*.json`, `*.yml`, `*.yaml`, `*.toml`.
- "Cannot be resumed": the `built` fact's `sessionId` (the hook input's `session_id`) is not the current hook
  input's, or the hand-off's status says it handed off.
- `SendMessage`: the PreToolUse matcher `SendMessage`; its input field `to` (the Claude Code tool schema: a name,
  `main`, or an agent id) is matched against the active entries' and the `built` fact's `agentId`.
- Effort per role: `efforts.<role>`, the same order as models (agent file, config, card `## Model` second word).
- Part 10: a report or hand-off over 40 lines gets a haiku summary first; `trickster story tier` (Part 6) is the
  one place the tier rules are read.
- Tier 2 runs on haiku; the classifier's prompt is the request and the tier list, its answer one digit.
- Files near 260 lines: `agents-status.js` (259) → new `scripts/hooks/agent-gates.js`; `cards.js` (237) →
  `## Model`, `## Threats` and the brief wait in new `scripts/story/card-guards.js`; `config.js` (259) as above.
- New test files join their lane's `command` and `files` in `trickster.config.json` (trap `new test file`):
  `guardrails-*` and `direct-fix` → `story`; `second-opinion` → `codex`; `role-models`, `router-tiers` → `unit`.

## Touches

`scripts/hooks/agents-status.js`, new `scripts/hooks/agent-gates.js`, `hooks/hooks.json` (PreToolUse
`SendMessage`), `scripts/story/route.js` (`rounds()`, required roles), `scripts/story/fact-lines.js` (`[lens=]`),
`scripts/story/facts.js` (`verdictAt` per role list), `scripts/story/steps.js`, `scripts/story/cli-inbox.js` and
`scripts/story/resolve.js` (the answers' effects), `scripts/story/cards.js`, new `scripts/story/card-guards.js`,
`scripts/story/needs-you.js` (`awayPlan` skip), `scripts/dashboard/actions.js` and `server.js` (the button's ruling, its same-origin bar),
`scripts/hooks/fact-guard.js` and `scripts/story/call-log.js` (`story answer` from an agent), `scripts/story/cli.js`
(tick, step-done and resolve of the question refused),
`scripts/ship/` (auto-ship, train, merge gate, the ship command's refusals), `scripts/codex/` (new `review.js`,
`cli.js`), `scripts/lib/config.js`, new `scripts/lib/config-guardrails.js`, `scripts/lib/migrations.js`; agents
`security-reviewer`, `card-reviewer`, `builder`; new rules `lens-windows-process`, `lens-performance`; skills
`orchestrate` (`SKILL.md`, `notice.md`, `job-card.md`, `modes.md`), `codex`, `feature-build`;
`trickster.config.json` (lanes); `docs/features/reviews-and-building.md` (Part 3: built by #84),
`docs/specs/trickster.md` Status, `README.md`. Every file under 260 lines.

## First real run

Through Claude Code in this repository, on a throwaway story: two forced CHANGES rounds, then a hand-sent third
fix message and a `ship` → both refused; the owner's `more` from the dashboard button → one round. One risky
story: its threat pre-check, `codex review` (opt-in) after the build, then all four reviewers in parallel,
`approved` only after the last. One direct-path fix of a few lines. The hooks' own first ship: a stale-branch
test (a branch behind its base) before they run on the real store. Check the `SendMessage` input field name
(`to`) against a real PreToolUse hook input (logged once) before Part 1 relies on it.

## Build order in parts (one PR each, tests first)

1. Part 0, work-router Part 3 (the largest PR: the question, its four answers, the lens parse).
2. Part 1, the cap in code, `perStoryAgentRuns` and the FORMAT step with `config-guardrails.js`.
3. Part 8, same-builder fix rounds (the same gate file as Part 1).
4. Part 9, the direct path for small code fixes.
5. Part 2, parallel reviewers, required roles.
6. Part 5, threats before tests.
7. Part 3, second opinion.
8. Part 4, model and effort per role.
9. Part 6 and Part 10, router tiers and queue watching (one PR: skill text and the tier rules).
10. Part 7, spend and per-job caps: WAITING FOR #26 (its run log with USD, turns, minutes and tokens per run).

## Test plan

Per part in the parts file (failing first, one PR per part). Shared: config (`test/phase5c-checks.test.js`): each
new key validated, a bad one refused naming the key; update (`test/journeys/update.test.js`): the format step's
notice once, a second update changes nothing; a store with a story past the cap → its next start writes the
question and is refused.

## Status

Specced 01-12 from the owner's answers; spec review round 1 (CHANGES, 5 findings) settled with the owner's
decisions 16-20 and the writer's choices above. Part 0: tests first: the commit `Tests first: #84 Part 0 …` of this
branch (failing, verified). Next: the Part 0 build.
