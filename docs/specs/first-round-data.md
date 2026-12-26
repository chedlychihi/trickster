<!-- template: spec -->
# First round: build details
Belongs to docs/specs/first-round.md

## The function

| Part | Rule |
|---|---|
| Signature | `firstRound(store, item, { night })` returns the refusal line or null |
| `night` | true picks the night list, false the day list |
| Unattended | `round-cap.js` `unattendedSince(...) !== null` (night run or Away) |
| Specs | every spec of the story counts, as in `riskyHeld`; side specs left out; no spec: no spec condition holds |
| `Owner: agreed` | passes even with values changed since (`assess` asks for the new yes) |

## The `--ready` row

| Part | Rule |
|---|---|
| Waiting row | the row prints its own text, not the refusal line |
| Place in `rowOf`, unattended | after the hold, needs, proposal, left out and started (`item.agent`, `STARTED`) rows, before `assess` |
| By day | at the `no-spec` / `no-critic` result, after `assess` |
| `your words` | from the newest marked entry's source, clipped at 80 characters |

## The flag

`--first-round` is stripped before the flag parsing in `cli-inbox.js`, which drops the word after each flag; refused without `--kind decision`.

## Old tests

| Test file | Do | What | Part |
|---|---|---|---|
| `test/story/start-list.test.js` | update | the roles that need a story; night builder starts get the mark | A |
| `test/story/phase4-tests-first.test.js` | update | the `gatedRoles` list gets `spec-writer` | A |
| `test/story/brief-names-story.test.js`, `points-net.test.js` | update if the start passes the hook (not tried) | the story gets the decision first | A |
| `test/story/ready-list.test.js` | update | the "writes its spec first" rows and the other night rows get the decision | B |
| `test/story/before-build.test.js` | update | "a night run takes the yes by --unattended" gets the decision; one case without it | B |
| `test/story/spec-ready-agreed.test.js` | keep | by day | B |
| `test/docs/spec-ready-docs.test.js` | update | lines 21-26: "a Fix has none" | C |
| `test/lib/unattended-prep.test.js`, `night-start.test.js` | update | the preparation line and `preparation.md` | C |

Other tests that start an agent while unattended: not tried.

## Root cause

| Cause | Where |
|---|---|
| Nothing checks it: `spec-writer` has no start gate and may name no story; `spec-reviewer` checks only old points; `spec-ready` asks for critic and `Owner:` line only | `lib/own-agents.js` `gatedRoles`, `hooks/start-list.js` `storyReasons`, `story/spec-ready.js` `assess` |
| Two orders in one rule: "Scope round ... before its draft" and "Draft first: before round 1, draft" | `rules/feature-spec.md` |
| Ways out: "a Fix has none"; "nothing left to ask, no round", judged by the one who skips | `rules/feature-spec.md` "Scope round" |
| The accept step names one Q&A round, not its place before the draft | `skills/orchestrate/list.md`, `skills/hotfix/SKILL.md` step 1 |
| The night starts "the spec and critic of the spec first rows" with no question asked | `skills/orchestrate/preparation.md` step 3, `modes.md` "Prep" |

## The preparation line

The new `PREPARATION` line, exact (`preparation.md` carries the same rule):

```
Preparation (read `trickster rule skill:orchestrate/preparation`). Before the night phrase: first questions of every planned story, then specs and critiques, then ONE answer session. After the phrase: 1. run `trickster story orchestrate --ready` and show it. 2. ask only what is still open, in one plain message (never the question tool), each with a recommendation; the night's four questions join that message. 3. start what is ready at once, and the spec and critic of the "spec first" rows. 4. start a 10-minute timer; when the answer session ends, the recommended answers are taken (in a night run screens too), never for a first round that was not answered and never for loosening a safety check. 5. a list already shown in this conversation: only take the new end time.
```

## `spec-ready --agreed` while unattended
It writes `Owner: agreed`, which lets a risky story start at night (`riskyHeld`).

| Part | What |
|---|---|
| Check | unattended: `--agreed` needs a `decision` entry on that story with `--source`, newer than its spec's last `critiqued` fact (no fact here: the critic commit's time) |
| Ignored | `critiqued` facts with `pass=builder`; `decision` entries whose source starts with `orchestrator` or `unattended:` |
| Unattended choices | `modes.md` logs them with `--source "unattended: <spec line>"` (C), so they never count as your answer |
| Line | `#<id>: unattended and no answer of yours is recorded since the critic read this spec: record it (trickster story log <id> --kind decision --source "<their words>" "<what>"), or use --unattended` |
| Kept | `--still-right`, and `--agreed` by day |

Limit: the main conversation writes the entry; it must quote words, and nothing proves they were a yes.

## By story kind

| Story | What applies |
|---|---|
| Feature, or a fix that changes how something works | the round |
| Repair that only restores agreed behaviour | no questions; the mark's source is the agreement: `"docs/specs/<x>.md value <n>: <text>"` |
| Hotfix or fix the owner reported | their report is the saved message; record it, ask nothing more |
| Fix trickster or an agent found that changes behaviour | the round |
| Tiny route | no exemption; by day with no spec draft it never meets the check |

## The refusal line

Refusal line: `#<id>: no first round: ask 1-3 questions (goal, what you get, what stays out), then: trickster story log <id> --kind decision --first-round --source "<their words; a repair: docs/specs/<x>.md value <n>: <text>>" "<what>"`

## Spec values

In docs/specs/first-round.md.

## Test plan

In docs/specs/first-round.md.

## Status

Built with the main spec.
