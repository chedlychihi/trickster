<!-- template: spec -->
# The design way: from the user's first words to the built screen (part of the design polish spec)

Belongs to `docs/specs/design-polish.md`, Spec values 11 to 16. Tried on the project's own board, 22-12.
It replaces `## A draft` and "What is judged" in `skills/orchestrate/ux-round.md`, and the long and short way of `docs/specs/draft-way.md`.

## Spec values

### 1. The steps (value 11)

| Step | Run (brief line) | What | Written in the spec |
|---|---|---|---|
| 1 Screen brief (**jobs to be done**) | `Problems:` as today, then the user's round | The problems with proof and `Keeps:`, then four questions: When do you open it? What must you know at first glance? When does it let you down? What may go? Then the offers (section 7) | `## Screen brief` |
| 2 Content (**content first**, **information architecture**) | `Parts:` (one run for 2, 3, 4; replaces `Research:`) | The real data: field, source, usual and largest count, longest text, how often empty; what belongs on which page, in what order | `## Content` |
| 3 Real screens | same run | Pictures of 3 to 5 public product pages (`trickster shot`) at full size, per part what is learned from which; the project's own drawings do not count | links in `ux-references` |
| 4 Parts (**component design**) | same run | A sheet for each new or changed part that shows data, and one picture with before and after of each, a number on each part | `## Components`, `Components:` |
| 5 Draft read (**fresh eyes**) | another run; the last one by a new agent (section 8) | Section 8. Composition, the four lenses, old beside new | `Draft read:` |
| 6 The user judges the parts | the user's round | They answer by number ("3 and 7 are off"); numbers stay from one drawing to the next | `Accepted:` |
| 7 The screen | `Screen:`, then steps 5 and 6 | Built from the accepted parts only | `Targets:`, `States:` |
| 8 Try-out (**usability test**) | the check of the built screen (Spec value 1), lens Task; no run of its own | Each answer of the brief is tried as a task with `trickster shot --steps`, by mouse and by keyboard: done or stuck, and the number of steps | the verdict's lens Task |

- **Way.** Under `Targets:` stands `Way: long` (a page, section or flow is added or replaced) or `Way: short` (a change inside one part). Tiny and `Words:` specs have none.
- **Short way**: one drawing run, one draft read, one round with the user. The part is the screen, so no step 7. The brief is one question, asked only when the story does not answer it. New pictures of real screens only when `ux-references` has none for this kind, or only older ones than `referenceMaxAgeDays`. A change that adds or changes no data and no control has no sheet: `Components: none: <reason>`.
- **In a hurry**: the user's words "draw it at once" take the short way for a big change too: `Way: short: draw it at once`; the ready check reads only the first word.
- **A correction**: only the part it names is drawn again, read again and shown alone beside the accepted one, then the screen.
- **Stuck** in step 8 is a `fix`; more steps than needed is a proposal.
- The user judges the result. Scrolling, sizes and states are checked by the draft read and by tests, never shown one by one.
- Unattended: steps 1 and 6 are answered from the story and the user's words, marked as guessed, and wait in the return report; no offer of section 7 is built.

### 2. The component sheet (value 12)

The picture: `docs/specs/pictures/<spec>-part-<name>.png`, the part in each of its data cases, numbered. The words: a table a part under `## Components`.

| Row | What it says |
|---|---|
| Question | the answer of the brief this part serves; none: it is not drawn |
| Pieces | the numbers with a reason each; a piece without one goes. **UX writing**: every word helps, one thing has one name |
| Behaviour | **Interaction design**: hover, click, keyboard, what scrolls, what stays, how it grows and closes up. **Progressive disclosure**: the short answer shown, the detail one click away. **Signifiers**: what can be clicked shows it |
| Any data | none, few, many, a very long text, a missing piece, loading, not read, bad; numbers from `## Content` |
| Used in | every place that uses this part (`trickster map uses`, plus the drawing) |

- `Components:` under `Targets:` lists `<name> <picture>@<sha7>; …`, as `Targets:` does.
- A shared part is judged in every place of "Used in": the change fits there too, or it becomes a named variant with its reason.
- A later story that uses a part unchanged lists its old picture; only a change draws it again.
- The job card's `Targets:` line carries the sheets too; the picture check compares each built part with its sheet.

