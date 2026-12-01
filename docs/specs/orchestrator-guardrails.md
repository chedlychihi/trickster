<!-- template: spec -->
# Feature spec: orchestrator guardrails (story #84, with #398 folded in; #333 a duplicate)

Feature: the orchestrator's limits move from prose into code. A fix loop stops at a hard round cap that holds for
  hand-sent rounds too; all reviewers of a route run in parallel and the story ships only when all approve; a
  second opinion from another model family reviews risky and capped work; each role runs on a configured model that
  a card can override; a risky card names its threat classes before its tests; a small classifier sends each
  orchestrator request to the cheapest tier that can answer it; spend caps (after #26) stop a story or an Away run.
Goal: no story runs five fix rounds because the main conversation drove them by hand (#391, 01-12), and no work
  runs on a larger model or a longer loop than its risk needs.
Who: the main conversation (starts agents, answers notices), the owner (rulings at the cap, route and model
  picks), the agent-start and agent-stop hooks, the reviewers, Codex (read-only second opinion).
Source: the 26-11 Q&A (story details) and the owner's re-spec of 01-12 (story log, `decision`). Where they differ,
  01-12 wins. The draft steps 5, 7, 8 and 10 of the story are replaced by this spec.

## Owner answers

26-11 (kept where 01-12 does not replace them):
- A second opinion is a Codex review beside the card-reviewer; its findings go through the card-reviewer like
  other findings. BLOCKED goes to a stronger model in a named order, each step once.
- A job card gets a Model line (mechanical = small, normal = mid, design = large), default mid.
- Over a cap the job stops BLOCKED with a needs-you line, never a retry; usage is recorded on the story.
01-12 (re-spec, all of #84):
1. Round cap hard in code: each CHANGES verdict of any reviewer role counts one round; the builder hook refuses a
   third fix brief without an owner ruling logged on the story; hand-sent and automatic rounds alike.
2. Spend caps wait for #26: USD per story and per Away run.
3. Reviews: the reviewers run in parallel on the same head; all APPROVED = ship; any CHANGES = a fix round; no
   approver step.
4. Router tiers stay in #84; a small classifier model picks tier 1, 2 or 3; config can override.
5. Model per role in config, with a card Model line override.
6. Second opinion (Codex read-only review) on every risky-route story and any story at the round cap; config
   `review.secondOpinion: codex|off`.
7. #398 threats-before-tests folds in.
01-12 13:30 ('all now'): (a) a fix round resumes the builder that built the story, with its context
   (SendMessage), never a fresh builder; (b) a direct path for one-line code fixes in the main conversation: failing
   test commit, fix, `check --light`, one quick card review (small model), then the train; never a safety gate,
   `runtime.protected` or risky path; it replaces the tiny route's builder for those.

## Behaviour per part

Part 1, round cap in code.
- Count: each `verdict` fact with CHANGES (any role, lens roles included) on the story counts one round, from the
  story's latest `merged` fact or answered round-cap question, whichever is later. BLOCKED neither counts nor
  resets; a re-route or card save does not reset. A pure `rounds(facts, steps)` in `scripts/story/route.js`.
- At `review.fixRounds` (default 2) counted rounds plus one more CHANGES, the agent-stop hook adds the round-cap
  `question` step of `work-router.md` (text, 2000-code-point cut, answers more|accept|split|drop and their
  effects, unchanged). One question per story while one is open; late findings join it.
- Refusal (the agent-start hook, exit 2): a fix brief on a story whose count has reached the cap and that has no
  answered round-cap question since: `Blocked: #<id> reached the round cap (<n> CHANGES rounds): the owner rules
  first (trickster story answer <id>.<step> "more|accept|split|drop")`. A fix brief is any start of a builder,
  test-writer or Codex job naming the story, and any `SendMessage` to a running agent whose active entry is such a
  role on that story. `more` allows exactly one more round; its next CHANGES asks again.
- Away: the same question; the Away plan skips the story (stage stays Review) and moves on.

Part 2, parallel reviewers, no approver.
- Required roles per route (`work-router.md` Spec values): tiny `card-reviewer`; normal `card-reviewer` (+
  `ux-reviewer` on a screen change when `ui.uxReviewer`); risky `card-reviewer`, `security-reviewer`,
  `card-reviewer/windows-process`, `card-reviewer/performance` (+ `ux-reviewer` on a screen change); plus the
  second-opinion role of Part 3 when it runs. The orchestrate skill starts them all at once on the same head.
- The `approved` fact (and auto-ship) is written once, when every required role has a verdict fact APPROVED on the
  same full head sha. It generalises #392's card + security rule (`agents-status.js` `both`) to the list.
- Any CHANGES on that sha is a fix round (Part 1): the findings word for word to the same builder. No approver.
- The merge train and `merge <pr>` read the same list at the PR head; the not-ready line names the missing roles.

Part 3, second opinion.
- `trickster codex review <story>`: one read-only Codex run (`--sandbox read-only`) in a clone at the branch's
  head, given the card, the spec and the diff; its report ends with the verdict line. The command writes the
  verdict fact with role `codex-reviewer` on the full head sha and the report to the story log.
- When: every risky-route story's review round, and any story whose round-cap question is written (the review runs
  before the owner is asked, so the question carries its findings).
- `review.secondOpinion: "codex"|"off"`. Codex not installed, `codex.enabled: false`, or its usage-limit line in
  the newest log: one log line `second opinion skipped: <reason>`; see Questions 5.

Part 4, model per role and the card's Model line.
- `models: { <role>: "haiku"|"sonnet"|"opus" }`; a role not named keeps its agent file's `model:`.
- A card's optional `## Model` section, one word, overrides the role's model for that card's builder.
- The agent-start hook compares the start's `model` (or the agent file's) with the resolved one; see Questions 6.
- BLOCKED escalation (26-11): `models.escalate: ["sonnet", "opus", "second-opinion"]`, each step once per story.

Part 5, threats before tests (#398).
- A risky card adds `## Threats`: the threat classes it can touch, from the security-reviewer's list (hooks,
  process starts, allow lists, secrets, paths) plus the project's own (config). `card save` refuses a risky card
  without it, as `## First real run`.
- Before the build: the security-reviewer reads the spec, the card's Threats and the failing tests, and reports
  missing tests per class (one round, before the builder starts).
- After the build: the security-reviewer judges only against those classes and the spec's Known limits; a finding
  the spec's Decision routes to Known limits goes there (a spec edit), not into a fix round.

Part 6, router tiers.
- Tier 1: answered from rules and saved state without a model (status, priorities, where: the CLI's read commands).
  Tier 2: a small fast model (summaries, notices). Tier 3: a full session, a Codex job, or a skill in the background.
- A small classifier model picks the tier for each request; `orchestrator.tiers.rules` (pattern → tier) win over it;
  `orchestrator.tiers.classifier: "haiku"|"off"` (off: rules, else tier 3).

Part 7, spend caps (waits for #26's run log with USD per agent run).
- `budget.perStoryUsd`, `budget.awayTotalUsd` (null = off). At 80%: one step on the story (or one Away line). At
  100%: the agent-start hook refuses a new agent on that story, the story goes to Needs you with what it spent and
  where it stopped; in Away the plan stops and the morning line says so. Never a retry.

Part 8, fix rounds resume the same builder.
- The `built` fact keeps the builder's `agentId` (from the stop hook). A fix round is a `SendMessage` to that agent
  with the findings word for word; the card and hand-off are already in its context.
- The agent-start hook refuses a fresh builder or Codex start on a story with a CHANGES round since its `built`
  fact: `Blocked: #<id> has review findings: resume its builder (SendMessage to <agentId>), never a fresh one`.
  A builder past ~150 turns or 40 minutes hands off as today; see Questions 13.
- `skills/orchestrate/notice.md` changes: "On every completion notice" 3, "Findings go back to `trickster:builder`
  with card and hand-off", becomes "Findings go to the same builder by `SendMessage` (its agent id is on the
  `built` fact)"; step 1's "a fresh `trickster:builder` from the hand-off" stays, for BLOCKED only.

Part 9, the direct path for one-line code fixes.
- A fix whose change is at most `review.directMaxLines` (default 1) lines outside tests, touching no safety gate
  key, `runtime.protected`, `LIGHT_EXCLUDED` or risky path (`routeOf`'s risky list): the main conversation commits
  the failing test (`Tests first: …`), then the fix, on a `fix/` branch, runs `check --light`, ships, then starts
  one `trickster:card-reviewer` with `model: haiku` and the direct-path brief; then the train. No card, no builder:
  it replaces the tiny route's builder for such fixes.
- In code: `trickster ship --story <id>` on a story with no saved card refuses when the diff outside tests is over
  `review.directMaxLines`, a changed path is risky, or no tests-first commit comes before the fix (code changed):
  `Refused: the direct path takes one-line fixes only (<reason>): save a card (trickster story card save)`.
- `skills/orchestrate/notice.md` changes: "Direct path" (today "never code") adds "or a one-line code fix
  (`review.directMaxLines`): its failing test commit first, then the fix"; the tiny-route bullet says one-line code
  fixes take the direct path, not a builder.

## Config keys, defaults and the migration

- `review: { fixRounds: 2, secondOpinion: "codex", directMaxLines: 1 }` (`fixRounds` 1..5, `directMaxLines`
  0..20; 0 turns Part 9 off).
- `models: { escalate: ["sonnet", "opus", "second-opinion"] }` plus optional `<role>` entries.
- `orchestrator: { tiers: { classifier: "haiku", rules: [] } }`.
- `budget: { perStoryUsd: null, awayTotalUsd: null }` (Part 7).
- `security: { threatClasses: [] }`: the project's own classes, added to the core five (Part 5).
- New keys live in a new `scripts/lib/config-guardrails.js` (schema + defaults, like `config-router.js`);
  `config.js` takes them. FORMAT 8, MIGRATIONS step `to: 8`: no key is rewritten; its notice names the new keys and
  their defaults. The format moves so an older pinned package refuses a file that uses them with "update trickster",
  not an unknown key.

## Failure modes

- Two reviewers' CHANGES in the same second: one counted per verdict fact, at most one question (the store lock).
- A crash between the verdict fact and the question: the next stop or start recomputes `rounds()` and writes it.
- A resumed builder (SendMessage, no start event): the refusal checks `SendMessage` too.
- A stale head: verdicts on an older sha count as rounds but never toward `approved`.
- Codex hangs: `codex.timeoutMinutes`; the run is stopped, a `second opinion skipped: timeout` line, no verdict.
- A manual config edit with a bad role or model name: validation refuses it naming the key.

## Known limits

- The hook cannot tell the owner's hand from the main conversation's: `story answer` is refused under
  `TRICKSTER_AGENT`, but the main conversation can type it. The answer's `by` and time appear in the hand-off.
- A fix typed by the main conversation itself (no agent) is not a fix brief; its next review still counts a round.
- The classifier can mis-tier; a wrong tier 1 or 2 answer is redone at tier 3 by hand.
- Spend numbers are as good as #26's estimates.

## Tests plan (failing first, per part)

Journeys through the CLI and the hooks, temp project `Prøjekt tëst ü`, every child stopped, removal retried; a
fake node `codex` script, never the real one.
- Part 1 (`test/journeys/guardrails-rounds.test.js`): CHANGES ×2 then a third → one question step, a needs-you
  line; then a builder start → exit 2 with the refusal; a `SendMessage` to the running builder → the same; after
  `story answer <id>.<n> more` → one start allowed, the next CHANGES asks again; BLOCKED rounds do not count; two
  roles' CHANGES on one sha count two (or one, per Question 1); Away skips the story; `review.fixRounds: 1`.
  Unit (`test/work-router.test.js`): `rounds()` reset by `merged` and by an answered question.
- Part 2 (`test/journeys/risky-approval.test.js` extended): risky, three of four roles APPROVED → no `approved`;
  the fourth → once; normal with a screen change waits for the ux-reviewer; merge gate names the missing roles.
- Part 3 (`test/journeys/second-opinion.test.js`): risky story → `codex review` runs read-only (the fake records
  its arguments), verdict fact `codex-reviewer` on the full sha; `secondOpinion: off` → no run; fake usage-limit
  log → the skip line; the round-cap question carries its findings.
- Part 4 (`test/journeys/role-models.test.js`): `models.builder: "opus"` and a start with another model → per
  Question 6; a card `## Model: haiku` wins; escalate order used once each.
- Part 5 (`test/journeys/work-router.test.js` extended): risky card without `## Threats` → refused, nothing saved;
  with it → saved; docs test: the security-reviewer text names the before-build check and the Known-limits rule.
- Part 8 (`test/journeys/guardrails-rounds.test.js`): the built fact carries the agent id; after a CHANGES round a
  fresh builder start → exit 2 naming the id; a `SendMessage` to that id → allowed; docs test: notice.md says
  `SendMessage` and no longer "Findings go back to `trickster:builder` with card and hand-off".
- Part 9 (`test/journeys/direct-fix.test.js`, fake `gh`): no card, a tests-first commit then a one-line fix → ship
  goes on; two lines, a `scripts/hooks/` path, or the fix before its test → the refusal; docs test: notice.md's
  direct path names one-line code fixes.
- Part 6 (`test/router-tiers.test.js`): a rule match picks its tier without the classifier; `classifier: off` →
  tier 3; the classifier's call is a fake.
- Part 7 (waits for #26): a fake run log at 80% → one step; at 100% → start refused, Needs you line; Away stops.
- Config (`test/phase5c-checks.test.js`) and update (`test/journeys/update.test.js`): each key validated; format
  7 → 8 notice once, a second update changes nothing.

## Touches

`scripts/hooks/agents-status.js` (259 lines: the start refusal and the required-role rule move to a new
`scripts/hooks/agent-gates.js`), `hooks/hooks.json` (PreToolUse `SendMessage`), `scripts/story/route.js`
(`rounds()`, required roles), `scripts/story/facts.js` (`verdictAt` per role list; `codex-reviewer` verdict owner),
`scripts/story/cards.js` (`## Model`, `## Threats`), `scripts/story/needs-you.js` (`awayPlan` skip),
`scripts/ship/auto-ship.js`, `scripts/ship/train.js`, the ship command (Part 9), `scripts/codex/` (new `review.js`, `cli.js`),
`scripts/lib/config.js`, new `scripts/lib/config-guardrails.js`, `scripts/lib/migrations.js`; agents
`security-reviewer`, `card-reviewer`, `builder`; skills `orchestrate` (`notice.md`, `job-card.md`, `modes.md`),
`codex`, `feature-build`; `docs/specs/work-router.md` (Part 3 note: built here), `docs/specs/trickster.md`
Status, `README.md`. Every file under 260 lines.

## First real run

Through Claude Code in this repository, on a throwaway story: two forced CHANGES rounds, then a hand-sent third
fix message → refused; the owner's `more` → one round. One risky story: all four reviewers and the Codex second
opinion in parallel, `approved` only after the last. The hook's own first ship: a stale-branch test (a branch
behind its base) before it runs on the real store.

## Build order in parts (one PR each, tests first)

1. Part 1, round cap (with the FORMAT 8 step and `config-guardrails.js`).
2. Part 8, same-builder fix rounds (the same hook as Part 1).
3. Part 9, the direct path for one-line fixes.
4. Part 2, parallel reviewers, required roles.
5. Part 5, threats before tests.
6. Part 3, second opinion.
7. Part 4, model per role.
8. Part 6, router tiers.
9. Part 7, spend caps: WAITING FOR #26 (its run log with USD per agent run).

## Questions for the owner

1. Round count: 01-12 says each CHANGES verdict of any role counts one round, so two reviewers' CHANGES on one
   head are two rounds (cap reached in one review). `work-router.md` counted a round per head sha. Which?
2. The owner ruling: is the answered round-cap question (`story answer`, more|accept|split|drop) the ruling, or a
   `decision` log entry? Must it come through the dashboard's button (start token) so the main conversation cannot
   give it?
3. Does the cap also refuse a reviewer start or `trickster ship` past the cap, to close the main-conversation fix?
4. Second opinion's verdict: a required role that blocks `approved` (Part 2), or findings passed through the
   card-reviewer (26-11)?
5. Codex unavailable or at its usage limit on a risky story: skip with a line, or hold the story in Needs you?
   Default of `review.secondOpinion` in a new project: `codex` or `off`?
6. Model per role: the hook refuses a start with the wrong model (the brief is fixed by hand), or the hook rewrites
   the start's model itself (auto-allows the start), or skill text only?
7. Model defaults: keep each agent file's `model:` (today), or the draft's large model for spec, builder and
   security, mid for the other reviews?
8. 26-11's per-agent caps (`maxTurns`, `maxMinutes`, a token budget per job) are not in 01-12: dropped, or a part?
9. The classifier: a `claude -p --model haiku` child process from a hook (a process start, risky route), or a small
   agent the main conversation starts, or rules only until #26 shows the saving?
10. Before-build threat review: a new required step for every risky card (one more security run), or only when the
    card's Threats list a class the tests do not name?
11. Spend caps: defaults asked in setup Q&A, or off until set? Does a cap count Codex runs (no USD figure)?
12. Key names: `review`, `models`, `orchestrator.tiers`, `budget`, `security.threatClasses` as above, or under
    `prGate`?
13. Same builder: when its agent can no longer be resumed (a new session, or its turn or time hand-off), is a
    fresh builder from the hand-off allowed with a log line, or does the story wait for the owner?
14. Direct path: "one line" as `git diff --numstat` counts it (added + removed), or changed lines? Does a one-line
    change to a config value or an agent file qualify?
15. Direct path in code: should `ship` refuse as above, or does the haiku review alone check the size and paths?

## Status

Specced 01-12 from the 26-11 answers and the 01-12 re-spec; Questions open. Next: owner answers, then
`trickster:spec-reviewer`.
