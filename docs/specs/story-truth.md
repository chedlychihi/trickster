<!-- template: spec -->
# Story truth: a story's state is computed, proven and repaired (story #689)

Replaced by `stories-stay-true.md` and the story model (`story-model.md`).
Feature: a story's state is one pure function of its intent, its facts and one cached read of git and GitHub.
  Done needs a merged PR of its own; other ends are named with a reason; a story with parts ends through its
  parts; safe breaks repair themselves; an idea with no kind or home is untriaged; `story list` shows every
  story once; each kind walks one fixed path of computed checkpoints. The migration, the files each part
  touches and the value-to-test table: `docs/specs/story-truth-migration.md`.
Goal: owner 05-12: "why arent stories self healing, deterministic, not messy, they have states and reasons
  why". Audit 05-12: 46 stories in no list (`hidden`), 12 merged PRs not moved, 6 Done never built, 10
  duplicate groups, 37 known breaks in `story check`, two "doing" stories idle 72 h, a view 8.5 h old.
Who: the owner (reads the list, answers the one item), the orchestrator and agents, hooks and gates (read state).
Flow: (1) every read computes `stage`, `end`, `why`, `source` (value 5); (2) the session-start hook and the tick
  refresh the view and run the repairs (11-12); the rest is one Needs-you item; (3) intake, batch, path: 13-18.
