<!-- template: spec -->
# Finish command: the merge tests that turn red

Part of `finish-command.md`, Touches "Merge tests". Measured 23-12.

## Without a card-reviewer's verdict
Value 1's check for a never reviewed story: 84 tests in 29 files turn red.

| Own setup today | Files (red tests) |
|---|---|
| no, `test/helpers/secured.js` | `test/merge/`: `ci-route-merge` 2, `ci-route-review` 2, `gates-read-profile-ci` 4, `lane-folder-gate` 1, `lane-reuse-guards` 10, `lane-reuse-review` 1, `local-gate-switch-merge` 6, `local-gate-switch-prints` 1, `merge-wait` 6, `profile-proof-compare` 2, `profile-proof-merge` 1, `required-ci-run-merge` 5, `ship-merge-fixes` 4, `ship-merge` 4; `test/unit/lane-reuse-3` 1 |
| yes | `test/merge/`: `design-gate` 6, `gates-read-profile` 3, `look-ok-stale-merge` 6, `merge-pipeline` 1, `phase5b-merge` 3, `profile-proof-merge` 1, `ship-merge-test-only` 2; `test/story/`: `story-check` 3, `story` 2, `words-only` 1; `test/unit/`: `import` 1, `look-ok-chat-guards` 1, `look-ok-chat` 2, `review-approval-head` 1, `ui-look` 1 |

## Code without a story
Value 1's refusal, first 28 of 61 files of `test/merge/`: 48 tests in 10 files turn red.

| Files (red tests) |
|---|
| `ci-result` 9, `ci-route-merge` 9, `dev-pin-merge` 15, `gaps-run-22-12-lint` 4, `gates-read-profile` 1, `gates-read-profile-ci` 1, `gates-read-profile-line` 1, `lane-reuse-guards` 1, `lane-reuse-provenance` 2, `lane-reuse-review` 5 |
