<!-- template: spec -->
# Check profiles: quick, standard, strict (#641)
Proof and CI shape are extended by [the area page](../features/ship-and-merge.md) (#870).

Owner decisions, 03-12. A small change costs the same checks as a large one: on #639 the full local run (about
17 minutes) ran three times, once after a three-line doc edit, and Ubuntu CI tested it again. Projects must be able
to choose how much runs.

Modes (Light, Normal, Turbo, Away) stay about who builds and how many agents run. Profiles are about what must be
green before a merge.

## Spec values

1. **Three profiles**: `quick`, `standard`, `strict`. No user-defined profiles.
2. **Choosing** (owner, 05-12). The committed config defines the profiles and names the project's default
   (`standard`). Each clone picks its own with `trickster profile <name>`: a per-clone setting in the clone's trust folder, no
   commit and no PR, so each person chooses how they work. The owner also overrides it for one story
   (`trickster profile <name> --story <id>`). Order: story, then clone, then the config's default. Only the owner
   chooses: Claude Code asks the owner before the command runs (see "Owner proof").
3. **Knobs per profile**, each editable in the project config:
   - local run: `full`, `affected` or `none`;
   - CI: off, or the systems that run (`linux`, `windows`) and which of them are required;
   - review: `none`, `one` or `risky` (the risky chain).
4. **Defaults** (owner, 05-12: both systems run, one is required, the second is optional).

   | Profile  | Local    | CI runs        | CI required    | Review |
   |----------|----------|----------------|----------------|--------|
   | quick    | none     | linux          | linux          | none   |
   | standard | affected | linux, windows | linux          | one    |
   | strict   | full     | linux, windows | linux, windows | risky  |

   An optional system never blocks (owner, 05-12): it is not waited for, and one that is red at the merge's last read
   is printed, then the merge goes on. This is the one exception to "any red
   check blocks" (spec ci-route, value 4), for a generated name the profile lists under `runs` but not `required`.

### Part (b) after spec review (owner, 05-12)

