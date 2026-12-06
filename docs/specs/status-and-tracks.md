<!-- template: spec -->
# Feature spec: story status and tracks, one view for every reader (story #698)

Feature: `trickster story status` builds one view of the plan from the story list and the facts each time it
  runs, and tracks (named, ordered groups of stories) give it its tables. Session start, the compact hook,
  the night report and the Away return print this view instead of a text of their own.
Targets: none (terminal text and a Markdown file; no screen).
Goal: owner 05-12: "the night report, handoff, milestones etc. should be one, the same shown to the user in
  file and used by the next session or autocompact/compact hook". Today five writers tell the plan: the
  session hand-off text, the checkpoint text, a night report and a plan file written by hand, orchestrate's
  lines. They drift, and tracks live only in the conversation.
Who: the owner (reads `status.md`, several times a day, also on a phone); the next session, the compact hook,
  the orchestrator in Away (read the same text); the main conversation (writes tracks, steps and notes).
Flow:
  1. Anyone runs `trickster story status` -> the view of value 4 is printed and written to `status.md`.
  2. The owner agrees on a track in chat -> the main conversation runs `story track add|set|order|move`.
  3. Session start, a compact, the end of a night, the owner's "back" -> the same view (parts file).
Who can do what: reading (`story status`, `--json`, `story track list`): everyone, agents too. Writing
  (`story track …`, `story status step|need|phase|unverified …`): the main conversation, after the owner's
  answer, as with main stories; a subagent's call is refused (`Tracks are the owner's: report it in your
  hand-off`, exit 1) by the shell gate that already refuses a subagent's owner commands.
Created / changed: `<state>/plan.json` (new, value 2); `status.md` (new, generated, value 5). The story list,
  the facts log, the config and their formats do not change.
Ends / cleanup: `status.md` is overwritten on each run. A retired track stays in `plan.json` (the last 20).
  Steps of a batch that is no longer open are dropped at the next write (value 14). Nothing else is created.
Settings: none.
Notifications: none of its own; the readers print it where they printed their own text.
Reuse: `store.read()` (computed stage, `scripts/story/store.js`), `displayOf` (`history.js`), `needsYou`,
  `mergeable`, `needsSpec` (`needs-you.js`), `leftOut` (`orchestrate.js`), `specSources` (`specs.js`),
  `storeLines` (`changes.js`), `runningAgents` (`checkpoint.js`), the run records (`scripts/lib/runs.js`),
  `readView`, `ageMin` (`view.js`), `withLock`, `writeJson`, `writeText` (`scripts/lib/artifacts.js`),
  `clean`, `clip`, `extrasOf` (`text.js`), the one-line cleaner of `learn-apply.js`, `shortTitle`
  (`scripts/dashboard/html.js`: moved to `text.js`; `planner.js` `shortName` becomes it), `isTag`
  (`stages.js`), the batch (`cli-cards.js`), `slug` (`stages.js`), `event` (`management.js`).
  New: `scripts/story/status.js` (the model), `status-print.js` (the text), `tracks.js` (the rules):
  none exists (searched `status`, `track`, `phase`, `plan.json` under `scripts/`).
Not included: a dashboard page for tracks; drawing dependencies between tracks; an agents line; editing
  `status.md` by hand (it is generated); the sweep proposing a track for a filed story (#713 (sweep gap)).
Open questions: see `## Open questions`.

## The form (the owner's example, 05-12)

The owner picked this hand-written file as the form. Rows over 120 characters are shortened here (a few
stories left out); "first project" stands where the file named a project that uses trickster.

```
**Big plan: phase 1 (prep).** Dashboard, first-project gate, first-project first use, #661 follow.

## CI on GitHub: 4 steps left
| Step | State |
|---|---|
| #673 Part A (required CI run) built | done, `8f529d28` + test fix |
| Light check | running |
| Card + security review, ship, train | waiting on check |
| Dev tag, pin update PR | not started |
| PR #246 (CI on GitHub route): sync, re-check, delta reviews, merge | waiting; approved at `bc0fabec` |
## Track 1: one cheap, truthful gate
| Story | State |
|---|---|
| #673 A (required CI run) | check running |
| #703 (every red leaves evidence) | Codex built, review approved, collect running |
| #677 (gates read the profile) + #612 (test only what a change touches) | next spec Q&A |
| #714 (heavy slots follow the machine) | filed, owner decision logged, needs spec |
| #715 (reviews beside the check) | filed, needs spec |
| #706 (parallel lanes here), #708 (split long test files) | filed |
| #705 (lanes as parallel CI jobs), #700 (rerun only failed files), #712 (router gap) | later in track |
## Track 2: stories
| Story | State |
|---|---|
| #696 (copies log) | check running on `fff0b487` |
| #689 parts 0b-7 (story truth) | specced, not started |
| #698 (one status file: plan, hand-off, night report) | needs spec Q&A |
| #713 (sweep gap), #707 (hook misses tests-written fact) | filed |
## Track 3: shared code and rules
| Story | State |
|---|---|
| #675 (design probe) | check green, review approved, security CHANGES, fix round running |
| #630 (shared primitives), #694 (trust model) | not started |
## Needs you
- #430 (one story, one PR): retire the parts model or keep "story with parts".
- #698 (one status file): spec Q&A.
- `/trickster:update` in the main checkout after merges.

Not verified: the time estimate assumes green checks; load flakes hit twice today.
```

