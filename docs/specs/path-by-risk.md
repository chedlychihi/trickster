<!-- template: spec v4 -->
# A change's path is sized by its risk (#1089)

Goal: fewer hours from the owner's yes to live, with no risky change losing a review.

## Root cause
| Problem | Today | Cost |
|---|---|---|
| Refusals come one at a time | `merge` names security, then isolation, then a red check | one round per missing item |
| Any commit voids every approval | a changelog or test fix restarts all reviewers | three agent runs per fix |
| Looks changes get reviews no gate asks for | security review started on CSS | extra agent runs |

## Behaviour
| Case | New | Stays strict |
|---|---|---|
| Refusal | names every missing role and every red required check already known | no extra waiting on CI |
| Delta of `docs/changes/**`, `CHANGELOG.md` only | every APPROVED carries over | any other `*.md`: rules, agents, skills and specs are behaviour |
| Delta of `test/**` | security and isolation carry over | card-reviewer always re-runs |
| Diff of CSS and pictures only | orchestrator starts the card-reviewer alone | every gate, the ux picture hold, the Look OK |

- Carry applies to all three readers of an approval: `merge`, the merge train, the ship check.
- `skills/orchestrate/notice.md` "never carries over" is changed to the table above.
- An unread diff or base: no carry, as today.
- Threat model: a sloppy agent.

## Use cases
- Two approvals are missing and a check is red. → Spec value 1
- A changelog line is added after all reviewers approved. → Spec value 2
- A test is fixed after all reviewers approved. → Spec value 3
- A CSS-only screen change. → Spec value 4

## User journeys
First and daily:
- `merge` refuses once, naming everything missing. → test: path-by-risk
Failure and recovery:
- a code commit after approval voids every approval. → test: path-by-risk
Another person or machine:
- a clone that cannot read the delta carries nothing. → test: path-by-risk
Leaving and off:
- `prGate.router: false` keeps risky files strict, as today. → test: path-by-risk

## Spec values
1. One refusal names every missing role and every red required check already known.
2. Every approval carries over a delta of `docs/changes/**` and `CHANGELOG.md` only.
3. Security and isolation approvals carry over a delta of `test/**`; the card approval does not.
4. A diff of CSS and pictures only asks for the card-reviewer alone.

## Touches
scripts/ship/merge.js, scripts/ship/approval-carry.js, scripts/ship/train.js, skills/orchestrate/notice.md, test/

## Alternatives and non-goals
| Dropped | Why |
|---|---|
| Config-only update PRs skip review | 1 of 208 config merges was config-only |
| Carry over any `*.md` or `docs/**` | rules and agent texts would merge unreviewed |
| Built dashboard JS counts as looks | it is executable code |
| A config list of paths without review | a config PR could widen itself |

## Design probe
Uncovered: a looks change in JSX stays on today's path.
General form: the review a change needs is read from its delta.
Wins: one refusal round; a changelog or test fix costs one review, not three.
Cost: one delta read at merge; one carry rule to keep safe.
Changeability: a new harmless path is one line in the carry rule.

## Rollout
Next trickster version; no config key and no state change.

## Contract
No new command or file; the refusal text lists every missing item.

## Test plan
Journey path-by-risk (`test/journeys/path-by-risk.test.js`, fake gh): the rows below.

| Test | Checks |
|---|---|
| Journey path-by-risk | one refusal lists security, isolation and the red check |
| same journey | approvals carry over a changelog commit, not over a code commit |
| rule tests | a test commit keeps security and isolation, voids card; `CLAUDE.md` voids all; unread base carries nothing |
| number | yes-to-live hours of the last 20 merged stories, recorded before the build |

## Critique
| # | Finding | Outcome |
|---|---|---|
| 1 | config-only path is near useless | taken: cut |
| 2 | `*.md` carry opens a gate | taken: narrowed |
| 3 | carry over deleted tests | taken for card; security and isolation: owner question |
| 4 | looks rule drops the picture hold, counts built JS | taken |
| 5 | carry rules and callers unsaid | taken |
| 6 | "all refusals" undefined | taken |
| 7 | Touches, sections, tests incomplete | taken |
| 8 | no baseline number | taken |

## Status
Draft, critiqued (3bc0294). Answered 19-12: security and isolation approvals stay over test-only deltas; looks only = CSS and pictures; the owner wants to go further (open: review rounds, spec for small changes, reviewer count, local test run).
