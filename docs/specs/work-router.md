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
       `Route: tiny`: the diff and the changed files' lanes only. The merge gate's audit still runs.
     - normal: today's chain, unchanged (card-reviewer; the ux-reviewer when `ui.uxReviewer` and a screen change).
     - risky: the card-reviewer, the security-reviewer, and two card-reviewer lens briefs, `Lens: windows-process`
       and `Lens: performance` (#270); the ux-reviewer only on a screen change (rule `feature-spec`).
  5. Each reviewer ends with its verdict line; the agent-stop hook writes one `report` log entry per reviewer. The
     round's verdict: BLOCKED if any is BLOCKED, else CHANGES if any is CHANGES, else APPROVED. The `approved` fact
     (and auto-ship) waits until every reviewer of the route reported APPROVED on the same SHA.
  6. CHANGES → the findings word for word to the same builder (a fix round), re-reviewed by the same route.
  7. A third CHANGES (after 2 fix rounds): no third fix round. The hook adds a `question` step with the open
     findings and four answers (Spec values): attended → the needs-you line and one question-tool round; Away → the
     same step, the Away plan skips the story (stage stays Review) and the night moves on.
  8. A tiny-route reviewer whose diff is over the line limit, or adds a risky file or a process start, writes the
     finding `route up: <route>: <reason>`; the main conversation re-routes and the next round runs the new reviewers.
Who can do what: `card save` computes the route; only the main conversation sets one by hand (`--route`; a call with
  `TRICKSTER_AGENT` is refused); moving a story down from risky needs the owner's `decision` log entry. An agent may
  only route up (a finding). Only the owner answers the round-cap question.
Created / changed: story field `route` (`{ path, by, why }`); the `question` step from the hook; `report.role` gains
  the lens (`card-reviewer/performance`); `agents/security-reviewer.md`; rules `lens-windows-process`,
  `lens-performance`; card section `## First real run` (risky); the light path's `--path light`, `prGate.lightPath`
  and card `path` replaced (migration, parts file).
Ends / cleanup: the route lives with the story; the question step ends when answered; nothing else is created.
Settings: `prGate.router` (Spec values); `false` turns the router off: every story normal, the round cap kept.
Notifications: the orchestrate story line names the route; the round-cap question is a needs-you line; the
  session hand-off lists cap-parked stories under Needs you; a risky PR shows `Route: risky` before merge.
Touches: `scripts/story/cards.js` (`saveCard`, `gateRefusal`, `lightPathRefusal` becomes the route rule),
  `scripts/story/cli-cards.js` (`--route`), `scripts/hooks/agents-status.js` (verdict lines, the question step),
  `scripts/story/facts.js` (`approved` per route; `tests-written --by builder` on tiny), `scripts/ship/auto-ship.js`
  (waits for every reviewer), `scripts/story/needs-you.js` (`awayPlan` skips an open question), the merge train
  (its "High-risk PR alone" reads `route.path === "risky"`), `scripts/story/orchestrate.js`, `scripts/lib/config.js`,
  `scripts/lib/migrations.js`; agents `card-reviewer`, `builder`, `test-writer`, `ux-reviewer`, new
  `security-reviewer`; skills `orchestrate` (`notice.md`, `modes.md`, `job-card.md`, `list.md`), `triage`; rule
  `feature-spec`; specs `light-path.md` (superseded note), `merge-train.md`; #290 (folded in), #270 (the lens's
  checklist); `docs/specs/trickster.md` Status; `README.md`.
Reuse: `lightPathRefusal` and `lightFile` (`scripts/story/cards.js`) for the Build's line count and the Files
  matcher; `LIGHT_EXCLUDED` + `runtime.protected` as the core of the risky list; the typed `report`, `question` and
  `decision` entries of spec `self-maintaining-stories.md`; `FAILURE_REFUSAL`'s pattern for `## First real run`;
  the Agent tool's `model` override for the cheap reviewer (no new tiny agent); `resolve.js` for drop and the
  triage split for split. Search: no route, lens or round counter exists today. From comparable tools: GitHub
  CODEOWNERS (paths pick reviewers), Google's small-CL guidance (size picks the depth, never the gates), the
  `size/XS` labels of large projects.
Not included: changing a safety gate or the merge gate's audit; Codex-side reviewers; a numeric risk score; the
  performance checklist's content (#270; this spec only runs it on the risky route).
