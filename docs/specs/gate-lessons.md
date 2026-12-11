<!-- template: spec v3 -->
# Gate lessons: builders learn gate failures as mistakes (#891)

Owner decision 11-12.

## Problem

On one night `ship` refused builders 6 times for the same patterns: a `test()` with no literal `{ timeout: 120000 }`
(`doctor --audit`, rule test-quality), a changed spec without Touches, Rollout or Contract, and a verdict line with a
short sha. Each refusal was fixed once and forgotten; the next builder made the same mistake.

## Spec values

1. **Log.** Each gate refusal adds 1 to the count of a pattern keyed by `<rule>:<kind>`, never by file, in
   `<trust>/gate-lessons.json` (`{ "<rule>:<kind>": { rule, kind, count, last } }`; trust = `.git/trickster`, the
   causes folder's parent, `causeTrust`). Raised in: `auditChanged` (`scripts/ship/merge-gate.js`: ship audit and merge
   gate lint; each blocked finding gives its rule and kind: `test-quality:no-timeout`, `doc-templates:missing-section`)
   and the verdict refusal of `scripts/hooks/agent-gates.js` (`agent-gates:verdict-sha`). One refusal counts a key once,
   however many files carry it. A write failure never changes the refusal.
2. **Known gate failures.** A key with count >= `lessonThreshold` (default 2) is known. `trickster story card brief`
   ends with `Known gate failures:` and one line per known key, highest count first, at most `lessonMax` (default 5):
   `- <rule>:<kind> (seen <n>x): <fix>`. The fix is one fixed line per known key in the code (an unknown key: its
   rule and kind only). `trickster story lessons` prints the same block (empty: nothing, exit 0) for the briefs of
   test-writer and reviewers, which the orchestrator pastes.
3. **Settings**, `work.profiles.<name>.lessonThreshold` (integer 1-20, default 2) and `lessonMax` (integer 1-20,
   default 5), read from the clone's profile (`profileOf`); schema in `scripts/lib/config-work.js`.
4. **Prompts.** `agents/builder.md`, `test-writer.md` and `pr-shipper.md` say: run `trickster doctor --audit` on your
   files before reporting.

Reuse: `causeTrust` and the causes folder's place (`scripts/lib/causes.js`), the work-profile schema, `profileOf`,
`Cards.brief`. Retro log and `known-errors.js` hold project text patterns matched on command output, not counted gate
rules, so they are not extended.

## Touches

- `scripts/lib/gate-lessons.js` (new): record, known list, block text, fix lines.
- `scripts/ship/merge-gate.js`: `auditChanged` records its blocked findings.
- `scripts/audit/run.js`, `scripts/audit/doc-templates.js`: findings carry `rule` and `kind`.
- `scripts/hooks/agent-gates.js`: records `agent-gates:verdict-sha`.
- `scripts/story/cli-cards.js`: `card brief` appends the block; `story lessons`.
- `scripts/lib/config-work.js`: the two keys.
- `agents/builder.md`, `agents/test-writer.md`, `agents/pr-shipper.md`: the audit line.
- `docs/specs/work-profiles.md`: one line naming the keys.

## Alternatives and non-goals

Non-goals: keying by file; a lesson store per project in the config file; auto-fixing the failure; expiring lessons.

## Design probe
Uncovered: a key seen once stays silent; unknown keys show with no fix; a missing trust folder logs nothing.
General form: one counter module keyed by rule and kind; any later gate calls its record function.
Wins: the same refusal stops repeating in later builds, saving a ship round each time.
Cost: one small module, about 12 fast tests, no extra CI minutes.
Changeability: a new gate adds one record call and one fix line in gate-lessons.js.

## Rollout

Ships with the next version. The keys are optional; a clone with no `gate-lessons.json` shows no block. Old pinned
copies reject the unknown keys until they update.

## Contract

`<trust>/gate-lessons.json` as in value 1; the block starts with the line `Known gate failures:`; `trickster story
lessons` prints it.

## Test plan

`test/gate-lessons.test.js` (fake gh; temp folders with spaces and non-ASCII; every child ends before its test).
- ship audit refusal logs `test-quality:no-timeout` once per refusal, twice after two refusals, never keyed by file.
- a changed spec without Touches logs `doc-templates:missing-section`.
- a verdict with a short sha logs `agent-gates:verdict-sha`.
- `card brief` shows `Known gate failures:` with the fix line at count 2, nothing at count 1.
- `lessonThreshold` 3 hides a count-2 key; `lessonMax` 1 keeps the highest count.
- `story lessons` prints the block, and nothing when none is known.
- config: the two keys are valid; 0 is refused naming the key.
- the three agent prompts say to run `trickster doctor --audit` on their files before reporting.

## Status

Specced 11-12. Tests first: see the branch's first commit, "Tests first: gate lessons (#891)".
