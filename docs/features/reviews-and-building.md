# Reviews and building
Covers: scripts/codex/

How a story goes from an idea to a reviewed commit: spec, job card, builder or Codex, reviewers, verdicts. What the
merge then asks of it: [ship and merge](ship-and-merge.md). Lanes and the builder's end check: [checks](../checks.md).
The working steps are the product's own texts: rules `feature-spec`, `review-buckets`, `agent-reports`, `design-probe`;
skills `feature-build`, `orchestrate`, `codex`, `extend`. File names without a folder are in `scripts/story/`.

## Main rules

1. Nothing is built before another agent read the spec and you said yes.
2. A failing test is saved before the code; the order of the commits proves it.
3. Nobody approves their own work, and risky work also gets a security review.
4. Reviewers stop a change only for what normal use would hit or a safety hole; the rest is a note.
5. After two failed rounds of fixes, you decide.

## Spec before build

| Rule | Held by |
|---|---|
| A feature, or a fix that changes how something works, gets deep question rounds before its spec (or your saved words), with no limit, until nothing is open; no spec writer starts without them, and unattended no build | `spec-ready.js` `firstRound`, `scripts/hooks/start-list.js` |
| Then draft, critic, your yes; a finding that changes what you get is its own round first. No spec is written ahead of the story's turn or the night's preparation. A story with one way only gets one line instead | rule `feature-spec` |
| Card save, card brief and the start of a test-writer, builder or Codex job ask: a spec, its critic, an answer per finding, your yes, unchanged `## Spec values` (tests-first kinds; not the tiny route) | `spec-ready.js` |
| Only the main conversation writes your yes (`story spec-ready <id> --agreed`, `--unattended`) | `spec-agree.js`, `scripts/hooks/fact-guard.js` |
| A spec is stale after merges in its area or changed values: compare (`--changes`), then `--still-right "<why>"` or new rounds | `stale-specs.js` |
| Unattended (Away), a risky story starts only with your own yes | `spec-ready.js` `riskyHeld` |
| Every gate that stops a start is listed at once (`story can-start <id> --as <role>`); `story card save <id> <card.md> --check` lists what a card lacks and saves nothing | `scripts/hooks/start-list.js`, `card-list.js` |
| A saved card keeps the files of earlier cards, which a spec with `## Parts` still claims; `story card save <id> <card.md> --replace` forgets them, so the new card names all the story's files | `cards.js` |
| One critique and one yes cover every story the spec's first heading lists side by side, `(#12, #13)` | `spec-heading.js`, `specs.js` |
| Your yes fills an empty Done when from the spec's `Done when:` head line, else the first sentence of `Goal:` | `spec-parts.js` |

## Who builds

| Case | Builder |
|---|---|
| Small change (the one rule: step `no-spec`, `workflow-map-steps.js`) | no spec, one reader |
| Normal | `trickster:builder`: failing tests first, then code |
| Risky route (one core list, `scripts/lib/risky-list.js`, plus your own paths) | `trickster:test-writer` writes the tests, then the builder |
| `builders` 0 | the main conversation |
| Codex on and the kind allowed | Codex, from the same job card |
| Tiny route (docs only, or at most 20 lines; never a risky path, `CLAUDE.md` or `AGENTS.md`) | one builder, then one card review |
| Text only in a `docs` or `chore` story | the main conversation, then one reader |

- One card shape, checked at save; the spec is linked, never copied (`card-shape.js`, skill `orchestrate`, `job-card.md`).
- The order of the commits proves the test came first; the `tests-written` fact is recorded, never a condition. A part's tests
  are committed when that part starts.
- A hotfix's steps: `trickster next hotfix`.
- A branch of only tests, or only documents under `docs/`, needs no failing test (`scripts/checks/feature-tests.js`).
  A `docs` or `chore` story that holds code counts as a fix.
- A story may start on top of an unmerged one (`story set <id> --after <other>`, branched from it); its ship waits for that merge (`on-top.js`).
- A changed file that an area page covers needs that page's new line in the same branch, or a commit line
  `Area: none, <why, 4 words or more>` (`scripts/checks/area-pages.js`; knob `docs.fold`: `on`, `ask`, `off`).
- Old tests are named in the spec and settled in the same commit; a call of something `gone` is refused before the push
  (`scripts/checks/old-tests.js`).
- Where GitHub checks, no agent or main conversation runs the whole suite on this PC (`wideRun`, `scripts/hooks/wide-run.js`).
- Agents per kind, their model, effort and number come from the work profile; effort is never above medium
  (`scripts/hooks/agent-slots.js`).

## Codex

| Rule | File in `scripts/codex/` |
|---|---|
| `codexNever` lists the job kinds Codex refuses: `screen`, `prompts`, `risky` (default all three; first match wins) | `kinds.js` |
| Read the diff before collect: collect runs the job's tests and code on this PC, without a sandbox | skill `codex` |
| Collect wants the job's own tests red before the code and green after, on approved lanes of the job's tree | `collect.js` |
| The branch may have moved: taken when the job and the branch changed different files, else refused with the way out | `moved.js` |
| A red test in a file neither side owns is excused only where GitHub checks and it was red before the job; then no automatic ship | `excused.js` |
| A running or just-active local agent on the story blocks collect | `collect.js` |
| Codex reviews (`codexReviews`, empty by default; card, security): run by the main conversation or a terminal, read-only, pinned sha and prompt; a branch that touches reviewer or gate code cannot review itself | `review.js` |

## Who reviews

| Reviewer | Asked for |
|---|---|
| `spec-reviewer` (the one spec reader: findings, attacks, cases no test covers) | every spec, before your yes |
| `card-reviewer` | every build, unless the check profile's review is `none` and nothing else asks |
| one reader only | a short change (text only, at most `shortLines`: 150, `shortLines` 0 turns it off): the security reviewer if a steering text changed, else the card reviewer (`scripts/checks/short-path.js`) |
| `security-reviewer` (built code only) | a risky route or file, a text that steers agents, or a card reviewer's call |
| `ux-reviewer` | a screen change, before the other reviewers |
| a project's own agent with result `stop` | a change under its `files` (read from the base; it can only add a stop) |

- A reviewer starts on the pushed head beside the check, in its own copy of that sha (`scripts/hooks/review-gate.js`).
- An APPROVED counts only once the check at its sha is green; until then it is held, never lost.
- Only `trickster verdict <APPROVED|CHANGES> --sha <full head sha>` records a verdict, and only a reviewer agent
  (`scripts/story/verdict.js`). A stop without one is a note, not a round.
- The head is read from the PR's own ref, GitHub second; unread approves nothing.
- A hand-back is saved and the next round's reviewer is told where (newest 3).
- A report's facts that could not be recorded are told to the main conversation, never dropped;
  `story refact <id>` records a true one.

## Findings and rounds

- Blocking or low (rule `review-buckets`). Only lows: APPROVED.
- Each low is answered before the merge: an idea or `drop <reason>`; a risk is never dropped.
- A bug class seen again needs `--design-fix` from round 2.
- After two fix rounds a question on the story holds every start and the merge: `more` or `accept`.
  Unattended, one answer per story and night; over open security CHANGES only `more`, while away.
  To split, file a follow-up idea (`story idea … --from <id>`). To stop, `story end <id> dropped` (or "Close as not
  doing") closes the question with no ruling; close the pull request by hand.
  The question closes by itself when every role that said CHANGES approved one later head.
- A red check and CHANGES on one head are one round.
