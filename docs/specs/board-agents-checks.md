<!-- template: spec -->
# Board: the Agents and Checks sections (#965)

Part of `board-sections.md` (values 4 and 5), which holds the agreement, the parts and the files. Agreed on 22-12, moved here unchanged on 23-12.
Look and texts: `board-look.md`; pictures `docs/specs/pictures/board-sections-part-agent.png`, `-part-check.png`; a red check and a quiet agent beside the columns: `board-cards-5.png`.

## Spec values

Every section below, up to the Test plan.

## Agents at work: rich cards, two across

- A card: role with "13 of ~40 min", the story's title, `#id · model` or what it does now, its last three commits as ticked steps with times. An agent without commits shows no steps. Nothing is invented.
- Cost: commits are kept per branch sha, from the one branch listing of #1175; no git process on a redraw. The branch: `link.branch`, else the `agent-started` fact. The model is saved when the agent starts; unknown: left out.
- A Codex job's card: "done 26 min ago", "5 files changed", up to three names "and n more", its command `trickster codex collect <id>` with Copy (collecting runs the job's code here, so it stays a command). The runner saves the names in the job record when the job ends. No new write.
- The title's link covers the card and opens the story; buttons lie above it. No Stop. An agent without a story shows its job and is no link.
- Quiet: no sign of life for the profile's `quietMinutes` (default 10; 0: never): the card is amber, "quiet for 14 min". The server sends the time of the last sign and `quietMinutes`; the page counts. Never quiet: a cloud agent, a Codex job, an agent with a shell call open.
- An ended agent leaves at once. Order: quiet first, then the longest running.
- Now reads the same agent data: same role, time and quiet word.
- "~40 min" only from five or more finished jobs of the role. A job is one agent, all its working stretches added, without the idle time between (`numbers.js` counts every stretch as a job today).

## Checks: running and red only

- A row: story, one bar piece a part, "4 of 7 passed, now: story" or "1 of 3 failed", GitHub or This PC with its time. Red first, then the newest. The title opens the story, the rest of the line the check.
- Open: the parts as a list at the left, the lines of the chosen part at the right. "Full log" and Stop (asks first) for this PC, "Open on GitHub" for GitHub, Copy for both.
- Its own list `boardChecks`, picked from all check records; the ten newest in `checks` stay as they are (cards and Now read them by place).
- Red on this PC: only for `main` or the branch of an open story (the rule of `redChecks` in `needs.js`, "worked on" ones included), until a newer check of that branch starts or passes.
- GitHub: the open PRs' checks the server already reads each minute (`scripts/dashboard/prs.js`), plus their parts, first failed part, start, end and address. The failing lines: one read when a part turns red, kept until it changes (`gh run view --job <id> --log-failed`, GitHub Actions only, up to 16 MB, colour codes stripped, `--allow-escape-sequences` where this `gh` knows it): the first failing test with its lines, else the last 20 lines; unread or another service: the part's name and "Open on GitHub". Which checks count: today's filter in `ciOf`. The story: by `link.pr`, else by `link.branch`.
- All green: "All green", "3 passed today", the last passed story. Not read: "1 red, GitHub not read since 14:05".

The cards of the columns show the same agents and one check a story: `board-cards.md`, "One record a story" and "Data". GitHub's read therefore also keeps the passed state of an open PR with a story, for the record only; the Checks list stays running and red. A run on this PC counts for a card only while it runs or at the branch's head commit, so a red row here can stand beside a card without a check.

## Contract

| New | Shape |
|---|---|
| `agents[]` in `/api/state` | adds `doingAt` (null: never quiet), `model`, `steps: [{ text, at }]` (at most 3 commits), `job`; beside the list `quietMinutes` |
| a Codex job in `agents`, running or finished and not collected | adds `files` (at most 3 names and the total) |
| `boardChecks` in `/api/state` | this PC's running checks and the red ones, with their parts |
| `prChecks` in `/api/state` | `{ readAt, failed, rows: [{ pr, story, state, parts: [{ name, state, seconds }], failed, lines, startedAt, endedAt, url }] }`, rows running and red only; absent: no GitHub; `failed`: the last read did not work, the rows are older |
| `usual` on a check and its parts; `passedToday` with the last passed | from this clone's records |

## Threat model

A PR's check name and address come from GitHub: names and log lines are text; an address is a link only when it starts with `https://github.com/`. No new write.

## Test plan

| Journey | Cases |
|---|---|
| board-agents-line | quiet at `quietMinutes` on the page's clock, 0 never; never a cloud agent, a Codex job or an open shell call; no steps invented; an ended agent is gone |
| board-checks-line | red first and until replaced; a red branch of no open story left out; one `gh` read a red check, none on a redraw; no GitHub, unread GitHub; a foreign address is no link |

## Status

- 23-12: written from the accepted target; agreement and state: `board-sections.md`.