- **Owner proof** (owner 05-12, after the security review: a chat-decision file and the dashboard token are both
  forgeable by an agent with the owner's shell). The proof is Claude Code's own Allow prompt, as for
  `trickster approve`: setup and update write `ask` permission rules on the verb (`trickster profile:*`, the
  `trickster.cmd` and `node *trickster* profile*` forms, Bash and PowerShell), never on its arguments (security
  round 2, 05-12: a quoted or expanded name matched no argument rule), and a `deny` rule for editing the profile
  file. So every `trickster profile` call asks, printing and `strict` too; `check`, `ship` and `merge` show the
  profile without a prompt. `bin/trickster.js` is the command's only entry: `scripts/profile/cli.js` run directly
  does nothing. The name or `--clear` is the first argument; any other order is a usage error. The command still
  refuses a subagent's call that is not a print or `strict`. The trust folder's files are refused for the Write and
  Edit tools by the fact guard, as for shell commands. No `--token`, no decision file, no chat parsing. The
  dashboard switch (b3) writes the choice from the server itself, behind its start token.
- **State.** `<trustDir>/profile.json` (the clone's trust folder, next to `approvals.json`, under the same guards) =
  `{ clone, stories: { <id>: { profile, at, by } } }`, shared by the clone's
  worktrees, never in a branch, written only by `trickster profile` (atomic). An unknown name or story id is refused;
  `--clear [--story <id>]` removes a choice. A story's override ends when its story merges. Every change writes a
  `profile-set` fact (by, from, to, story), shown by check and merge. b2 must not expire a story's override on read from stories.json alone (security round 3, S7).
- **Effective profile** = the story's choice, else the clone's, else the base's default, worked out at merge on the
  final diff (after the base merge); forced strict then only raises it. A story id with no override
  falls back to the clone's choice. The base is never named by the job branch: `trickster profile` takes the base's name
  from the remote's default branch (`origin/HEAD`) only when an `origin` remote exists and the ref names a base or
  protected branch of the main checkout's config, else from the main checkout's config, never from a worktree's
  branch config (a re-pointed `origin/HEAD` changes nothing); the gates (b2) take it from the PR, as the merge gate does. A branch that names itself as base
  changes nothing. A choice loosened after a green run
  never reuses a stricter run's verdict silently.
- **One source per key.** `prGate.ci` stays the only route switch; the profile's CI knob is `runs` and `required`,
  both within the generated names. The required run is the one picked in `prGate.requiredChecks` (spec required-ci-run, A9); on a GitHub-route merge `strict` adds the systems of its `ci.required` to it (`gates-read-profile.md`, C1 to C3). With `prGate.ci: "local"` the CI knob is ignored.
  `prGate.testsFirst` off wins over value 9. Forced strict uses the router's risky paths (`routeOf`) plus
  `trickster.config.json`: no second list.
- **Schema.** `prGate.profiles` = `{ default, quick|standard|strict: { local, ci: { runs, required }, review } }`, every
  key optional, defaults from value 4. The config check refuses an unknown profile, `required` outside `runs`, a
  system the workflow does not generate and an undefined `default`. Read through the base-config loader.
- **Per route.**

  | Profile  | `ci: "local"`: runs here, merge waits on  | `ci: "github"`: runs here, merge waits on |
  |----------|--------------------------------------------|-------------------------------------------|
  | quick    | refused when chosen (value 5), names why   | nothing; Linux                            |
  | standard | affected lanes; the local gate             | affected test files; Linux                |
  | strict   | every lane; the local gate                 | every lane; the pick plus `ci.required`   |

- **Quick** skips only the tests-first check and the review; the secret scan, lint and audit stay.
- **Output.** `trickster profile` prints the effective profile, its source (default, clone, story, forced) and its
  knobs; `trickster profile <name>` prints what got looser and the command that restores it.
- **Migration.** A `FORMAT` step in `scripts/lib/migrations.js` with its test; this repo's `trickster.config.json`
  moves to the new format in the pin chore after the dev tag: the pinned copy cannot read it before
  (`test/dev-config-format.test.js`).

5. **One real test run always decides a merge.** With CI off (project or profile), a profile whose local run is
   `none` requires `affected`. A config with neither is refused.
6. **Forced strict.** A diff that touches a risky or `runtime.protected` path, a hook, the merge gate or approvals runs
   strict, whatever was chosen.
7. **Read from the base branch.** The profile definitions and the default come from the base's config, never the job
   branch's, so a branch cannot loosen its own gates. A change to them is itself strict. The clone's and the story's
   choice live in the clone's trust folder, outside every branch; only `trickster profile` writes them and the gate reads them
   at merge time.
8. **Fixed in every profile:** protected branches, no `--no-verify`, the secret scan, the pinned-copy SHA check, one
   story = one branch = one PR.
9. **Tests first.** `standard` and `strict` keep the tests-first gate. Tests first stays in every profile; only `prGate.testsFirst` changes it (#677 D1).
10. **No re-run for docs.** When every file changed since a green run or an approval is a plain doc (`docs/**/*.md`,
    `README.md`, `CHANGELOG.md`), both are kept; only the lanes naming those files run again. Instruction files
    (`CLAUDE.md`, `AGENTS.md`, `agents/**`, `skills/**`, `rules/**`), links, renames from or to another path and
    anything else are not plain docs.
11. **Shown.** `check`, `ship`, `merge` and the dashboard name the story's profile and why (default, owner, forced).

12. **Existing projects switch to `standard`** on update (owner, 03-12): the migration step writes the profile keys with
    the defaults above. The update's output says so in plain words, naming what got looser (affected local run
    instead of the full one) and the key that restores it. A project whose `prGate.ci` is `local` keeps CI off, so
    value 5 holds with local `affected`.

### Value 10 after review (owner, 03-12)

- A change under `docs/specs/**` keeps the green run but needs a new approval.
- Before part (a) is built, apply the attack list and spec review: a fixed allow-list in code (exclusions win: nested
  instruction files, config-named steering docs, links, any mode but 100644); a green is kept only from a real run on
  an ancestor, with every commit since plain and no later red; an approval only as that role's newest verdict; lanes
  list every doc their tests read; scan, lint and audit always run at head.
- Known limit: `ship` merges the base into the branch first, so new code on the base still re-runs everything.
- Part (a) is deferred behind #445.

## Build parts

- (a) Value 10, alone: the smallest change with an immediate gain.
- (b) Values 1-9, 11 and 12, with a migration step for the config format.

Both change safety gates, so both run on the risky chain.

## Test plan

- A branch that edits its own profiles is judged by the base's.
- An agent's profile choice is refused; the owner's is kept.
- A protected-path diff under `quick` merges only with strict's runs and review.
- CI off with local `none` is refused.
- A docs-only commit after green and approval needs only the docs lane; a commit with one code line needs everything.
- A project with no profile keys behaves as `standard`.
- Updating an older config adds the profile keys and prints what changed and how to restore it.

## Status

05-12, b1 security round 4 built: trustFile compares one canonical name; tests first: ccac1a3.

05-12, b1 security round 3 built: stream and trailing-dot names, trust folder found from the file path; tests first: 6107641.

05-12, b1 security round 2 built: ask rule on the verb, one entry, checked origin/HEAD, Write and Edit guarded; tests first: 5f6e9ef.

05-12, b1 fix round built: Allow-prompt proof, guarded trust-folder state, anchored base and local-route validation; tests first: ad44656.

Specced 03-12 from the owner's Q&A. 05-12: values 2, 3, 4 and 7 changed by the owner (per-clone setting plus per-story
override; both CI systems run, one required). Part (b) is built first, in parallel with #656 (CI runs the tests); part
(a) shrinks to "an approval survives a docs-only commit" (#651 already re-runs only the lanes that changed).

05-12, security review of b1: the chat-decision file and `--token` proofs were forgeable; owner: the proof is the Allow
prompt, the state moves to the trust folder (fix round, tests first).

Part b1 built: profile keys, migration step 9, `trickster profile`, owner proof and the effective rule; tests first:
9170bea. Choices are saved per clone or story; agents can print or choose strict. No gate or dashboard reads the
profile yet (b2/b3); merged-story overrides expire when read, and forced strict at the gate remains for b2/b3. Part (a)
remains unbuilt.
