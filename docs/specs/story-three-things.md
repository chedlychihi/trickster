<!-- template: spec v4 -->
# Idea, story and track are the only things, and a merge leaves nothing behind

Feature: main stories, parts, triage and sweep go; a story has a checklist, a merge waits for it, and Done means built. A second story, not filed yet; it starts after "One list with a line".
Screens: none. `dashboard-src` does not change; the new board (#965) comes after this.
Threat model: a sloppy agent, never a hostile one. Bug classes: a wish lost when stories are put together, a false Done, a merge that waits for ever, an entry lost in the update, a parent link that a reader still expects.
Goal: the user, 22-12, about a story that counted as done: "I thought it was implemented".
Who: the user and the main conversation, every day; reviewers and builders by their reports. Notifications: none new. Settings: value 9.
Shared rules: `story-model-rules.md`. Why and what is lost: `story-model.md`. First story: `story-list-line.md`.
Reuse: `tickParts`, `partSteps` of `scripts/story/spec-parts.js`; `reopen.js`; `check`, `ends`, `release` of `waits.js`; `mergeStories`; the folded-wish line of #1189 (`from #<id>: …`); the version-file list of the merge gate.
Not included: small finds at the review (#1151); finding doubles by their words; the look of the board (#965).

## Use cases
- Sees "Done" and can believe it → Spec value 1
- Merges a story of which one line is not built → Spec value 2
- Puts a wish into another story and finds it built → Spec value 3
- Finds a held story moving again by itself → Spec value 4
- Keeps the rest of a big result without remembering it → Spec value 5
- Says an idea without a home → Spec value 6
- Works without GitHub → Spec value 1
- Updates a project with main stories and parts → Spec value 8
- Cleans up a list of a hundred entries once → Spec value 10

## User journeys
First and daily:
- 1. Three lines are ticked, one is open 2. the merge says which 3. the line is moved to the track 4. it merges. → test: merge-waits
- 1. `story put 1132 into 1186` 2. #1132 is ended, #1186 has the line "from #1132: …" 3. the merge of #1186 waits for it. → test: put-into
Failure and recovery:
- 1. A PR is closed unmerged, or reverted later 2. the story is Building again and says why. → test: real-done
- 1. A story was ended by mistake 2. `story reopen` brings it back. → test: put-into
Another person or machine:
- 1. A project without GitHub merges a branch in git 2. the story is Done; a new empty branch is not. → test: real-done
- 1. A subagent ends or moves a story 2. refused. → test: put-into
Leaving and off:
- 1. A story is dropped while it holds wishes of others 2. each is named and must be moved or dropped. → test: put-into

## Spec values
1. **Done is real.** The rows of `story-model-rules.md`, "Done" and "When it goes back", word for word. The merge of a specs-only PR leaves the story where it was. Stories done before this update stay done; those without a PR show "no PR".
2. **The merge waits for the checklist.** `trickster merge`, the train and auto-merge refuse while a line is open and print each with its three commands:
   - `story tick <id>.<n>`; `story step move <id>.<n> --to <story>`; `story step move <id>.<n> --to track`.
   - At night too. Reports, verdicts and questions are no lines (they go to the log or "Needs you") and never stop it. Lines from before the update whose text is a report are moved to the log first.
   - A line shows its running agent: the job card's part ("Part B") names the line.
3. **Put X into Y**: `story put <x> into <y>` ends X and adds `from #<x>: <title>` to Y's checklist, once. Refused: Y is ended or an idea, X is running (agent, open PR), X is Y. A spec's yes is refused while a story on its `Grouped in:` line still stands alone, with that command.
4. **A hold names its end**: `--after <id>`, `--until <date>` or `--ask`. Free text alone is refused. A merge or an end of the held story clears it.
5. **A track keeps "still to do"**: up to 30 lines, `story track todo <track> "<text>"`; `story add --from-track <track>.<n>` makes a line a story and ticks it at that story's merge. Shown by `story track list`.
6. **An idea** needs only its text; `--file` is optional. `story accept <id>` makes it a story below the line. No date ends it; `story status` shows the number of ideas beside the line.
7. **One way to end** without a merge: `story end <id> answered | dropped --why "<text>"`. `done`, `drop`, `resolve`, `delete`, `triage …`, `sweep …`, `main …`, `upkeep`, `set --parent | --tag | --milestone | --size | --aim | --gain` print the new command, change nothing and exit 1, for one release.
8. **The update** converts parents and parts (table), with counts before and after as in the first story.
9. **Settings that go**: `triage` of each work profile, `stories.caps.inFlightPerMain`, `sweep.quickWins`, `sweep.perSection`, `findings.inboxDays`. No new one.
10. **The clean start** and the old small finds: `story-model-start.md`, once per project, with the user's yes to a table that shows both counts first. No command of its own.

### Conversion

| Today | After |
|---|---|
| main, no merged code PR, with parts | a story; each open part without a branch, PR or agent becomes a line and is ended "put into"; each part with one stays a story, `after` nothing |
| main with a merged code PR or merged parts | done; its open parts are stories in its place, in their order |
| main that only groups, no open part | done with its merged parts, else ended "dropped: was a theme" |
| main whose only merged PR held specs | stays open |
| ended part | unchanged, with "was part of #<id>: <title>" in its log |
| hold in words / of a done story | "ask the user", asked again after `waitDays` / cleared |
| `tag`, `milestone`, `note` | one log line each |
| resolutions duplicate and moved / wont-do and parked | "put into" / "dropped", with their reason and time |
| open steps that are reports | log |
| track "General" | goes; its stories have no track, and that is no gap any more |

Counts that must match: all entries; open before = open after + parts that became lines + mains that ended; lines before + parts = lines after; ends by kind; running work the same list. Every ended part names its line.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Done is real | 4 |
| B | The merge waits for open lines | 3 |
| C | Put into, and one way to end | 4 |
| D | Holds end | 2 |
| E | Track's still to do, ideas | 3 |
| F | The new form, worked out on read | 3 |
| G | Story side without main stories | 4 |
| H | Dashboard side without main stories | 2 |
| I | Old code out | 4 |
| J | The update | 3 |
| K | Skills, rules, clean start | 4 |

- A: files of a merged PR kept with the merged fact · Done rows · goes-back rows · git only
- B: the gate for all three ways to merge · `step move` · the line's agent
- C: `put` · the spec's yes · `end` · old commands answer
- D: the hold's end · cleared by merge and end
- E: still to do · `accept`, `--file` · number of ideas
- F: `convert` pure · read gives the form · lines and "was part of"
- G: stage and in-flight limit · start check and cards · story check · status, needs-you
- H: needs list and plan rows · answers keep `parent` and `level` empty
- I: `triage-*`, `sweep*` · `mains`, `upkeep`, `parent-repair`, `related` · `list-notes`, `resolve` · tests
- J: format step with counts · config keys · way back
- K: skills · rules and agents · the clean start's text · change note, old specs marked

**Side by side:** A, C and E first (no common file but `cli.js`: C owns it, A and E hand it their lines). Then B and D; then F; then G and H; then I; then J and K.

## Touches
**Files and callers**:
- A: `scripts/story/stages.js`, `scripts/story/view.js`, `scripts/story/links.js`, `scripts/story/watcher.js`, `scripts/story/reopen.js`, `scripts/story/facts.js`
- B: `scripts/ship/merge.js`, `scripts/ship/train.js`, `scripts/ship/auto-merge.js`, `scripts/story/steps.js`, `scripts/story/spec-parts.js`
- C: `scripts/story/cli.js`, `scripts/story/cli-inbox.js`, `scripts/story/cli-more.js`, `scripts/story/resolve.js`, `scripts/story/spec-agree.js`, `scripts/story/extras.js`
- D: `scripts/story/waits.js`, `scripts/story/sync.js`
- E: `scripts/story/tracks.js`, `scripts/story/inbox.js`, `scripts/story/findings.js`
- F: `scripts/story/one-list.js`, `scripts/story/store.js`
- G: `scripts/story/mains.js`, `scripts/story/cards.js`, `scripts/story/check-invariants.js`, `scripts/story/management-facts.js`, `scripts/story/status.js`, `scripts/story/needs-you.js`, `scripts/story/stale-specs.js`, `scripts/hooks/agents-status-recover.js`, `scripts/ship/ship.js`
- H: `scripts/dashboard/needs.js`, `scripts/dashboard/actions.js`, `scripts/dashboard/actions-panel.js`, `scripts/dashboard/status-band.js`
- I: deleted `scripts/story/triage-pass.js`, `scripts/story/triage-state.js`, `scripts/story/triage-proofs.js`, `scripts/story/sweep.js`, `scripts/story/sweep-apply.js`, `scripts/story/related.js`, `scripts/story/upkeep.js`, `scripts/story/parent-repair.js`, `scripts/story/criteria.js`; `scripts/codex/jobs.js`, `scripts/codex/review.js`, `bin/trickster.js`, `scripts/hooks/fact-guard.js`, `scripts/lanes/history.js`, `scripts/story/list-notes.js`. The in-flight limit moves from `mains.js` to `one-list.js`; `migrations.js` keeps what old steps need
- J: `scripts/lib/migrations.js`, `scripts/lib/config.js`, `scripts/lib/config-work.js`, `scripts/lib/config-workflow.js`, `trickster.config.json`
- K: `skills/triage/SKILL.md` (goes), `skills/regroup/SKILL.md`, `skills/orchestrate/list.md`, `skills/orchestrate/idea.md`, `skills/feature-build/SKILL.md`, `skills/session-end/SKILL.md`, `rules/story-writing.md`, `agents/tracker.md`, `docs/rules/team-playbook.md`; new `docs/changes/three-things.md`

**Old tests**: about 40 files on mains, parts, triage and sweep; each goes or is rewritten in the part that changes its code. By name before the test-writer starts, from `trickster map touches`: the first story changes many of them.
**Lanes**: story, unit, ship, merge, dashboard, codex, lib, docs, install
**Build items**: 36
**Route**: risky (merge gate, state format)
**In flight**: `story-model-start.md`, "Other stories"

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Keep main stories only for very big results | a thing that is story and theme at once is where "is it done?" gets lost |
| Warn about an open line instead of waiting | 31 of 222 merged stories had one; a warning is what we have |
| Reopen X when Y merges without its line (as #1189 does) | the merge waits now, so the case cannot come |
| End ideas after 30 days | few come in, and nothing may vanish silently |

## Design probe
Uncovered: a wish that was only said in chat → Not included.
General form: work leaves the list only by being built, moved or ended with a reason.
Wins: Done can be believed; the board draws no parts and no parents.
Cost: at a merge someone answers each open line; about 1,500 lines fewer.
Changeability: a new end or a new case of Done is one row and one function.

## Rollout
- Its own config FORMAT and list format 5, after the first story is on main.
- Part A keeps the file list of a PR in its merged fact; for older merges it is read once from git by the merge commit. Unknown: the story stays done.
- The way back is that of the first story.

## Contract
| Item | Change |
|---|---|
| story | gone `parent`, `level`, `mainState`, `freed`, `mergedFrom`, `tag`, `milestone`, `size`, `aim`, `gain`, `note`, `exit`, `expiresAt`; `resolution.kind` is done, answered, put into, dropped; hold always with `after`, `until` or `ask` |
| step | new `from`, `movedTo` |
| fact `merged` | new `files: "work" | "specs"` |
| commands | values 2 to 7 |
| `/api/state` | kept; `parent`, `level` are no longer sent and read as "no bigger story" |
| lines | "#n waits for its checklist: …", "#x stands alone: trickster story put x into y" |
| config | value 9 |

## Test plan
Journey real-done (`test/story/real-done.test.js`):
  1. Merged PRs with code, only specs, only version files, a document of a docs story → Done, not, not, Done
  2. Closed unmerged, reverted, reopened → the status and the words of the table; an old PR no longer counts
  3. No GitHub: own commits merged, an empty branch, a squashed branch → Done, not, asked once for the commit
Journey merge-waits (`test/merge/merge-waits.test.js`):
  1. An open line at a single merge, in the train, by auto-merge at night → refused with the three commands; after each of them it merges
  2. A question or a report among the steps → does not stop it
Journey put-into (`test/story/put-into.test.js`):
  1. X into Y → X ended, one line in Y, also when run twice; the yes for a spec with a lone story → refused, then accepted
  2. Refused: a subagent; X running; Y ended → nothing written
  3. Race: Y merges while X is put into it → one of the two is refused
  4. Y dropped with wishes, X reopened → both named, the line is gone from Y
Journey holds (`test/story/holds-end.test.js`):
  1. Each of the three ends; words alone → refused; a merge and an end clear it
Journey track-todo (`test/story/track-todo.test.js`):
  1. A line, a story from it, its merge → ticked; the 31st line → refused; an idea without a home, accepted → below the line
Journey three-update (`test/install/three-things-update.test.js`):
  1. A project with each row of "Conversion" → the counts; running work the same; every ended part has its line
  2. A count differs → the old state is back; the older version → the old list
Rules (`test/unit/three-things.test.js`): `convert` twice gives the same; Done from files; which steps are lines
Texts (`test/docs/three-things-texts.test.js`): no skill, rule or agent names a gone command or a main story
Test files: `test/story/real-done.test.js`, `test/merge/merge-waits.test.js`, `test/story/put-into.test.js`, `test/story/holds-end.test.js`, `test/story/track-todo.test.js`, `test/install/three-things-update.test.js`, `test/unit/three-things.test.js`, `test/docs/three-things-texts.test.js`

## Critique
Critic: spec-reviewer at e4ec4b2281ad58cf04b246afb5e799003957868a, 8 findings (of the draft this file was split from)
- 1 taken: only risks and natural use → #1151 builds it; rules in `story-model-rules.md`
- 2 taken: the merge waits; the rest is on the track → values 2 and 5
- 3 taken: real Done, and when it goes back → value 1
- 4 taken: one command, checked at the yes → value 3
- 5 taken: a hold names its end → value 4
- 6 taken: order of the stories → `story-model-start.md`
- 7 taken: a line shows its agent → value 2
- 8 taken: no clean-start tool, no dates on ideas → values 6 and 10

## Status
- 23-12: written in the full form. Next: file it as a story, put its number in the title, critic, yes. Its Touches are read again when the first story is merged.
