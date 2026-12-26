<!-- template: spec -->
# Feature spec: the work router (story #300, with #290 folded in) and the security-reviewer (story #310)

Feature: each story gets one route, `tiny`, `normal` or `risky`, computed at card save from its card's Files; an
  owner pick at triage wins. The route is the story's one risk value (#290 folds into it) and decides who writes the
  tests and which reviewers run. The tiny route replaces the light path (spec `light-path.md`). Fix loops stop after
  2 fix rounds: a third CHANGES becomes an owner question (attended) or parks the story with it (Away). The
  `trickster:security-reviewer` agent (#310) is the first reviewer only the risky route runs. Detail that does not
  fit here: `docs/specs/work-router-parts.md` (this spec wins).
Goal: review effort fits the risk. Today a one-line docs fix and a change to the merge code get the same single
  card-reviewer, and fix loops have no hard stop a tool enforces.
Who: the main conversation (triage, card save, starts the reviewers), the owner (picks a route at triage, answers
  the round-cap question), the reviewers, the agent-stop hook (writes reports and the round-cap question).
Flow:
  1. Triage (skill `triage`, the sweep round of orchestrate `list.md`): the owner may pick a route; stored on the
     story `by: owner`. No pick → the line says "route: at card save".
  2. `trickster story card save <id> <card.md>` computes the route from the card's Files and Build (Spec values),
     stores it unless the owner picked one, and prints `#<id> route <route>: <reason>`. A risky card without
     `## First real run` is refused (Spec values).
  3. Build: tiny → one `trickster:builder` writes the failing test and the fix as two commits (today's light path
     chain, parts file); normal and risky → the test-writer, then the builder, as today.
  4. Review by route, all reviewers of a round in parallel on the same head SHA:
     - tiny: one `trickster:card-reviewer` started with the small model (`model: haiku`) and the brief line
       `Route: tiny (at most <tinyMaxLines> lines)`: the diff and the changed files' lanes only. The merge gate's
       audit still runs.
     - normal: today's chain, unchanged (card-reviewer; the ux-reviewer when `ui.uxReviewer` and a screen change).
     - risky: the card-reviewer, and the security-reviewer (the `Lens: windows-process` and `Lens: performance` pair runs
       once per night or batch, not per story: #1395); the ux-reviewer only on a screen change (rule `feature-spec`).
  5. Each reviewer ends with its verdict line; the agent-stop hook writes one `report` log entry per reviewer. The
     round's verdict: BLOCKED if any is BLOCKED, else CHANGES if any is CHANGES, else APPROVED. The `approved` fact
     (and auto-ship) waits until every reviewer of the route reported APPROVED on the same SHA.
  6. CHANGES → the findings word for word to the same builder (a fix round), re-reviewed by the same route.
  7. A third CHANGES (after 2 fix rounds): no third fix round. The hook adds a `question` step with the open
     findings and four answers (Spec values): attended → the needs-you line and one question-tool round; Away → the
     same step, the Away plan skips the story (stage stays Review) and the night moves on. A BLOCKED round is not
     a fix round: it does not count toward the cap; the main conversation clears the block as today and the same
     route reviews again.
  8. A tiny-route reviewer whose diff is over `tinyMaxLines` lines, or adds a risky file or a process start, writes the
     finding `route up: <route>: <reason>`; the main conversation re-routes and the next round runs the new reviewers.
Who can do what: `card save` computes the route; only the main conversation sets one by hand (`--route`; a call with
  `TRICKSTER_AGENT` is refused); moving a story down from risky needs the owner's `decision` log entry. An agent may
  only route up (a finding). Only the owner answers the round-cap question.
Created / changed: story field `route` (`{ path, by, why }`); the `question` step from the hook; `report.role` gains
  the lens (`card-reviewer/performance`); `agents/security-reviewer.md`; rules `lens-windows-process`,
  `lens-performance`; card section `## First real run` (risky); the light path's `--path light`, `prGate.lightPath`
  and card `path` replaced (config format 5, parts file); `scripts/story/route.js`, `scripts/lib/config-router.js`.
Ends / cleanup: the route lives with the story; the question step ends when answered; nothing else is created.
Settings: `prGate.router` (Spec values); `false` turns the router off: every story normal, the round cap kept.
Notifications: the orchestrate story line names the route; the round-cap question is a needs-you line; the
  session hand-off lists cap-parked stories under Needs you; a risky PR shows `Route: risky` before merge.
Touches: new `scripts/story/route.js` (the route rule; `lightPathRefusal` moves there), `scripts/story/cards.js`
  (`saveCard` and `gateRefusal` call it), `scripts/story/cli-cards.js` (`--route`, its usage and refusal texts),
  `scripts/hooks/agents-status.js` (verdict lines, the question step), `scripts/story/facts.js` (`approved` per
  route; `tests-written --by builder` on tiny; the text at line 53), `scripts/ship/auto-ship.js` (waits for every
  reviewer), `scripts/story/needs-you.js` (`awayPlan` skips an open question), the merge train (its "High-risk PR
  alone" reads `route.path === "risky"`), `scripts/story/orchestrate.js`, `scripts/lib/config.js` (`FORMAT = 5`),
  new `scripts/lib/config-router.js`, `scripts/lib/migrations.js` (step `to: 5`); agents `card-reviewer`,
  `builder`, `test-writer`, `ux-reviewer`, new `security-reviewer`; skills `orchestrate` (`notice.md`, `modes.md`,
  `job-card.md`, `list.md`), `triage`, `feature-build`; rule `feature-spec` (Workflows 2 and 3); specs
  `light-path.md` (superseded note), `merge-train.md`; #290 (folded in), #286 (folded in: the hardcoded 50 at
  `card-reviewer.md:28` and `notice.md:7`), #67 (folded into #310), #270 (the lens's checklist);
  `docs/specs/trickster.md` Status; `README.md`.
Reuse: `lightPathRefusal` and `lightFile` (`scripts/story/cards.js`) for the Build's line count and the Files
  matcher; `LIGHT_EXCLUDED` + `runtime.protected` as the core of the risky list; the typed `report`, `question` and
  `decision` entries of spec `self-maintaining-stories.md`; `FAILURE_REFUSAL`'s pattern for `## First real run`;
  the Agent tool's `model` override for the cheap reviewer (no new tiny agent); `resolve.js` for drop, `story idea`
  for accept and the triage split for split. Search: no route, lens or round counter exists today. From comparable
  tools: GitHub CODEOWNERS (paths pick reviewers), Google's small-CL guidance (size picks the depth, never the
  gates), the `size/XS` labels of large projects.
Depends on: #313 part 2 (the `question` step type, `story answer`, config FORMAT 4: Part 1 lands after it);
  #313 part 3 (the typed `report` `{ role, verdict, sha }`, the verdict-line parse, the facts' `via`: Part 3 lands
  after it and extends its verdict line with `[lens=<name>]` and its role with `/<lens>`); #291's
  `scripts/ship/train.js` (the train's read and Rounds journey 6 land after #291 merges). Part 1 also changes
  #313's fact-line text "or the builder on a light card" to "or the builder on a tiny-route card".
Not included: changing a safety gate or the merge gate's audit; Codex-side reviewers; a numeric risk score; the
  performance checklist's content (#270; this spec only runs it on the risky route).
Open questions: none (the owner answered all seven and the spec review's questions, 28-11, on #300's log).
Decided by the spec writer (owner, check): rounds count from the story's latest `merged` fact or answered
  round-cap question (else the first report); a re-route, a new card save or a BLOCKED round does not reset or add
  to them; any path named `AGENTS.md` is never tiny, as any `CLAUDE.md`; `--for either` on a tiny card is
  saved `--for builder`; on drop the branch is kept (only the PR is closed); accept's Inbox ideas are one per
  finding; the light path's texts (#286) change in Part 1, with the migration; the new modules `route.js` and
  `config-router.js` for the 260-line cap.

## Spec values

- Route rule, first match wins, on the card's `## Files` paths and its `## Build`:
  1. risky: any Files path matches `LIGHT_EXCLUDED`, `runtime.protected` or `prGate.router.riskyPaths`, or is a
     folder or glob that contains one of their paths (`scripts/` contains `scripts/ship/**`).
  2. tiny: every Files path matches `prGate.router.tinyPaths`, or the Build expects at most `tinyMaxLines` (20)
     changed lines outside tests (`cards.js:123`'s count, `<=`). No path named `CLAUDE.md` or `AGENTS.md` is tiny.
  3. normal: everything else, and every card whose Files are empty.
  The rule lives in `scripts/story/route.js`; a tiny card saved `--for codex` is refused (parts file).
- Defaults: `prGate.router: { tinyMaxLines: 20, tinyPaths: ["docs/**", "*.md"], riskyPaths: [".github/workflows/**",
  ".githooks/**", ".husky/**", "**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*",
  "**/*permission*"] }`. tiny paths are `docs/**` and root `*.md` only, no config file (owner 28-11). A project adds
  risky paths (this repo: its merge, install and update code); core entries are never removed (as `LIGHT_EXCLUDED`).
- Reason text: `risky: <first matching path>`, `tiny: docs only`, `tiny: <n> lines`, `normal`, `owner: <why>`.
- Owner pick: at triage (`story triage … --route <r>`) or `card save --route tiny|normal|risky` (main conversation),
  stored `by: owner`, kept by later card saves. Below the computed risky without a `decision` entry since the last
  card save → refused: `#<id> is risky (<path>): record the owner's decision first (trickster story log <id> --kind
  decision)`.
- Rounds: a round is the set of `report` entries on one SHA; its verdict as in Flow 5. CHANGES rounds count from
  the first report after the story's latest `merged` fact or answered round-cap question, whichever is later (none:
  its first report). A re-route or a new card save does not reset the count; a BLOCKED round neither counts nor
  resets. The hook asks at the third CHANGES round, and at the first one after a "more" answer. A pure
  `rounds(reports, answers)` in `route.js` computes this; `agents-status.js` only calls it.
- Late reports: findings reported on the question's SHA after it was written join the open question (within its
  2000 code points); no second question on one SHA.