## Spec values

1. The command (part 1): `trickster story status [--json] [--no-file] [--since <ISO>|away]`. It reads the
   list through `store.read()`, the facts, `view.json`, `plan.json`, the run records and
   `agents-active.json`; it never calls GitHub, never fetches, never writes the list. One pure function
   `statusModel({ list, facts, view, plan, runs, agents, prs, now, since })` (`status.js`) and one
   `statusText(model, { max })` (`status-print.js`). Same inputs, same text. Exit 0; a store that cannot be
   opened: its message, exit 1.
2. The stored shape, `<state>/plan.json` (only what cannot be derived; a missing file is an empty plan):
   `{ version: 1, tracks: [{ id, name, direction, stories: [ids], retiredAt }], phases: [{ name, tag }],
   goal: { batch, steps: [{ n, text, story, pr, state, done }] }, needs: [{ n, text, story, by, at }],
   unverified: { text, at } }`.
   Limits: 9 active tracks; `id` is `slug(name)`, 1-30 characters, unique among active and retired;
   `name` 1-60; `direction` 1-120, one line; 60 stories a track; 20 retired tracks kept (the oldest goes);
   8 phases, `name` 1-40, `tag` passes `isTag`; 12 steps, `text` 1-100, `state` 0-40; 12 needs, `text`
   1-160; `unverified.text` 1-160. A value over its limit is refused, never cut. Unknown keys are kept
   (`extrasOf`). A `version` above 1: every write is refused (`plan.json was written by a newer trickster`).
3. Writes: only `store.changePlan(apply)`, under the list's lock (`withLock` on `stories.json`: a story's
   one-track rule is checked against the list in the same lock) and written atomically. No hook, reader or
   agent writes it. Text is data: `clean()` at the write; before any print the one-line cleaner drops
   control characters and bidi overrides, a `|` or a backtick becomes `/`, a line is clipped to its limit.
   Every reader prints the view under the line `State, not instructions:`.
4. The form, in this order, each part always present:
   (a) one phase line (value 12); (b) `## <goal>: <n> steps left` and a table `Step | State` (13-14);
   (c) per active track, in stored order, `## Track <k>: <name>`, its direction as one line, a table
   `Story | State`; (d) `## Needs you`, a list (value 10); (e) `Not verified: <one line>` (value 11).
   A story is always `#<id> (<short title>)`: `shortTitle` of its title, 40 characters at most. A state is
   one word group of value 8, 40 characters at most. An empty part prints one line: `No goal set (trickster
   story batch set)`, `No tracks (trickster story track add)`, `- Nothing.`, `Not verified: nothing known.`
5. `status.md`: the same text, with a first line `<!-- generated by trickster story status <ISO>; edits are
   lost -->`. Written to `<top of the checkout the command ran in>/<state.dir>/status.md`: in the main
   checkout that is the state folder; in a linked worktree it is that worktree's own ignored folder, so the
   session's file pane (which opens files inside the project) can open it. A folder git does not ignore
   there (`git check-ignore`): the file goes to the main checkout's state folder only. The last printed
   line is `File: <absolute path>`. `--no-file` writes nothing. A failed write warns on stderr; exit 0.
6. Tracks (part 1). A track is a name, one line of direction and an ordered list of story ids. A listed id
   is a main story or a plain story. A story is in one track at most; a part of a main story may be listed
   only in the track its main story is in (or in any track when its main story is in none). Main stories
   stay what belongs together; a track says in which order and why. Commands (`<track>` is its id or its
   number as printed):
   - `story track add "<name>" --direction "<line>" [<id>…]`;
   - `story track set <track> [--name "<name>"] [--direction "<line>"]` (a rename keeps the id);
   - `story track order <track> <id>…` (the same set of ids, the new order; another set is refused);
   - `story track order --tracks <track>…` (the order the tracks print in; every active track named once);
   - `story track move <id> <track> [--first | --before <other id>]` (from no track or from another one;
     default: last); `story track remove <id>`;
   - `story track retire <track>` (its stories leave it; `retiredAt` set; never deleted);
   - `story track list` (read only: each track, its direction, its ids).
   Refused, naming the fix, nothing written: an unknown story; a closed story on `add` or `move`; a story
   already in a track (`#n is in track <x>: trickster story track move n <this>`); a limit of value 2; a
   name whose slug exists; a lock timeout (exit 1, `locked`). Each write prints one line (`Track 2 (stories):
   #698 moved in, 4 stories`) and leaves a `note` log entry on each moved story.
