# #1088 Config format 18
<!-- template: spec v4 -->

Commit `trickster.config.json` as the format 18 migration (#1005) wrote it: the version number and four blank lines. No behaviour change.

## Design probe

Uncovered: nothing, no behaviour changes.
General form: the migration writes the config for every project.
Wins: the main checkout is clean again.
Cost: one small PR.
Changeability: the next format step overwrites the number.

## Touches

- trickster.config.json
- test/dev-config-format.test.js (accepts the number a later state-only step writes)