- The round-cap question: `Round cap: #<id> still CHANGES after 2 fix rounds. Open findings: <file:line problem>; …`
  (up to 2000 code points; longer → the first findings and `more: <hand-off path>`), answered by
  `trickster story answer <id>.<n> "more|accept|split|drop[: <reason>]"` (#313's command; on a round-cap question
  it applies the effects below itself; with `TRICKSTER_AGENT` refused, as `--route`). Answers (owner 28-11):
  - more: exactly one more fix round; a further CHANGES asks again;
  - accept (as is): the question step is resolved; each open finding becomes one Inbox idea (`story idea`, text
    `from #<id>: <finding>`), no step on the story; the round counts as APPROVED for the gate (`approved` fact
    `via: forced`, the reason), so the story merges with no open step and closes at merge (owner 28-11);
  - split: the open findings go to a new story (triage's split), this story's round counts as accepted as above;
  - drop: the command resolves the question step, closes the PR (`gh pr close <n> --comment <reason>`, an argument
    array), then resolves the story `wont-do` with the owner's reason (required, at most 200 characters,
    `resolve.js`); the findings stay in its log; the branch is kept (owner 28-11).
  Each answer resolves the question step first: a story with an open step can neither merge nor be resolved
  (`sync.js:89-91`, `resolve.js:17-18`). The question replaces the card-reviewer's "Ruling: …" steps.
