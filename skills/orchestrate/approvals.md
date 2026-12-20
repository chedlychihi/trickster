# When an approval stays

The subject is the PR's own diff since the approved head. First matching row wins.

| A changed file since the approval (first match) | card approval | security approval |
|---|---|---|
| any, after a hand-resolved merge of the base or with an unread diff | runs again | runs again |
| on the risky list | runs again | runs again |
| `docs/changes/**`, `CHANGELOG.md` | stays | stays |
| under `test/**`, or `*.css`, or a picture under `docs/pictures/**` (never under `scripts/**`) | runs again | stays |
| anything else | runs again | runs again |