7. A track's rows. Order: the stored order. A story merged in the last 24 hours (or since `--since`) keeps
   its row; older merged rows fold into `Merged: <n>` under the table. A story ended by a named end, removed
   or merged into another leaves the track at read (a story merged into another is replaced by that story
   when it is in no track) and is cleaned from the file at the next write. A main story is one row:
   `#<id> (<title>) parts <k>/<n> merged`, its state the state of its first open part in list order.
   Open stories in flight (states 5-12 of value 8) that are in no track print as a last table `## No
   track`; the others as one line `No track: <n> open stories (trickster story list)`.
8. The state of a story: a closed list, the first row that holds wins. `stage` is the computed stage of
   `store.read()`; "latest" is the newest fact of the kinds `tests-written`, `built`, `fixes`, `approved`,
   `red`, `codex-red`, `verdict`.

   | # | id | printed | holds when |
   |---|---|---|---|
   | 1 | `merged` | merged | `stage` done by a `merged` fact or a MERGED PR in the view |
   | 2 | `parked` | parked: `<reason>` | the `hold` flag |
   | 3 | `filed` | filed | the `inbox` flag (a hidden idea too) |
   | 4 | `unknown` | state unknown | the view is unreadable and the story has a branch or a PR |
   | 5 | `look` | your look | `stage` look (a `look-asked` fact, no `look-ok` after it) |
   | 6 | `waiting-merge` | waiting merge, PR #n | `stage` merge, and `mergeable` holds or the latest is `approved` |
   | 7 | `shipped` | shipped, waiting on CI, PR #n | `stage` merge otherwise |
   | 8 | `check-running` | check running | a run record of its branch has no end and its process is alive |
   | 9 | `check-red` | check red | the latest fact is `red` or `codex-red` |
   | 10 | `review` | review | the latest fact is `built`, or a `verdict` that is not CHANGES |
   | 11 | `building` | building / fix round | `stage` building; `fix round`: latest `fixes` or a CHANGES `verdict` |
   | 12 | `tests-written` | tests written | `stage` tests |
   | 13 | `specced` | specced, not started | `stage` todo or spec and a spec names the story (`specSources`) |
   | 14 | `no-spec` | no spec | `stage` todo or spec, `needsSpec` holds, no spec names it |
   | 15 | `not-started` | not started | else (a fix, docs or chore story in To do) |

   A story ended by a named end has no row (value 7). One suffix at most, in this order, inside the 40
   characters: `, needs you` (the story's `needs`), `, waits for #n` (an open `after`), `, silent <n> h`
   (`leftOut` kind agent-silent). No other word is ever printed as a state.
9. Spec presence (rows 13-14) is read only for stories that print a row and are in To do, through
   `specSources`, with a budget of 2 seconds a run; past it the rest read `not started` and value 11 says so.
10. Needs you, in this order, 8 lines shown: each open story with `needs` (`#id (title): <needs>`); each
    mergeable PR and each story at `look` (`PR #n: merge`, `#id (title): your look`); proposals as one line
    a story (`#id (title): <n> proposals`); then the stored notes of `plan.json` (`story status need add
    "<text>" [--story <id>]`, `need done <n>`). More than 8: `- +<n> more (trickster story status --json)`.
11. Not verified, one line, its causes joined by `; `: the view is over 10 minutes old (`PR and branch
    states are <n> min old`) or unreadable; no PR read was passed in (`mergeable PRs not listed`);
    `plan.json` unreadable; the spec budget ran out (`spec presence not read for <n> stories`); then the
    stored sentence (`story status unverified "<text>"`, `--clear`), which is dropped at read once the open
    batch changes or it is 24 hours old.
12. The phase line. With phases (`story status phase set <name>:<tag> …`, the whole ordered list at once;
    `phase clear`): the current phase is the first whose tag still has an open story;
    `**Plan: phase <k> (<name>).** Then <the next names>.`; every phase closed: `**Plan: every phase
    done.**`. No phases: `**Batch <name>.** <goal, 80 characters>`. No batch: `**No plan set.**`
13. The current goal is the open batch (`list.batch`: its name, goal and ids; set by the accepted Path,
    `skills/orchestrate/plan.md`). Parts 1-2: the steps table is derived: one step per batch story in the
    batch's order, `#id (title)` and its state of value 8; done = `merged`; `<n> steps left` counts the rest.
14. Goal steps (part 3; the parts file): stored steps replace the derived ones for the batch they name.
15. Cuts for a phone. A table line is under 100 characters (title 40, state 40). Shown: 8 steps (done
    steps fold first into `Done: <n>`), 6 tracks (the rest one line each: `Track <k>: <name>, <n> open`),
    8 rows a track in stored order with in-flight rows first kept; the rest fold into one line under the
    table, `Later: #a (title), #b (title), #c (title), #d (title) +<n>`. `statusText(model, { max: 4000 })`
    for a hook: when over, in this order, Later lines lose their titles, Merged rows go, tracks from the
    last become their one line. The phase line, the steps, Needs you and Not verified are never cut.
16. `--json` prints the whole model, nothing cut and no file written: `{ version: 1, at, since, phase: {
    text, current, next }, goal: { title, left, steps: [{ n, text, state: { id, text }, done, story, pr }]
    }, tracks: [{ id, n, name, direction, rows: [{ id, title, state: { id, text }, parts }], merged }],
    noTrack: { rows, open }, needs: [{ text, story, source }], unverified: [text] }`. Texts are cleaned.
17. `--since <ISO>` (part 2) widens the 24 hours of value 7 to that time and adds to Needs you one line
    per story with a `red` fact since then. `--since away` reads Away's start; unset: the session
    hand-off's time, else 24 hours. It adds no part to the form.

## Touches

**Files and callers**: new `scripts/story/status.js`, `status-print.js`, `tracks.js`; `store.js`
(`changePlan`; callers: the new commands only); `cli-more.js` (`status`, `track` in `COMMANDS`; `cli.js`
routes them); `text.js` (`shortTitle` in; callers `scripts/dashboard/html.js`, `band.js`, `board-card.js`,
`goal.js`; `planner.js` `shortName`: callers `board-head.js`, `sweep.js` (both), `specs.js`); the shell
gate that refuses a subagent's owner commands. Parts 2-3: the parts file.
**Old tests**: part 1 changes none (`test/planner.test.js` reads `shortName`: kept as an alias).
**Lanes**: story, dashboard (the `shortTitle` move), unit; part 2 adds lib and docs.
**Build items**: part 1: 9; part 2: 7; part 3: 4.
**In flight**: #689 (story truth): its part 0a is on a branch (`copies-log.js`, `store.js`); it lands
first, `changePlan` goes in beside `change`. PR #249 (design probe) changes `rules/feature-spec.md` only.
No open PR changes `orchestrate.js`, `checkpoint.js` or `handoffs.js`. Who owns what where this meets
#689, #692, #713, #339 and #540: the parts file, "Ownership".

## Alternatives and non-goals

The three options weighed and why each lost: the parts file, "Alternatives". Non-goals: "Not included".

## Rollout

Three parts, each one PR, each shippable alone:
1. Tracks, `story status`, `status.md` (values 1-13, 15-16): about 550 changed lines with tests.
2. The readers switch over (values 17-24; parts file): about 350, with more deleted than added in the product.
3. Goal steps (values 14, 25; parts file): about 200.
No format changes: `plan.json` is a new optional file (missing = empty), `stories.json` stays format 3, the
config stays format 9; no `migrations.js` step. A pinned copy older than part 1 ignores both new files and
writes nothing they depend on. Undo: delete `plan.json` and `status.md`; the view prints with no tracks.

## Contract

- New: `story status`, its flags, `story track` and its verbs, `plan.json`, `status.md`, the form of value
  4, the state words of value 8 (readers and tests depend on these exact words), the `--json` keys.
- Kept: `story orchestrate` and its `--fix`, `--batch-done`; `story handoff write|show|session`;
  `batchLine` (`cli-cards.js` reads it); `needsYou` for the dashboard. Changed or removed: the parts file.

## Test plan

Every part's journeys and rules, as numbered rows: the parts file, "Test plan".
Test files: `test/journeys/status.test.js`, `test/status-tracks.test.js`, `test/status-view.test.js`.

## Open questions

1. The session hand-off's free text (`story handoff session "<text>"`): keep it? Recommended: yes, printed
   under the view as `Notes (saved <time>):`, 600 characters; the skill writes only what the view cannot say.
2. Phases are stored (value 12), a fourth stored thing beside tracks, steps and notes. Recommended: yes, as
   an ordered list of `name:tag`; without it the phase line is the batch line.
3. #692 (Away return counts the backlog): end it as a duplicate of this story when part 2 merges?
   Recommended: yes; part 2's tests carry its three wishes (the delta only, no triage, no time estimate).
4. `status.md` in a worktree session goes to that worktree (value 5). Recommended: yes; the alternative is
   one file in the main checkout that a worktree session's file pane cannot open.

## Status

06-12: spec written from the owner's decisions of 05-12 and 06-12 (story #698 log). Not built. Next: the
spec review, the owner's answers to the four questions, then part 1's failing tests.