Who can do what: value 1. The commands that end a story, link a PR by hand, change the batch or repair
  ask the owner (Claude Code's Allow prompt); a subagent's plain call is refused. `story-truth-part0.md`.
Created / changed: `stories.json` version 3 -> 4 (part 3) -> 5 (part 7); config FORMAT 9 -> 10 -> 11;
  `<state>/repairs.jsonl` (new); `view.json` gains `repo`, `base`, `mergedAt`, loses `stages`; `story batch
  add` (new); the list's `gate` mark replaces `check-snapshot.json` (part 4).
Ends / cleanup: nothing is deleted from the list or the facts log. Settings: none new.
Notifications: session start and each merge print `repaired [n] #id: <what> (<why>)` per repair, then
  `Needs you: stories: <n> to decide (trickster story check)` or `story check: clean`.
Reuse: in `scripts/story/`: `stageOf`, `storedStage`, `SKIPS` (`stages.js`), the view (`view.js`), the watcher
  tick, `applyFact` (`sync.js`), `resolution` and `resolve.js` `KINDS`, triage's exits and an idea's `from`
  (`inbox.js`), `after`, `checkParent`, `openMainLines` (`links.js`), the owner proof of `profile`,
  `check-invariants.js`, `leftOut` (`orchestrate.js`), the batch (`cli-cards.js`), typed steps and `serves`
  (`steps.js`, #431), `displayOf` (`history.js`), `gateRefusal` (`cards.js`), `restore.js`; the repo helper
  (`scripts/ship/context.js:22-29`), `scripts/hooks/fact-guard.js`, `MIGRATIONS` and `REPAIRS`
  (`scripts/lib/migrations.js`). The stage is already derived (#438, `workflow-simplify-part2.md` Fix 7).
  Supersedes #436, #431 and `self-maintaining-stories.md` invariants 1-3, 8 and main states `done`, `retired`.
Not included: rewriting titles; merging duplicates or removing worktrees automatically; a Board redesign;
  typed relations (blocks, follow-up of, a part's name): story #693, after the first real use (value 15 is not used).
Open questions: 1. Two new verbs, since a rule cannot see a flag: `story repair` (for `story check --fix`)
  and `story link` (for `story set --pr`). Recommend: yes.

## Spec values

1. Part 0 (owner decisions 17, 18; the whole of it: `story-truth-part0.md`). Agents are sloppy, not
   hostile: the plain forms are stopped, the rest is detected. 0a: each write of the list is logged with
   its hash; a list the tool did not write is ONE Needs-you line, `state changed outside the tool`, never
   a repair, never a gate. 0b: a command that closes, drops, marks duplicate or won't-do, links a PR by
   hand, changes the batch or applies repairs asks the owner (the Allow prompt, as `trickster profile`);
   later parts add `story link` (1), `story undo` (3), `story repair` (4), `batch add` (5). A subagent's
   plain call and a direct Write or Edit of a tool file are refused by the hook. No caller detection.
2. Evidence (part 1). A PR counts for a story only when all hold, read from the view:
   - it is the story's own: `link.pr`, and its head branch carries this story's ref (`clone.js` `refIn`)
     or the link was made by `story link <id> --pr <n> --branch <b>` (an ask verb, a `link` fact). `link.
     branch` is required and equals the PR's head. A branch that carries another story's ref never counts.
     Two open stories on one PR or branch: neither closes, one B row. `story set --pr|--branch` is refused
     for a PR or branch that is not the story's by this rule: `Use trickster story link` (exit 1);
   - it is not a fork PR (`fork: false`); a fork PR is one N row (`PR #n is from a fork`), never a close;
   - `view.repo` is the pinned repository and the PR's `base` is the pinned base (value 3). A part merged
     into a story branch ends `merged`, but counts as merged for row P and `provenDone` only when that
     story branch's own PR is merged into the pinned base.
   A `merged` fact counts when its `pr` is `link.pr`, its `repo` and `base` pass the same rule and no view
   newer than the fact shows that PR not merged (then one B row, the view wins). The watcher gives a merge
   to a story by its branch ref only when that agrees with the link (else a note, no fact).
3. The view (part 1): `view.json { at, repo, base, prs: { n: { state, branch, base, mergedAt, fork } },
   branches }`. Repository and base are pinned in the trust folder: `<git dir>/trickster/base.json { host,
   repo, base }`, written by `trickster update` and `trickster setup` (setup asks) from `origin` and
   GitHub's default branch, read by `scripts/lib/trusted-base.js`. A different `remote.origin.url` or a
   committed `branches.base` (the blob at `origin/<base>`) that differs: the helper returns null, row 1
   never holds, one N row `origin changed: <was> -> <is>; run trickster update`. Every gh call that feeds
   the view or a fact carries `--repo <host>/<owner>/<repo>` (`view.js`, `watcher.js:30`, each `gh pr
   view`): the flag beats `GH_REPO` and `GH_HOST`. One `gh pr list --state all --limit 500` plus one `gh
   pr view` per open story's linked PR outside it, and local git (`--end-of-options`, names checked by
   `git check-ref-format`). Written only by the watcher under the list lock, never by an
   older `at`; a link is unreadable. MERGED is sticky; an answer that is empty when the last was not, or
   lacks a PR the last held, is a failed refresh: the last view stays. `trickster merge`, `ship`,
   `story orchestrate` and `story check` read it and write nothing of it; a view over `STALE_MIN` makes
   them ask the watcher for one tick (`story watch --once`, never held, never asked). `story list`,
   `story show` and the dashboard never call gh; over 10 minutes they print `view: n min old`.
   Unreadable: read as empty, stages print `?`. `view.stages` stays written until part 3.
4. Monotonic closing (part 2). When a tool (tick, merge, repair, step) first sees row 1 hold it stores
   `closed { at, pr }` on the story and a `merged` fact if none. A story with `closed` and no evidence now
   (view lost, gh empty, facts lost) reads done, end unproven, one N row; it never reads open. Lost
   evidence never closes an open story either (value 3). Only `story undo` (an ask verb) reopens. `closed`
   is the one stored evidence mark; it is not a stage, so "the stage is never stored" holds.
5. `stateOf(item, facts, view, parts)` in `stages.js` replaces `stageOf`; first match wins:

   | # | Input | stage | end | why | source |
   |---|---|---|---|---|---|
   | 1 | value 2 holds for a `merged` fact or the view | done | merged | `PR #n merged` | A |
   | 2 | `closed` set, row 1 not holding | done | unproven | `PR #n merged, proof lost` | B |
   | P | a story with parts: value 6 holds | done | merged | `parts n/n closed, k merged` | D |
   | 3 | `resolution.kind` dropped, duplicate, wont-do | done | the kind | its reason | B |
   | 4 | any other `resolution.kind` (not `parked` with a `hold`) | done | unproven | `Done, no proof` | B |
   | 5 | `inbox` | inbox | - | `untriaged: no kind` / `no home` / `idea`, plus any work | B |
   | 6 | `hold` | hold | - | the hold's reason | B |
   | 7 | the story's own PR (value 2) is OPEN | merge | - | `PR #n open` | C |
   | 8 | `view.branches[link.branch].ahead` > 0 | doing | - | `<branch> n ahead` | C |
   | 9 | else | todo | - | `accepted, not started` | B |

   Sources: A `fact merged (<by>, <ts>)` or `GitHub view (<at>)`; B `story (<by>, <at>)`;
   C `view (<at>[, n min old])`; D `parts`. A `level: "main"` skips row 1 (a main has no PR; today the view
   still closes a linked main, `stages.js:120`: that goes). Rows 1-4 now come before `inbox` and `hold`
   (today: after): a merged or ended Inbox or held story reads closed; intended. `end.at` is the `merged`
   fact's time, else `closed.at`, else `resolution.at`, else `doneAt` (kept). Pure: same inputs, same
   result; no clock, file, git or gh inside. Parts are one level; one map parent -> parts per read.
6. A story with parts (owner 05-12, decisions 9, 10, 12). Row P holds when every part is closed, at least
   one part's end is merged, no part's end is unproven, and each of its Done-when lines is met: a part
   with `moves: k` whose end is merged (today's tie, `links.js:22-25`), or from part 6 a test or the
   owner's Look (value 17). Until then it is open, why `parts k/n closed, lines j/m met`. All parts closed
   and none merged: it stays open, one N row `drop it or add a part`. It is never Done by hand; a named end
   on it is refused while a part is open (`rules.js:15`, as today). A main with zero parts: open, why `no
   parts yet`, ended only by a named end. A non-main parent closed by its own merged PR stays closed (row 1);
   its open parts are one N row, once. A part added under a closed parent is refused (`rules.js:11`).
7. Labels (part 3): `stage: "done"` stays the machine word for closed; `end` names how. Done only when
   `end` is merged; else `Dropped`, `Duplicate of #n`, `Won't do`, `Done?` (unproven, listed under Done).
   `story show` line 2: `why: <why> · source: <source>`; `story list --why`; the dashboard's stage pill title.
8. Ending a story (part 3; a story ref only: a step ref `<id>.<step>` keeps today's five kinds until part
   7): `story resolve <id> dropped|duplicate|wont-do --reason "<1-200 chars>"` (`duplicate` needs `--to`;
   `story drop` stays won't do). `resolve <id> done` with or without `--no-pr`, `story done <id>` and a
   dashboard move to Done are refused: `Done is a merged PR: ship it, or end it (story resolve <id>
   dropped|duplicate|wont-do)`. `story undo <id>` clears a named or unproven end; refused on end merged.
9. What opens reads proof, not the word (part 3). `provenDone(item)` is `end === "merged"`. A wait
   (`links.js:106-110`), `batch done` (`cli-cards.js:128`), `main retire` and the sub-story rules read it;
   a wait on a story ended otherwise stays, one N row (`#n waits for #m, which was dropped`). The in-flight
   caps (`mains.js:8`) free a slot for a merged story or a named end (an ask verb made it).
10. Proof of old Done stories (part 3, needs gh): migration file, value 2. Nothing becomes Dropped or open
    without the owner's command: the unproven ones are ONE Needs-you list, a line each.
11. Invariants (`story check`). Old numbers keep their meaning (the snapshot's keys): 1 and 2 cannot break
    (rows 1-4), 5 is its `REPAIRS` step, 7 is retired. S = repaired; N = a row of the Needs-you item; B =
    an N row that also blocks the merge of its own story's PR.
    - 3 S a needs line on a closed story: cleared. 4 N over 10 open steps (until part 7).
    - 6 B a hand or agent-forced fact; `merged` and `closed` join `AGENT_FACTS`. 8 S `link.pr` CLOSED
      unmerged: unlinked, branch kept; N a worktree on a merged branch.
    - 9 S a story closed by row 1 holds `agent`, `inbox` or `hold`: cleared. 10 S the proof of value 10.
    - 11 B an unproven end (rows 2, 4). 12 B work on an Inbox story (a branch ahead or a PR).
    - 13 B two stories on one PR or branch; a `merged` fact the view contradicts; N a PR merged outside the
      gate (`why` adds `gate facts missing: approved`).
    - 14 N a parent: all parts closed and none merged; open parts under a closed parent; from part 6 a
      Done-when line with no tie. 15 N a wait or parent naming an ended story (S only when the end is
      `duplicate` and its `to` is open: repointed).
    - 16 N two open stories with equal titles (lower case, first 60 characters). 17 N `leftOut`'s rows:
      ready-to-ship, work-not-started, agent-silent, stalled (12 h, as today). 18 B left behind (part 7).
12. Repairs and the gate (part 4). Repairs run under the coordinator lock, each its own `store.change`, in
    three places only: the session-start hook, the watcher's tick after it recorded a merge, and `story
    repair` (an ask verb, value 1). `story check --fix` and `story orchestrate --fix` print `Use trickster
    story repair` (a flag cannot carry an ask rule); `story orchestrate`, `story check`, `trickster merge`
    and `update` print the breaks and repair nothing. Each repair writes a `note` on the story, any fact
    with `via: "repair"` (in `VIA_OK`) and one line in `repairs.jsonl`: `{ at, run, invariant, story,
    was, now, via }`. No gate reads that file or the notes. The gate: the list holds `gate: "absolute"`,
    set by the first clean `story repair`, never taken from a missing file. In absolute mode `trickster
    merge` refuses every B row on the PR's own stories, a store it cannot open and a row with no view;
    `check-snapshot.json` is ignored and removed by the next update. Before the mark: as today. A plain
    `story check` writes no file in absolute mode (it reads the view, value 3).
13. Intake (part 5). `story add` and `story idea` never refuse a missing kind or home; `add` while a batch is
    open files an idea (today `cli.js:124` refuses it). Without `--kind` the story stores `kind: null` (no
    title guess; `needsTests` treats null as needing tests, kept). Home: `parent`, or `home: "loose"`
    (`triage <id> accept --loose`). `accept --main|--loose` needs an explicit `--kind`. The refusals read the
    `inbox` flag, never the stage, in `cards.js` `gateRefusal`, so the start hook, `story card save|brief`
    and Codex share them: an Inbox story, an ended story (`#n is ended (<end>)`), a story outside the open
    batch (no batch open: no batch rule). A builder, test-writer or Codex start naming no single story is
    refused whatever
    `prGate.testsFirst` says; on such a start an unreadable store or a thrown error exits 2. A
    `tests-written` or `built` fact on an Inbox story is refused. `story plan --path` leaves them out and
    prints their count. Triage and the expiry read the flag too.
14. The batch (part 5; `hidden` goes). (1) Mid-batch anyone files `story idea "<text>" [--from <id>]`: in
    the Inbox at once, printed `untriaged · after batch`, with no `expiresAt` while the batch is open. (2)
    It is triaged: `story triage <id> accept --kind <k> --main <n>|--loose` (no prompt). (3) `story
    batch add <id>` (an ask verb; refused for an Inbox or ended story) puts it in `batch.ids`. (4) Only
    then a start on it passes (owner decision 11); the refusal reads `#n is not in batch <name>: story
    batch add n (the owner allows it)`. The night split prints `story add "<title> (part n)" --parent
    <id>` as today and the `batch add` line. (5) Batch done sets `expiresAt` (now + `findings.inboxDays`).
    One view: `story list` prints every story in one group: Needs you, Agents working, Next, Waiting merge,
    On hold, Inbox (untriaged first), Done, Ended; `--where`: In flight, Half done, Merged (24 h), Stale.
16. The path (part 6): one fixed list of checkpoints per kind, each computed, none ticked. Feature: Spec,
    Tests first, Built, Checked, Shipped, Reviewed, Look (UI stories), Merged, Nothing left behind (part 7). Fix: no
    Spec. Docs and chore: no Spec, no Tests first (`SKIPS`). Evidence: Spec = a spec file naming the story
    (`specs.js` `specSources`) on its branch or the base; Tests first = a `tests-written` fact for the
    branch; Built = a `built` fact at a commit on the branch; Checked = a green check run whose `sha` is
    the branch head; Shipped = the story's own PR (value 2) OPEN or MERGED; Reviewed = an `approved` fact
    not forced (risky route: the security verdict at the head); Look = `look-ok` by you; Merged = row 1.
    Each prints `met`, `open` or `not needed` with its why and source; the display word of `doing` and
    `merge` is the first open checkpoint (replaces `displayOf`'s table). No checkpoint opens a gate.
17. Acceptance (part 6): a Done-when line has one tie: `part` (a part's `moves`), `test <file>` or `look` (a
    `look-ok` fact by you naming the line). `story set <id> --done-when "<text>" --test <file>|--look`. A
    line with no tie is not met (invariant 14). The named test is one test file, by its path from the
    project root; no test name (a file is what a lane runs and what the record can prove). Part 6 makes
    each `check` row of `runs.jsonl` (`trickster runs`) keep `files`: per lane, the files the
    `file-times.js` reporter saw with a top-level test, and whether one failed (`runner.js:64` drops that
    list today). A file with no test has no entry, so an empty file meets nothing. Met: the newest row
    whose `sha` is the base head, or a base commit after which the file and its lane did not change,
    lists the file with no failure. Not met: the file is gone at the base head, a newer base row lists
    it failed, or its lane ran and no longer lists it (skipped, emptied, renamed). A cached or reused
    lane carries the list of the row it reuses. `runs.jsonl` is a guarded state file (value 1).
18. Steps go away and nothing is left behind (part 7). `story step add <id> task` is refused, naming the
    four homes: a question for the owner (`story step add <id> question`, kept), a follow-up story (`story
    idea --from <id>`), an acceptance line (value 17), a note (`story log --kind note`). Nothing left
    behind is met when every branch, worktree and commit whose name or subject carries the story's ref is
    merged into the base or named dropped (a `branch-dropped` fact: branch, head, reason). A new branch for
    a story that has one needs `story set <id> --branch <new> --drop "<reason>"`, which records the drop at
    that moment; without it the change is refused (`links.js:11`, as today). A merged story with something
    left reads Done, why adds `left behind: <branch>`, invariant 18.

## Rollout

Parts in build order, all before the first real use (owner 05-12); each one PR, shippable alone; rough changed lines with
tests. No part ships before the musts it needs (in brackets: review M, security X).
0a. The write log and the outside-change line (value 1): ~250. Needs nothing. No hook change.
0b. Ask verbs and the plain-form guard (value 1): ~430. May ship after part 2, before part 3.
1. Evidence (values 2-3, `story link`, `base.json`; B1-B3, B7): ~600. Needs 0. With #671 (below).
2. Truth at read (values 4-5 and row P with today's `moves` tie, no format change; any `resolution`
   still reads done; a `hidden` story reads Inbox; `applyFact`'s merge path): ~600. Needs 1.
3. Ends and proof (values 6-10, format 4; M2, M5, M8, M11, M12, X4, X5): ~600. Needs 0, 1, 2.
4. Repair and the gate mark (values 11-12; M7, X8): ~450. Needs 0, 3.
5. Intake, batch, one view (values 13-14, a `REPAIRS` step, the agents' texts; M10, X9): ~500. Needs 0,
   2, 3 (`end`, the Ended group).
6. The path and acceptance (values 16-17; row 14's "no tie" starts here): ~550. Needs 2.
7. Steps go away, nothing left behind (value 18, format 5): ~600. Needs 5, 6.
Each agent text ships with the part that refuses its command. With #671 (merge gate holes): one design.
Part 1 adds `scripts/lib/trusted-base.js` (value 3: the pinned `{ host, repo, base }`, never the checkout
a command runs in; #671 item 2). #671 makes `merge.js:122`, `train.js:202` and `context.js:35` use it,
reruns the tests-first count from that base and fixes `ship --base`. Whichever merges first adds it.

## Contract

- Same item, facts, view and parts: same `stage`, `end`, `why`, `source`. No read of the list calls gh or
  writes a file (a hook's own live gh read, `scripts/hooks/agent-gates.js:73`, is not a list read).
- Only rows 1 and P read Done; no hand command makes a Done. Closing is monotonic (value 4).
- A repair never ends, reopens, deletes or merges a story, and never touches a worktree, a branch or a PR.
- Safety: the gates that open on facts, with file and line, and why no part opens one: migration file.

## Test plan

Per part, failing first. Part 0's matrix: `story-truth-part0.md`. The other files, the value-to-test
table and the 10 attacks (`test/story-truth-attacks.test.js`): the migration file.

## Failure modes

- Part 5's refusals stop work the orchestrator started mid-batch on a hidden story: each message names
  `triage accept` and `batch add`. A main with untied Done-when lines never closes: row 14 names each.
- The absolute gate blocks a PR on an old B row; an unreadable store blocks build-role starts: each
  message names its command (`story check`, `trickster doctor`).
- An outside change shows as one line and blocks nothing: the owner looks or keeps it (part 0, A4).

## Known limits

- Only the plain forms are stopped (part 0, T): a script file, a copied CLI, a variable path, an MCP
  tool, `TRICKSTER_GH` or a `gh` shim can run an ask verb or forge a fact and a view. A changed list is
  detected (0a); what opens a merge reads GitHub live; the watcher's next view names a contradiction.
- An end made by an agent before part 0 (`resolution.by` an agent's name) counts as the owner's.
- `home: "loose"` skips the per-main cap. A clone on an older pin cannot write a version-4 list.
- A test tie reads this clone's run records: no row at the base head reads not met until a check runs there.

## Design probe

- Not covered: a story built by two PRs with no parts; a reverted PR (stays Done); work with no PR at all.
- General form: state = f(intent, evidence), closing monotonic; the path is the same function per step.
- Quick win: parts 0-2 end the invisible and not-moved stories with no format change.

## Status

Spec written 05-12 (story #689), owner Q&A rounds 1-4, spec review round 1 and security spec pass round 1
folded in. Round 3 (05-12): owner decision 17 (the Allow prompt replaces caller detection), spec review
round 2, security round 2. Round 4: decision 18, part 0 split in 0a and 0b. Next: 0a's tests first.
Rejected: security-1 M5 "zero merged: end dropped" (owner decision 9); security-1 M7 "`parked` reads done
today" (it reads On hold: `management-facts.js:33`); security-2 A1 and A3's `callerOf` (decision 17).