### 3. Composition first (value 13)

The 9 lines stand in `docs/specs/design-polish-playbooks.md`. The draft read answers each with yes, no or not here in its hand-off. A no is a finding, however good the reasons on the sheet: improved, or told to the user with the picture.

### 4. Never worse (value 14, **design regression**)

- `Accepted: <picture>@<sha7> (<who>, <dd-mm>)` is written on the user's answer, under `Targets:`, for parts only; for the screen the confirmed `Targets:` line is the record. The old picture is read with `git cat-file blob <sha7>`. The brief of the next drawing run and of its draft read names it.
- None accepted yet: the `Before:` picture of today's screen is the measure; a new screen has none.
- The measure is no cage: any part may change, also one nobody named. Old and new side by side: better stays; equal or worse goes back.

### 5. What holds it (value 15)

| Hold | Where | Refuses |
|---|---|---|
| Ready check | `scripts/story/ready-check.js` | `Way: long` without `## Screen brief`, `## Content` or `Components:`; `Way: short` without `Components:` |
| Draft read | `scripts/story/draft-read.js`, `pictures()` reads `Components:` too | a picture of `Components:` or `Targets:` that changed after the `Draft read:` commit |

- No `Way:` line, `ui.uxReviewer` off, a tiny or a `Words:` spec: neither holds. Specs agreed before pass.
- No picture reaches the user without a draft read, a single part or a correction too: a text rule in `ux-round.md`. The message that shows it says what the read found. A hook that refuses to send an unread picture is left out: the owner was not sure (22-12); it comes back when the rule is skipped again.

### 6. The name of the concept (value 16)

Every rule this story writes opens with the usual name of its concept in bold: `**<Concept>**: <the check as a plain question>`; the 9 composition lines add plain words in brackets. The name lets an agent use all it knows about the concept; the plain words are for the user.

| Text | Concepts named there |
|---|---|
| `skills/orchestrate/ux-round.md` | jobs to be done, content first, information architecture, component design, interaction pattern, usability test, design regression, fresh eyes, artifact lifecycle, design handoff, design critique, purpose |
| `rules/component-sheet.md` (new: the sheet, `Way:`, the new sections) | interaction design, progressive disclosure, signifiers, UX writing |
| `rules/screen-drafting.md` | the 9 of composition, then the drafter's 11 |
| `rules/screen-building.md` | the builder's 12 |
| `agents/ux-reviewer.md` | none: it names the texts to read |

- **The mark, for people and code**: the section that holds them has a heading ending in `(named concepts)`, for example `## Composition (named concepts)`. In such a section bold is used for concept names only, in a list or a table; bold anywhere else is no concept name. The rewrite of the other texts and the lessons story read the same mark.
- A `fix` names its concept (`fix <part>: <Concept>: <what is wrong>`); a proposal does not.
- Sections 8 to 10 stand in `ux-round.md`; `ux-reviewer.md` only points there.
- A concept is defined (in bold, with its check) in one of these five texts; using the word elsewhere is free. The test reads these five files only.
- Names are the ones the field uses: a name that means something else there makes an agent judge the wrong way. A finding and a sheet name the concept they are about; to the user the plain words come first.
- A new line of a project's `taste.md`, or a lesson about a screen, carries its concept too.

### 7. Features offered before drawing (value 17, **interaction pattern**)

A user often does not know what a screen could do (resizable panels, saved views, a command palette). Later it costs a redraw.

- **When**: in the round of step 1, one question with several choices, at most 3 offers; "none of these" is a full answer. The short way: only an offer for the one part that changes, at most 1.
- **Which**: the `Problems:` run picks those that fit: each names the user's own words or the content it helps ("you look at this all day"). None fits: no question.
- **How it reads**: `<Pattern>: <what you can do with it>. <why here>. <what it costs>`, with a small sketch where words do not show it. The product it was seen in is named, never as the reason.
- **From where**: rule `ux-references`, under the kind of screen, lines that open with `offer:`, in that file's line shape; the project's own file first. The first nine stand at the end of this section.
- **It grows**: step 3 (real screens) adds a pattern met in a real product that is not there yet, at most 2 a screen, to the project's file. The reader judges it as any other line.
- **Answers**: a yes is a `decision` on the story, a line under `## Screen brief` and part of the drawing. A no is a line there too and is not offered again for that screen. Nothing is built because others have it.

