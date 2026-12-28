# notice (read from the skill's steps)

## Slots

- Limits, every mode: before each job (`trickster:builder`, `trickster:test-writer`, Codex, each story or build item you start yourself in Light) run `trickster story orchestrate --limits`, never using an earlier reading, and read the plan usage (the desktop app's usage tool; with no usage tool, say so once and go on).
  At or over the weekly stop (`modes.usageCap`) start nothing new; running agents finish; the hand-off says "paused: weekly stop N% reached". Every usage report adds "weekly usage N%, day estimate M%" (`modes.md`).
- How many agents run at once, and on which model and effort: the profile's `builders` and `agents.<kind>` knobs; the
  start is refused past them (risky work waits for a `Pass: builder` critic). The start check (`card save`, `card brief`) refuses a story on a file another in-flight story declares (`planner.overlap`); a story with nothing built only warns. Heavy jobs follow the profile's `heavy` knob (`modes.md`). A night plan starts no more check-running agents than `heavySlots` (config, default 2).
  A story whose card has over 4 code files (and no part steps) is `too big for a night`: the plan leaves it out; the split into parts is proposed at `card save`.
- Small changes take the tiny route at card save: docs only, or steps expecting at most `prGate.router.tinyMaxLines`
  changed lines outside tests; a safety gate's, `runtime.protected` or risky path is never tiny (`card save` prints the route).
  Only the main conversation picks one by hand (`card save --route tiny|normal|risky`). One builder (yourself in Light mode), then one `trickster:card-reviewer` at the end, started with `model: haiku` and the brief line `Route: tiny (at most <n> lines)`.
- Small fix (#1467): one hotfix way for every small fix: no spec, no planned story, not counted in the limit. On a `fix/` branch commit the failing test (`Tests first: …`), then the fix; `trickster ship` makes the story. Git shows the test came first, so the reviewer checks that it failed. Only a big change or a safety check needs a story and a spec.
- Direct path: a `docs` or `chore` story that changes only docs, rules, skill text, the taste file, or which lane names a
  test file (never code, an agent file, a config value, a safety gate key or a risky path) needs no card and no builder,
  and takes this path, not the tiny route: the main conversation commits it on a `docs/` or `chore/` branch, runs
  `check --light`, ships, then starts one `trickster:card-reviewer` with `model: haiku` and a prompt that begins
  `Review of card on story #<id>` (a start the hook cannot tie to one story is refused, #707) and says there is
  no card: it reviews the diff against `trickster story show <id>` instead of `story card review`. `trickster next <id>` names the path and its reader from the diff; a steering text's is `trickster:security-reviewer`, and its brief carries ship's `read the whole file` lines. Then the merge. Pending direct changes share one branch and merge before the
  feature branches, so those take them in one merge from the base.

## On every completion notice

Read rule `story-writing` before updating the list (`trickster rule rule:story-writing`).
1. The hook took the agent off its story (fact `agent-stopped`). Read the report, then its whole hand-off; it says
   "Processes left: none", else stop them first. The report's first line is its status: DONE → continue;
   DONE_WITH_CONCERNS → settle each concern or hand it to the reviewer; BLOCKED with a question → answer it from the
   spec and card, then a fresh `trickster:builder` from the hand-off; BLOCKED otherwise → never the same model unchanged: more
   context, a stronger model, a split or a ruling.
2. Save the report with `story log <id> --kind report --role <agent> --verdict <verdict> "<text>"`, never a step; decisions (`--source`) and notes use their log types.
   Blocking findings (rule `review-buckets`) stay in the PR. Answer each low a verdict printed: `trickster story low <id>.<n> idea` or `"drop <reason>"` (a risk: `idea`, and tell the user); the merge waits. Retype a finding outside the story's scope as `story idea "follow-up of #<id>: <text>" --from <id> --probe` (rule design-probe); a report without a probe line: `story retro log <id> --signal probe-missing --subject <role> --evidence "no probe line in <role> report"` (refused within 30 s of an agent: retry after 30 s); these ideas never block an install, release or batch and do not count in the 3 improvements. Run `trickster story orchestrate`; stale and buried items wait for the next sweep (`list.md`). Apply `list.md`'s "Done when" round: the orchestrator proposes lines, 4 per question, the owner confirms or edits.
3. Built, a card job:
   - Tiny route: keep owner look/refine rounds with the same builder (message while running, else its hand-off), each
     a new commit; review once on the whole branch at the end. The orchestrate line and hand-off name the route.
   - The builder runs `trickster check --light --story <id>` and reports `check: GREEN <sha9>`; the reviewers start beside the check on the built
     sha (the hook asks no green at the start). An APPROVED counts only once the check at its sha is green: before that the hook logs it held,
     and the check or the merge releases it. On the GitHub route every round (fix rounds too): build, trickster ships by itself (opens the PR), then the
     reviewers, beside the run (card/security review needs a pushed head, tiny too). A red check and a CHANGES on one head are one fix round: wait until the check and every started reviewer ended,
     then send the same builder one brief with the failing lines and the findings; the new head gets one check and one review. 2 red in a row: BLOCKED.
   - Check the diff, not the report: `trickster:card-reviewer` runs `trickster story card review` and reads the diff against the
     card's steps and its linked spec. Findings go back to `trickster:builder` with card and hand-off: 2 fix rounds, each re-reviewed, then your written ruling per open finding.
   - After each merge, close other stories' points it settled (`list.md`, "Old points"), and run `trickster story catch-up --merged <sha>` (the merge's sha): it merges the new base into each open story branch (its worktree), never pushes, and names a conflict. A clean catch-up: re-ship (ship finds `behind: 0`), then a delta review: `trickster:card-reviewer` with the brief's diff `git diff <new>^1 <new>` (the base merge's own diff; `<new>` is on the catch-up line), and on the risky route `trickster:security-reviewer` too where `trickster next <id>` says its approval no longer counts: then both verdicts, card and security, are needed. An approval stays until its subject changes (table: `approvals.md`); the new head gets a new CI run. A conflict: resume that story's builder
     with the file names, one round, then re-ship. `merge.syncMax`, `merge.syncScope` and `merge.syncTimeoutSeconds` tune it. `merge.syncScope: "none"` skips the catch-up (it prints `skipped: syncScope none`): no open branch is touched, no CI run restarts. `trickster merge` takes a PR behind its base as it is when git shows a clean merge and no shared path. A risky path, the CI workflow or `trickster.config.json` changed on main, or 3 behind merges in a row with no green main run, makes it merge the base into a story's branch first; another branch is then refused: its owner merges the base in.
   - A screen change: after `built`, the ux-reviewer's picture check, the one look at the result (`ux-built.md`, `ui.uxReviewer`): breaks, target, four lenses. Its proposals go to the user as one question; breaks, kept proposals and CHANGES are one fix brief, then `built` again and one check. Before the card, security and lens reviewers (their start is refused until the picture check has its verdict: the hook says so, #966). Night or Away: no question, `small` proposals are built (`ux-round.md` "Away and night"); the card-reviewer's "Matches the targets", its decision lines to the owner once (multi-select), attended: the reviewers wait for the owner's design answer, unattended never;
     then the user's look (`ui.lookStep`): put the pictures before the owner, run `trickster story look-shown <id>`, and the owner's whole message "Look OK" (or "Look OK #<id>") in the chat records it; the typed command is the fallback, and a later screen change or a new ask makes an earlier Look OK old. Under `autoLook` none of this is asked for an approved head: step 6 of skill `ship-a-branch` says what to send. A `Tip:` line a command printed: one sentence after the result, never a question; only the owner switches. First look (not asked with a round ahead): add the brief line `Look: first` to the first build only, when the story is not tiny, `ui.lookStep` is on and the run is attended. On `DONE_WITH_CONCERNS (first look)` (not built: no review yet) take its picture, start a fresh `trickster:builder` from the hand-off, then ask the owner one question; Away or unattended asks nothing. A change goes by message to that builder, test first (stopped: a fix brief); no answer: the build goes on; never record `look-ok`.
   - trickster ships a built head by itself (GitHub route; local: the approved one). A stopped ship goes to `trickster:pr-shipper` outside Light; built with concerns: you settle them first. You never run the tests, the check or the ship (skill `ship-a-branch`), except on the direct path.
4. By day, fewer ready stories than a usual night merges (`trickster story orchestrate --ready`): a free agent prepares the next story in list order, one at a time.
   A slot is free → the pick question: each job's card (`job-card.md`), then the brief (`trickster story card brief
   <id>`). Split a job over 3 fix items, one phase, or 3 pages or screens; files disjoint. A `trickster:builder` past ~150 turns or
   40 minutes hands off; a fresh `trickster:builder` starts from its hand-off. Before a brief for a story's role: `trickster story can-start <id> --as <role>` (`--model`, `--effort`, `--stronger` as the start will say) lists every reason it would be refused.
5. Tell the user by rule `chat-messages` (`trickster rule rule:chat-messages`): only news, one sentence or a table, the question last; a failure, a warning or a question in full. The next action stays the last line.
   A blocker in a report (a needs-you line of kind `blocker`, a story put on hold) → replan (`plan.md`); Away never.
   A merge → no replan: the goal line only says the path moved on.

## Agent rules

- A session the main conversation starts asks and reports in its own chat: the main one repeats nothing of it, not even that it waits, and speaks only when that session needs its help.
- A project's own agents: once a story's branch has a commit, `trickster next <id>` names each one the change asks for
  (`also start <name> … with: <brief>`), documents only too: start each with that brief.
- Normal route: `trickster:builder` writes failing tests first, then code; `trickster:card-reviewer` reviews. Spec order: draft, critic, Q&A; no test-writer, card, builder or Codex job starts before the spec's `Owner:` line (`spec-ready <id>` says what is missing, lists related stories; stale: `--changes`, then `--still-right "<why>"` or a round). Unattended runs take the recommended answers (`--unattended`), close duplicates only; the report lists the rest.
  An open normal story on the full chain finishes on it.
- Risky chain: spec-reviewer (twice, skill `feature-build` step 3), security-reviewer (spec pass), test-writer, builder, card-reviewer, security-reviewer.
  `trickster:security-reviewer` reviews twice. The spec brief says "Spec pass: no build yet: read the spec and the code it names,
  write the attack list (bypass forms, unsafe states) to `<handoff-dir>/<id>-attack-list.md`, verdict line with the spec commit's sha";
  the list goes into the spec's Test plan before the test-writer. After the build, `trickster:card-reviewer` and
  `trickster:security-reviewer` review the same diff against that list and new risks; the security-reviewer's
  blocking findings go to the builder as the card-reviewer's do. It checks shared state (worktrees, temp folders,
  ports, global git config, the user's home, other clones) in both passes; its isolation list (`<id>-isolation-list.md`) goes into the Test plan too.
  The two lens reviews run once per night or batch, not per story (`batch.md`, "Line reached").
- Round cap: after 2 fix rounds the hook asks the owner (`trickster story answer <id>.<step> "more|accept|split|drop[: <reason>]"`, or the dashboard); no fix brief before the answer. Never answer it attended; unattended (`modes.md`) add `--unattended` (no `drop`), once per story and night. Over open security CHANGES only `more`, in a night run, never Away; `accept`, `split` need the question's head, no open CHANGES but the card-reviewer's. Only `merge --auto` or Away takes that approval.
- A screen change, any route: `trickster:ux-reviewer` runs before and after the build (`ux-round.md`; its table names the file each brief carries). Spec pass: next to `trickster:spec-reviewer`
  (the compare-first round), it reads the spec and the targets and writes the picture list (each state and size to
  check) into the spec's Test plan before the test-writer; commit nothing until it stops. After the build, its picture check (step 3) checks the
  screens against that list. `trickster:screens-checker` takes the before pictures at spec time (from the same list)
  and the after pictures at the end of the build, before the ux-reviewer's picture check; it never judges.
- Long checks: a builder names one in its hand-off; the main conversation starts `trickster:qa-runner` (failing lines only), and the builder
  never waits for it; red is a fix round. The full suite runs only in `trickster:pr-shipper`'s ship check.
- A module worth a review (large, churned, many fixes): suggest `trickster:module-reviewer` (skill `assess`, one-sided); the owner decides; no schedule. The same class of finding or fix keeps coming back: suggest `assess` once per story; never start it.
- Tiny route: spec Q&A → builder (failing test commit, then fix commit) → card-reviewer → pr-shipper;
  skip spec-reviewer and test-writer. The full suite runs once in the ship check, `trickster check --light`.
- Each agent works in its own worktree (skill `worktree`), writes its result to a hand-off file and returns a short
  report; long output to a file. A brief names the job, branch and input file, not the rules.
- Pulse (#983): `pulse.md`.
- Mechanical roles run on cheaper models (`model:` in the role file); a stronger one only for a new shared design.
- A follow-up goes by message while the agent works; after it stops, a fresh `trickster:builder` starts from the hand-off.
