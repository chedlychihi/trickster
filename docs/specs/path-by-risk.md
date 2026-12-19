<!-- template: spec v4 -->
# A change's path is sized by its risk (#1089)

Goal: fewer hours from the owner's yes to live. A small change stops paying the strict path, and no risky change loses a review.

## Root cause
Routes (tiny, normal, risky) and profiles (quick, standard, strict) exist, but four things make small changes slow:
1. Any change of `trickster.config.json` forces strict and needs a story and a security review, also the version
   number an update writes (PR 539 on 19-12: a story, a card, a spec, three reviewers, one red lane).
2. `merge` names one missing approval at a time (security, then isolation), and only then shows a red lane.
3. Every new commit voids every approval, so a test or docs fix starts all reviewers again.
4. Looks changes get security passes nobody asked a gate for (#1020: three, mostly on CSS).

## Behaviour
A. **Update chore.** A PR whose whole diff is `trickster.config.json`, and whose parsed file equals the base's file run
   through the migration and repair steps, needs no story and no reviewer. It merges on the required CI run. Anything
   else in the diff, one other value, or an unread base: strict, as today.
B. **All refusals at once.** `merge` lists every missing approval and every red required check in one refusal.
C. **Approvals carry over a harmless delta.** An APPROVED at an earlier head counts at the new head when every file
   changed since is under `test/**` or `docs/**`, or is a `*.md` other than CLAUDE.md and AGENTS.md, and none is on the
   risky list. The card-reviewer's approval does not carry over a change under `test/**` that removes or edits a line.
D. **Looks only.** A diff of CSS, pictures, docs and the built dashboard assets alone starts one card-reviewer and no
   other reviewer. The orchestrator rule says so; no gate asks for more.

Unchanged: hooks, gates and risky paths keep today's reviews; tests first; required CI; the owner's Look OK.
Threat model: a sloppy agent. A rule that cannot read the diff or the base falls back to today's strict path.

## Use cases
- An update writes the new config number. → Spec value 1
- An agent slips a changed lane command into that PR. → Spec value 1
- Two approvals are missing and a lane is red. → Spec value 2
- A red docs lane is fixed by one line in a test after all reviewers approved. → Spec value 3
- A CSS-only screen change. → Spec value 4

## User journeys
First and daily:
- the owner updates trickster; the config PR merges on green CI with no agent run. → test: path-by-risk
Failure and recovery:
- `merge` refuses once, naming everything missing. → test: path-by-risk
Another person or machine:
- a clone on an older package cannot read the new step: strict, as today. → test: path-by-risk
Leaving and off:
- `prGate.router: false` keeps the risky files strict, as today. → test: path-by-risk

## Spec values
1. A config-only diff equal to the migration's own output merges with no story and no review verdict.
2. One refusal names every missing role and every red required check.
3. An approval carries over a delta of tests, docs and non-rule Markdown only.
4. A looks-only diff asks for the card-reviewer alone.

## Touches
scripts/ship/merge.js, scripts/ship/approval-carry.js, scripts/lib/migrations.js, a new file under scripts/ship/,
skills/orchestrate/notice.md, test/

## Alternatives and non-goals
A config knob that lists paths without review: rejected, it would let a config PR widen itself.
Non-goals: a new route or profile name; changing what CI runs; auto-opening the update PR.

## Design probe
Uncovered: a looks change in JSX stays on today's path.
General form: the review a change needs is read from its diff, not from the file it happens to touch.
Wins: update PRs cost no agent run; one fix costs one check, not a new round.
Cost: one comparison at merge; one more carry rule to keep safe.
Changeability: a new harmless kind of file is one line in the carry rule.

## Rollout
Next trickster version; no config key and no state change.

## Contract
No new command or file. `merge` refusal text lists every missing item.

## Test plan
Journey path-by-risk (`test/journeys/path-by-risk.test.js`, fake gh): the config-only PR merges with no verdict; with
one extra value it is refused strict; a refusal lists security, isolation and the red lane together; an approval
carries over a docs commit and not over a code commit.
Rule tests: an unread base is strict; an edited test line voids the card approval; CLAUDE.md voids all.

## Critique

## Status
Draft, not agreed. Next: critic, then the owner's Q&A.
