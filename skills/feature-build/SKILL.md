---
name: feature-build
description: Use when the user asks for a new feature, a new module or a behaviour change (not a bug fix), and when continuing a feature from an earlier session.
---

# Feature build (spec first, tests first)

The rules are rule `feature-spec` (`trickster rule rule:feature-spec`); this is the order to apply them. Before
skipping a step, read rule `no-shortcuts` (its excuses); each session ends with its proof list.

An idea of the owner that joins a story (`story log … --idea`) goes back to its spec, same turn: test of worth and the four states in `list.md`, only after the yes to its play-back (`idea.md`).

0. **Continuing a feature?** Read its spec (`docs/specs/<feature>.md`): its `## Status` (done, next, open questions)
   and `## Test plan`, then `git log origin/<base>..` on its branch. Carry on from the Status.
1. **Spec Q&A**: a Feature starts with its scope round (rule `feature-spec`: at most 3 questions on the goal, who it is for and what stays out); then run `trickster references list --story <id>`. Read the area's picks (including `*`), Worth
   taking first, the rest on demand. No pick, or only dates older than `referenceMaxAgeDays` (default 180 days):
   offer suggestions with skill `references` before the first question tool round; offer research again for stale
   picks. The user picks in one round, recorded by the CLI; `trickster:researcher` runs in the background while the
   Q&A continues. Quote its file when it lands; cite taken patterns as `from <name>: <pattern>` in the spec's Reuse
   line. Read the code it touches and where the same concept already exists (skill `reuse-first`);
   before each question, `trickster story decisions --path <path>` for the paths it changes
   (a "changed 2 times since" warning goes into the question). Then short rounds in the rule's order (goal and daily
   use, flow and screens, who may do what, lifecycle, reuse, edge cases), one UX round for a UI. Decide the Test plan
   from the answers (never ask about tests); show it in the summary before "build it / change something".
   The first round offers what `trickster story notes --for <id>` prints (open punch-list notes on the spec's files); a picked one is taken with `--take <list>.<n>` and its line joins the spec.
   - Two reasonable designs and a choice costly to undo (shared structure, config format, safety gate), not on small or tiny work: suggest `assess` once per story; never start it, the owner says yes.
   - A new screen is drawn once: the recommended version, never 2-3 options. A draft is critiqued before the owner sees it, then improved, by the design way (`ux-round.md`). The long way (Problems, the owner's round, content, real screens, parts, draft read, the screen) runs for a change that adds or replaces a page, a section or a flow; a change inside one existing part keeps the short way (draw, draft read, one round). The spec's head says which ran (`Way:`); the user says what's off.
   - Design before drawing, on every screen story, even when the user only asked for "cheap": its kind needs a section
     in `ux-references` (none: skill `ux-research` first, before any drawing); the `trickster:ux-reviewer` makes the
     target from that section, citing at least 2 patterns and how it uses the space. Never offer a hand-made mock or
     today's screen as the target, and never send a screen story to a builder or test-writer without a confirmed target.
   - Would it copy a pattern once more? Ask whether to build it on a refactor (one shared piece) or the quick way, with
     the size of each.
2. **Branch** `feature/<name>` from a fresh `origin/<base>`, local only; save the spec with `## Test plan` and
   `## Status` (`<!-- template: spec v4 -->` on its first line; `## Use cases` and `## User journeys` drafted before round 1; `## Design probe`, rule design-probe).
3. **Spec review**, in the order draft, critic, Q&A: commit the draft on the branch, then the `trickster:spec-reviewer` (the critic) always runs
   on that commit: at most 8 findings, its stop records the `critiqued` fact. The critic is never part of the offer below. Each finding gets a line in
<<<<<<< HEAD
   `## Critique` (taken, declined with the reason, or an owner question); the owner's points join the Q&A round as one multi-select, then "build it / change something",
   a value added or reversed after the critique gets one more read by a new `trickster:spec-reviewer` (its findings start no further read); `trickster story spec-ready <id> --agreed` writes the `Owner:` line (rule `feature-spec`; unattended: `--unattended`, and the return report lists those points).
=======
   `## Critique` (taken, declined with the reason, or an owner question); the owner's points join the Q&A round as one multi-select, the spec file is sent (rule `chat-messages`, point 3), then "build it / change something",
   and `trickster story spec-ready <id> --agreed` writes the `Owner:` line (rule `feature-spec`; unattended: `--unattended`, and the return report lists those points).
>>>>>>> origin/main
   **Refinement** (work-profile knob `refinement`: `always`, `ask` or `never`; default `ask`, `never` at night): work is big when the route is risky or the spec's
   `**Build items**` line is over 3. `ask` offers it in one question that names each reader and what it looks at: a second `trickster:spec-reviewer` with the
   brief line `Pass: builder` (what a builder would guess or split) and, on a screen story, `trickster:ux-reviewer` (`ui.uxReviewer`: the targets and the picture list).
   On big work the offer comes first, marked "(Recommended)". Commit nothing on the branch until a started ux-reviewer stops.
   A card on the tiny route (`card save` prints it) skips this review and the test-writer:
   one builder writes the failing-test commit and ends its report with the `tests-written` fact line before the fix commit.
4. **Tests first**, before any feature code: `trickster:test-writer` writes the failing journey and rule tests, commits
   "Tests first: <feature> (failing)" and ends its report with the `fact: tests-written …` line (the agent-stop hook records it; never `story fact`). Each test fails because the feature is
   missing, never a typo or a missing import. Without that fact no card and no `trickster:builder` start (the tests-first gate).
5. **The build**: the job card (skill `orchestrate`, `job-card.md`), then `trickster:builder`; or the main conversation
   itself in Light mode. Affected tests on the PC first, plus the final check when the work profile's `builderCheck` says so; the card names PC or GitHub. Never the full suite or `npm test`.
   Tiny route: owner rounds stay with that builder; one card-reviewer review on the whole branch at the end.
6. **Self-preview**: read every screen or output the feature shows as its user before asking anyone to look; fix
   what is wrong as refine round 1, each fix with its test.
7. **The user's look** (a UI, `ui.lookStep`): the pictures first, then run `trickster story look-shown <id>` (the owner's "Look OK" in the chat is read only after it; the typed `story fact <id> look-ok --by you` is the fallback), then what to change; each change its test first.
   The screenshot lane comes in phase 5.
8. **Status**: at the end of each session, update the spec's `## Status` and commit it.
9. **Before the PR**: the docs the change made wrong; `trickster doctor --audit`; the ship check runs the full suite once.
10. **PR only when the user says the feature is done** (skill `pr-format`); "How it was tested" = the Test plan's
    journeys and their results.
