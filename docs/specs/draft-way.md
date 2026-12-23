<!-- template: spec v4 -->
# How a new screen is drafted, and how overlapping stories are regrouped (stories #938 and #944)

The long and short way of a draft are replaced by `docs/specs/design-way.md` (#1181): `Parts:` replaces `Research:`, a new agent does every read instead of `Read again:`. Regrouping (values 8 to 10) stands.

Feature: two ways of working that were done by hand for the new dashboard (#404, 14-12) become trickster's own. The ux-reviewer drafts a screen in three steps: find the real problems behind what is asked, look at how others solve them, draw the answer with real data. It holds for every story that changes a screen (a file of `ui.files`): a new page, a section, a flow, or one that exists. The orchestrator regroups stories that overlap.
Goal: the owner, 14-12: "thats a part in the workflow, its supposed to do it like that, exactly"; "this grouping and splitting should be a skill done by the orchestrator".
Who: the ux-reviewer (finds the problems, researches, draws), the orchestrator (asks, regroups), the owner (adds points, picks, says yes).
Flow:
  1. Someone wants something designed, new or existing → the orchestrator starts the ux-reviewer with `Problems: <what is asked>`
  2. The owner reads the problems, adds their own points, and says what belongs and what does not → the answer is on the story word for word
  3. The ux-reviewer looks at comparable products and draws one clickable version → another run critiques it, it is improved, and that version is read again
  4. The owner sees it and says yes or what is off → the pictures become the target
  5. Open stories on the same screens overlap → the orchestrator shows one table with the new split; on the yes it moves everything and closes the old ones
Who can do what: only the owner picks what belongs, confirms pictures and confirms a regrouping; the ux-reviewer changes no code; a subagent never regroups.
Created / changed: a drawing with its pictures on the story; after a yes only: the new parts, the moved notes, the closed stories.
Ends / cleanup: the drawing's working files end with the ux-reviewer's folder; the agreed pictures stay.
Settings: none new. `ui.uxReviewer` off turns the drafting off, as today.
Notifications: the questions only.
Reuse: `agents/ux-reviewer.md` (a new kind of run beside Early, Draft read, Improve), `skills/orchestrate/ux-round.md` ("A draft"), rule `ux-references`, skill `ux-research`, `trickster shot` (with `--steps` for what opens), skill `references`, `story triage … accept --story`, `story resolve … moved --to`, `story main`. New: skill `regroup`; none exists (#336 is the search for related stories in the sweep's code).
Not included: designs without a screen (a command's texts, a file format): the spec Q&A covers them; the code that finds related stories by files and specs (#336, its result feeds this skill later); a redraw of #404's agreed pictures.
Open questions: none.

## Use cases

- The owner wants a design that solves the real problem when they ask for something new or better → Spec value 1
- The owner wants to add their own points and drop what is not needed before anything is drawn when the list of problems is there → Spec value 2
- The owner wants ideas from the best tools, fitted to their product, when a screen is drawn → Spec value 3
- The owner wants to open every part of the drawing when they judge it → Spec value 4
- The owner wants a drawing that was checked by someone else, also after its repair, when they see it → Spec value 5
- The owner wants a small screen change to stay quick when only one part changes → Spec value 6
- The owner wants to be sure nobody skipped the check when they said yes to a picture → Spec value 7
- The owner wants a clean list when many stories touch the same screens → Spec value 8
- The owner wants nothing lost when old stories close → Spec value 10

## User journeys

First and daily:
- 1. the owner asks for a new or a better screen 2. they read the problems it has to solve and add to them 3. they get one checked, clickable drawing → test: draft-way-texts
- 1. the owner plans work on an area 2. the orchestrator shows the new split 3. one yes and the list is clean → test: regroup-texts
Failure and recovery:
- 1. a picture is confirmed with no read of it 2. the spec is refused as ready, with the run that is missing 3. the read runs and it passes → test: draft-read-gate
Another person or machine:
- 1. a spec read on one computer is agreed on another 2. the `Draft read:` line in the spec proves the read 3. it is accepted → test: draft-read-gate
Leaving and off:
- 1. the owner is away 2. the problems, the research and the drawing are made, nothing is confirmed or regrouped 3. both wait in the return report → test: draft-way-texts

## Spec values

1. Problems first. Before any drawing the ux-reviewer finds out what the design has to solve, whatever is asked:
   - something new: who needs it, what they do now without it and where that hurts (the story's and the owner's own words, related stories and feedback, the places in the product they go through today), and what the thing must never become;
   - something that exists: it opens it and everything in it that opens (the screens lane's sample data or the address the brief names, read only) and lists what is not needed, what looks good but is unfinished inside, what is not polished;
   - both: which parts are needed at all, and what can be merged or left out.
   Each problem has its proof (a picture, the owner's words, a story). `Keeps:` lists what works and must stay. The list is saved as the story's note and in the hand-off; nothing is drawn in this run. For a screen that exists the orchestrator starts the screens lane's own serve command first and puts its address in the brief, and stops it after.
2. The owner's round: the problems are shown once; the owner adds points in their own words and says what belongs, what is merged and what goes. Each answer is a `decision` on the story, word for word. The next run's brief carries them.
3. Research. Before drawing, 3 to 5 strong comparable products, at least one of another kind; per product one line: what it does better and what is taken for which part of this screen. The source is rule `ux-references` and the project's `docs/references/`; nothing fresh for this screen: `trickster:researcher` runs first and the brief names its file (`Research: <file>`). The draft read names a drawing with no outside source as a problem. Each problem of value 1 is answered by a part of the drawing, or named as not answered.
4. Draw. One version, clickable, with the project's own data (a public repository: made-up texts of the same length). Every part that opens is drawn open. Every control has a drawn result, or is left out and named as not drawn. The states: nothing to do, empty, loading, connection lost, many. The clickable file is the reviewer's own working file, never committed and never product code; its pictures are the target. The hand-off adds `Needs for the build:` (data, texts and links the product does not have yet).
5. Check. Another run critiques it; the improved version is read again by a run that did not improve it, against the critique and the problems of value 1: solved, partly or not, plus what is new. At most two such rounds; what is left is told with the drawing. Only then the owner sees it. A redraw the owner asks for gets one more `Read again`, outside the two rounds.
6. Size: the long way (problems, research, draw, critique, improve, read again) is for a change that adds or replaces a page, a section or a flow. A change inside one existing part keeps today's short way (draw, critique, improve). The spec's head says which one ran. The main conversation never draws the target.
7. The draft read is proven. The main conversation commits the pictures before a draft read and before `Read again`; the run records its verdict at that commit, and the main conversation writes `Draft read: ux-reviewer <dd-mm> at <sha>` into `## Critique`. `trickster story spec-ready <id> --agreed` (and `--unattended`) refuses a screen story when:
   - no `Targets:` line or a picture in it is missing (as today);
   - neither the story's newest ux-reviewer APPROVED verdict nor the `Draft read:` line names a commit that holds every `Targets:` picture with the same content. The refusal names the picture and the run to start.
   The line makes it work on another computer, where the verdict was never recorded. `ui.uxReviewer` off: no such check. A spec with an `Owner:` line or a `spec-agreed` fact from before this change passes; when its pictures change later, the check holds again.
8. Skill `regroup`. The orchestrator offers it, once per area, when three or more open stories touch the same screen, page or module, when a redesign or rewrite of that area is planned, or when the owner asks. It reads every open story of the area in full, with its log.
9. The proposal is one table: the new main story and its parts, each with what the owner gets when it ships and the old stories it takes in with titles; then the stories that are already solved (with the proof), the ones to drop, the ones that go elsewhere. Each part ships on its own and is complete when it ships. At most 7 parts. One question: yes, or what should change. An existing story that fits a part is kept and renamed, never copied.
10. After the yes, in this order, with the commands that exist:
   a. the main story (`story add`, or `story idea` while a batch is open) and its parts (`triage <id> accept --main <main>`; an old story that fits is renamed);
   b. the owner's words go whole into a `decision` on the new part; a note is moved the same way;
   c. open steps: `resolve <id>.<n> moved --to <part>`; a part with ten open steps gets the rest as one note;
   d. the old stories close: moved, done (the PR or the reason) or dropped (the owner's words, 200 characters at most).
   A last look compares the area's open stories with the table and reports in two lines. A story in progress is never closed; it becomes the part it fits. Nothing is moved before the yes; unattended the table waits as a proposal; a "not now" is a note on the main story: no new offer until a story joins.

## Touches

**Files and callers**: `agents/ux-reviewer.md`, `skills/orchestrate/ux-round.md` ("A draft"), `skills/feature-build/SKILL.md` (the "drawn once" and "Design before drawing" lines), `rules/feature-spec.md` ("Never generate mock-up code" becomes: never as product code), `skills/orchestrate/list.md` and `plan.md` (one line naming the skill), new `skills/regroup/SKILL.md`, the skills list (`skills/skills`), `scripts/story/workflow-map-others.js` if it lists skills, `scripts/story/spec-agree.js` (value 7) and its caller in the CLI.
**Old tests**: `test/journeys/ux-round-texts.test.js`, `test/docs/design-before-drawing.test.js`, `test/docs/spec-ready-docs.test.js`, `test/phase4b-docs*.test.js`, `test/ui-rules.test.js`; the tests of the spec-ready command.
**Lanes**: docs, unit, and the lane of the spec-ready tests.
**Build items**: 4: the ux-reviewer's texts; the feature-build lines; the regroup skill; the check in spec-ready.
**In flight**: #336 (related stories in the sweep's code) reads this skill later; #933 (text-only screen changes) touches the same Targets rule, whichever is second adapts.

## Alternatives and non-goals

Keep it as advice in the owner's playbook: only this clone would have it. A separate drafting agent: a second agent with the same rules and references. A gate on every step of the draft: five facts to record for what one check on the pictures already proves.

## Design probe

Uncovered: none known
General form: the draft is one list of runs of one agent; regrouping is one table and the story commands that exist
Wins: a design starts from real problems; the list stays short without the owner asking
Cost: two to three more agent runs for a whole new page, none for a small change
Changeability: the runs are lines in one agent file; the table's columns stand in one skill file
Not applied: a command that moves stories by itself; the owner's yes is the point of it

## Rollout

Texts work from the next session after the update. Value 7 looks only at specs agreed after it. Undo: the previous version.

## Contract

Kept: the runs Early, Draft read, Improve, Findings, Keep and their brief lines; the verdict command. New brief lines: `Problems: <what is asked>`, `Research: <file>` and `Read again: <critique file>`. New line in a spec's `## Critique`: `Draft read:`. Changed: the ux-reviewer's pictures are committed before a read, no longer left uncommitted. New skill name: `regroup`. New refusal of `spec-ready --agreed` (value 7).

## Test plan

Threat model: a picture confirmed that nobody read; a story closed with its notes lost.
Journey draft-way-texts (`test/journeys/draft-way-texts.test.js`): the ux-reviewer file has the runs Problems and Read again with what each returns, for something new and something that exists; `ux-round.md` has the order problems, owner, research, draw, critique, improve, read again; feature-build names when the long way runs; the away case.
Journey regroup-texts (`test/journeys/regroup-texts.test.js`): the skill exists and prints; it names the three triggers, the one table, one question, the order after the yes, and that nothing moves before it; `list.md` names it; the skills list has it.
Journey draft-read-gate (`test/journeys/draft-read-gate.test.js`, a temp project, the real command):
  1. A screen story with pictures and no draft read → refused, names the run; nothing is written
  2. A draft read at a commit with other pictures → refused; with the same pictures → agreed
  3. `ui.uxReviewer` off, a story with no screen, a spec agreed before → as today
  4. No verdict on this computer, the `Draft read:` line at a commit with the same pictures → agreed; a line at a commit with other pictures, or one that does not exist → refused
  5. A newer draft read of other pictures after a good one → refused
Rules (unit tests): the size limits of the changed files hold.
First real run: the new dashboard's version 4 read again (#405), and the next area with three overlapping stories.
Test files: `test/journeys/draft-way-texts.test.js`, `test/journeys/regroup-texts.test.js`, `test/journeys/draft-read-gate.test.js`

## Critique

Scope: the owner's two decisions of 14-12 on #938 and #944; the owner on the first draft: the first step "is not about the today's page for the workflow", it is finding the problems, for anything that is designed.
Critic: spec-reviewer 14-12 at b06f452a0, 8 findings
- The proof was not possible with uncommitted pictures → Spec value 7: commit first, compare the content
- An owner's redraw had no check → Spec value 5: one more `Read again`
- Another computer has no verdict → Spec value 7: the `Draft read:` line, journey added
- "Never generate mock-up code" forbade the clickable drawing → Spec value 4, the rule's line is in Touches
- Nobody started the screen, the research had no path → Spec value 1 and 3
- What must stay and what the build needs were lost → Spec value 1 (`Keeps:`) and 4 (`Needs for the build:`)
- The order after the yes had no commands and broke their limits → Spec value 10
- The scope and the size were open → Spec value 6, head, Not included
Owner: recommended answers, unattended 14-12, values a69da255, main 62e26ac26

## Status

14-12: built (texts, the draft read gate, skill regroup); in review.
