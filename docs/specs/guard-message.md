<!-- template: spec v4 -->
# Fix spec: the shell guard's refusal names the file tool (story #905)

Use case: an agent writes a text or a script that names trickster or git, is refused, and retries the same way.

## Problem
`git-flags` refused 22 commands between 11-12 22:00Z and 12-12 13:30Z that only held text naming trickster or git: 9 wrote a file
with a `cat` heredoc, 7 were `node -e` and 2 were Python edits. The line says "run it as a plain command", which is no help when the
command is text, so the agent tries another form that is refused too.

## Decision (owner, 12-12)
The message gets better; what the guard refuses stays exactly the same. Skipping the text of one strict heredoc form was tried first and
dropped: it would pass 5 or 6 of the 22 and adds code to a safety gate.

## Use cases

- An agent wants to write a file whose text names a guarded command when the guard refuses the shell form → Spec value 1

## User journeys

First and daily:
- 1. refused 2. the line names the Write tool 3. the file is written there → test: guard-message
Failure and recovery: none: the refusal itself is the recovery path
Another person or machine: none: the guard holds no state
Leaving and off: none: the guard has no setting to turn off

## Spec values

1. The refusal of a guarded word reached through a runner ends with one more sentence:
   `If it is only text, write it with the Write or Edit tool, not through the shell.` Since #1223 the texts are `smoother-work.md` Spec value 6.
2. Nothing else changes: the same commands are refused with exit 2, and the other messages stay as they are.

## Touches

**Files and callers**: `scripts/hooks/git-flags.js` (the message of `reason.word`). `docs/specs/git-flags-nested.md` quotes the
  first sentence, which stays true: not touched.
**Old tests**: `test/git-flags-nested.test.js` (its message rows match a part of the line and stay).
**Lanes**: the lane of `test/git-flags-nested.test.js`.

## Alternatives and non-goals

Skipping written text (built on the local branch dropped/a-905-strict-form, never pushed): dropped by the owner. Not here: `sleep` and other traps.

## Design probe

Uncovered: none: the message is shown for every runner refusal
General form: none: one line in one place, nothing shares it
Wins: an agent's next try is the right one, for all 18 text cases and not 6.
Cost: one sentence per refusal.
Changeability: the sentence sits in one function.

## Rollout

Nothing to migrate.

## Contract

Changed: one refusal line gains a second sentence.

## Test plan

Journey guard-message
  A `cat` heredoc whose body holds `$(` (a plain one passes today), a `node -e` and a `python -` command whose text names `git push` beside a runner: exit 2, the first sentence as today and
  the new one after it. The messages for `-EncodedCommand` and for a plain `git commit --no-verify` do not hold the new sentence.

## Critique

Critic: spec-reviewer 12-12 at 7b65dab7, 7 findings
- the counts in the Problem were wrong → Spec value 1
- running the written file later → declined: no text is skipped any more
- template parts missing → Spec value 2
- step names by denylist → declined: the strict form is dropped
- first line and line ends unclear → declined: the strict form is dropped
- trust-file detection is weak → declined: the strict form is dropped
- a better message is the simpler concept → Spec value 1
Owner: agreed 12-12

## Status
agreed 12-12.