Settings panel:
- offer: type to search all settings · VS Code · https://code.visualstudio.com/docs/configure/settings · 2026-12-22 · fits when settings overflow a screen; costs small
- offer: show only changed settings, reset one · VS Code · https://code.visualstudio.com/docs/configure/settings · 2026-12-22 · fits when "what did I change?"; costs medium
- offer: copy a link to one setting · VS Code · https://code.visualstudio.com/docs/configure/settings · 2026-12-22 · fits when people tell others what to change; costs small

List:
- offer: tick rows, act on all at once · Shopify · https://help.shopify.com/en/manual/shopify-admin/productivity-tools/bulk-actions · 2026-12-22 · fits when same step on many; costs medium
- offer: save a filtered list as a named view and share it · Linear · https://linear.app/docs/custom-views · 2026-12-22 · fits when the same filters are set again and again; costs medium
- offer: hide and reorder columns per view · Airtable · https://support.airtable.com/docs/getting-started-with-airtable-views · 2026-12-22 · fits when rows have many fields; costs medium

Dashboard page:
- offer: drag a panel's corner to resize, its title to move · Grafana · https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/create-dashboard/ · 2026-12-22 · fits when panels differ; costs large
- offer: pick a time range, or drag on a chart to zoom in · Grafana · https://grafana.com/docs/grafana/latest/visualizations/dashboards/use-dashboards/ · 2026-12-22 · fits when data over time; costs medium
- offer: click a value in a chart to filter the other panels · Metabase · https://www.metabase.com/docs/latest/dashboards/interactive · 2026-12-22 · fits when panels share data; costs large

### 8. Who judges (value 18, **fresh eyes**)

Trial 22-12, one board: the critic that knew it (Sonnet) said ready; a new one (Opus, page-first brief) found 12 weak spots, 6 serious. Which of the three changes helped most is not known; all three are taken.

Second trial, same day: three old drawings, the user's 8 remarks on them hidden, at most 12 findings each, one run each, counted by hand:

| Critic | Found | Partly |
|---|---|---|
| page first, own list | 2 | 1 |
| part by part | 4 | 1 |
| part by part, best known form, "normal" refused (worded after the second row, on the same drawings) | 5 | 3 |

- `agents/ux-reviewer.md` and `agents/spec-reviewer.md`: `model: opus`, `effort: medium`. Builder, test-writer and card-reviewer stay as they are: tests and reviews catch their mistakes. A project changes a model with an override of the agent file, as today.
- **A drawing**: every read is by a new agent that neither drew it nor read it. It writes its own list first, then opens the older critique and says which of its findings are solved. `Read again:` by the known critic goes.
- **The cap**: read, `Improve:`, last read. A clean first read is the last read. Findings of the last read are improved or told to the user with the picture. If they are improved, the same agent is continued once with `Confirm: <critique file>`: each finding solved or not, and every spot changed since its read judged as if it were new, with what is left where something was removed. Spots nobody touched are not read again: this is no third read. It records APPROVED at the new commit. What is unsolved or new is told to the user with the picture and its number, never improved again before they answer; a changed spot that is worse than before goes back to the old form (section 4), without another read. A small change costs 3 runs (draw, read, built check), 5 with one improvement.
- **A spec**: one more read by a new `trickster:spec-reviewer`, only when a value was added or reversed after its critique; its own findings start no further read. Stands in `rules/feature-spec.md` and `skills/feature-build/SKILL.md` step 3.
- Its brief names the user and their questions, not the earlier verdicts.
- **Page first**: the whole screen at 25 percent: what is seen first, second, third, and is that what the user must know? Count what has emphasis (tiles, bold, colour). Then part by part (below).
- **Part by part** (**design critique** against known forms): list every visible part: each header with its left, middle and right, group line, row kind, button, chip, label, count, small bar, open panel, line under a list, icon kind with its number on the page, empty area over 30 px, at the edges too. Each at full size, three answers in a few words:

  | Question | Concept |
  |---|---|
  | What does the user get from it? Nothing: it goes | **purpose** |
  | What does it belong to, and does it stand there with even room around it? | proximity (line 2 of composition) |
  | What is the best known form of this part in a strong product, and how far is this one from it? | **interaction pattern** |

  "Normal", "consistent" and "acceptable" are no answers: the same weakness in every section is one big finding. At most 12 findings a read, worst first; `Way: short` at most 5. Small parts have their own list beside it, at most 6 (atomic design: a button or a chip stands in every row, so its fault stands there too): size, room inside, words, colour, its states, and every place it is used. Large findings never push them out. A finding is a fault or a clearly better form.
