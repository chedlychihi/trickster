<!-- template: spec -->
# Who judges a drawing, the files it leaves, how a finding is shown (part of the design polish spec)

Belongs to `docs/specs/design-polish.md`: its Spec values 18 to 20 in full. The section numbers go on from `docs/specs/design-way.md` (sections 1 to 7).

## Spec values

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
- **The cap**: read, `Improve:`, last read. A clean first read is the last read. Findings of the last read are improved or told to the user with the picture. If they are improved, the same agent is continued once with `Confirm: <critique file>`: each finding solved or not, and every spot changed since its read judged as if it were new, with what is left where something was removed. Spots nobody touched are not read again: this is no third read. It records APPROVED at the new commit. What is unsolved or new is told to the user with the picture and its number, never improved again before they answer; a changed spot that is worse than before goes back to the old form (section 4 of `design-way.md`), without another read. A small change costs 3 runs (draw, read, built check), 5 with one improvement.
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

In `docs/specs/design-polish.md`: rule critics, rule draft-read, and the "Rules" line for the texts.

## Status

- 22-12: built (texts, critic files); split from `design-way.md`, no value changed.
