<!-- template: spec -->
# Board: the Agents and Checks sections

Part of `board-sections.md` (values 4 and 5), which holds the agreement, the parts and the files. Agreed on 22-12; data sources checked against the code on 23-12.
Look and texts: `board-look.md`; pictures `docs/specs/pictures/board-sections-part-agent.png`, `-part-check.png`; a red check and a quiet agent beside the columns: `board-cards-5.png`.

## Spec values

Every section below, up to the Test plan.

## Agents at work: rich cards, two across

- A card: role with "13 of ~40 min" (any name: a project's own agents too, `board-cards-values.md`, "Colours"), the story's title, `#id · model` or what it does now, its last three commits as ticked steps with times. Its commits: only those not on the base and newer than its `since`, so a fresh branch, or a reviewer on a builder's branch, shows no steps. Nothing is invented.
- Cost: new `scripts/dashboard/branch-heads.js` lists the branches' heads without waiting (one `git for-each-ref`, at most every 5 s, only while a page is open) and reads three commits once per head, only for branches with a running agent; no redraw starts git. A new head changes the state's key. The branch: `link.branch`, else the `agent-started` fact. The model is saved when the agent starts: the one asked for, else the role's own; unknown (a project's own agent): left out.
- Codex: `agents` holds agents only and `codex` keeps meaning running, so today's Now and cards stay right. Finished, not collected jobs come in their own field `codexDone`. This section draws all three; only running ones count as moving.
- A finished Codex job's card: "done 26 min ago", "5 files changed", up to three names "and n more", its command `trickster codex collect <id>` with Copy (collecting runs the job's code here, so it stays a command). The runner saves three names and the total in the job record when the job ends, where it saves `changed` today; an older job shows no names. No new write.
- The title's link covers the card and opens the story; buttons lie above it. No Stop. An agent without a story shows its job and is no link.
- Quiet: no sign of life for the profile's `quietMinutes` (default 10; 0: never): the card is amber, "quiet for 14 min". The server sends the time of the last sign and `quietMinutes`; the page counts. Never quiet: a cloud agent, a Codex job, an agent with a shell call open (`waitsOn`; the call log is read again only when it changed). The profile is read again only when the config or git's settings change.
- An ended agent leaves at once. Order: quiet first, then the longest running.
- Now reads the same agent data: same role, time and quiet word.
- "~40 min" only from five or more finished jobs of the role. A job is one agent, all its working stretches added, without the idle time between (`numbers.js` counts every stretch as a job today and is content with three).

## Checks: running and red only

- A row: story, one bar piece a part, "4 of 7 passed, now: story" or "1 of 3 failed", GitHub or This PC with its time. Red first, then the newest. The title opens the story, the rest of the line the check.
- Open: the parts as a list at the left, the lines of the chosen part at the right. "Full log" and Stop (asks first) for this PC, "Open on GitHub" for GitHub, Copy for both.
- Its own list `boardChecks` (new `scripts/dashboard/board-checks.js`), picked from all check records; the ten newest in `checks` stay as they are (cards and Now read them by place).
- Red on this PC: only for `main` or the branch of an open story (`redChecks` of `needs.js`, asked without the agents, so "worked on" ones are included), until a newer check of that branch starts or passes.
- GitHub: the open PRs' checks the server already reads each minute (`scripts/dashboard/prs.js`), plus their changed files (`files` in the same `gh pr list --json`, for `open` in `board-cards.md`), parts, first failed part, start, end and address. The failing lines: one read when a part turns red, kept until it changes (`gh run view --job <id> --log-failed`, GitHub Actions only, up to 16 MB, colour codes stripped, `--allow-escape-sequences` where this `gh` knows it): the first failing test with its lines, else the last 20 lines; unread or another service: the part's name and "Open on GitHub". Which checks count: today's filter in `ciOf`. The story: by `link.pr`, else by `link.branch`.
- All green: "All green", "3 passed today", the last passed story. Not read: "1 red, GitHub not read since 14:05".

The cards of the columns show the same agents and one check a story: `board-record.md`, "One record a story" and "Data" (part 5). GitHub's read therefore also keeps the passed state of an open PR with a story, for the record only; the Checks list stays running and red. A run on this PC counts for a card only while it runs or at the branch's head commit, so a red row here can stand beside a card without a check.

## Contract

| New | Shape |
|---|---|
| `agents[]` in `/api/state` | adds `doingAt` (null: never quiet), `model`, `steps: [{ text, at }]` (at most 3 commits), `job`; beside the list `quietMinutes` |
| `codexDone` in `/api/state` | Codex jobs finished and not collected: `[{ story, finishedAt, files: { names, total } }]` (at most 3 names); `files` also in the job's record |
| `boardChecks` in `/api/state` | this PC's running checks and the red ones, with their parts |
| `prChecks` in `/api/state` | `{ readAt, failed, rows: [{ pr, story, state, parts: [{ name, state, seconds }], failed, lines, startedAt, endedAt, url }] }`, rows running and red only; absent: no GitHub; `failed`: the last read did not work, the rows are older |
| `usual` on a check and its parts; `passedToday` with the last passed | from this clone's records |

## Threat model

A PR's check name and address come from GitHub: names and log lines are text; an address is a link only when it starts with `https://github.com/`. No new write.

## Test plan

A "never" case (nothing shown, no row, no word) stands in the same test as its positive twin, so an empty page cannot pass it.

| Journey | Cases |
|---|---|
| board-agents-line | quiet at `quietMinutes` on the page's clock, 0 never; never a cloud agent, a Codex job or an open shell call; own commits show; a fresh branch, and a reviewer on a builder's branch, show no steps; a finished Codex job stands in `codexDone`, not in `agents` or `codex`, and moves nothing; an ended agent is gone; a project's own agent has a card; an unknown model is left out; no redraw starts git |
| board-checks-line | red first and until replaced; a red branch of no open story left out; one `gh` read a red check, none on a redraw; no GitHub, unread GitHub; a foreign address is no link |

## Status

- 23-12, last: the critic's findings 1, 3, 4 and 8 (`board-sections.md`, "Critique").
- 23-12, later: sources renamed to today's (`agent-pulse.js`, `branch-heads.js`); Checks and Agents are parts 3 and 4.
- 23-12: written from the accepted target; agreement and state: `board-sections.md`.