- Order of a draft read: page first, part by part, the 9 composition lines, then the lenses Task, Real content and Better fit for what is still missing; the first three answer Look. `Way: short`, a correction and the built screen: list only the changed parts and what touches them. On a built screen a better form is a proposal under Better fit, within `proposals`.
- A product named from memory says so.
- **The critic is tested too** (evaluation set). Every project, in `ux-round.md`: a remark on a drawing the critic let through is logged, one entry each: `trickster story retro log <id> --signal correction --subject "ux-round <n> <picture>@<sha7>" --evidence "<the user's words>"`. Only when developing trickster, one line in `docs/rules/team-playbook.md` under Agents and cost, not shipped: whoever changes the critic's text runs old and new text on at least 3 such drawings, remarks hidden, at most 12 findings each, and keeps the one that finds more. Another project's drawings are never copied here.
- It names the three remarks the user will most likely make next, as findings.

### 9. The files it leaves (value 19, **artifact lifecycle**)

A text rule on the place here; the end comes with the general cleanup (story 1121, owner 22-12), which removes by the story list, never by age alone.

- Crops, variants, sheets in work and critique files stand with the agents' hand-offs (`.trickster/handoffs/<id>-drafts/`), never in the repository and never beside the spec.
- In the repository, on the story's branch: only the picture under judgement, one a screen or part. An improved one replaces it under the same name, within this story; another spec's pictures are not touched.
- A picture that still waits for the user (a proposal of the night) is saved on the story with `trickster story picture`, which no cleanup takes.

### 10. A finding is shown, not only told (value 20, **design handoff**)

"Make finished titles quieter" can be drawn in ten ways: text alone loses the idea between the one who sees it and the one who draws or builds it.

| From, to | What goes along |
|---|---|
| Critic to drawer | A cut-out of the spot with the finding's number; the concept's name and what the user sees; a small example; how to check it ("at 25 percent the red check is seen first") |
| Drawing to builder | The picture **and** the drawing's own page (HTML and CSS) with its values: sizes, colours, spacing, type. The builder takes values from there, never from a sentence or by eye |
| Built screen to critic | Built and drawn side by side at the same width, as the check of the built screen does today |

- **The small example** (a mini draft, for a fault or a better form: for the 3 worst findings about looks, or all when there are fewer; more only when words do not show it): the critic changes that one part in a copy of the drawing's page and shoots it, now and better. It never edits the drawing itself. For a finding about looks only; a wrong number or word needs text alone. For a big one, a picture of a real product (`ux-references`) may stand instead.
- **It shows the idea, it is no order**: the drawer may find a better way, never a worse one. The last read lays old, example and new side by side.
- **Who draws** is the same agent file as the critic, so Opus too; never the same run.
- **The page is kept** with the picture for the builder: `docs/specs/pictures/<spec>-<n>.html`, only for the picture under judgement, replaced with it. No script, no address outside, no real user data. The job card's `Targets:` line names both.
- No page exists (a picture from elsewhere): the component sheet's table gives the values; the card says so.

## Test plan

In `docs/specs/design-polish.md`: journey target-states, rule draft-read, rule critics, and the "Rules" line for the texts.

## Status

- 22-12: built (texts, ready check, draft read, Codex prompt); `--breaks`, `--lens`, the knob and the merge gate follow on the same branch.
