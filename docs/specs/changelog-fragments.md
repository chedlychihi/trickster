<!-- template: spec -->
# Changelog fragments: one file per story, joined at release (story #668)

Feature: a story writes its history entry as its own file under `docs/changes/`; `trickster changelog join` moves
  every fragment into `CHANGELOG.md` at a release. Two open branches never edit the same changelog lines.
Goal: the owner's words (05-12): "Fragment per story". On the 05-12 night every merge to main conflicted the open
  branches in `CHANGELOG.md`'s top paragraph; each conflict made a new head, a new check and two new reviews.
Who: builders (write the fragment in the story's PR); the main conversation (runs the join in a release or chore PR);
  anyone reading the history (the file plus the folder).
Flow: (1) the PR adds `docs/changes/<story id>-<slug>.md`; (2) at a release, `trickster changelog join` in the
  release's branch: the fragments become paragraphs under the top version heading and are deleted; the caller commits.
Who can do what: unchanged; the join only writes the working tree, it never commits or pushes.
Created / changed: `docs/changes/*.md` (new, small, one per story); `CHANGELOG.md` only through the join.
Ends / cleanup: the join deletes the fragments it moved.
Settings: `changelog.fragments`: the folder, default `docs/changes`; `false` turns the feature off (a project that
  wants direct edits). No migration: a missing key means the default.
Notifications: none.
Reuse: the status-only push rule (`scripts/story/cloud.js` `statusOnly`), the doc lint (`scripts/checks/cheap-gates.js`),
  the `disabled` config wrapper (`scripts/lib/config-check.js`), the job card's Status line
  (`skills/orchestrate/job-card.md`).
Not included: generated release notes, categories (Added/Fixed), a check that every PR has a fragment, joining at
  every dev tag.
Open questions: none.

## Spec values

1. A fragment is a file directly in the folder whose name matches `^(\d+|pr)-[a-z0-9-]{1,40}\.md$`
   (`<story id>-<slug>.md`; a change with no story: `pr-<slug>.md`). It holds one or more paragraphs, no heading,
   written as today's entries are ("Check profiles (#641 b1): …"). `README.md` is skipped; any other entry of the
   folder (another name, a sub-folder) makes the join refuse, naming it.
2. `trickster changelog join [--version <heading text>]`: reads `CHANGELOG.md` and puts the fragments' text after the
   first `## ` heading line and one blank line, above the entries already there. `--version`: when the first
   heading's whole line equals `## <heading text>` it is used; otherwise a new `## <heading text>` is placed before
   the first `## ` heading (after the file's intro text). Order: newest first by position in
   `git log --first-parent --diff-filter=A` of the folder (the commit that added the fragment; never by time); two
   fragments added by one commit: by file name, ascending. One blank line between entries. Then the fragments are
   deleted. It prints one line per fragment moved and the count. No fragments: it prints `No fragments to join` and
   changes nothing (exit 0).
   Text: a fragment is read as UTF-8, a BOM dropped, its line ends changed to `CHANGELOG.md`'s own (CRLF or LF, as
   the file on disk has them), trailing blank lines trimmed.
3. The join refuses, changing nothing: no `CHANGELOG.md`; a fragment that is a link, is not UTF-8 text, holds a `#`
   heading line, or is over 40 lines (a CRLF counts as one line end; named); uncommitted changes in `CHANGELOG.md`
   or the fragments folder.
4. A push that changes only fragments (and `CHANGELOG.md`) is a Status update, as a `CHANGELOG.md`-only push is
   today: `statusOnly(file, folder)` takes the configured folder (slashes normalised); `false` matches no folder.
5. The folder's `README.md` (one paragraph: what a fragment is, the join command) is never joined or deleted.
6. Text for agents changes in the product: the job card's Status line names "the story's fragment under the
   changelog folder" where it names `CHANGELOG.md`; with `changelog.fragments: false` it names `CHANGELOG.md` as today.
7. This repo: `docs/rules/team-playbook.md` and `CLAUDE.md` name the fragment folder beside `CHANGELOG.md` ("what is
   built: `## Status`, `CHANGELOG.md` and `docs/changes/`"); the first join runs in the PR after this one merges.

## Touches

`scripts/story/changelog.js` (new: the join), `bin/trickster.js` (command and usage line), `scripts/lib/config.js`
(a schema entry, `disabled` wrapper: a folder string or `false`, and its default; the folder is checked inside the
repository by real path), `scripts/story/cloud.js` (`statusOnly`), `skills/orchestrate/job-card.md`,
`docs/rules/team-playbook.md`, `CLAUDE.md`, `README.md` (the history link's sentence), `docs/changes/README.md`,
`docs/specs/trickster.md` `## Status`. Files stay under 260 lines.

## Alternatives and non-goals

- `CHANGELOG.md merge=union` in `.gitattributes`: one line, but GitHub still reports the conflict, so the branch
  still needs a sync and a new head (owner's pick 05-12: fragments).
- Joining in the merge train at every tag: refused; it adds a commit to main per merge and a new place to conflict.

## Rollout

A new optional config key with a default: no format step; a pinned copy older than this version refuses the key, so
a project sets it only after its pin moves (the default needs no key). Branches open when this merges keep their
`CHANGELOG.md` edit; it still merges (the file stays), and their next entry is a fragment.

## Contract

- The join loses no text: every fragment's paragraphs are in `CHANGELOG.md` after it, equal after line-end
  normalisation, in a stated order.
- Two PRs that each add a fragment never conflict with each other on history text.
- With `changelog.fragments: false` nothing in the product names the folder.

## Test plan

Failing first (`Tests first: #668 changelog fragments (failing)`), temp repos with spaces and non-ASCII in the path.
File: `test/changelog-fragments.test.js`.

1. Three fragments added in three commits, named so that name order differs from commit order: after the join
   `CHANGELOG.md` holds them newest commit first under the first heading, above the earlier entries and below the
   intro; the fragments are gone, `README.md` stays; the text is equal after line-end normalisation. A CRLF
   `CHANGELOG.md` with LF fragments ends all CRLF; two fragments in one commit come out by name.
2. `--version` with a new heading creates it before the first heading and after the intro; with the first heading's
   exact text it adds under it.
3. Each refusal of value 3 by its message, and the tree is unchanged after it.
4. No fragments: the message, exit 0, no change.
5. `statusOnly`: a fragments-only push and a fragments-plus-`CHANGELOG.md` push count; a fragment plus a code file
   does not.
6. `changelog.fragments: false`: the join refuses naming the key and `statusOnly` matches no folder; a custom folder
   is used by the join and `statusOnly`.
7. Two branches from one base, each adding a fragment, merge without a conflict (a real `git merge` in the test).
8. A folder entry `a b.md` or a sub-folder makes the join refuse naming it; the config key refuses a folder outside
   the repository (`../x`, an absolute path).
Not testable by a test: that builders write a fragment (the first real run: the next story's PR).

## Failure modes

- A builder still edits `CHANGELOG.md`: it merges as before; the reviewer points to the folder.
- The join runs on a branch behind main: it joins what the branch has; later fragments wait for the next join.

## Known limits

- Between releases the history is in two places (the file and the folder).
- Order inside one join follows commit order on the branch, not merge time.

## Status

Spec written 05-12 (story #668, branch `feature/a-668-changelog-fragments`), from the owner's answer "Fragment per
story". Spec review round 1 (05-12): 8 findings folded in (name rule, order by log position, line ends, the heading
match, `statusOnly`'s folder, the config entry). Tests first: cf8a03e. Built: `scripts/story/changelog.js`, `changelog.fragments`
in `scripts/lib/config.js`, `statusOnly(file, folder)` in `scripts/story/cloud.js`. Next: review.
