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
| Files changed since the approved head | card approval | security approval |
|---|---|---|
| `docs/changes/**`, `CHANGELOG.md` | stays | stays |
| `test/**` | runs again | stays |
| `*.css`, pictures | runs again | stays |
| anything else, any other `*.md`, a risky file | runs again | runs again |

- One rule for `merge`, the merge train and the ship check.
- An unread diff or base: nothing stays.

### 3. Isolation is part of the security review
- The security-reviewer takes over the isolation checks (shared state, temp folders, parallel clones).
- The isolation-reviewer is removed; its old verdicts stay readable.
- An isolation CHANGES at the current head, recorded before the update, still blocks.

### Also
| Case | New |
|---|---|
| Refusal | names every missing role and every red required check already known |
| Diff of CSS and pictures only | the orchestrator starts the card-reviewer alone |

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
scripts/ship/merge.js, scripts/ship/approval-carry.js, scripts/ship/train.js, scripts/story/cards.js, agents/security-reviewer.md, agents/isolation-reviewer.md, skills/orchestrate/notice.md, test/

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
Wins: about a third of review runs are repeats after approval.
Cost: one delta read at merge; one longer security brief.
Changeability: a new harmless path is one row of the carry rule.

## Rollout
Next trickster version; no config key and no state change.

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
| old isolation CHANGES at head | still blocks |

One week after release: repeat runs after approval, against 469 of 1431.

## Critique
| # | Finding (first draft, 3bc0294) | Outcome |
|---|---|---|
| 1 | config-only path is near useless | taken: cut |
| 2 | `*.md` carry opens a gate | taken: narrowed |
| 3 | carry over deleted tests | taken for card; owner: security stays |
| 4 | looks rule drops the picture hold, counts built JS | taken: CSS and pictures only, holds stay |
| 5 | carry rules and callers unsaid | taken |
| 6 | "all refusals" undefined | taken |
| 7 | Touches, sections, tests incomplete | taken |
| 8 | no baseline number | taken |

## Status
Draft with the owner's three rules (19-12). Next: critic on this draft, then the owner's "build it".