Open questions: none (the owner answered all seven, 28-11, on #300's log).

## Spec values

- Route rule, first match wins, on the card's `## Files` paths and its `## Build`:
  1. risky: any Files path matches `LIGHT_EXCLUDED`, `runtime.protected` or `prGate.router.riskyPaths`.
  2. tiny: every Files path matches `prGate.router.tinyPaths`, or the Build expects fewer than `tinyMaxLines` (20)
     changed lines outside tests (`cards.js:123`'s count).
  3. normal: everything else, and every card whose Files are empty.
- Defaults: `prGate.router: { tinyMaxLines: 20, tinyPaths: ["docs/**", "*.md"], riskyPaths: [".github/workflows/**",
  ".githooks/**", ".husky/**", "**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*",
  "**/*permission*"] }`. tiny paths are `docs/**` and root `*.md` only, no config file (owner 28-11). A project adds
  risky paths (this repo: its merge, install and update code); core entries are never removed (as `LIGHT_EXCLUDED`).
- Reason text: `risky: <first matching path>`, `tiny: docs only`, `tiny: <n> lines`, `normal`, `owner: <why>`.
- Owner pick: at triage (`story triage … --route <r>`) or `card save --route tiny|normal|risky` (main conversation),
  stored `by: owner`, kept by later card saves. Below the computed risky without a `decision` entry since the last
  card save → refused: `#<id> is risky (<path>): record the owner's decision first (trickster story log <id> --kind
  decision)`.
- Rounds: a round is the set of `report` entries on one SHA after the latest card save; its verdict as in Flow 5.
  The hook acts on the third CHANGES round; a re-route or a new card save does not reset the count.
- The round-cap question: `Round cap: #<id> still CHANGES after 2 fix rounds. Open findings: <file:line problem>; …`
  (up to 2000 code points; longer → the first findings and `more: <hand-off path>`), answers (owner 28-11):
  - one more round: exactly one more fix round; a further CHANGES asks again;
  - accept as is: each open finding becomes a `todo` step on the story (the 10-step cap applies: over it, the rest
    go to a new story), then the round counts as APPROVED for the gate (`approved` fact `via: forced`, the reason);
  - split: the open findings go to a new story (triage's split), this story's round counts as accepted as above;
  - drop: the story is resolved `wont-do` with the findings in its log; the branch is left for the owner.
  The question replaces the card-reviewer's "Ruling: …" steps.
- Verdict line: `verdict: APPROVED|CHANGES|BLOCKED sha=<sha> [lens=<name>]`; `report.role` = `<agent>` or
  `<agent>/<lens>`. Required roles: tiny `card-reviewer`; normal `card-reviewer` (+ `ux-reviewer` when it runs
  today); risky `card-reviewer`, `security-reviewer`, `card-reviewer/windows-process`, `card-reviewer/performance`
  (+ `ux-reviewer` on a screen change).
- Lens briefs, the security-reviewer's checks and the light-path replacement: parts file.
- `## First real run` (risky cards): how the first run on real state is made safe: a dry run, a stale-branch test (a
  branch behind its base) or a fresh temp project. Missing → `A risky card needs ## First real run: a dry run, a
  stale-branch test or a fresh temp project, before the first run on real state`.

## Test plan

Parts, one PR each, in order:
- Part 1, the route (#300, #290): rule, `card save`/`--route`, triage pick, config, migration of the light path,
  orchestrate line, the merge train's read. Done when: Route journeys 1-8 and the config tests pass.
- Part 2, the security-reviewer (#310). Done when: the docs tests pass and one real risky review in this repo
  returns a report with file:line findings or APPROVED and its verdict line.
- Part 3, reviewers by route and the round cap (#300): verdict lines with lens, `approved` per route, auto-ship
  wait, the question and its answers, `awayPlan`, lens rules, texts. Done when: Rounds journeys 1-6 pass and the
  real run below is done.
Journeys through the CLI, each in a temp project whose path has spaces and non-ASCII letters (`Prøjekt tëst ü`),
every child stopped, removal retried:
Route (`test/journeys/work-router.test.js`):
  1. Files `docs/guide.md` → `card save` prints `route tiny: docs only`; `story show` has it; `card brief` needs no
     `tests-written` fact; `tests-written --by builder` recorded.
  2. Files `scripts/ship/x.js` with `## First real run` → `route risky: scripts/ship/x.js`.
  3. Refused: the same risky card without `## First real run` → the refusal text, nothing saved.
  4. A code card whose Build says `12 changed lines` → tiny; `40 changed lines` → normal; a `config.json` → normal.
  5. Owner pick at triage `--route normal` → kept by `card save`; `--route tiny` on a risky card without a decision
     → refused; after `story log --kind decision` → saved `by: owner`.
  6. Refused: `--route` with `TRICKSTER_AGENT` set → refused, the route unchanged.
  7. `prGate.router: false` → every card normal; the round cap still applies.
  8. Migration: a store with a `path: "light"` card and `prGate.lightPath` → the card reads `route tiny`, the key
     dropped; `--path light` → saved as `--route tiny`.
Rounds (same file, the agent-stop hook fed fake reports):
  1. Risky story, three of four reviewers APPROVED on one SHA → no `approved` fact, no auto-ship; the fourth →
     `approved` once.
  2. CHANGES on three SHAs → one `question` step with the findings, a needs-you line; no fourth brief offered.
  3. Away: the same → the story stays in Review, `awayPlan` skips it and plans the next story.
  4. Answers: one more round → a fourth CHANGES asks again; accept → one `todo` per finding and `approved`
     `via: forced`; split → a new story with the findings; drop → resolved `wont-do`.
  5. Race: two reviewers' reports for one SHA in the same second → one round, one verdict, at most one question.
  6. The merge train: a risky PR rides alone; a tiny one batches.
Config (`test/phase5c-checks.test.js`): `prGate.router` validated (`false` or the object; a bad glob or a negative
  number refused naming the key).
Docs (`test/docs-neutral.test.js`): the security-reviewer and both lens rules name no project path; no agent text
  writes "Ruling:" steps or names the light path.
Rules (unit, `test/work-router.test.js`): risky wins over tiny, glob edge cases (backslashes, case), rounds grouped
  by SHA, the question cut at 2000 code points.
Test files: `test/journeys/work-router.test.js`, `test/work-router.test.js`, `test/phase5c-checks.test.js`,
  `test/docs-neutral.test.js`, `test/phase4-tests-first.test.js` (light-path tests move to tiny)
The real run: through Claude Code in this repository: one docs story on the tiny route (one haiku review), one risky
  story (four reviewers in parallel, the security-reviewer's report read), and one forced third CHANGES in Away on a
  throwaway story; the router's own first ship follows its `## First real run` (a stale-branch test).

## Status

Specced 28-11 from the owner's decisions on #300's log (14:44) and the seven answers (28-11); #290 folds in. Next:
the spec review, then Part 1's tests first. Nothing built.
