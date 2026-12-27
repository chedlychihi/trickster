<!-- template: spec -->
# Data of docs/specs/dead-zones.md (#1438)

## Old tests

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| test/lib/load-safe.test.js | update | drop `orchestrateTimeout` case | A |
| test/unit/issue-intake.test.js | update | "orchestrate child gets 4000 ms" becomes start-check case 1 | A |
| test/install/switch-part-c-setup.test.js | keep | `worstCaseMs <= 14000` | A |
| test/story/roles-due.test.js | update | several lines, closing row | B, C |
| test/story/test-audit-offer.test.js | update | offer reached through `story closing` | B |
| test/story/phase3-stories.test.js, test/helpers/legacy-phase3-2.js | update | estimate phases, where asserted | D |
| test/story/cloud-return.test.js, test/lib/switch-part-d-traps.test.js | drop | the parts go | E |
| test/unit/card-readers.test.js | update | drop three `realRunOf` cases | E |
| test/unit/no-password-shown.test.js, test/lib/switch-part-d-away.test.js, test/story/owner-verbs.test.js | update | drop `traps` cases | E |
| test/unit/agents-per-profile.test.js, test/unit/agents-band*.test.js, test/unit/status-line.test.js, hooks/band/section-progress.test.tsx | update | another role for `tracker` | E |
| test/docs/phase4b-docs*.test.js, test/docs/fewer-tokens.test.js | update | agent and command lists | E |
| test/story/inbox-exit.test.js, test/story/agents-per-profile.test.js | keep | old fact kind, cloud flag input | E |

## Other projects

| Project | Uses a removed part? |
|---|---|
| GNG | config and state name no tracker, traps or cloud; 3 `first-use` facts stay as history |
| GNG-trickster-trial | config names none; no facts |
| GNGRaidPlans | no trickster config |
| Friends' projects | cannot be checked from here; the repair covers their configs |
