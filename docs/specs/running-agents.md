<!-- template: spec -->
# Bug fix spec: every running agent on the dashboard (story #386)

Problem: not every running agent shows on the dashboard (owner 30-11). Agreed with the owner 01-12 (Q&A logged on #386).
Flow: the agents-status hook (`scripts/hooks/agents-status.js`) keeps `<state>/agents-active.json`; the dashboard
  (`scripts/dashboard/running.js` `agentsOf`, the Board band `band.js` `agentsHtml`) draws every entry.
Reuse: `agents-status.js` `start`, `begin`, `tool`, `resume`, `entryOf`; `running.js` `agentsOf`; `band.js` `agentsHtml`.
Touches: `scripts/hooks/agents-status.js`, `scripts/dashboard/running.js`, `scripts/dashboard/band.js`.
Open questions: none (who writes a cloud session's entry and takes it off: answered by docs/specs/cloud-return.md, #387).

## Spec values

Reproduced 01-12 (each start, SubagentStart, tool use and stop fed to the hook as Claude Code sends them):

1. (a) Resumed by a message. An agent on a story comes back (`resume` finds its story from its `agent-stopped` fact).
   An agent on no story does not: `resume` needs a story, so after its stop it never shows again. Fix: a resumed agent
   on no story is listed again under its role and agent id, with a job line and a start time.
2. (b) Every role. Every role started with a `subagent_type` shows (builder, card-reviewer, test-writer, pr-shipper,
   security-reviewer and the rest). Two do not: an Agent started with no `subagent_type` (Claude Code's
   `general-purpose`; `start` returns before listing it), and an agent whose start the hook never saw, on no story
   (`begin` only lists it through `resume`, which needs a story). Fix: both are listed, the first as
   `general-purpose` from its start and claimed (one entry) at its SubagentStart.
3. (c) Cloud sessions. A cloud session leaves no local record today, so nothing can show it. The smallest record: an
   entry `{ role, job, since, cloud: true }` in `agents-active.json`. The hook never claims it (no `agentId` from a
   local SubagentStart) and never takes it off at a local agent's stop; the dashboard keeps `cloud` and marks the row
   (`data-cloud`, the visible word "cloud").

## Test plan

- `test/workflow-self-fixes.test.js` "#386 (a)", "#386 (b)", "#386 (c)": the hook process with its stdin payloads,
  the list read back; two guards (a story agent's resume, the owner's four roles) that pass today.
- `test/board-redesign-band.test.js` "band: a cloud session's agent …": the Board route's band rows.

## Status

Tests first: the "Tests first: #386 running agents (failing)" commit (5 failing, 2 guards passing). Built: (a), (b)
and (c) pass (`resume` lists a storyless agent under its role and id; `start` lists an Agent with no `subagent_type` as
`general-purpose`; `entryOf` and `begin` skip a `cloud` entry; the band marks it `data-cloud` and "cloud"). The cloud
entry is written by `story card brief <id> --cloud` and taken off by the watcher at the build's Status push (#387).
