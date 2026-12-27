# list (read from the skill's steps)

## State: the story list (`trickster story list`)

Story text: `trickster rule rule:story-writing`.
- Three things: an idea (not yet in the list), a story (one branch, one PR, a checklist), a track (a subject, with its "still to do").
- Running = branch linked, worktree and hand-off file in the log; facts move its stage and agent.
- Waits on the user = `trickster story set <id> --needs "<what>"`; only what is asked now.
- Ship first: a built, approved branch ships at once (skill `ship-a-branch`), before a new job.
- `trickster story orchestrate` lists each story the list misstates; `--fix` applies the facts first. Run it at session
  start, at every notice and when the line is reached, and fix each line.

## The sweep

Board decisions, at session start and on "sweep" or "replan". After `story orchestrate --fix` and issue
intake, `story line` shows the goal and the next starts (`plan.md`; its `shares … with #n` lines join the Path question). Ask in **one**
round: the path, the ideas worth taking in (`story accept`), stories to merge (`story put`) or end (`story end`). Give each
proposal a reason. Away: proposals only.

## Old points

A start, `card save`, `Points due on #<id>` or the status `Points:` line names `trickster story points <id>`.
1. No due point: no agent. No point with `mark: null` in `--json`: apply an empty file, `--yes none`. Else `trickster worktree add <id> --review <sha> --as points` (sha of `origin/<base>`), one
   `trickster:explore-cheap` run in that copy with every `mark: null` point (over 25: two runs). Save its lines as one file outside it; `trickster worktree remove <id> --review <sha> --as points`.
2. Check each `old` and `twice` line too and set a wrong one to `open`: it drops without a yes, for good. `story points <id> --apply <file>` shows point and quoted
   code; then `--yes <n,…>` for what is really built (`--yes none`: none). Failed twice: `--apply --unread`.
3. A point another branch settled, seen at its merge: the same file and call, no reader for it. The story's other due points get step 1's read first: never write
   `open` for a point nobody read.

## An idea or a finding

Read a workflow gap beside the open ones; a second in one area gets no patch: fix or remove the shared cause. `story idea
"<text>" --gap [--file <path>]`, then `story accept <id>` and up, at once, without a yes; `--ask "<question>"` only for what the
user agreed to or a looser safety check. `card save`, `next` name gaps to take: `story put <gap> into <story>`.

1. It starts as an idea (`story idea "<text>"`, which prints the tracks), never a step. Split
   mixed ideas, keep the user's words; propose a rewrite, never change them silently. Place it the same turn, unasked
   (`story set <id> --track <track>`), say `<title>: placed in <home>`; no home fits: leave it. It stays in the Inbox:
   a home is no acceptance, and the plan and night runs ignore it.
2. Ways out, each (gaps aside) the user's yes: `story accept <id> [--track <name>]` makes it a story below the line;
   `story put <id> into <y>` makes it a line of story #y's checklist; `story end <id> answered|dropped --why "<text>"`.
   Work that speeds, cheapens or frees later stories: say so in the question, it goes early above the line.
3. Accepted work: a bug gets a short spec, one Q&A round, a failing regression test; a feature or behaviour
   change gets the first round (`--first-round`, rule `feature-spec`), then spec Q&A (skill `feature-build`, `--needs "your spec Q&A"`); a question gets an answer and `story end`.
   An accepted idea wanted now → replan (`plan.md`).
   Screen story (a page's look or content changes; said in the first message): compare first (rule `feature-spec`),
   differences in one round; no target: looks, sections, in Targets (`ux-round.md`).
   Three or more open stories on one screen, page or module, or a planned redesign: offer skill `regroup`, once per area.
4. Its card only after the spec is agreed and the test-writer's `tests-written` fact (`job-card.md`).

An idea joining a story, after `idea.md`: `story log <id> --kind decision --source "<words>" --idea "<text>"`; worth a spec if it changes what the user gets or sees, who it is for or a Spec value (doubt: yes); Away: mark only.
No spec: first round, then draft. Spec, nothing built: change it, critic, one round. Tests or a build running: stop at a commit, spec first. Merged or closed: new story `--from`.
Answer in `## Critique`: `Idea <n>: → Spec value <n>` | `declined: <why>`.

"Done when" round: propose each open story's lines from its title, spec and steps, 4 per question; the owner confirms or
edits (`story set <id> --done-when "<line>"`). Todo needs it; a story past Todo gets a needs-you line, never stopped.

## Keep the list clean

After each merge and each agent's report (`trickster:tracker` for a big pass):
- Reports go to `story log <id> --kind report --role <agent> --verdict <verdict> "<text>"` (no verdict: `--kind note`);
  decisions (`--source "<the owner's words>"`) and notes use their log types, never steps.
- A merge waits for the checklist: each open line is ticked with its commit (`story tick <id>.<n> <commit>`), moved
  (`story step move <id>.<n> --to <story>` or `--to track`, never a line "from #x") or dropped (`story step drop <id>.<n> --why "<text>"`).
- A story leaves without a merge only by `story put <x> into <y>` or `story end <id> answered|dropped --why "<text>"`, on
  the user's yes; an agent proposes in its report. Nothing closes or is deleted by itself; a mistake: `story reopen`.
- A track keeps what is not a story yet: `story track todo <track> "<text>"`; `story add --from-track <track>.<n>` makes it one.
- A hold names its end: `story hold <id> "<why>" --after <n>|"PR <n>"`, `--until <date>` or `--ask`.
  `Waits to ask:`: one round of 4: `hold <id> --still-true`, `resume`, `end`.
- Needs-you lines: only what is still needed, exact command or clicks.
- Show in-flight caps as counts ("2/2 in flight"); over a cap, a start stays in To do (`capped` fact).