- Verdict line: `verdict: APPROVED|CHANGES|BLOCKED sha=<full 40-character head sha> [lens=<name>]`; `report.role` = `<agent>` or
  `<agent>/<lens>`. Required roles: tiny `card-reviewer`; normal `card-reviewer` (+ `ux-reviewer` when it runs
  today); risky `card-reviewer`, `security-reviewer`, `card-reviewer/windows-process`, `card-reviewer/performance`
  (+ `ux-reviewer` on a screen change).
- Lens briefs, the security-reviewer's checks and the light-path replacement: parts file.
- `## First real run` (risky cards): how the first run on real state is made safe: a dry run, a stale-branch test (a
  branch behind its base) or a fresh temp project. Missing → `A risky card needs ## First real run: a dry run, a
  stale-branch test or a fresh temp project, before the first run on real state`.

## Test plan

Parts, one PR each, in order:
- Part 1, the route (#300, #290, #286): rule (`route.js`), `card save`/`--route`, triage pick, config
  (`config-router.js`), config format 5, the light path's texts, orchestrate line, the merge train's read. Done
  when: Route journeys 1-10, the config and the docs tests pass.
- Part 2, the security-reviewer (#310). Done when: the docs tests pass and one real risky review in this repo
  returns a report with file:line findings or APPROVED and its verdict line.
- Part 3, reviewers by route and the round cap (#300): verdict lines with lens, `approved` per route, auto-ship
  wait, the question and its answers, `awayPlan`, lens rules, texts. Done when: Rounds journeys 1-7 pass and the
  real run below is done.
Journeys through the CLI, each in a temp project whose path has spaces and non-ASCII letters (`Prøjekt tëst ü`),
every child stopped, removal retried:
Route (`test/journeys/work-router.test.js`):
  1. Files `docs/guide.md` → `card save` prints `route tiny: docs only`; `story show` has it; `card brief` needs no
     `tests-written` fact; `tests-written --by builder` recorded.
  2. Files `scripts/ship/x.js` with `## First real run` → `route risky: scripts/ship/x.js`.
  3. Refused: the same risky card without `## First real run` → the refusal text, nothing saved.
  4. Build `12 changed lines` → tiny; `20` → tiny; `21` → normal; `config.json` → normal; `CLAUDE.md` → normal.
  5. Owner pick at triage `--route normal` → kept by `card save`; `--route tiny` on a risky card without a decision
     → refused; after `story log --kind decision` → saved `by: owner`.
  6. Refused: `--route` with `TRICKSTER_AGENT` set → refused, the route unchanged.
  7. `prGate.router: false` → every card normal; the round cap still applies.
  8. Update to format 5: a store with a `path: "light"` card and `prGate.lightPath { maxLines: 150 }` → the story
     reads `route tiny`, the key dropped, the notice names `150` and `20`; a second update changes nothing;
     `--path light` → saved as `--route tiny`.
  9. Update with `prGate.lightPath: false` → `tinyMaxLines 0`, `tinyPaths []`: a docs card → normal.
  10. Refused: a tiny card `--for codex` → the refusal text, nothing saved; `--for either` → saved `--for builder`.
Rounds (same file, the agent-stop hook fed fake reports):
  1. Risky story, three of four reviewers APPROVED on one SHA → no `approved` fact, no auto-ship; the fourth →
     `approved` once.
  2. CHANGES on three SHAs → one `question` step with the findings, a needs-you line; no fourth brief offered.
  3. Away: the same → the story stays in Review, `awayPlan` skips it and plans the next story.
  4. `story answer <id>.<n>`: `more` → the next CHANGES asks again; `accept` → the step resolved, one Inbox idea
     per finding, `approved` `via: forced`, the merge fact moves the story to Done; `split` → a new story with the
     findings; `drop: <reason>` → the PR closed (fake `gh`), resolved `wont-do`, the branch kept; `drop` with no
     reason and any answer with `TRICKSTER_AGENT` → refused. A late report on the question's SHA joins it.
  5. Race: two reviewers' reports for one SHA in the same second → one round, one verdict, at most one question.
  6. The merge train: a risky PR rides alone; a tiny one batches.
  7. BLOCKED, CHANGES, BLOCKED, CHANGES → no question; one more CHANGES → the question.
Config (`test/phase5c-checks.test.js`): `prGate.router` validated (`false` or the object; a bad glob or a negative
  number refused naming the key).
Docs (`test/docs-neutral.test.js`): the security-reviewer and both lens rules name no project path; no agent text
  writes "Ruling:" steps or names the light path; no agent, skill or rule text says "50 changed lines", "over 50"
  or "20 lines" (#286).
Rules (unit, `test/work-router.test.js`): risky wins over tiny, glob edge cases (backslashes, case), rounds grouped
  by SHA, the question cut at 2000 code points.
Test files: `test/journeys/work-router.test.js`, `test/work-router.test.js`, `test/phase5c-checks.test.js`,
  `test/docs-neutral.test.js`, `test/phase4-tests-first.test.js` (light-path tests move to tiny),
  `test/journeys/update.test.js` (the format 5 step)
The real run: through Claude Code in this repository: one docs story on the tiny route (one haiku review), one risky
  story (four reviewers in parallel, the security-reviewer's report read), and one forced third CHANGES in Away on a
  throwaway story; the router's own first ship follows its `## First real run` (a stale-branch test).

## Status

Specced 28-11 from the owner's decisions on #300's log (14:44) and the seven answers (21:01); #290 folds in.
Spec review round 1 (28-11): five gaps, all settled with the owner's answers (21:34) and the writer's choices above;
#286 and #67 fold in. Round 2 (28-11): config format 5 after #313 part 2, the Depends on line, `story answer`
and `rounds()` in `route.js`. Rebased on #313 part 2 (merged). Part 1 tests first: the commit "Tests first: #300
work router part 1 (failing)" (Route journeys 1-10, the config, the docs and the route-rule tests). Part 1 built
(29-11): `route.js`, `config-router.js`, card save and triage `--route`, config format 5, the texts; a format 4 file
is read as migrated until its update. The merge train's read (`train.js`) waits for Part 3.
Part 2 (#310, 29-11): `agents/security-reviewer.md` built, `notice.md` names it on the risky route, the agent is in the
phase 4b agent list and the README; its real risky run is the hand-off's brief, read by the main conversation.
