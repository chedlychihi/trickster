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

## Agreed to go (28-12)

Still in the product; the removal story takes them out and deletes this list.

- The second spec read (`Pass: builder`, the `refinement` knob) and the security reviewer's spec pass.
- The tiny route, the direct path and the short path, as three separate ways.
- The two lens reviews and `trickster:module-reviewer`.
- The recorded `tests-written` line as a gate.
- Round-cap answers `split` and `drop`; `review.fixRounds`.
- The `probe:` report lines and `designProbe.kinds`.
- `specReady`, `staleSpecs`, `specCases`; `codexPromptPaths`.
- Instead: one spec reader, who also lists the attacks (the security review of the built code stays); one small-change
  rule (small or text-only and not risky: no spec, one reader).
- Not going (29-12): the risky list stays, with the same files, and moves to one place; the code reviewer may still call
  the security reviewer.

## Spec before build

| Rule | Held by |
|---|---|
| A feature, or a fix that changes how something works, starts with a first round of 1 to 3 questions (or your saved words); no spec writer starts without it, and unattended no build | `spec-ready.js` `firstRound`, `scripts/hooks/start-list.js` |
| Card save, card brief and the start of a test-writer, builder or Codex job ask: a spec, its critic, an answer per finding, your yes, unchanged `## Spec values` (tests-first kinds; not the tiny route) | `spec-ready.js` |
| Only the main conversation writes your yes (`story spec-ready <id> --agreed`, `--unattended`) | `spec-agree.js`, `scripts/hooks/fact-guard.js` |
| A spec is stale after merges in its area or changed values: compare (`--changes`), then `--still-right "<why>"` or a new round | `stale-specs.js` |
| Unattended, a risky story starts only in a night run and only with your own yes; in Away it does not start | `spec-ready.js` `riskyHeld` |
| Every gate that stops a start is listed at once (`story can-start <id> --as <role>`); `story card save <id> <card.md> --check` lists what a card lacks and saves nothing | `scripts/hooks/start-list.js`, `card-list.js` |
| One critique and one yes cover every story the spec's first heading lists side by side, `(#12, #13)` | `spec-heading.js`, `specs.js` |
| Your yes fills an empty Done when from the spec's `Done when:` head line, else the first sentence of `Goal:` | `spec-parts.js` |

## Who builds

| Case | Builder |
|---|---|
| Normal | `trickster:builder`: failing tests first, then code |
| Risky route | `trickster:test-writer` writes the tests, then the builder |
| `builders` 0 | the main conversation |
| Codex on and the kind allowed | Codex, from the same job card |
| Tiny route (docs only, or at most 20 lines; never a risky path, `CLAUDE.md` or `AGENTS.md`) | one builder, then one card review |
| Text only in a `docs` or `chore` story | the main conversation, then one reader |

- One card shape, checked at save; the spec is linked, never copied (`card-shape.js`, skill `orchestrate`, `job-card.md`).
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
| `spec-reviewer` (critic) | every spec, before your yes |
| `card-reviewer` | every build, unless the check profile's review is `none` and nothing else asks |
| one reader only | a short change (text only, at most `shortLines`: 150, at night 0): the security reviewer if a steering text changed, else the card reviewer (`scripts/checks/short-path.js`) |
| `security-reviewer` | a risky route or file, a text that steers agents, or a card reviewer's call |
| `ux-reviewer` | a screen change, before the other reviewers |
| a project's own agent with result `stop` | a change under its `files` (read from the base; it can only add a stop) |
| lens pair, `module-reviewer` | at the end of a batch; on your word |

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
- After two fix rounds a question on the story holds every start and the merge: `more`, `accept`, `split`, `drop`.
  Unattended, one answer per story and night, never `drop`; over open security CHANGES only `more`, in a night run.
- A red check and CHANGES on one head are one round.
