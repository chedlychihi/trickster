# Ended agents leave the running list (#1199)

An agent stopped by hand leaves the stored list at once; a start that never runs leaves after five minutes.

| Entry or event | Result |
|---|---|
| Successful `TaskStop` with an agent's id | Removes that agent and its background commands, from the main conversation or another agent |
| Command's id or failed `TaskStop` | A command's id removes its command row; a failed stop removes nothing |
| Start without `agentId`, cloud status or `pid`, at least five minutes old | One shared test hides it on reads and removes it on the next list write |
| Claimed, cloud, imported or fresh entry | Keeps the existing twelve-hour expiry |
