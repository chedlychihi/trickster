# Codex reviews (#1025)
<!-- template: spec v4 -->

## Problem
Codex can build a story (it writes the failing tests and the code; `codex collect` records both facts) and shipping is
scripted, but every review needs a Claude agent. A story therefore still spends Claude usage, most on the risky route.

## Values
1. `trickster codex review <story> [--lens card|security|isolation]` runs Codex **read-only** (`-s read-only`, no network)
   on a clone of the story's branch head, with the reviewer agent's own text and the card as its prompt. No lens: every
   review the story's route requires, one after the other.
2. The script, not a person or an agent, records the verdict: it reads Codex's answer file and calls the same judge as
   `trickster verdict` (same sha, round cap, lows and classes), marked `by: codex`.
3. A verdict counts only for the sha the script itself checked out; a head that moved during the review records nothing.
4. The answer is one strict block (`APPROVED` or `CHANGES`, findings, lows). Anything else, a timeout or a failed run
   records nothing and says why. No answer never reads as approval.
5. A fact guard: no agent's and no main conversation's shell call can write a `by: codex` verdict or hand the script an
   answer file; the script takes no answer argument.
6. Profile knob `work.profiles.<name>.codexReviews`: list of lenses Codex may record (`card`, `security`, `isolation`).
   Empty by default: the command then refuses and names the knob. Per clone, no PR.
7. A lens not in the list still needs its Claude reviewer. The merge gate shows which verdicts came from Codex.
8. A branch that changes reviewer texts, the judge, the codex scripts or the gate config is reviewed by Claude, not
   Codex: the script refuses (a change may not review itself).

## Accepted risk (owner, 18-12)
With all three lenses on, one model family both builds and reviews risky code, so a shared blind spot is not caught by
an independent model. The owner chose this; value 6 keeps it off unless a clone turns it on.

## Touches
scripts/codex/cli.js, a new scripts/codex/review.js, scripts/codex/settings.js, scripts/hooks/agent-gates.js (judge),
scripts/hooks/fact-guard.js, scripts/lib/config-work.js, skills/codex/SKILL.md, the merge gate's verdict listing.

## Test plan
Journeys (fake codex script, never the real one): each lens records a verdict at the head sha; CHANGES records
findings; lows filed; knob off refuses; garbage, empty, timeout and moved-head record nothing; a self-changing branch is
refused; an agent's shell cannot write a codex verdict; the merge gate accepts a Codex verdict only for a listed lens.

## First real run
On a throwaway story: `codex review` with the knob on, compare the verdict with a Claude card review of the same sha.

## Status
Drafted 18-12 after the owner's Q&A: all three lenses, the script runs Codex and records, profile knob off by default.
Next: spec-reviewer critic (after the usage reset), then tests and the build.
