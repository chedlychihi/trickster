# Codex reviews (#1025)
<!-- template: spec v4 -->

## Problem
Codex can build a story (it writes the failing tests and the code; `codex collect` records both facts) and shipping is
scripted, but every review needs a Claude agent. A story therefore still spends Claude usage, most on the risky route.

## Values
1. `trickster codex review <story> [--role card|security|isolation]` runs Codex **read-only** (`-s read-only`, no
   network, `-c project_doc_max_bytes=0`) on a clone of the story's branch head with the base ref. No role: every review
   the story's route requires, one after the other. Sub-review lenses (windows-process, performance) stay Claude.
2. The prompt is the reviewer text from the pinned copy and the card from the story state, never text from the clone.
3. The script pins branch and sha itself (a Codex-built story has `codex-started`, not an agent start) and records
   through one shared record function used by `trickster verdict` too: judge, rounds, findings, lows, `by: codex`, no
   lens suffix.
4. It first runs the reviewer start gates (`review-gate.atStart`: not built, wrong branch, picture hold) and stops on a
   refusal. An approval still waits for a green check (`settle`).
5. A verdict counts only for the sha the script checked out; a head that moved during the review records nothing.
6. The answer is one strict block (`APPROVED` or `CHANGES`, findings, lows, classes, design-fix). Anything else, a
   timeout or a failed run records nothing and says why. No answer never reads as approval.
7. Forging: the script takes no answer argument; the fact guard refuses `codex review` from any subagent (main
   conversation and terminal only), since `codex` is found on the caller's PATH.
8. Profile setting `work.profiles.<name>.codexReviews`: list of roles Codex may record, empty by default. Edited like
   `codexNever`; a clone's local edit works with no PR. Checked when recording; a role not listed refuses and names
   the setting.
9. A change may not review itself: refused when the diff touches `agents/`, `rules/`, `skills/`, `hooks/`,
   `scripts/{codex,hooks,story,ship,lib}/`, `.claude/`, `.trickster/`, `AGENTS.md`, `CLAUDE.md` or
   `trickster.config.json`.
10. The merge output says which verdicts came from Codex.

## Design probe
Uncovered: the sub-review lenses (windows-process, performance) stay with Claude
General form: one record function for both verdict paths; any reviewer role runs through the same script
Wins: a story needs no Claude review agent now; other projects get it with the same switch
Cost: one Codex run per role; no extra Claude tokens
Changeability: a new role is one entry in the review script

## Threat model
A sloppy or injected agent: forging a verdict through a fake `codex` on PATH (value 7), steering it through files in
the branch (values 1, 2, 9). A user at the terminal can forge; that is the owner.

## Accepted risk (owner, 18-12)
With all three roles on, one model family both builds and reviews risky code, so a shared blind spot is not caught by
an independent model. The owner chose this; it is off unless a clone turns it on.

## Touches
scripts/codex/cli.js, a new scripts/codex/review.js, scripts/codex/settings.js, scripts/story/verdict.js,
scripts/hooks/agent-gates.js, review-gate.js, fact-guard.js, scripts/story/facts.js, call-log.js, verdict-lows.js, a
new scripts/story/verdict-record.js, scripts/lib/config-work.js, scripts/ship/merge.js, skills/codex/SKILL.md.

## Test plan
Journeys (fake codex script, never the real one): each role records a verdict at the head sha of a Codex-built story;
CHANGES records findings and lows; switch off refuses; garbage, empty, timeout and moved head record nothing; a
self-changing branch is refused; a subagent's review call is refused; a start-gate refusal records nothing.

## First real run
On a throwaway story: switch on, run the card role, compare with a Claude card review of the same sha.

## Status
18-12: owner Q&A (all three roles, the script runs Codex and records, off by default); critic (spec-reviewer), 8
findings taken, except the owner switch of finding 5: the owner keeps a profile setting (18-12), though an agent could
edit it. Next: build with tests first.
