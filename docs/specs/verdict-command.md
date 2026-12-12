<!-- template: spec v3 -->
# Verdict by command (#884 part 1 of the review gate simplification)

Owner 11-12 (all three chosen, order 1, 2, 3): a reviewer records its own verdict with a command; this spec is part 1.
Part 2 (an approval carries over safe deltas) and part 3 (reviews advisory per kind, a profile setting) are separate specs.

## Problem

A verdict is the last text line of an agent's report, parsed by the stop hook (`scripts/story/fact-lines.js` VERDICT,
`scripts/hooks/agent-gates.js` `verdictOf`). Evidence 10-12, story #873: the merge was refused four times on dropped or
mislabelled lines (harness-neutralised text, a short sha, a missing lens, a line before other text). The hook also guesses
who spoke (role from the stop, story from the brief). A command has no parse step to lose and names its caller.

## Decision

`trickster verdict <APPROVED|CHANGES> --sha <40-char head> [--classes a;b]`, run by the reviewer itself. The fact is tied to
the calling agent (its id and role) and to the story of its own job card. The stop hook stops writing verdict facts from
text. Part 1 only; BLOCKED stays out (a reviewer that cannot judge reports BLOCKED as text, no fact, as a no-verdict stop).

## Spec values

1. Command: `trickster verdict <APPROVED|CHANGES> --sha <sha> [--classes <a>;<b>] [--design-fix <file|function>]` (new top-level command, new file
   `scripts/story/verdict.js`, dispatched from `bin/trickster.js`). No other value for the first word.
2. Caller: an agent only. The identity is the call log (`scripts/story/call-log.js`): the fact-guard
   hook logs the call's `verdict` text (a `;` inside `--classes` never cuts it) and now the agent id as well as its role;
   the CLI finds the latest line within the window whose text holds its own value and sha; a line that names the caller wins
   over `TRICKSTER_AGENT`, which only grants when no line matches (a builder with `TRICKSTER_AGENT=card-reviewer` is a builder).
   The auto-ship `except` applies only when the caller's own agents-active entry has the verdict's role. No such line (the main
   conversation, a terminal, an agent's other command in the log) is a refusal, never a fallback to "any agent line":
   exit 1, no fact, the message says only a reviewer agent records a verdict.
3. Role and story: the role is the agent's (plugin prefix dropped) and must be a reviewer role (`reviewersOf`: the core four
   and `review.reviewers`), else refused naming reviewers. The story is the one of its job card (its `agents-active` entry by
   agent id, the facts as fallback as `storyOfAgent`); a lens its brief named makes the role `<role>/<lens>`.
4. Sha: the full 40-character head of the story's branch (the PR head read live at Waiting merge, as the hook did); a short
   or other sha is refused with no fact and the message names the full head. The repeat-class rule is checked in the command (owner
   12-12): an APPROVED or CHANGES whose class repeats an earlier round's class is refused with no fact unless
   `--design-fix <file|function>` names a file or a function; nothing is held, and no stop or settle path reads a Design fix
   line. `none` (any case) is no class (#899): one normalizer for the command, the fact lines and the earlier-classes reader.
5. Fact: kind `verdict`, `data { role, verdict, sha, agentId, classes? }`, written under the store lock with the round-cap
   check, the story log report entry, and for an APPROVED of the card-reviewer or security-reviewer without a lens the same
   settle as today (`review-gate.settle`: the approval stands once the check at the sha is green). One fact per call; a
   re-approval by the same agent at a new sha is a new fact; two reviewers of one story each own their role.
6. Stop hook: a `verdict:` text line records no fact, no round and no approval. A reviewer stop whose report holds such a line
   and no verdict fact of its agent id since its start leaves the finding `verdict not recorded: run trickster verdict
   <APPROVED|CHANGES> --sha <head>` on the story and the same text on stderr (exit stays 0). A stop after a command adds
   nothing; a stop with no line at all stays the "no verdict yet" note (#876). `fact:` lines are unchanged.
7. Agent prompts (`agents/card-reviewer.md`, `security-reviewer.md`, `isolation-reviewer.md`, `ux-reviewer.md`) say to run
   the command and drop the last-line form (lens, classes, full sha are its flags). `spec-reviewer.md` and
   `module-reviewer.md` have no verdict line today and no verdict fact: unchanged.

## Touches

`bin/trickster.js`, `scripts/story/verdict.js` (new), `scripts/story/call-log.js` (agent id, `verdict` text),
`scripts/hooks/fact-guard.js` (logs the id), `scripts/hooks/agent-gates.js` (`verdictOf` shared by the command; the text path
removed), `scripts/story/fact-lines.js` (VERDICT parsing removed), the four agent prompts. Old tests that send a `verdict:` line
(helpers `p.verdict`, `p.approve`, `p.say`, `p.review` in `test/helpers/guardrails.js`, `review-gate.js`, `review-hook.js`;
journeys `dropped-verdicts`, `guardrails-*`, `review-release*`, `verdict-head-local`, `hook-timeouts-*`, `risky-approval`,
`story-fact-lines` and others found by grepping `verdict: `) move to the command with the same checks: rewrite, same
assertions. They pass today and stay on the base until the code lands, so the builder rewrites them in the same PR.
New: `test/journeys/verdict-command.test.js` (added to the `trickster.config.json` lane that holds `guardrails-threats`).

## Alternatives and non-goals

- A text line the hook still accepts beside the command: two paths to keep in step; not done (owner: the parser goes).
- The agent id from the hook input only: the CLI cannot see it; the call log is the existing channel (`callerAgent`).
- Parts 2 and 3, BLOCKED by command, a command for non-reviewer reports: not here.

## Design probe

Uncovered: the main conversation recording a verdict (refused, Spec value 2); a command typed twice at one sha (recorded again, harmless).
General form: one verdict writer (`verdictOf` plus settle) used by the command; the call log gains the agent id any command can use.
Wins: no parse step to drop; the merge stops refusing on mislabelled lines; later parts (carry-over, advisory) read one fact shape.
Cost: one CLI call per review; the call log keeps one more field; about 30 old tests move helpers, not assertions.
Changeability: the verdict's rules live in `verdictOf`; the command and the hook only call it.

## Rollout

No config or state format change: the verdict fact keeps its shape and gains `agentId`. Old facts stay valid.

## Contract

Threat model: a sloppy agent. Bug classes: a verdict by the main conversation or a non-reviewer; a verdict at a stale or short
sha; a verdict on another agent's story; a `;` in classes cutting the logged text; a stop recording from text after the command exists.

## Test plan

`test/journeys/verdict-command.test.js`, real hooks and CLI: (1) an agent's command records one fact with agent id, role,
sha and the card's story; (2) `--classes "a;b"` recorded; (3) two reviewers in parallel, own roles; (4) a re-approval at a
new sha is a second fact; (5) the main conversation refused, also beside an agent's other logged command; (6) short and
wrong sha refused; (7) a builder refused; (8) an APPROVED settles to an approval on a green check; (9) a stop with only a
text verdict line records nothing and says to run the command; (10) a stop after a command adds nothing.

## Status

Spec 11-12. Tests first: d03527845 (the branch's first commit). Next: the builder, then parts 2 and 3.
