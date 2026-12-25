# ux-read: the draft read and the four lenses (read from `ux-round.md`)

## The draft read (named concepts)
By a new agent that neither drew the drawing nor read it, and not told the earlier verdicts; its brief names the user and their questions. It writes its own list first, then opens the older critique and says which findings are solved.

0. Open with the table of cases in `## Content` (short way: the line under the sheet): a case without a sheet or a reason is a finding. Reading order: 1. the picture alone, as a user, and your own list (**anchoring**); 2. the measurements file (no `Breaks:` line in it: the first finding); 3. the drawing's code, changed parts only, only for what a picture cannot show: a missing state, a fixed width that breaks with long text, a second copy of a part that exists (**white-box review**).
1. Sections first: each section alone at 25 percent, then the sheets side by side for one look and facts shown twice; no page is put together. What is seen first, second, third, and is that what the user must know? Count what has emphasis (tiles, bold, colour).
2. Compare each `new` part with the list (rule `screen-look`) by its job and looks, not its name: one that exists is a finding (use it, or a `variant` with its reason). A new page or redesign without a pick line in `## Screen brief` is a finding.
3. Part by part: list every visible part (each header with its left, middle and right, group line, row kind, button, chip, label, count, small bar, open panel, line under a list, icon kind with its number on the page, empty area over 30 px, at the edges too). Each at full size, three answers in a few words:

| Question | Concept |
|---|---|
| What does the user get from it? Nothing: it goes | **purpose**: does this part earn its place? |
| What does it belong to, and does it stand there with even room around it? | proximity (composition) |
| What is the best known form of this part in a strong product, and how far is this one from it? | interaction pattern |

4. The content inventory: does the user's task need something the drawing leaves out ("Given up")? That, or something left out and not listed, is a finding.
5. The 9 composition lines of rule `screen-drafting`, then the lenses Task, Real content and Better fit for what is still missing.
6. The three remarks the user will most likely make next, as findings.

- **design critique**: is each finding a fault, or a clearly better form, against a known one? "Normal", "consistent" and "acceptable" are no answers; the same weakness in every section is one big finding. A product named from memory says so.
- **root cause**: does each finding end with where it could have been caught, one word of `brief`, `drawing`, `script`, `critic` (only a fresh reader could see it)? `## Critique` counts them: `Caught earlier by: brief 2, drawing 1, script 1, critic 3`. A concept found on two screens is proposed as a rule line: it sharpens its line in `screen-drafting`, or goes into `docs/rules/taste.md`.
- For the first five screens read this way the main conversation also writes the tokens of drawing and reads under that line; the fifth one's return report compares findings and tokens with the screen before.
- At most 12 findings a read, worst first (`Way: short` at most 5). Small parts have their own list beside it, at most 6 (a button or a chip stands in every row, so its fault does too): size, room inside, words, colour, its states, every place it is used; large findings never push them out.
- `Way: short`, a correction and the built screen: list only the changed parts and what touches them.
- **design handoff**: does the next one see the idea, not only read it?
  - Critic to drawer: a cut-out of the spot with the finding's number, the concept's name and what the user sees, a small example, how to check it ("at a quarter size the red check is seen first").
  - The small example, for the 3 worst findings about looks (all when fewer; more only when words do not show it): change that one part in a copy of the drawing's page and shoot it, now and better; never edit the drawing. A wrong word or number needs text alone; for a big one a picture of a real product may stand instead.
  - It shows the idea, it is no order: better is allowed, worse is not; the run `Improve:` lays old, example and new side by side.
- One critique, one improvement, then the user. The findings are improved once or told to the user with the picture.
  - The run `Improve:` checks its own result against the critique's list: each finding solved or not, and every changed spot judged as new, with what is left where something was removed. No agent reads again before the user.
  - What is unsolved or new is told with its number, never improved again before the user answers; a changed spot that is worse goes back to the old form.

## The four lenses
One reviewer goes through them in this order, for a drawing and for a built screen.

| Lens | Question |
|---|---|
| Task | Can the user do what they came for, quickly, without a dead end? Their job: the spec's Use cases, else one line the reviewer states |
| Look | Finish: parts that touch, sit crooked or come from another design (a browser's own scrollbar). Balance: space and density, full beside empty. Lead: one thing the eye meets first; how many colors and weights compete. Repetition: the same words or facts twice. Contrast and size of text count under the point they hurt |
| Real content | Do long titles, full and empty lists and errors hold? |
| Better fit | Is there a better form for this content than the agreed one? |

No real problem: say so. No scores. What `docs/rules/taste.md` decided and the dropped numbers of `## UX round` stay out. Judge beside 3 to 5 strong screens from different products, at least one of another kind (a chart, a timeline, a mail list), from `ux-references` and fresh ones (linked, never copied into the repository); a number that comes from one names it and what it does better.
