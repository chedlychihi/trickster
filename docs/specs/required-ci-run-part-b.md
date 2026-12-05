<!-- template: spec -->
# Feature spec: the one required CI run, Part B: what the owner sees, the time limit (story #673)

Part B of `docs/specs/required-ci-run.md` (goal, rollout, known limits and open questions are there;
alternatives and the Design probe for both parts are below). Part B is built only on a base that holds Part A: its tests require Part A's `kindOf` and
fail without it. Risky route: it changes the generated workflow and the workflow check.
Reuse: `report` (`scripts/ship/pr-checks.js:35`), `clean` (`:10`), `kindOf` (Part A), `logEntry`
(`scripts/story/management.js:44`), `safe` (`scripts/story/retro-log.js:20`), `generate`
(`scripts/install/ci-workflow.js:44`), `workflowCheck` (`scripts/ship/ci-workflow.js:130`),
`update` (`scripts/install/ci-file.js:42`). New: none.

## Spec values

B1. **The printed line.** `report` prints, for a non-required entry (`kindOf`, the base's list):
   - bucket `fail` or `cancel`: `PR check <name>: <bucket> (not required: does not block) <link>`;
   - bucket pending, at the final read of a merge: `PR check <name>: pending, not seen (not required) <link>`;
   - bucket pending at any other read, and every `other` entry: today's text.
   At ship the line is sorted by the base's list (Part A, A7). Name and link go through `clean`; a link is
   printed only when it starts with `https://github.com/`.
B2. **One story log note, after a successful merge.** When the final read held a non-required entry that was not
   `pass` and `gh pr merge` returned, merge writes one log entry on the PR's story through `logEntry`, type `note`,
   by `merge`: `PR #<n> merged; non-required CI run not green: <name> <state>` (several runs joined by `, `),
   `<state>` = `fail`, `cancel` or `pending, not seen`. The text goes through `safe` (one line, clipped, a
   secret-looking text is `[redacted]`). A PR with no story: the printed line only. A merge that fails or is
   refused writes nothing. A note that cannot be written prints `note: story log not written: <why>`; the merge
   already happened. The train and the dev channel write it the same way, per merged PR.
B3. **Nothing reads the note as proof.** No gate, profile or display may read its absence as green.
B4. **What is seen, exactly.** A non-required run is not waited for. Finished red before the final read: the line
   and the note. Still pending: "pending, not seen" in both. Red after the merge: seen by nobody in this story.
   `CLAUDE.md`, `README.md` and `docs/checks.md` use these words and never "detected".
B5. **No retro signal.** A retro signal marks a session problem for the retro to fix; a non-required red is an
   accepted state, and the story log is where the owner reads a story's history. No new fact kind, no signal.
B6. **Job time limit** (decided, no config key: the workflow stays a pure function of the pin): the generated
   line becomes `timeout-minutes: ${{ github.event_name == 'schedule' && 90 || 30 }}`: 30 for a PR run (the
   default `ciWaitMinutes`), 90 for the nightly `check --all`.
B7. **The legacy text.** `generate(commit, { legacy: true })` gives today's text, byte for byte, with
   `timeout-minutes: 15`. `workflowCheck` accepts a base file byte-equal to the legacy or the new text for any
   saved pin; a PR that changes the file must give the new text for the current pin. No version rule: the legacy
   text is the stricter one (15 minutes), only its exact bytes match, and a version cut could lock a clone out of
   the update PR that fixes it. `savedPins` is unchanged.
B8. **Update and setup on a legacy file.** `update` treats the legacy text as generated and rewrites it
   (`Rewrote the pin in <file>: commit it in a PR`; a fallback PR). `setup` refuses it with
   `<file> holds the older generated text: run trickster update`.
B9. **The nightly run** is read by no gate, as today; its reader is its own small story (Part A, Not included).
   A project with `ciWaitMinutes` above 30 still has its PR run cut at 30: `docs/checks.md` says so.

## Touches

- B1 `scripts/ship/pr-checks.js` `report` (+6; callers in Part A's Touches pass `final` at the last read:
  `ci-merge.js:86`, `merge.js:148`, `train.js:148`, `dev-release.js:146`).
- B2 `scripts/ship/merge.js` (+7, after `mergePr`, line 152), `train.js` (+2), one shared writer in
  `scripts/ship/story.js` (+8); `scripts/story/retro-log.js` exports `safe` (+0).
- B6, B7 `scripts/install/ci-workflow.js` (111, +5): `generate` (callers: `ci-workflow.js:135`, `:138`,
  `ci-file.js:33`, `:46`, `:51`). `scripts/ship/ci-workflow.js` (155, +2). B8 `scripts/install/ci-file.js` (58, +3).
- Docs: `docs/checks.md` lines 108-113 (either text on the base, update rewrites the time limit too) and B4's
  words; `docs/specs/ci-route.md` value 8 (the time limit); `docs/specs/check-profiles.md` lines 31-33 (Part A
  made it "printed"; B adds the log note in B4's words).
- Old tests: `test/ci-route-setup.test.js` line 32 (`timeout-minutes: 15`); "Pin move: update names and leaves an
  absent or hand-edited workflow" (a legacy file is now rewritten).
- Lanes: ship, install, story, docs. Build items: 2. Size: about 35 code lines, 120 test lines, 15 doc lines.

## Test plan

`test/required-ci-run-b.test.js` (fake gh, fake clock), joined to a lane in the same commit. (guard) = passes today.

B-1. Merge, the non-required run `fail`: B1's line with the link at each read; after the merge one log note with
     B2's text on the story. The same with `cancel`.
B-2. The non-required run pending at the final read: "pending, not seen" in the line and in the note; at an
     earlier read the line is today's.
B-3. `gh pr merge` fails after the final read: no note; a rerun that merges writes exactly one.
B-4. A PR with no story: the line, no note, the merge goes on. The story store failing: `note: story log not
     written`, exit 0.
B-5. The note from each final read: `ci-merge.finalChecks` (github), the local read of `merge.js`, the train (one
     per merged PR), the dev channel.
B-6. A hostile name or link (hidden characters, a link outside `https://github.com/`, a token-looking text): stripped
     in the line, cleaned or `[redacted]` in the stored note.
B-7. Ship prints B1's line from the base's list, never "does not block" for a run the base requires.
B-8. Workflow text: `generate` holds B6's line; the legacy text is byte-equal to a stored hash of today's
     `generate` output and differs from the new text only in the time limit line.
B-9. `workflowCheck`: a base file with the legacy text for a saved pin passes, also on a clone whose only saved
     pin is the new one (the text for that pin's commit); a PR writing the legacy text is refused "differs"; a
     legacy text with one byte changed, or for a commit that is no saved pin, is refused (guard).
B-10. `update` rewrites a legacy file to the new text; `setup` refuses it with B8's line.

Test files: `test/required-ci-run-b.test.js`, `test/ci-route-setup.test.js`.

### Test-writer notes

- New file: `test/required-ci-run-b.test.js` (B-1 to B-7, B-9), under 260 lines; it requires `kindOf` from
  `scripts/lib/config-ci.js`. B-8 and B-10 go in `test/ci-route-setup.test.js` (lane `install`).
- Lane: the new file joins lane `merge` in `trickster.config.json` (`command` and `files`), in the tests-first
  commit.
- Copy from: `test/ci-route-merge.test.js` (merge with a story at line 52, the fake gh router at line 134),
  `test/ci-route-setup.test.js` (generate, update and setup rows), helpers `test/helpers/ci-clock.js`,
  `test/helpers/ci-flow.js` (`savedPin`, `flowText`), `test/helpers/fake-gh.js`.
- Exact strings: both B1 lines; B2's note text and `note: story log not written:`; B6's `timeout-minutes` line;
  B8's setup line; `Rewrote the pin in`; `the CI workflow differs from the generated one`. The legacy golden is a
  sha256 of today's `generate` output for a fixed commit, written into the test before the code changes.
- Existing tests that change: `test/ci-route-setup.test.js` line 32 and "Pin move: update names and leaves an
  absent or hand-edited workflow".
First real run (B): on this repo after the pin move, `trickster update` rewrites the workflow, that PR merges as a
fallback PR, and the next PR merged with a red Windows run leaves the line and the log note.

## Alternatives and non-goals (both parts)

- A new key `prGate.ciRequired`: a second source for one fact. Lost to the existing list.
- "Any red blocks, fix the Windows run instead": keeps the timing race. The owner chose non-blocking.
- Refusing both names: turns a config setup wrote into a refused one and needs a repair that loosens a gate.
- A fact kind `optional-red`, or a retro signal: a story log note instead (B5).
- A config key for the time limit: `workflowCheck` would have to read the PR head's config. Fixed 30 and 90.

## Design probe (both parts)

- Uncovered: a project's own CI check or a third runner still blocks when red; a non-required run that ends after
  the merge is seen by nobody; a private repository with Actions off must stay `local`.
- General form: one function sorts every check into required, non-required or other, for gates and displays. The
  generated matrix is fixed: a third system means a new generated text, not a list entry.
- Wins: now, a red or slow Windows run stops blocking, the board shows what merge decides, the switch needs no
  bypass. Later, #641 b2 and an `optionalChecks` list reuse `kindOf`.
- Cost: Part A about 380 lines with tests, Part B about 170; two risky-route reviews. No format step, no repair.
  Windows runner minutes on every PR though it never blocks.
- Changeability: the pick is one list entry, changed by a config PR judged by the base. The rule is one function.

## Status

05-12: split out in review round 1. 05-12: security round 2 folded in (no version rule for the legacy text).
Next: tests first, on a base that holds Part A.
