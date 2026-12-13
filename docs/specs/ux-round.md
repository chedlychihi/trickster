<!-- template: spec v4 -->
# UX round: after each UI build the owner picks fixes for what still looks off (story #892)

Feature: every draft picture is critiqued and improved once before the owner sees it. After a screen is built, the ux-reviewer critiques its look with numbers on the picture and draws it improved; the owner compares today's and the improved one and says which numbers to keep; the builder makes the fixes in one round, before the code reviews. The story holds its own screens: today's, each agreed drawing, the built one.
Goal: the owner, 11-12: screens get better while they are built, not weeks later. Model run: the dashboard top (#890), where ten problems were found after
  the build and cost a hotfix of their own.
Who: the ux-reviewer (finds, draws); the main conversation (asks, because agents cannot); the owner (picks); the builder (fixes).
Flow:
  0. Before the build: a draft is drawn, a second ux-reviewer critiques it, it is improved once, and the owner sees the better version with the critique beside it.
  1. The builder reports a screen change as built, its own checks green.
  2. The ux-reviewer shoots the built screen, lays it beside strong screens of several products, marks the N worst visual problems with numbers on the picture, and draws the improved screen.
  3. The main conversation shows three pictures, today's with the numbers, the improved one and the screens that inspired it, and asks which numbers to keep.
  4. All numbers kept: the improved drawing is confirmed as it is. Some left out: it is drawn once more without those. It becomes the target of that screen and width.
  5. The builder makes the picked fixes in one round. Then, once: the card review with its picture check, the other reviews, the PR, the look.
Who can do what: only the owner picks and confirms a target; the ux-reviewer changes no code and no `Targets:` line; the main conversation writes the
  confirmed SHA; no agent redraws a confirmed target to match the build.
Created / changed: one drawing and its picture on the story; the spec's `Targets:` line and Compare list; one knob; the agent and skill texts.
Ends / cleanup: the marked picture and the drawing's HTML end with the ux-reviewer's folder; the replaced target's picture goes by `--replace`, as today.
Settings: `work.profiles.<name>.uxFindings` (value 2); `ui.uxReviewer` off turns the whole round off, as today.
Notifications: the questions only.
Reuse: `trickster shot` for the built screen, a static copy of the built page for the marks and the improved drawing (value 4), `trickster mockup init` for a screen that does not exist yet, `trickster story picture … --label … --replace`
  and the Targets rules (`docs/specs/screen-targets.md`, `docs/specs/screen-targets-values.md`), the owner's look (`ui.lookStep`), the Inbox for follow-ups.
Not included: a round for a screen nobody changed; a gate that stops a merge while a problem is open; target options before the build, which the spec
  step does already.
Open questions: none.
Targets: docs/specs/pictures/ux-round-1.png@790f99a (owner confirmed); on 13-12

## Use cases

- The owner wants to see what is still off when a screen is built → Spec value 3
- The owner wants a draft that was already questioned when they first see it → Spec value 12
- The owner wants to know why an improvement is suggested when they read it → Spec value 13
- The owner wants to judge how the screen looks at the end, not read a list, when improvements are suggested → Spec value 4
- The owner wants to see at once which spot is meant when a problem is named → Spec value 3
- The owner wants to see the result before it is built when they have picked → Spec value 5
- The owner wants fewer questions when the change is small → Spec value 2
- The builder wants one list, not a trickle, when the owner has answered → Spec value 6
- The owner wants the screen merged and the problems kept for later when they are away → Spec value 8
- The owner wants no second question about the same screen when a round will follow → Spec value 9
- The owner wants a problem they left as is not asked again when the same screen changes → Spec value 7
- A teammate wants their own number when they work on their clone → Spec value 2
- The owner wants to see today's screen, the agreed drawings and the result when they open a story → Spec value 10
- The owner wants no screen story without its result when a builder reports it built → Spec value 11
- A builder wants to go on when the screen cannot be shot → Spec value 11

## User journeys

First and daily:
- 1. a spec is written: today's screen goes on the story 2. the owner agrees on a drawing: it is added 3. the build's picture is added 4. the story shows all three in order → test: story-screens
- 1. a small screen change is built 2. the marked and the improved picture 3. one question: keep all 4. one fix round 5. reviews → test: ux-round-texts
- 1. a draft is drawn 2. the draft read critiques it 3. something looks wrong: it is improved once 4. the owner sees it with the critique → test: ux-round-texts
Failure and recovery:
- 1. the screen cannot be drawn 2. the marked picture and the numbered picks are the order 3. the old target stays 4. the look decides → test: ux-round-texts
- 1. the owner dismisses the question 2. the same pictures come back once, at the look 3. unanswered there: dropped → test: ux-round-texts
- 1. a builder reports a screen built, no After picture 2. its report comes back with the command 3. it attaches the picture 4. accepted → test: story-screens
Another person or machine: none: the round runs where the screen was built, and the target travels with the spec and the story
Leaving and off:
- 1. the owner is away 2. the screen merges as built 3. the problems wait as one story → test: ux-round-texts
- 1. `uxFindings` is 0 2. no round, the reviews start at once → test: ux-round-knob

## Spec values

1. When: every story that changes a file of `ui.files`, on the normal and risky routes, attended, after the builder's `built` and before the card review. Once per
   story. Not on the tiny route and not on the direct path.
2. How many: `work.profiles.<name>.uxFindings` `{ big, small }`, each 0 to 20, per clone. Defaults: 10 and 5 for normal, turbo and night; 3 and 3 for light. Big is a
   new screen, or 3 or more rows in the spec's `## Compare list`. The main conversation writes `Findings: <n>` in the ux-reviewer's brief; without that line the
   ux-reviewer uses 5. N is a ceiling: fewer real problems give a shorter list, and none is a valid answer.
3. The critique comes as a picture: the built screen with a numbered mark on each spot, the worst first, at most N, and under it `Works:` and one line per number: `<k>. <part>: <what looks wrong> → <the improvement> (look|behaviour)`.
   The list replaces today's taste ideas. A number may differ from a confirmed target only as this question to the owner. It leaves out what `docs/rules/taste.md` decided and what value 7 lists as left.
4. With it, in the same run, the improved screen at the width of the built picture, with the improvement of every number: a static copy of the built page, restyled in the ux-reviewer's own folder. The copy has no script, no key or
   token, no form that sends and no live link. It is made from the screens lane's sample data, so no real title, name or path stands in a picture that is committed; without sample data the texts are replaced. It says in one line
   which parts it could not draw. The main conversation shows today's with the numbers, the improved one and the sources as links, then asks one question: "Keep all (Recommended)", "Drop some", or what the owner wants
   instead. Only "Drop some" lists the numbers, at most 4 a question.
5. All numbers kept: the improved drawing is the result. Some left out or changed: one more run draws it with the kept ones only, and one question follows: "build this", or what is off (one redraw). On the yes the main conversation
   saves it with `trickster story picture <id> <png> --label "<screen> <width>: final"` (no `--replace`: value 10 keeps every agreed drawing) and commits its SHA in `Targets:`. Other widths keep their targets. None kept: no
   drawing is saved. A screen that cannot be drawn: the marked picture and the kept numbers are the order, the old target stays.
6. The fix brief to the same builder: the kept numbers with their lines, and the new target. A `look` fix adds or changes its Compare-list row. A `behaviour` fix
   first gets its Spec value line and its failing test. One round. The picture check then runs once, with the card review, against the target in force.
7. Every number and its answer (kept, dropped, changed) stays in the spec under `## UX round`, one line each. A dropped one goes no further than that list; `taste.md` keeps its own rule (a rule the owner
   states, or the same pick seen twice).
8. Unattended, no round runs before the merge and nothing is applied: the two pictures are still made, the reviews and the merge go on as today, and the numbers go into one
   follow-up story per screen, `UX round: <screen>`, with the marked picture and the improved one, named in the return report. The round does not hold the merge; the owner's look
   does where the project turned `ui.lookStep` on, as today.
9. With a round ahead, the first-look question (`Look: first`) is not asked: its picture is the one with the numbers.
10. A screen story holds its screens, in the order they came, none replaced: `Before: <screen> <width>` when its spec is written (a new screen has none), each drawing at the owner's yes as
   `<screen> <width>: final` (a redraw asked before that yes is not attached; of two with one label the later is in force), `After: <screen> <width>` when it is built, and again after a
   fix round. The screens-checker attaches what it shoots; without one the main conversation attaches the Before and the builder the After, with `trickster story picture`. Every stored
   picture gets its time (`at`); an older one without it counts as older than any other. The screens lane goes on refreshing its own pictures (`by: "screenshot-lane"`), and only those.
   Names on the dashboard, from one function every place uses: a label that starts with `Before` or `After` (any case) gives that name, one that ends in `: final` gives `Agreed`, any other labelled
   picture keeps its label in the panel; a picture without a label keeps today's rule (first Before, last After). A card that shows two shows the first Before and the newest After; where one of these is missing, the first or the last picture stands in for it, as today.
11. A builder's `built` is refused, as without a green end check (`built-gate.js`), when the story's commits since its base change a screen (`isScreenChange`, as the job card's target check) and an
   `After: <screen> <width>` newer than the story's last `tests-written` fact is missing: one for each `<screen> <width>: final` on the story, or one at all when it has none. The screens lane's `after …`
   pictures count for the second case. The refusal names each missing one with its command, and the line that passes instead: `no picture: <reason>`, kept in the story's log. Not asked: the
   tiny route, the direct path, a profile whose `builderCheck` is `related` (light). A story list, base or git answer that cannot be read never refuses.
12. Drafts: the ux-reviewer's draft read (the spec review's run on every screen story, never the run that drew the picture) becomes the critique of value 13, on the drawing and the spec; it records its verdict as today. It runs
   before the owner sees the drawing. With one numbered problem or more, one more ux-reviewer run (brief line `Improve: <critique file>`) improves the drawing once; a number it does not follow is named with its reason. No problem: no such run. The owner then sees the
   improved drawing in the last question round, with what works, what was improved and what is left under it, and no extra question. The main conversation starts the runs one after the other: draw, critique, improve. A redraw
   the owner asked for, and the drawing of value 5, are not critiqued again. Away: the same, and the drawing waits for the owner. One drawing per screen, as skill `feature-build` says; the agent's line on 2-3 options goes.
13. What is judged, the same for a draft and a built screen: the look, as it stands in the picture. Four points, in this order. Finish: parts that touch, sit crooked or come from another design (a browser's own scrollbar).
   Balance: space and density, full beside empty. Lead: one thing the eye meets first, how many colors and weights compete. Repetition: the same words or facts twice. Contrast and size of text count under the point they hurt.
   The screen is judged beside 3 to 5 strong screens from different products, at least one of another kind of product (a chart, a timeline, a mail list), from `ux-references` and fresh ones the reviewer finds (public pages or
   pictures, linked, never copied into the repository). Each part takes after the source that does it best: a number that comes from one names it and what it does better. The improved screen still reads as one design, not a
   collage, and copies no product's whole look. A good new source goes into `docs/rules/ux-references.md` with the fix round; the owner's `taste.md` and look rules win over it. `Works:` at most 3 lines, the parts that must stay. No scores. What the picture does not show (states; a narrow width, only where the project has one)
   is one line, `Not shown: <points>`. How the screen is used comes after the look, and only when it stops the user. A screen with no real problem says so.

## Compare list

- story panel, name above a picture: today the whole label (`Before: board 1440`), target the short name → Before, Agreed, After; any other label stays (owner 13-12)
- to-do card, second picture: today the last picture, target the newest After → Before and the newest After (owner 13-12)

## Touches

**Files and callers**: `agents/ux-reviewer.md` (31 lines, limit 40: it keeps one line per kind of run: `Findings: <n>` the built screen, the draft read, `Improve: <critique file>`, `Keep: <numbers>` the second drawing; the 2-3 options, the taste ideas and "never propose a difference from the targets" go); new
  `skills/orchestrate/ux-round.md` (the steps of values 1 to 9 and 12, the four points and the source rule of value 13, which the agent reads there); `skills/feature-build/SKILL.md` (step 3: the critique before the owner sees the drawing, then the improvement); `skills/orchestrate/notice.md` (89 lines, limit 90: its screen line points there);
  `skills/orchestrate/modes.md` (value 8); `rules/feature-spec.md` (194 lines: "taste ideas" becomes the round); `scripts/lib/config-work.js` (the knob);
  `docs/specs/work-profiles.md`; `scripts/hooks/built-gate.js`, `scripts/hooks/agents-status.js` (value 11; the refusal carries the command, so `agents/builder.md`, at 39 of 40 lines, does not change);
  `agents/screens-checker.md`, `scripts/story/cli.js` and `scripts/dashboard/actions-panel.js` and `scripts/lanes/screenshots.js` (`at`); the names: `scripts/dashboard/board-card.js` (`beforeAfter`, `peekBody`),
  `scripts/dashboard/list-card.js`, `scripts/dashboard/rail.js`, `scripts/dashboard/panel.js`; `docs/specs/dashboard-story-panel.md` ("Card pictures"), `docs/specs/screen-targets.md` and
  `docs/specs/screen-targets-values.md` (`--replace` stays for `built vs target` only).
**Old tests**: the text tests that name "taste ideas", "3 ideas" or the order of the picture check.
**Lanes**: unit, docs, dashboard, story.
**Build items**: 5.
**In flight**: after #857 (it rewrites lines of `notice.md` and `feature-spec.md`) and #891 (a knob in the same file).

## Alternatives and non-goals

After the code reviews, as the picture check runs today: every fix moves the head, so both reviews and CI run twice. Two written fixes a problem and rounds of four questions: agreed 11-12,
replaced by the owner 12-12, the end result is judged on a picture. Applying the improvements unasked: the owner's taste wins and is not known. One number for every size: the owner chose two on 11-12.

## Design probe

Uncovered: a project without `ui.files` never gets a round
General form: the same critique could serve a page that is already live; today it starts from a build only
Wins: the ten problems of the dashboard top would have been one fix round and not a story of their own.
Cost: one ux-reviewer run per built screen, a second only when a number is dropped; for its draft one run more than today, only when the critique finds a problem; one question round.
Changeability: the numbers are a knob; the steps live in one file.

## Rollout

An optional knob, no migration. Stories already in review finish the old way.

## Contract

New: knob `uxFindings`, brief line `Findings: <n>`, spec section `## UX round`, `skills/orchestrate/ux-round.md`. Also new: the brief lines `Improve:` and `Keep:`. Changed: the critique takes the place of the taste ideas; the
round runs before the card review; the picture check runs once, after the fixes.

## Test plan

The round itself is agent work, proven by its first real run. The tests hold the parts code or a text limit can break.
Journey ux-round-texts
  `notice.md` names `ux-round.md` for a screen build, and the file exists and prints with `trickster rule skill:orchestrate/ux-round`; `ux-reviewer.md` holds
  `Findings:`, `Improve:` and `Keep:`, and no longer 2-3 options or taste ideas; `ux-round.md` holds the four points, `Works:`, `Not shown:`, the sources, and the copy's rules (no script, no token, sample data); `feature-build` names the critique of a draft; the line limits of the agent, skill and rule files hold.
Journey ux-round-knob
  Defaults per profile; 0 and 20 pass, -1, 21 and an unknown key are refused naming the knob; a clone's own value wins.
Journey story-screens
  Three pictures in order on the story, the card names the last one Agreed, then After; `built` refused without an After picture, accepted with it or with `no picture:`; two drawings need two After pictures; an After older than the tests is not enough; a story with no screen file, light, and an unreadable base are not asked; an unlabelled pair keeps its names.
Rules: a spec with a `## UX round` section passes the v4 template.
First real run: the next screen story of this repository; its question and its agent runs are timed.

## Critique

Critic: spec-reviewer 12-12 at a58b1e78, 8 findings
- the picture check was held three times → Spec value 6
- it contradicts "never propose a difference from a target" → Spec value 3
- who swaps the target and its SHA was not said → Spec value 5
- saving a built page as one file is not possible, and the drawing is a run of its own → owner: drawn once, after the answers
- the first look, away and dismissed were open → owner: away merges as built, the problems become a story
- a behaviour change could slip in as a design fix → Spec value 6
- one number instead of two is declined: the owner chose two on 11-12; a taste line per answer is dropped → Spec value 7
- tests of wording prove little → Spec value 2
Critic: spec-reviewer 12-12 at 0c4b3731 (values 10 and 11), 8 findings
- a stored picture has no time, so "added since" could not be read → Spec value 10
- the screens lane rewrites its own pictures at each check → Spec value 10
- which screen files, light and a failing git were open → Spec value 11
- five places name pictures by position, one says so in a spec → Spec value 10
- a redraw left two finals with one label → Spec value 10
- one After passed for two screens → owner: one for each agreed drawing
- `builder.md` has no room; Codex is never given a screen job, so it needs no line → Spec value 11
- no limit on how many pictures: declined, they are few and the owner wants all
- a drawing is called After today → owner: `Agreed`
Owner 12-12, later that day: the ux-reviewer critiques the picture first, then suggests improvements
- drafts → owner: a second reviewer critiques, the drawing is improved once, then shown with the critique (Spec value 12)
- form → owner: a short verdict, then the problems; no scores (Spec value 13)
Critic: spec-reviewer 12-12 at 9c703513 (values 3, 12 and 13), 5 findings; the form tried on `dashboard-part3-1.png` gave three real problems
- a second critic beside the draft read, with a verdict of its own → Spec value 12, one run does both
- about 6 runs a story, the order open → Spec value 12, one run more than today, and only when something fails
- problems listed twice, no limit → Spec values 3 and 13
- "first look" is a name in use; a picture does not show states → Spec value 13
- the agent's text and the skill disagree on options, its room is short → Touches, Spec value 12
Owner 12-12, after that yes, on a picture of the live board: the critique is mostly about the look
- finish, balance, what leads the eye and repetition are all wanted → Spec value 13
- compared with strong products, several and not one (the owner, after the sample on the live board was compared with Linear only); numbers on the picture; today's and the improved screen drawn side by side → Spec values 3, 4 and 5; the two fixes per problem and the rounds of 4 go
- the owner's rule of 30-11 (desktop only) → narrow width only where a project has one
Critic: spec-reviewer 12-12 at 4d3cafdc, 4 findings
- words of the old form were left → swept
- 10 numbers do not fit one question → Spec value 4, "Keep all" first
- the improved drawing needs a copy of the page, which could hold a key or private titles → Spec value 4
- the agent's file is short of room → Touches, the points live in the skill
Target 13-12, drawn by the ux-reviewer on the real page:
- an extra picture at the end pushes the After out of the card → owner: Before and the newest After; Spec value 10
Owner: agreed 13-12, values 48951e7b, main ecede1505

## Status
agreed 12-12, the look-first critique included. Built 13-12 (#892): the knob, the picture names and times, the built gate, the texts; the first real run is the next screen story.
