# When an approval stays

The subject is the PR's own diff since the approved head. First matching row wins.

| A changed file since the approval (first match) | card approval | security approval |
|---|---|---|
| any, after a hand-resolved merge of the base or with an unread diff | runs again | runs again |
| on the risky list | runs again | runs again |
| `docs/changes/**`, `CHANGELOG.md` | stays | stays |
| under `test/**`, or `*.css`, or a picture under `docs/pictures/**` (never under `scripts/**`) | runs again | stays |
| the settings file, only `version` up or test files added that the lane runs | runs again | stays |
| decides for a gate, steers agents, installs, builds or starts something, or is no plain file | runs again | runs again |
| anything else | runs again | stays, and the card-reviewer reads the new head |

A security approval of specs, docs and tests alone, or of a branch with no risky file, is asked again for every file. A card-reviewer's
`needs-security-look` ends it at any commit (`docs/specs/risk-follows-change.md`).
