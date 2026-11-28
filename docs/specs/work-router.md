<!-- template: spec -->
# Feature spec: the work router (story #300) and the security-reviewer (story #310)

Feature: each story gets a review route, `tiny`, `normal` or `risky`, picked automatically from its card's Files
  and overridden by the owner; the route decides which reviewers run. Fix loops stop after 2 fix rounds: a third
  CHANGES becomes a question to the owner (attended) or parks the story with that question (Away). The
  `trickster:security-reviewer` agent (#310) is the first reviewer only the risky route runs.
Goal: review effort fits the risk. Today a one-line docs fix and a change to the merge code get the same single
  card-reviewer; fix loops have no hard stop a tool enforces.
Who: the main conversation (triage, card save, starts the reviewers), the owner (overrides the route, answers the
  round-cap question), the reviewers, the agent-stop hook (writes reports and the round-cap question).
Flow:
  1. Triage (skill `triage`, the sweep round of orchestrate `list.md`): each accepted story shows its proposed route
     with its reason ("risky: scripts/ship/merge.js"); no card yet → "route: at card save". The owner may pick
     another route in the same round; that pick is stored with `by: owner`.
  2. `trickster story card save <id> <card.md>` computes the route from the card's Files and Build (Spec values),
     stores it on the story unless the owner picked one, and prints `#<id> route <route>: <reason>`. A risky card
     without `## First real run` is refused (Spec values).
  3. Build as today (normal chain or light path, spec `light-path.md`; the route does not change who writes tests).
  4. Review by route, all reviewers of a round in parallel on the same head SHA:
     - tiny: one `trickster:card-reviewer` started with the small model (`model: haiku`) and the brief line
       `Route: tiny`: the diff and the changed files' lanes only. The merge gate's audit still runs.
     - normal: today's chain, unchanged (card-reviewer; the ux-reviewer when `ui.uxReviewer` and a screen change).
     - risky: the card-reviewer, the security-reviewer, a Windows/process lens review and a performance lens review
       (#270); the ux-reviewer only for a screen change (rule `feature-spec`, "Screen comparison").
  5. Each reviewer ends with its verdict line; the agent-stop hook writes one `report` log entry per reviewer. The
     round's verdict: BLOCKED if any is BLOCKED, else CHANGES if any is CHANGES, else APPROVED. The `approved` fact
     (and auto-ship) waits until every reviewer of the route reported APPROVED on the same SHA.
  6. CHANGES → the findings word for word to the same builder (a fix round), re-reviewed by the same route.
  7. A third CHANGES (after 2 fix rounds): no third fix round. The hook adds a `question` step with the open findings:
     - attended: the needs-you line and one question-tool round to the owner;
     - Away: the same question step; the Away plan skips the story (stage stays Review) and the night moves on.
  8. A reviewer of a tiny route whose diff is over the line limit or adds a risky file or a process start writes the
     finding `route up: <route>: <reason>`; the main conversation re-routes and the next round runs the new reviewers.
Who can do what: the route is computed by `card save`; only the main conversation sets it by hand (`--route`, an
  agent's `TRICKSTER_AGENT` call refused); moving a story down from risky needs the owner's decision (a `decision`
  log entry, its `source` the owner's message). An agent may only route up (a finding). Only the owner answers the
  round-cap question.
Created / changed: story field `route` (`{ path, by, why }`); the `question` step from the hook; `report` entries
  gain the lens (`role` `card-reviewer/performance`); a new agent file `agents/security-reviewer.md`; two lens rules;
  card section `## First real run` (risky only); texts in agents, skills and rules below.
Ends / cleanup: the route lives with the story; the question step ends when answered; nothing else is created.
Settings: `prGate.router` (default below); `false` turns the router off: every story normal, the round cap kept.
Notifications: the orchestrate story line names the route; the round-cap question is a needs-you line; the
  session hand-off lists parked-by-cap stories under Needs you.
Touches: `scripts/story/cards.js` (`saveCard`, `gateRefusal`, `lightPathRefusal`'s line count reused),
  `scripts/story/cli-cards.js` (`--route`), `scripts/hooks/agents-status.js` (verdict lines, the question step),
  `scripts/story/facts.js` (`approved` per route), `scripts/ship/auto-ship.js` (waits for every reviewer),
  `scripts/story/needs-you.js` (`awayPlan` skips an open question), `scripts/story/orchestrate.js` (route in the
  line), `scripts/lib/config.js`, `scripts/lib/migrations.js`; agents `card-reviewer`, `ux-reviewer`, new
  `security-reviewer`; skills `orchestrate` (`notice.md`, `job-card.md`, `list.md`), `triage`; rule `feature-spec`;
  spec `light-path.md` (orthogonal), story #290 (risk level, same signal: see Open questions), story #270 (the
  performance lens's checklist); `docs/specs/trickster.md` Status; `README.md`.
Reuse: `lightPathRefusal` (`scripts/story/cards.js`) for the Build's changed-line count and the Files matcher
  (`lightFile`); `LIGHT_EXCLUDED` + `runtime.protected` as the core of the risky list; the typed `report`, `question`
  and `decision` entries of spec `self-maintaining-stories.md`; the card-reviewer's `numstat` count of the light
  path; `FAILURE_REFUSAL`'s pattern for the `## First real run` refusal; the Agent tool's `model` override for the
  cheap reviewer (no new tiny agent). Search: no route, lens or round counter exists today.
  From comparable tools: GitHub CODEOWNERS (paths pick reviewers), Google's small-CL
  guidance (size picks the depth, never the gates), the `size/XS` labels of large projects.
Not included: changing a safety gate or the merge gate's audit; Codex-side reviewers; a risk score (that is #290);
  the performance checklist's content (that is #270; this spec only runs it on the risky route).
Open questions: listed at the end.

## Spec values

- Route rule, first match wins, applied to the card's `## Files` paths and its `## Build`:
  1. risky: any Files path matches `LIGHT_EXCLUDED`, `runtime.protected` or `prGate.router.riskyPaths`.
  2. tiny: every Files path matches `prGate.router.tinyPaths`, or the Build expects fewer than `tinyMaxLines` (20)
     changed lines outside tests (the light path's count, `cards.js:123`).
  3. normal: everything else, and every card whose Files are empty.
- Defaults: `prGate.router: { tinyMaxLines: 20, tinyPaths: ["docs/**", "*.md"], riskyPaths: [".github/workflows/**",
  ".githooks/**", ".husky/**", "**/hooks/**", "**/install/**", "**/*install*.*", "**/*auth*", "**/*secret*",
  "**/*permission*"] }`. A project adds paths (this repo: its merge, install and update code); the core entries
  are never removed by a project (as `LIGHT_EXCLUDED`). Product Markdown (`agents/**`, `skills/**`, `rules/**`) is
  not tiny by default.
- Reason text: `risky: <first matching path>`, `tiny: docs/config only`, `tiny: <n> lines`, `normal`; `owner: <why>`.
- `card save --route tiny|normal|risky` (main conversation): stored `by: owner`; later `card save` keeps it.
  `--route` lower than the computed route on a risky card without a `decision` entry since the last card save is
  refused: `#<id> is risky (<path>): record the owner's decision first (trickster story log <id> --kind decision)`.
- Round counting: a round is the set of `report` entries on one SHA after the latest card save; its verdict as in
  Flow 5. Fix rounds = CHANGES rounds before the latest. The hook acts when a round's verdict is the third CHANGES;
  a re-route or a new card save does not reset the count; the owner's answer allows exactly one more fix round.
- The question step text: `Round cap: #<id> still CHANGES after 2 fix rounds. Open findings: <file:line problem>; …`
  up to 2000 code points; longer → the first findings and `more: <hand-off path>`. It replaces the card-reviewer's
  "Ruling: …" steps.
- Verdict line, with the lens: `verdict: APPROVED|CHANGES|BLOCKED sha=<sha> [lens=<name>]`; `report.role` =
  `<agent>` or `<agent>/<lens>`. Required roles per route: tiny `card-reviewer`; normal `card-reviewer` (+
  `ux-reviewer` when it runs today); risky `card-reviewer`, `security-reviewer`, `card-reviewer/windows-process`,
  `card-reviewer/performance` (+ `ux-reviewer` on a screen change).
- Lens reviews: the card-reviewer with the brief line `Lens: <name>`, reading only `trickster rule rule:lens-<name>`
  and the diff; one quality verdict, no spec verdict. Rules `rules/lens-windows-process.md` (paths compared through
  realpath, argument arrays, children stopped, `process.exitCode`, temp paths with spaces and non-ASCII, removal
  that retries) and `rules/lens-performance.md` (#270's checklist; until #270 is built, the dashboard's web items).
- `## First real run` (risky cards): how the first run on real state is made safe: a dry run, a stale-branch test (a
  branch behind its base) or a fresh temp project; missing → `A risky card needs ## First real run: a dry run, a
  stale-branch test or a fresh temp project, before the first run on real state`.
- Security-reviewer (#310), `agents/security-reviewer.md`, read-only, tools as the card-reviewer, `model: sonnet`,
  `effort: medium`. Input: the card, the branch. Checks, each a finding with file:line: hooks (what runs
  unasked, a bypass, an exit code that lets a refused action through); process starts (a shell string, `shell:
  true`, a program name from config or user input run unapproved, children left alive); allow lists (permissions
  widened, deny lists shortened, an approval skipped); secrets (in logs, URLs, test fixtures, the diff); paths (links
  followed, traversal out of the project, tests touching the real home). A finding that weakens a safety gate is
  must-fix. Report: rule `agent-reports`, 8 lines, the verdict line last.

## Test plan

Parts, one PR each, in order:
- Part 1, the route (#300): rule, `card save`/`--route`, config, migration, triage and orchestrate lines.
  Done when: Route journeys 1-7 and the config tests pass; `story show` prints the route with its reason.
- Part 2, the security-reviewer (#310): the agent file and its docs. Done when: the docs tests pass and one real
  risky review in this repo returns a report with file:line findings or APPROVED and its verdict line.
- Part 3, reviewers by route and the round cap (#300): verdict lines with lens, `approved` per route, auto-ship
  wait, the question step, `awayPlan`, lens rules, agent and skill texts. Done when: Rounds journeys 1-5 pass and
  the real run below is done.
Journeys through the CLI, each in a temp project whose path has spaces and non-ASCII letters (`Prøjekt tëst ü`),
every child stopped, removal retried:
Route (`test/journeys/work-router.test.js`):
  1. A card whose Files are `docs/guide.md` → `card save` prints `route tiny: docs/config only`; `story show` has it.
  2. A card naming `scripts/ship/x.js` with `## First real run` → `route risky: scripts/ship/x.js`.
  3. Refused: the same risky card without `## First real run` → the refusal text, nothing saved.
  4. A code card whose Build says `12 changed lines` → tiny; `40 changed lines` → normal.
  5. Owner override: `--route normal` on a docs card → kept by the next `card save`; `--route tiny` on a risky card
     without a decision → refused with the text; after `story log --kind decision` → saved `by: owner`.
  6. Refused: `--route` with `TRICKSTER_AGENT` set → refused, the route unchanged.
  7. `prGate.router: false` → every card normal; the round cap still applies.
Rounds (`test/journeys/work-router.test.js`, the agent-stop hook fed fake reports):
  1. Risky story, three of four reviewers APPROVED on one SHA → no `approved` fact, no auto-ship; the fourth →
     `approved` once.
  2. CHANGES, CHANGES, CHANGES on three SHAs → one `question` step with the findings, a needs-you line; no fourth
     brief is offered by `orchestrate`.
  3. Away: the same → the story stays in Review, `awayPlan` skips it and plans the next story.
  4. The owner answers → one more round allowed; a fourth CHANGES → a new question.
  5. Race: two reviewers' reports for the same SHA in the same second → one round, one verdict, at most one question.
Config and migration (`test/phase5c-checks.test.js`): `prGate.router` validated (`false` or the object; a bad glob
  or a negative number refused naming the key); a story store without `route` → read as computed at card save;
  in-flight cards without a route → normal; the migration step rewrites no config.
Docs (`test/docs-neutral.test.js`): the security-reviewer and both lens rules name no project path; the
  card-reviewer text no longer writes "Ruling:" steps.
Rules (unit, `test/work-router.test.js`): the route rule's order (risky wins over tiny), glob edge cases (Windows
  backslashes, case), the round grouping by SHA, the question text cut at 2000 code points.
Test files: `test/journeys/work-router.test.js`, `test/work-router.test.js`, `test/phase5c-checks.test.js`,
  `test/docs-neutral.test.js`
The real run: through Claude Code in this repository: one docs story on the tiny route (one haiku review), one
  risky story (four reviewers in parallel, the security-reviewer's report read), and one forced third CHANGES in Away
  on a throwaway story; the first real run of the router's own ship follows its `## First real run` (a stale-branch
  test, as the merge train's first run on 28-11 should have).

## Status

Specced 28-11 from the owner's decisions on #300's log (28-11 14:44) and #310's title; spec Q&A on the open
questions below, then the spec review. Nothing built.

Open questions:
1. Triage runs before a card exists: is the route proposed at triage only when the owner names one, and otherwise
   computed at card save (this spec's default), or should triage guess from the story text?
2. Windows/process and performance: lens briefs to the card-reviewer (this spec's default, no new agent) or their
   own agents like the security-reviewer?
3. #290 (risk level): does the risky route replace #290's High, or does #290's High force the risky route (and the
   merge train's "a High-risk PR alone" read the route)?
4. The owner's answer to the round-cap question: one more fix round (default), or answer options (another round,
   accept as is with later steps, split, drop)?
5. Which config files count as tiny by default ("docs/config only"): none beyond `docs/**` and root `*.md` (this
   spec's default, since config holds the gates), or a named list?
6. Does the tiny route also imply the light path (one builder writes the tests), or stay independent (default)?
7. The security-reviewer's model and effort: `sonnet`/`medium` like its peers (default), or stronger for risky work?
