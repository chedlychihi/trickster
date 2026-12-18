<!-- template: spec -->
# Fix spec: the CI job time limit is a setting (story #751)

PR #264 was cancelled at 15m17 with the `unit` lane running (CI run 47743394411): the generated workflow wrote a literal
`timeout-minutes: 15` (`scripts/install/ci-workflow.js`). Owner rule: a workflow part a user could tune is a setting
with a default. Extends `docs/specs/ci-route.md` (the generated workflow) and `docs/specs/required-ci-run-part-b.md`.

## Spec values

Since #699 (`windows-run-result.md`, values 1 to 3) the limit is per system and `ciJobMinutes` has no built-in
default; where that spec differs from values 1 and 4 below, it wins.

1. **Key**: `prGate.ciJobMinutes`, an integer from 5 to 120, default 30. The generator writes it as the job's
   `timeout-minutes`; nothing else in the workflow changes.
2. **Invalid value** (4, 121, 1.5, a string): a config error naming the key, "prGate.ciJobMinutes: must be an integer
   from 5 to 120", through the same schema as `ciWaitMinutes` (`scripts/lib/config-ci.js`).
3. **Regenerating**: setup and `update --workflow` write the configured value. A file generated with another value still
   counts as generated (setup may rewrite it).
4. **Merge gate**: the base's workflow must equal the text generated with the base config's value; a PR's workflow must
   equal the text generated with the PR's own config value (validated, else the base's), so one PR changes key and file.
   The base file may also be the legacy 15-minute text (every workflow merged before this fix); the PR file never.
5. **No migration step**: an optional key with a default needs none (`scripts/lib/migrations.js`, `audit.longDocsExempt`).
6. **Lanes**: a change of the key selects lanes like any other `prGate` key (not added to the allow list).

## Test plan

- Default: the generated workflow carries `timeout-minutes: 30`; `withDefaults` reads 30.
- A configured value (45) is written; 5 and 120 are accepted; 4, 121, 1.5 and "30" are refused naming the key.
- Everything but the one line is identical across values.
- The merge gate accepts a base file generated with the base's value, and a PR that changes key and file together;
  it refuses a file that has another value than its config.
- A legacy 15-minute base file (no key) passes, with the same file or the 30-minute one at the head; any other head
  difference, and a base file of another value, are refused.

## Status

07-12: spec written with the fix; no Q&A round (the owner named the key, range and default in the story).
