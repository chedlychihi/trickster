<!-- template: spec -->
# Night by the hour: the plan, the night and the daytime stock

Belongs to `night-by-the-hour.md`.

## The plan: `trickster story orchestrate --plan [--until HH:MM]`
The script computes and prints it; the session shows it as it is. It reads only, but for the last stock count.
Its time limit is 60 s; past it the plan says how many stories were not checked.

| Piece | Rule |
|---|---|
| Window | now until the end (the switch's time, else `--until`, else the night `until`) minus `wrapUp` |
| Past night | one `nightRun` switch-on until its end or "off"; a moved end is the same night; under 1 hour is skipped |
| Pace | merged stories per hour in the last 5 past nights: print lowest to highest and the usual (median) |
| No pace | under 2 past nights: 1 story an hour, and the line says so |
| Tonight's pace | replaces the usual after an hour of building with 2 merges |
| Size of the night | pace × window hours = planned stories; spares = `spare` percent of that, rounded up |
| Ready | a `--ready` row of group `ready` (spec agreed or none needed, no open question, not held, not too big) |
| Order | `startsOf`'s `free`, called with the ready rows' ids and the `agreed` copy (as `ready-list.js` `lines` builds it): once above the line, once below (a copy without `line`); preparations are not `busy`; waiting ones after |
| End time | story k ends at now + k / pace |
| Too late | a story whose estimate is longer than the time left is not started; a smaller ready one goes first |
| Stock | ready, planned, spares; missing ones: the next stories to ask about (rows `needs your answer`, `spec first`, then below the line), only as many as fill the gap |

```
Night until 12:00, wrap up 11:30
| End by | Story    | Estimate |
| 21:13  | #12 name | 48 min   |
| 22:16  | #14 name | default  |
Stock: 3 ready of 14, plus 4 spares: ask about #31, #32, …
Pace: 0.8 to 2.9 stories an hour, usual 0.95 (last 5 nights)
weekly stop: 85% (modes.usageCap)
night run: until 12:00
```
- `default`: the build phase has under 5 runs of its kind; other phases are not judged.
- The two last lines are `limitLines`: a usage stop can end the night early.
- shortcut: the end time counts stories whatever their size; weigh by estimate if the plan is often off.

## One spec read
Measured here: `story orchestrate --ready` took 2 min 48 s for 21 stories (builder's read): `rowOf` searches the specs again per story.

| Thing | Rule |
|---|---|
| Read | `specSources` once for all stories, shared by `--ready`, count and plan; passed to `assess({ sources })`, `readRefusal`, `riskyHeld`, as `steps-plan.js` shares its read |
| First build item | measure on this clone before and after, note both in `## Status`; the 5 s and 60 s limits are changed there if they cannot hold (not tried) |

## The night

| Time | Main conversation |
|---|---|
| Phrase typed | start every ready story (also before `from`), run `--plan`, show it, ask its yes as plain text |
| Owner wrote again | only from now the question tool: yes / change; on yes `story move <id> above --why`, never the line past unready ones; first rounds (#1406), specs and critiques for every planned story, one answer session; then "that was the last question" and `--plan` again |
| What ends the wait | the owner's next message, or a background timer: at `from`, or 10 minutes when `from` is past. At its end: recommended answers, screens too (`docs/specs/first-round.md` values 4 and 7); loosening a safety check waits; a first round never answered waits |
| Specs not finished by `from` | those stories wait; the ready ones are built |
| From `from` | only the ready stock is built; a free agent drafts for the next night only a story that passed the first round |
| Each merge | run `--plan` again; start only what can still end |
| Planned done, time left | move the next ready story above the line |
| Wrap-up | `orchestrate --limits` prints `night: wrap up from 11:30: start nothing new; merge, report, questions`; a background timer wakes the session |
| Report | `trickster story status --night`, then the open questions as text; asked with the tool at the owner's next message (today's `nightOver`) |

## The two preparation lines
`PREPARATION` stays the Away line (`work/cli.js`), as #1406 leaves it. The night phrase (`guided-collab.js`) gets `NIGHT_PREPARATION`, exact:

```
Night preparation (read `trickster rule skill:orchestrate/preparation`, "Night run"). 1. start every ready story at once. 2. run `trickster story orchestrate --plan`, show it and ask its yes in plain text; the night's four questions not yet answered join it. Never the question tool until the owner has written again. 3. start a background timer to `work.profiles.night.from` (already past: 10 minutes). 4. when the owner writes: first questions of every planned story, then specs and critiques, then ONE answer session; say that was the last question and show `--plan` again. 5. no message when the timer ends: take the recommended answers (screens too), never for a first round that was not answered and never for loosening a safety check. 6. a plan already shown in this conversation: only take the new end time.
```

| `preparation.md` | Night run |
|---|---|
| Step 1 (`--ready` list), 2 (one message), 3 (start ready, then spec first), 4 (10-minute timer) | Away only |
| Step 5 (already shown; "off" drops the questions; running work never stopped) | both |
| Step 4's list of what is taken or waits at the timer's end | both |

## Before `from`
`from` is its first occurrence after the phrase; when that is not before the end, or the phrase comes later the same night, it is already past.

| Thing | Before `from`, owner wrote again | No message since the phrase, or from `from` |
|---|---|---|
| Approvals (`ask-gate.js` `held`; lane approval in `modes.md`) | as by day | held, as today |
| Question tool (rule text, no gate) | as by day | not used |
| Merges of approved risky pull requests | as today (the user's switches decide) | as today |
| Everything else of a night run | as today | as today |

- The mark: `guided-collab.js`, on the owner's prompt while a night is on and not the night phrase, writes `night-seen.json` `{ night: <switch's at> }` in the state folder, as `nightOver` keeps its marker. A new phrase needs a new message.
- shortcut: an owner who writes and then leaves can still be met by a window before `from`; by day it is the same.

## Daytime stock
Every work profile, by day. With stock in hand the night has little to prepare.

| Piece | Rule |
|---|---|
| Size | knob `work.profiles.<name>.stock`, whole number 0 to 40; 0: no stock, no line |
| Default (knob unset) | pace × the night's hours (`from` to night `until`), rounded up; no pace: 12, and the line ends `(default: no nights measured yet)` |
| Size used | the smaller of the knob (or default) and the open stories whose row is not `left out` (on hold among them); no open story: no line |
| Counted | every open story whose row's reason code is `ready` and that passes `firstRound(store, item, { night: true })` (#1406), below the line too; a risky story by the night's rule (`riskyHeld`: its spec decides) |
| Reason code | `rowOf` also returns one: `ready`, `first-answers`, `answer-round`, `unfinished`, `no-spec`, `running`, `goes-on`, `left-out` |
| Not counted | a story a merge touched since its yes: `unfinished` (`stale-specs.js`) until `spec-ready <id> --changes` or `--still-right` |
| Groups in the line | answer round: `answer-round`. First answers: only the next unprepared stories that fill the gap and fail `firstRound`, never all of them |
| Refill runs | while ready + waiting for the answer round + being prepared is below the size; being prepared = `preparing` with a live `spec-writer` or `spec-reviewer` |
| Checked | at session start, after every answer round and at every completion notice (a finished spec agent's too); one preparation at a time |
| Counted when | by `story orchestrate` (no `--no-status`, `--limits`, `--ready`) and `--plan`; kept as `stock.json` in the state folder |
| Elsewhere | `story status` and session start show the last count with its time, or nothing |
| Cheap first | stories with an `Owner: agreed` spec (seen in the one read) are checked first; the count stops at the size |
| Time limit | 5 s for the count (`--plan`: 60 s); then it stops, the line says how many were not checked, and that count starts no refill |
| Line | `Stock: 7 of 12 ready; 3 wait for your first answers, 2 for your answer round` |
| Refill order | 1. check a touched story; 2. finish any started spec (open points, builder's read); 3. draft a new story in plan order: draft, critic, answer round |
| Order of the unprepared | `stock.js` sorts them itself (`startsOf` orders only ready ones): most open stories wait for it, smallest estimate, the list; above the line, then below; no line: the whole list |
| Line reached | `reachedText` (`next-start.js`) names unprepared stories in this order, as many as the size less the last count's ready (no count: the size); stock 0: none |
| First questions | not answered: no draft; the story waits and the next one that may be drafted is taken |
| Question rounds | up to 4 questions, once 3 or more wait (first questions and answer points together), or fewer when they are all the stock misses |
| While you write | a round is put only at the end of a turn a finished agent started, never in reply to your message; typing itself cannot be seen (not tried) |
| Nobody answers | no recommended answer by day: the question stays open, the story is not counted, the line keeps naming it; a dismissed round is not put again until a new question joins; the night start asks what is left |
| Agents | `spec-writer`, then `spec-reviewer`; never in a builder's slot and never ahead of a waiting build, check or ship |
| Places in flight | `store.js` `asRead` marks `preparing` beside `agreed`: not resolved, the facts hold a spec agent start and no work (`sync.js` `startsWork`). `inFlight` and `heldBy` read only that mark; a live builder, test-writer or Codex job is a work fact, so it always counts. shortcut: a hand build on that branch counts from its first work fact |
| Usage limit | at the night cap or weekly stop no preparation starts (`notice.md` "Slots") |
| Right before a build | the start check of `plan.md`, for each story, its outcome in a `Start check:` note |

- Not the knob `stories`: it caps stories in flight (Light 2), and a prepared story is not in flight.
- Cost: specs that go stale (the `Start check:` outcomes, counted by skill `retro`) and one spec and one critic read per story, earlier than needed. Tokens per story: not measured.
- Loop: a short full count opens a preparation; a count at the size closes it; a short or unfinished count shows in the last line.

## Old tests

| Test file | Do | What | Part |
|---|---|---|---|
| `test/story/next-start.test.js` | update | `free` is an added field; "three, no more" becomes the stock gap | A, E |
| `test/story/ready-list.test.js` | keep | rows unchanged | A, E |
| `test/unit/usage-limits.test.js` | update | first test gets a fixed clock: near the end the wrap-up line would show | C |
| `test/story/one-list.test.js`, `test/unit/one-list.test.js`, `test/story/start-list.test.js` | keep | work still takes its place | E |
| `test/lib/night-start.test.js`, `unattended-prep.test.js` | update | the night line; `work --away` keeps the Away line | B |
| `test/unit/ask-gate.test.js` (lines 167-200) | update | fixed clock; 256 lines, so new cases go to `night-gate.test.js` | D |
