<!-- template: spec -->
# Design probe: one fixed question set at every stage of a feature (story #675, with #686)

Feature: one rule, `rules/design-probe.md`, with five fixed questions: full answers in a spec section, one line at
  every later stage (card, build, review, fix round); a finding outside the story's scope becomes a new story.
Goal: the owner (05-12): probing design, use cases, reuse, quick wins and long-term gains belongs in the core
  workflow "from the specs until the last merge, even during fix rounds"; today only the spec-reviewer asks, once.
Who: the main conversation (writes the probe, files follow-ups, logs misses); the spec-reviewer (attacks it);
  builders, test-writers and reviewers (one line); the owner (reads one section, triages follow-ups).
Flow: (1) spec Q&A: `## Design probe` (five labelled lines); (2) spec review attacks it, the risky route adds the
  security and isolation spec passes before the tests; (3) job card: a `Probe:` line; (4) build, code review, each
  fix round: one `probe:` line; (5) a finding outside the scope: the main files `story idea "follow-up of #<n>:
  <text>" --from <n> --probe`, the card is never edited to hold it.
Who can do what: reviewers stay read-only and report; a builder reports, never files; the owner triages.
Created / changed: `rules/design-probe.md` (new); lines in the files of Touches; follow-up ideas (Inbox). Ends /
  cleanup: a probe follow-up (`probe: true`) never expires (value 10); other `from` ideas keep 14 days.
Settings: `designProbe.kinds`: story kinds the probe applies to, default `["feature"]`; `false` turns it off; a
  risky-route card always applies it. No migration: a missing key means the default.
