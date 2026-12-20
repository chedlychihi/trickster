<!-- template: spec v4 -->
# Reviews run once, not again for every commit (#1089)

Goal: fewer hours from the owner's yes to live, with no risky change losing a review.

## Root cause
From this repo's facts log, 1 to 19 December:

| Measure | Number |
|---|---|
| review runs | 1431 over 285 stories |
| repeat runs | 901 |
| repeats after that role had already approved | 469 |
| stories where only security asked for changes | 46 of 181 |
| stories where only isolation asked for changes | 3 |

Also: `merge` names one missing item at a time.

## Behaviour
### 1. Two reviewers, two questions
| Reviewer | Question | Runs on |
|---|---|---|
| card | does it do what the spec says, do the tests prove it, do the screens match the targets | every build |
| security | can it be abused, can two sessions or clones collide | risky route and risky files |

### 2. An approval stays until its subject changes
What counts as changed is the PR's own diff since the approved head; a merge of the base keeps today's clean-merge proof (a hand-resolved merge voids).

| A changed file is, first match | card approval | security approval |
|---|---|---|
| on the risky list | runs again | runs again |
| `docs/changes/**`, `CHANGELOG.md` | stays | stays |
| under `test/**`, or `*.css`, or a picture under `docs/pictures/**` | runs again | stays |
| anything else (also any other `*.md`, and `scripts/**` whatever its name) | runs again | runs again |

- One rule for `merge`, the merge train, the ship check and auto-ship after an agent stops.
- An unread diff or base: nothing stays.

### 3. Isolation is part of the security review
- The security-reviewer takes over the isolation checks (shared state, temp folders, parallel clones).
- The isolation-reviewer is removed everywhere: agent file, route chain, gates, Codex review kinds, texts, tests.
- Its old verdicts stay readable. An isolation CHANGES not answered before the update blocks until a security APPROVED at the head.
- An update step drops `isolation` from `codexReviews` in config and clone settings.

### Also
| Case | New |
|---|---|
| Refusal | one message: every missing role at the head, every open CHANGES, every required check already red |
| Story not on the risky route, diff without a risky file | no security review is started |

- `skills/orchestrate/notice.md` "never carries over" is changed to the table of rule 2.
- Threat model: a sloppy agent.

## Use cases
- A changelog line is added after both reviewers approved. → Spec value 2
- A test is fixed after both reviewers approved. → Spec value 3
- A risky card is built. → Spec value 4
- An approval is missing and a check is red. → Spec value 1

## User journeys
First and daily:
- one card review and one security review, then `merge`. → test: review-once
Failure and recovery:
- a code commit after approval voids both, named in one refusal. → test: review-once
Another person or machine:
- a clone that cannot read the delta carries nothing. → test: review-once
Leaving and off:
- `prGate.router: false` keeps risky files strict, as today. → test: review-once

## Spec values
1. One refusal names every missing role and every red required check already known.
2. Both approvals stay over a delta of `docs/changes/**` and `CHANGELOG.md` only.
3. Security stays over a delta of tests, CSS and pictures; the card approval does not.
4. The risky route needs the security-reviewer and the card-reviewer, no isolation-reviewer.

## Touches
scripts/ship/merge.js, scripts/ship/approval-carry.js, scripts/ship/train.js, scripts/story/cards.js, scripts/hooks/agent-gates.js, scripts/lib/config-work.js, scripts/lib/migrations.js, scripts/codex/, agents/security-reviewer.md, agents/isolation-reviewer.md, skills/orchestrate/notice.md, test/

## Alternatives and non-goals
| Dropped | Why |
|---|---|
| One reviewer kind only | security finds what the card review misses |
| Carry over any `*.md` or `docs/**` | rules and agent texts would merge unreviewed |
| Skip review for config update PRs | 1 of 208 config merges was config-only |
| Spec rules and local test run | decided after a week of numbers |

The writing format of specs, cards and docs is its own story (#1091).

## Design probe
Uncovered: a looks change in JSX stays on today's path.
General form: an approval lives as long as what its reviewer checked.
Wins: at most a third of review runs, the repeats after approval.
Cost: one delta read at merge; one longer security brief.
Changeability: a new harmless path is one row of the carry rule.

## Rollout
Next trickster version; one repair step for `codexReviews`, no new key.

## Contract
No new command or file; the refusal text lists every missing item.

## Test plan
Journey review-once (`test/journeys/review-once.test.js`, fake gh): one refusal lists both roles and the red check; approvals stay over a changelog commit, not over a code commit.

| Rule test | Checks |
|---|---|
| test commit | security stays, card voids |
| `CLAUDE.md` or an agent text | both void |
| unread base | nothing stays |
| risky route | no isolation-reviewer asked |
| old isolation CHANGES, then a changelog commit | still blocks |
| a risky file named like a test or a `.css` | both void |
| hand-resolved merge of the base | nothing stays |
| `codexReviews` with `isolation` | repaired |

Part B, spec-pass findings:

| Id | Must be tested |
|---|---|
| A1 | a security APPROVED at a commit already in the base never carries |
| A2-A4 | an old isolation CHANGES is answered only by a security APPROVED recorded after it at the head, or the owner's forced accept; not by a descendant, carry, lens role, date cut-off or later isolation APPROVED |
| A5-A7 | risky roles are security (plus card); isolation gate tests move to security; old isolation facts still read, the repair never rewrites facts |
| U1-U3 | the security-reviewer text takes all six isolation checks; Codex reads that same file |
| F1 | a running isolation-reviewer's CHANGES is still recorded after the update |
| F2 | `isolation` in `codexReviews` is dropped at config read |
| F3 | `isolation` in clone settings is dropped at read and repaired by the update step |

One week after release: repeat runs after approval, against 469 of 1431.

## Critique
- 1 taken: an isolation CHANGES blocks until a security APPROVED, whatever commits follow.
- 2 taken: the PR's own diff; the clean-merge proof stays.
- 3 taken: auto-ship reads the same rule.
- 4 taken: first match wins, the risky list first.
- 5 taken: the removal list and a repair step.
- 6 taken: the CSS row is now "not risky: no security review is started".
- 7 taken: the refusal's contents are listed.
- 8 taken: abuse tests; the saving is an upper bound.
Owner: agreed 19-12, values e203669d, main c2a464dcf

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | approvals stay until their subject changes, one refusal | 4 |
| B | isolation folded into the security review | 4 |

## Status
Agreed by the owner 19-12 ("lets go"). Next: tests first by Codex.
Part A tests first: 65a978864829e904c52eec5eda546c588f95cb41.
Part B tests first: 41b2ba7434ca1ed6b2268bac94c2a7f83a4ba44e.
