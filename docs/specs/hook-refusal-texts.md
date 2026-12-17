<!-- template: spec v3 -->
# Feature spec: hook refusal texts, one remedy each (#835)

Goal: a refused agent reads one fitting next step, not a line that fits only some refusals.
Who: a subagent (and the main conversation) that a hook or the story CLI refuses.

## Spec values

1. **fact-guard** no longer appends "Report the wrong fact in your hand-off; the main conversation repairs it" to every
   refusal. Each refusal text carries its own remedy: a switch, profile or work change: "ask the owner to run it"; retro
   close: "name the problem in your hand-off"; undo or restore: "say in your hand-off what to undo, restore or reopen"; answer:
   "put the question in your hand-off"; `look-ok`: "leave it to the owner"; a forced fact or `set`: "report the wrong fact
   in your hand-off" (the only one that names a fact). The tracks refusal already ends with its remedy.
2. **trust-guard** names the file that tripped it, says "ask the owner" and names the readers that pass alone
   (cat, head, tail, rg or ls).
3. **git-flags** "too complex": says the check passed its time budget and "run each git command as its own call".
4. **Story CLI** `--force` refusals (`story set`, `story fact`): "ask the main conversation to run it"; for a false
   refusal (a subagent's call in the last 30 s) "the owner can run it from a terminal". Never "run it again": a refused
   agent must not retry.
5. **pr-format** refusal ends with "Start from this body:" and a skeleton of the template's `##` headings, each with
   `<write here>`, a heading cut to 80 printable ASCII characters; its file header drops the stale "phase 5" line.
6. No hook refuses a different set of calls: only text changes.

## Touches

**Files and callers**: `scripts/hooks/fact-guard.js` (refusal strings and the stderr line), `scripts/hooks/trust-guard.js`
(`WHY`), `scripts/hooks/git-flags.js` (`MESSAGES`), `scripts/story/cli.js` (three `--force` refusals; text only, no new
line), `scripts/hooks/pr-format.js` (skeleton, header). Callers only print the text.
**Built files** (every file the branch changes): `docs/changes/835-refusal-texts.md`, `docs/specs/hook-refusal-texts.md`,
`scripts/hooks/fact-guard.js`, `scripts/hooks/git-flags.js`, `scripts/hooks/pr-format.js`, `scripts/hooks/trust-guard.js`,
`scripts/story/cli.js`, `test/git-flags-nested.test.js`, `test/unit/hook-refusal-texts.test.js`.
**Lanes**: unit. **Build items**: 5.
**Reuse**: the existing `refusal()` exports and `test/helpers/git-flags.js`.

## Alternatives and non-goals

One shared remedy table for all hooks: more code for texts that differ per refusal. Translating or shortening the
Write/Edit trust-file text ("skips git hooks or writes a trust file"): other tests pin it, later. Changing when a hook
refuses: not done.

## Design probe

Uncovered: refusals of hooks other work declares (pinned, shell-gates, agent-gates, agents-status).
General form: a refusal text = what tripped + one next step for its reader.
Wins: an agent stops guessing which of two remedies applies.
Cost: longer strings; tests pin the new words.
Changeability: one string per refusal.

## Rollout

Text only; no config, no migration.

## Contract

Every call refused before is refused now with the same exit code. Only stderr (and the CLI's failure line) changes.

## Test plan

- `test/unit/hook-refusal-texts.test.js`: each refusal in value 1 still refuses and ends with its own remedy, without
  the wrong-fact line (the forced-fact one has it once, through the real hook); trust-guard names the file and the
  readers, a plain read still passes; git-flags over budget names the budget; the CLI's `--force` refusals name the
  30 s window and write nothing; pr-format prints the skeleton and still refuses.
- `test/git-flags-nested.test.js`: its two "too complex" assertions take the new text.

## Status

10-12: specced (owner: take recommended). Tests first, then built. Review round 1: the call log, dashboard token, Away
marker and runs/checks refusals got remedies ("ask the owner"; "run `trickster check` to record a result"); the 30 s hint
no longer says to retry; headings print as ASCII. Later: the Write/Edit trust-file text; typed-set.js's "only the main
conversation forces a field" (not a refusal the story names); hooks other work declares.