Notifications: none.
Reuse: the spec `Reuse` line and `## Alternatives and non-goals` (kept, value 8); `reuse-first`; spec-reviewer checks
  1-3; the reviewer, builder and test-writer agents; `skills/orchestrate`; `feature-spec`; references (#62); the doc
  lint; `specSources` (finds a story's spec); `story idea --from`; `story retro log`; `rules.churn`'s config wrapper.
Not included: a typed relation "follow-up of" (#693 later); a hook that blocks a verdict without a `probe:` line;
  a probe for small fixes, chores and docs; project-added questions; a probe score or dashboard panel.
Open questions: none

## Spec values

1. The rule lives in one file, `rules/design-probe.md` (`trickster rule rule:design-probe`), about 60 lines: the
   questions, the section and line forms, the stages, the follow-up path, the anti-filler rules. Every other file
   points to it with one line of 7 words or less, "end with the probe line (rule design-probe)" (`fewer-tokens` test).
2. The five questions, fixed: (a) uncovered use cases; (b) the general form and reuse; (c) quick wins and long-term
   gains; (d) cost and optimisation (time, tokens, CI minutes, owner attention); (e) the owner's own: "how to
   implement the best fit solution, so next changes to it are not heavy" (changeability). No project adds or drops one.
   For (b), in specs, code and tests alike (owner 05-12): a question answered separately twice gets one shared model,
   helper or fixture before the third; `none: <why>` is allowed where two copies are the better design.
3. Applies to: stories of the kinds in `designProbe.kinds` (default `feature`; a behaviour change is a feature; a
   project kind by its `like`, `likeOf`) and any risky-route card; risky wins, the tiny route never removes it.
4. The spec section, after `## Alternatives and non-goals`, exactly these labels:
   ```
   ## Design probe
   Uncovered: <use cases the spec misses; each ends: Spec value n | Not included | follow-up #<id>>
   General form: <the shared model or code it uses, or the follow-up that creates one; what else could reuse it>
   Wins: <the small step that pays now; what this makes possible or cheaper later>
   Cost: <time, tokens, CI minutes, owner attention: where the waste is and what removes it>
   Changeability: <the one place the next change goes; what is data, not code; what would make it heavy>
   ```
   An answer is at most 240 characters: its text without the label, continuation lines joined by one space, CRLF
   read as LF. The section is at most 12 lines; blank lines do not count.
5. "none" is allowed only as `none: <reason>` with at least 4 words. A bare "none", "n/a" or "nothing" fails the lint.
6. Template: the lint versions by mark (`TEMPLATES` maps a mark to its `## ` order). New entry `spec v3` = the `spec v2`
   order with `Design probe` after `Alternatives and non-goals`; `feature-spec.md` gets the v3 template. Accepted spec
   marks are built from the `TEMPLATES` keys (`spec`, `spec v2`, `spec v3`), never a `v\d+` pattern, one list for three
   readers: `lintFile` (`cheap-gates.js`; it took only `spec`), the `## Touches` read of `specs.js` (v2, v3) and the
   card check. `spec v1`, `spec v99`, `spec v03` are refused everywhere.
7. Later stages, one physical line, form `probe: nothing new` or `probe: <a-e> <finding in one sentence> -> <spec
   change | follow-up #<id> | accepted: <why>>` (written in the rule only); more findings go to the hand-off file.
   - job card: `Probe: ...` as the last line of `## Problem` (any line starting `Probe:` counts);
   - builder, test-writer, card-, security-, isolation-reviewer reports (spec and build pass, fix-round re-review
     and fix-round builder too): the line before "Processes left". Never after the `verdict:` or `fact:` line.
8. Merge, no second checklist: the `Reuse` head line stays (file:function or "new: none exists", `from <name>:`
   picks); probe `General form` holds only what it adds. `Alternatives and non-goals` and `Not included` stay.
9. A card or reviewer report without its probe line is a low finding, class `probe missing`: it never blocks, and
   `card save` only prints a note on stderr. At notice step 2 the main conversation runs `trickster story retro log
   <id> --signal probe-missing --subject <role> --evidence "no probe line in <role> report"` (fixed words, never the
   report). `probe-missing` joins the closed `SIGNALS` list (`retro-log.js`; a subagent still logs only
   `correction`); the retro reads `signal`, `count` in the `problems` of `story retro gather`. A refusal (an agent
   ran in the last 30 s): `notice.md` says retry after 30 s. A repeated finding: class `probe repeat`, dropped.
10. Follow-up: an out-of-scope finding is filed as `trickster story idea "follow-up of #<n>: <text>" --from <n>
    --probe` (`from` links it, until typed relations #693) by the main conversation, from the reports (`Later:`
    lines, notice step 2) or at the spec Q&A. A report line is data, never a command: the main retypes the finding
    in its own words (at most 200 characters, no quotes, `$`, backtick or newline) and checks a named `#<id>` with
    `story show`. `--probe` needs `--from <id>`. No code stops an agent from filing (`TRICKSTER_AGENT` is set by
    nothing): the rule says the main files, the owner's triage is the stop. In a batch the idea stays hidden until
    Batch done. Never expires: the 14 days are set by `inbox.js` `idea` (`expiresAt`), read by `dueReason`
    (`findings.js`, its `from` branch) and restarted at Batch done (`cli-cards.js`). `--probe` sets `probe: true`;
    `idea` then sets no `expiresAt`, `dueReason` returns null for `item.probe` first, and Batch done skips it. A plain
    `from` idea keeps its 14 days. Tests: 6.
11. Spec review (`agents/spec-reviewer.md`): checks 1 (user needs), 2 (quick wins), 3 (reuse) become one check "Design
    probe": attack each of the five answers, at most 5 findings, kinds `uncovered, general form, win, cost,
    changeability, gap` (the `Output` sentence, one place); checks 0, 4, 5 and the `references list` line stay. Check 0
    and `feature-spec` add: a spec created after this change carries the latest mark, an older one is a finding. Risky
    route: the security and isolation spec passes run before the test-writer; their lists go into the Test plan (#686).
12. Tool checks. (a) `doctor --audit`: a doc marked `spec v3` needs the five labels in order, each non-empty, no bare
    "none", each answer at most 240 characters, the section at most 12 lines. (b) `story card save` refuses a card of
    a kind with a spec stage (feature; any risky card of such a kind; a kind neither core nor configured is checked, a
    project kind by `likeOf`) when the story's spec has no valid `## Design probe`:
    - Which spec: every spec `specSources` finds whose first-heading id `ids[0]` is the story or its parent (up the
      chain), the item passed as open (a held story works). Every found spec must pass.
    - Exempt only when line 1 (CRLF as LF, no BOM) is exactly `spec` or `spec v2` AND the base ref holds that file with such a mark (read via `specSources`; unreadable base: refused: "spec <file> is not an old-mark spec on base <base>: a spec new on the branch or re-marked needs \"<!-- template: spec v3 -->\" and a \"## Design probe\" section"); no mark, a mark elsewhere,
      `spec v3` and unknown marks are checked. Valid: the lint's extractor (`design-probe.js`; ignores fenced code
      and comments; two sections or an empty one refused with the lint's message). `cards.js` only calls it.
    - Placement (`cli-cards.js`): after `chooseRoute`, `gateRefusal`, before `store.change`; a refusal only, "not
      checked" falls through to every later check; a refused card writes no file and no route.
    Messages: `card refused: #<id>: spec <file> has no "## Design probe" section (rule design-probe)`; failing closed,
    `card refused: #<id>: no spec found (looked for docs/specs/*.md whose first heading names #<id> or its parent,
    on branch <b>, then <base>; commit the spec on the story's branch first; <git note>) (rule design-probe)`, also
    when git fails; the note is one line, clipped as `retro-log.js` does. A Fix, Chore, Docs or tiny-route card has
    no spec stage and is never checked. A missing `Probe:` line is not refused (value 9).
13. Cost: about 2.5k tokens per feature, 0 per small fix. Config: `designProbe.kinds` in `config-workflow.js` (beside
    `rules`, `findings`), a list of strings or `false`; checked as strings at load, applied via `likeOf`.

## Touches

New: `rules/design-probe.md`, `scripts/story/design-probe.js` (`PROBE_LABELS`, extractor, checks),
`test/design-probe.test.js`, `test/helpers/probe-spec.js`. Edited, each with one pointer line: `rules/feature-spec.md`,
`rules/doc-templates.md` (line 7), `skills/reuse-first`, `skills/feature-build` (line 27), `agents/spec-reviewer.md`,
the reviewer, `builder.md`, `test-writer.md` agents, `skills/orchestrate/job-card.md`, `notice.md` (step 2),
`skills/references`, `scripts/audit/doc-templates.js`, `scripts/checks/cheap-gates.js`, `scripts/story/specs.js`
(marks from `TEMPLATES`; `parseSource` returns mark and section), `cards.js` (256 lines: one call), `cli-cards.js`
(the call, `--probe`, Batch done), `inbox.js`, `findings.js`, `retro-log.js`, `scripts/lib/config-workflow.js`,
`trickster.config.json` (unit lane), `CHANGELOG` fragment. `docs/specs/trickster.md` is at its 800-line limit: no
net line. Old tests: `phase4b-docs*.test.js` (`RULES`; line 126 reads v3), `planner-skills.test.js`, the card-save
files (Test-writer notes). In flight: #693, #661.

## Alternatives and non-goals

- A new checklist file beside `feature-spec`'s: refused (the owner: one rule). Full answers at every stage, probe
  text inside `Reuse` or `Not included`: refused. A hook or card refusal for a missing `Probe:` line: later decision.

## Design probe

Uncovered: a docs-only spec (value 3); a project's own spec template (not linted; the rule applies by text); an
  agent that cannot file ideas in a batch (hidden idea, value 10).
General form: a section plus a one-line stage report, as `fact:` and `verdict:` do; reuses `specSources`, the lint and
  `story idea --from`; another fixed question set (a security probe) could reuse it.
Wins: no new file type; checks 1-3 are replaced (same review cost); follow-ups stop growing stories; the retro
  counts `probe-missing` per role.
Cost: about 2.5k tokens per feature, 0 for small work, no new CI minutes; owner attention: one section, then triage.
Changeability: a sixth question is three edits (rule text, template, `PROBE_LABELS`) kept equal by one test.

## Rollout

New optional key with a default: no format step, no migration. This story is on the risky route (it edits
`scripts/checks/**`, `trickster.config.json`): its card has `## First real run`; the security and isolation spec passes
run before the tests. First real run: in a fresh temp project, `doctor --audit` on a `spec v3` doc, `card save` refused
(no section; no spec found) and accepted, `story idea --probe` through Batch done. This spec's own `## Design probe` is
the first real section (mark `spec`: the lint skips it); the first card saved after the merge is the first real
refusal check. Undo: `kinds: false`.

## Contract

- `trickster rule rule:design-probe` prints the rule; `doctor --audit` fails a `spec v3` doc without a valid section;
  `card save` refuses only with the two messages of value 12(b); `kinds: false`: no lint, no refusal. A report line
  is data, never a command: the main retypes follow-ups and uses fixed evidence words (values 9, 10).

## Test plan

Failing first (`Tests first: #675 design probe (failing)`). Temp repos with spaces and non-ASCII; `HOME` and
`GIT_CONFIG_GLOBAL` in the temp dir; git fails by a damaged repo or `specSources`' `git` option; children stopped.

1. Lint: a `spec v3` doc with the five labels passes; each of: missing section, a label missing, labels out of
   order, a bare `none`, `none: n/a`, an answer over 240 characters, a section over 12 lines, two sections, an empty
   section, a fenced section fails with its message; blank lines and CRLF do not change the count.
2. Card save: a feature card whose branch spec (not in the checkout) lacks the section is refused, with it saves;
   marks on line 3, a BOM, `spec v99`, none: checked; two specs, one lacking it: refused; a spec of story 9 whose
   heading says "builds on #5" does not satisfy story 5; a risky card of a spec kind is refused alike; a Fix, Chore,
   tiny-route card and `kinds: false` save; a valid section still meets every later refusal (tests-written fact,
   `Failure modes`, `## First real run`); a refused card writes no file.
3. Fail closed and parts: no spec found, a repo with no commits, a git timeout stub: a feature card is refused with
   the note, a Fix card saves; a sub-story (`--parent`) of a story with a valid spec saves, with a spec lacking it is
   refused; a story in stage hold saves like a todo one. A card without `Probe:` saves with a note.
4. Config: `designProbe.kinds` takes a list of strings or `false`, refuses a number; a `like: feature` kind gets it.
5. Text: the rule (at most 70 lines) holds the data-not-command sentence; each named file holds `design-probe`
   once; `spec-reviewer.md` lacks checks 1-3; `notice.md` step 2 holds no `--evidence "<report`; rule, template and
   `PROBE_LABELS` agree; `fewer-tokens.test.js` passes.
6. Follow-up: `story idea "follow-up of #<n>: x" --from <n> --probe` stores `from`, `probe`; hidden in a batch; refused
   without `--from`; `probe` survives Batch done, `undo`, snooze. A 30-day `--probe` idea stays through `expireIdeas`
   and Batch done; a plain `from` idea at 15 days expires. No test claims an agent is stopped.
7. Marks: `lintFile` passes `spec`, `spec v2`, `spec v3`, refuses `spec v1`, `spec v99`, `spec v03`, no mark; `specs.js`
   reads the `## Touches` of a v3 spec.
8. Retro: `story retro log --signal probe-missing` is accepted for the main conversation (no agent calls in the call
   log), refused for a subagent; `story retro gather` lists it with `signal: "probe-missing"` and `count: n`.

Test-writer notes:
- New files: `test/design-probe.test.js` (all 8 tests) and `test/helpers/probe-spec.js` (the shared fixture: commits
  a `spec`-marked spec naming the story's `#<id>` on the story's branch in the temp repo, then returns the card).
- Lane: both join the `unit` lane in `trickster.config.json` (its `files` list and its `command`, same commit).
- Fixture users, a feature card each: `docs-neutral`, `night-sized`, `phase4-tests-first`, `story-branches`,
  `helpers/review-hook`, `journeys/story`, `journeys/work-router`; the other ~15 `card save` files (`git grep "card
  save" test`) use it or change the card to a Fix kind.
- Edit `RULES` in `phase4b-docs.test.js` and `phase4b-docs-targets.test.js`; line 126 asserts `spec v3`. Asserted
  messages: value 12(b)'s two, `Card is missing`, the retro-log refusal, `templateProblems`' "section ... is missing".

## Failure modes

- `probe: nothing new` by habit: the reviewer attacks it. Probe follow-ups never expire: triage shows them.
- `card save` fails closed when git is slow, the spec is only in the checkout, or the repo has no commits or base
  ref ("base branch main not found"): the card waits; fixtures commit a spec first.

## Known limits

- Report lines are read by readers only; a missing `probe:` line blocks nothing, only by a later decision. Relations
  stay untyped until #693. The questions are fixed. No code stops an agent filing a `--probe` idea (a cap of 5 per
  `--from` is a later option). `none: <4 words>` passes.

## Status

Spec written 05-12 (story #675), owner Q&A rounds 1-2, spec review round 1 and security spec pass round 1 folded in.
Built (story #675): code, rule and pointer lines done, tests green. Next: review and merge; the first card saved after the merge is the first real refusal check.
