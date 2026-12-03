<!-- template: spec -->
# Check profiles: quick, standard, strict (#641)

Owner decisions, 03-12. A small change costs the same checks as a large one: on #639 the full local run (about
17 minutes) ran three times, once after a three-line doc edit, and Ubuntu CI tested it again. Projects must be able
to choose how much runs.

Modes (Light, Normal, Turbo, Away) stay about who builds and how many agents run. Profiles are about what must be
green before a merge.

## Spec values

1. **Three profiles**: `quick`, `standard`, `strict`. No user-defined profiles.
2. **Choosing.** The config names the project's default (`standard`). The owner overrides it for one story (for
   example by saying "quick"). Only the owner chooses: a hook refuses an agent's choice.
3. **Knobs per profile**, each editable in the project config:
   - local run: `full`, `affected` or `none`;
   - CI: off, or the systems that must be green (`linux`, `windows`);
   - review: `none`, `one` or `risky` (the risky chain).
4. **Defaults.**

   | Profile  | Local    | CI             | Review |
   |----------|----------|----------------|--------|
   | quick    | none     | linux          | none   |
   | standard | affected | linux          | one    |
   | strict   | full     | linux, windows | risky  |

5. **One real test run always decides a merge.** With CI off (project or profile), a profile whose local run is
   `none` requires `affected`. A config with neither is refused.
6. **Forced strict.** A diff that touches a risky or `runtime.protected` path, a hook, the merge gate or approvals runs
   strict, whatever was chosen.
7. **Read from the base branch.** The profiles and the default come from the base's config, never the job branch's, so a
   branch cannot loosen its own gates. A change to them is itself strict.
8. **Fixed in every profile:** protected branches, no `--no-verify`, the secret scan, the pinned-copy SHA check, one
   story = one branch = one PR.
9. **Tests first.** `standard` and `strict` keep the tests-first gate. `quick` does not require it.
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

Specced 03-12 from the owner's Q&A; no question open. Not built.
