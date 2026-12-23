<!-- template: spec -->
Replaced in part by `docs/specs/same-parts.md` (rough looks, then sections).
# The design way: from the user's first words to the built screen (part of the design polish spec)

Belongs to `docs/specs/design-polish.md`: its Spec values 11 to 17 in full. Sections 8 to 10 (values 18 to 20: who judges, the files, a finding shown): `docs/specs/design-critic.md`; after the build: `docs/specs/design-check.md`. Tried on the project's own board, 22-12.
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
- **Content inventory**: before step 2 draws anything, what today's screen and its data show is listed part by part. What the draft leaves out stands with its reason, the draft read checks it against the user's task, and the user sees it with the draft.
- Steps 2 to 4 may be two runs when the screen has more than 6 parts. The parts are put together once at the real window widths before the user sees them.
- **Stuck** in step 8 is a `fix`; more steps than needed is a proposal.
- The user judges the result. Scrolling, sizes and states are checked by the draft read and by tests, never shown one by one.
- Unattended: steps 1 and 6 are answered from the story and the user's words, marked as guessed, and wait in the return report; no offer of section 7 is built.

### 2. The component sheet (value 12)

The picture: `docs/specs/pictures/<spec>-part-<name>.png`, the part in each of its data cases, numbered; the numbers run on over all sheets and stay with their piece. The words: a table a part under `## Components`.

| Row | What it says |
|---|---|
| Question | the answer of the brief this part serves; none: it is not drawn |
| Pieces | the numbers with a reason each; a piece without one goes. **UX writing**: every word helps, one thing has one name |
| Behaviour | **Interaction design**: hover, click, keyboard, what scrolls, what stays, how it grows and closes up. **Progressive disclosure**: the short answer shown, the detail one click away. **Signifiers**: what can be clicked shows it |
| Any data | none, few, many, a very long text, a missing piece, loading, not read, bad; numbers from `## Content` |
| Size and place | where it stands and how large, also when it floats over the page |
| Given up | what today's part shows and this one does not, with the reason |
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
| `skills/orchestrate/ux-draw.md` | jobs to be done, content first, content inventory, information architecture, component design, interaction pattern, usability test, design regression, fresh eyes, artifact lifecycle |
| `skills/orchestrate/ux-read.md` | design handoff, design critique, purpose |
| `rules/component-sheet.md` (new: the sheet, `Way:`, the new sections) | interaction design, progressive disclosure, signifiers, UX writing |
| `rules/screen-drafting.md` | the 9 of composition, then the drafter's 11 |
| `rules/screen-building.md` | the builder's 12 |
| `agents/ux-reviewer.md` | none: it names the texts to read |

- **The mark, for people and code**: the section that holds them has a heading ending in `(named concepts)`, for example `## Composition (named concepts)`. In such a section bold is used for concept names only, in a list or a table; bold anywhere else is no concept name. The rewrite of the other texts and the lessons story read the same mark.
- A `fix` names its concept (`fix <part>: <Concept>: <what is wrong>`); a proposal does not.
- Sections 8 and 10 stand in `ux-read.md`, section 9 in `ux-draw.md`; `ux-reviewer.md` only points there.
- A concept is defined (in bold, with its check) in one of these texts; using the word elsewhere is free. The test reads these files only.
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

## Decisions
| # | Question | Answer |
|---|---|---|
| 4 | Lists by role? | "Screen drafters and builders should have their playbooks too based on best practices and tips and tricks for ux web design" (owner 22-12); two rule files |
| 5 | Component sheets for every project? | "from the picture builders cannot see the idea behind it"; yes (owner 22-12) |
| 6 | What else misses in the loop? | screen brief, content first, usability test, numbers on the picture (owner 22-12, yes); a design system and the look back after use are the next story |
| 7 | Other concepts like component design? | seven named ones (owner 22-12, yes); each now stands at its step or line, no list of its own |
| 8 | Drift between drafts? | "the drift is bad, a good drift is good" (owner 22-12) |
| 9 | Shared parts? | judged where else they are used (owner 22-12) |
| 10 | Agent runs? | content, real screens and parts in one run; the try-out inside the check of the built screen (critic, taken 22-12) |
| 11 | Refuse to send an unread picture? | not sure (owner 22-12): a text rule for now |
| 12 | Small change? | the short way (owner 22-12) |
| 13 | Suggest features such as resizable panels? | in the first round, at most 3 (owner 22-12, yes) |
| 14 | Which model for the critics? | Opus and a fresh critic for design and spec; builder stays Sonnet (owner 22-12, yes) |
| 15 | Loose files? | one place and an end for every kind (owner 22-12, yes); the place here, the automatic end with the general cleanup, so nothing waiting for the user is deleted (fresh critic, taken) |
| 16 | The critic finds it, but someone redraws it from text? | shown: cut-out, example, check; the builder gets the page (owner 22-12, yes) |
| 18 | Things are still missed? | part by part, changed spots as new, the critic tested on old drawings, mini drafts (owner 22-12: "what suggested makes sens too") |
| 17 | Concept names? | in the matching docs and rules, "thats the important part" (owner 22-12) |

## Test plan

In `docs/specs/design-polish.md`: journey target-states, rule draft-read, rule critics, and the "Rules" line for the texts.

## Status

- 22-12: built (texts, ready check, draft read, Codex prompt); `--breaks`, `--lens`, the knob and the merge gate follow on the same branch.
