<!-- template: spec -->
# Night by the hour: the plan, the night and the daytime stock

Belongs to `night-by-the-hour.md`.

## The plan: `trickster story orchestrate --plan [--until HH:MM]`
The script computes and prints it; the session shows it as it is. It reads only, but for the last stock count.

| Piece | Rule |
|---|---|
| Window | now until the end (the switch's time, else `--until`, else the night `until`) minus `wrapUp` |
| Past night | one `nightRun` switch-on until its end or "off"; a moved end is the same night; under 1 hour is skipped |
| Pace | merged stories per hour in the last 5 past nights: print lowest to highest and the usual (median) |
| No pace | under 2 past nights: 1 story an hour, and the line says so |
| Tonight's pace | replaces the usual after an hour of building with 2 merges |
| Size of the night | pace × window hours = planned stories; spares = `spare` percent of that, rounded up |
| Ready | a `--ready` row of group `ready` (spec agreed or none needed, no open question, not held, not too big) |
| Order | `startsOf`: above the line first, then below it; ready ones waiting for a story or a file come after |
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

## The night

| Time | Main conversation |
|---|---|
| Phrase typed | start every ready story, then run `--plan` and show it |
| Then | one question: yes / change; on yes the chosen stories are moved above the line (`story move <id> above --why`), never the line past unready ones |
| First rounds | each story that needs one (question tool, #1406) |
| Specs | a spec and a critic read for every planned story that passed |
| Answer session | all their points at once; then "that was the last question" and `--plan` again; the preparation ends |
| No answer | #1406 (`docs/specs/first-round.md` values 4 and 7): recommended answers, screens too; loosening a safety check waits; a first round never answered waits |
| Specs not finished by `from` | those stories wait; the ready ones are built |
| From `from` | only the ready stock is built; a free agent drafts for the next night only a story that passed the first round |
| Each merge | run `--plan` again; start only what can still end |
| Planned done, time left | move the next ready story above the line |
| Wrap-up | `orchestrate --limits` prints `night: wrap up from 11:30: start nothing new; merge, report, questions`; a background timer wakes the session |
| Report | `trickster story status --night`, then the open questions as text; asked with the tool at the owner's next message (today's `nightOver`) |

- Changed for a night run only: the one plain message and the 10-minute timer (night start, #1318) give way to these rounds. Away keeps them.

## Before `from`
`from` is its first occurrence after the phrase; when that is not before the end, or the phrase comes later the same night, it is already past.

| Thing | Before `from` | From `from` |
|---|---|---|
| Asking and approvals (`ask-gate.js` `held`; lane approval in `modes.md`) | as by day | as today |
| Merges of approved risky pull requests | as today (the user's switches decide) | as today |
| Everything else of a night run | as today | as today |

## Daytime stock
Every work profile, by day. With stock in hand the night has little to prepare.

| Piece | Rule |
|---|---|
| Size | knob `work.profiles.<name>.stock`, whole number 0 to 40; 0: no stock, no line |
| Default (knob unset) | pace × the night's hours (`from` to night `until`), rounded up; no pace (or no part A): 12, and the line ends `(default: no nights measured yet)` |
| Size used | the smaller of the knob (or default) and the open stories whose row is not `left out` (on hold among them); no open story: no line |
| Counted | every open story whose `--ready` row is `ready`, below the line too; a risky story by the night's rule (its spec decides) |
| Not counted | a story a merge touched since its yes: `--ready` calls it `spec first` (`stale-specs.js`) until `spec-ready <id> --changes` or `--still-right` |
| Refill runs | while ready + waiting for the answer round + being prepared is below the size; being prepared = its agent is `spec-writer` or `spec-reviewer` |
| Checked | at every completion notice (a finished spec agent's too), one preparation at a time |
| Counted when | only by the completion notice's `story orchestrate` (no `--no-status`, `--limits`, `--ready`) and by `--plan`; kept as `stock.json` in the state folder |
| Elsewhere | `story status` and session start show the last count with its time, or nothing |
| Time limit | 5 s for the count; then it stops, and the line says how many stories were not checked |
| Line | `Stock: 7 of 12 ready; 3 wait for your first answers, 2 for your answer round` |
| Refill | first the check of a touched story, else the next story in plan order, one at a time: draft, critic, answer round |
| Order of the unprepared | `stock.js` sorts them itself (`startsOf` orders only ready ones): most open stories wait for it, smallest estimate, the list; above the line, then below; no line: the whole list |
| Line reached | `reachedText` (`next-start.js`) names unprepared stories in this order, as many as the size less the last count's ready (no count: the size); stock 0: none |
| First questions | not answered: no draft; the story waits and the next one that may be drafted is taken |
| Question rounds | up to 4 questions, once 3 or more wait (first questions and answer points together) |
| While you write | a round is put only at the end of a turn a finished agent started, never in reply to your message; typing itself cannot be seen (not tried) |
| Nobody answers | no recommended answer by day: the question stays open, the story is not counted, the line keeps naming it; a dismissed round is not put again until a new question joins; the night start asks what is left |
| Agents | `spec-writer`, then `spec-reviewer`; never in a builder's slot and never ahead of a waiting build, check or ship |
| Places in flight | a preparation takes none (`one-list.js` `inFlight`, `heldBy`): an agent `spec-writer` or `spec-reviewer`, and a `doing` branch whose facts hold such an agent and no work (`sync.js` `startsWork`). shortcut: a hand build on that branch counts from its first work fact |
| Usage limit | at the night cap or weekly stop no preparation starts (`notice.md` "Slots") |
| Right before a build | the start check of `plan.md`, for each story, its outcome in a `Start check:` note |

- Not the knob `stories`: it caps stories in flight (Light 2), and a prepared story is not in flight.
- Cost: specs that go stale (the `Start check:` outcomes, counted by skill `retro`) and one spec and one critic read per story, earlier than needed. Tokens per story: not measured.
- Loop: it runs while ready + waiting for the answer round + being prepared is below the size, checked at every completion notice, one preparation at a time; a short stock shows in the last count.

## Old tests

| Test file | Do | What | Part |
|---|---|---|---|
| `test/story/next-start.test.js` | update | `free` is an added field; "three, no more" becomes the stock gap | A, E |
| `test/story/one-list.test.js`, `test/unit/one-list.test.js`, `test/story/start-list.test.js` | keep | work still takes its place | E |
| `test/story/ready-list.test.js` | keep | rows unchanged | A, E |
| `test/unit/usage-limits.test.js` | keep | by day no new line | C |
| `test/lib/night-start.test.js`, `unattended-prep.test.js` | update | the night's preparation line | B |
| `test/unit/ask-gate.test.js` | update | the night cases are after `from` | D |
