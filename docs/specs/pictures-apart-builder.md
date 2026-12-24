<!-- template: spec -->
# Drawings apart: rules for the builder

Belongs to `pictures-apart.md`. "Tried" = run in a scratch repository.

## Shelf (`scripts/lib/shelf.js`)
- Ref: the spec's file name in lower case; ask `git check-ref-format` (tried: a space, `.lock`, `..` are refused).
- Last version seen: `refs/trickster/drawings-seen/<spec>`, outside `drawings/*`. Linked folders share both refs.
- Write: `hash-object -w --no-filters`, `mktree`, `commit-tree` without a parent. Pass author and committer by environment: with no git name it exits 128 (tried).
- An emptied shelf stays as an empty tree, so the removal reaches others. Never delete the ref.
- Names read from a server: only `<sha7>-<name>.<taken type>`, no slash or backslash. Check the real folder before writing.
- `save` takes any file of the folder: 58 of 126 real `Targets:` pictures carry another spec's name. Two specs naming one picture each hold it.
- `save` writes the ignore line first, then checks. Scan pages with `scanText` (`scripts/checks/secrets.js:49`); `scanSecrets` skips a file with a zero byte (:98), so refuse such a page.

## Ignore line
- `trickster update` never runs `git-hooks.js`; it runs `refreshGitHooks` (`scripts/install/update-parts.js:19`), which returns early without a hooks folder. Call one shared function from there (before that return), from `installGitHooks` (`git-hooks.js:71`) and from `save`.
- Line `/docs/specs/pictures/`, once. Path: `git rev-parse --path-format=absolute --git-path info/exclude`; from a linked folder it names the main one (tried).
- `git add <picture>` then exits 1 (tried): part A ships together with the texts of part D.

## Reader (`scripts/lib/ui-targets.js:117`)
- `readTargets(text, root, { spec, story, fetch = false })`. No `spec`: no shelf step. Old callers stay valid.
- Whose story: `heads(text, story)` (:37). True, or no `Built:` line: `Targets:`. Else `Built:`. Only `cards.js:167` passes `story`; `spec-ready.js:110` always reads the story's own specs.
- The picture pattern takes only `.png` (:107). `Built:` also takes jpg, jpeg, gif, webp.
- A file there with another fingerprint: "changed since confirmed", never overwritten (`target-compare.test.js:98`). `get` replaces it only when git holds its bytes.
- `git cat-file blob <sha7>` works after `git rm`; all 126 real ones resolve. It fails in a `--depth 1` clone and when two objects share seven characters (tried): then try `rev-parse --disambiguate=<sha7>`, take the one blob whose first bytes fit, else "missing". Set `maxBuffer` over 10 MB.
- Network only in `drawings get`, `worktree add`, `card save`, `card brief` and `spec-ready <id>`: `stale-specs.js:129` checks many stories in a loop. Limit 20 s, `GIT_TERMINAL_PROMPT=0`.
- `card save` never reads pictures of an agreed spec (`spec-ready.js:110`): add the call in `cli-cards.js`, case save.
- `get <spec>`: the named version, its page and style sheet. An unnamed file with two versions is listed, not written.
- `worktree add`: also where the folder exists already (`worktrees.js:41`). A failure is one line.

## Draft read (`scripts/story/draft-read.js`)
- Fingerprint at a commit: the tracked blob (:41), else the one in the spec's text at that commit. Compare seven characters if either side comes from the text.
- Read lines without "(owner confirmed)" too: they are not confirmed yet at the draft read. `targetPictures` and `componentPictures` drop the fingerprint today (:16, :22).
- Use it in `holds` (:43) and `critiqued` (:57). Refusal (:64): save, write the pieces into the spec, commit the spec, then read.

## Clean-up (`scripts/story/worktree-rule.js:72`)
- In `judgeTree`: all three ways in use it. `git worktree remove` deletes ignored drawings without a word (tried).
- `statusOf` shows one folder, not files (tried). List with `git ls-files --others --ignored --exclude-standard -- docs/specs/pictures`.
- Keep a file only when `git cat-file -e <full sha>` fails. A test on tracked or shelf alone keeps every folder where the reader restored an old drawing.

## Send (built in part B: `scripts/ship/drawings.js`)
- One call in `ship.js`, after the pull request step (the project's pre-push hook may take minutes); it never throws; no retry after a timeout.
- Order: `ls-remote` once, then per shelf the seen ref BEFORE the shelf, fetch theirs, merge, push, move the seen ref. An older base only keeps more.
- Merge the lists by name (no `git merge-tree`). An entry the committed spec names is always kept, also when another clone removed it.
- Lease always with its value: `--force-with-lease=<ref>:<sha>`, empty after the colon for a new ref. Without a value it is always refused (tried).
- One stale shelf does not stop the others in the push. Read `--porcelain` line by line, not the exit code.
- A project's own pre-push hook runs again; a refusal counts as "not sent". Never skip hooks.
- A spec the branch changes sends its whole shelf. A waiting shelf adds only what its committed spec names (newest commit of HEAD and origin); the rest stays local. `doctor` counts only shelves with a named drawing not sent.
- Known limit: a named picture kept against a removal does not bring its page or style sheet back.
- Doctor: add the notes inside `switchNotes` (`doctor.js:46`); `bin/trickster.js` is at 260 lines.

## At the yes, `built`, upkeep (part C)
- The yes does NOT join with the server (part C, `scripts/story/drawings-current.js`): a join brings in what a teammate saved since, unnamed, and the yes would remove it for everyone. The upkeep joins (`pull`) before it removes a drawing.
- `Shelf.write` changes this clone only; the next send carries the removal. Never delete a shelf ref, never set `drawings-seen` by hand.
- A removal reaches the server only while the spec does not name the entry: commit the spec's lines first.
- Upkeep tidy goes before `sendWaiting` in `daily.js`.
- Still open from part A: `spec-ready <id>` fetches only once `spec-ready.js` passes `fetch: true` to `check()` in `ready-check.js`; `resolveSpec` does not exist.
- Red until D: the README line in `drawings-shared`. The send's own tests: `test/ship/drawings-send.test.js`.
- Tidy after the fact is recorded (`spec-agree.js:125`), for `--agreed` and `--unattended`; a failure never undoes the yes. Two versions of a page: keep the folder's, else both.
- `built`: the story is the one of the checked-out branch; `(#84)` is its number, no pull request exists yet. Newest `After:` picture per label, name `<spec>-built-<n>.<type>`. A second run replaces the line and the old files.
- It writes the line under `Targets:`, outside `## Spec values` (else the yes is void, `spec-ready.js:37`), and says "commit the spec".
- Ask only in `shipAsk` (`after-picture.js:57`), for a changed spec with confirmed Targets, never after `no picture:`. In `afterPicture` it would also stop builders and break `reviewers-once` and `gaps-run-22-12-specs`.
- Upkeep: `daily.js` fetches nothing. Fetch the base, then `git grep -l "^Built:" refs/remotes/origin/<base> -- docs/specs` (tried: a squash merge made elsewhere shows only after the fetch).
- It takes only what that spec's `Targets:` and `Components:` name, with their pages; a newer draft stays. Before the marker (`daily.js:72`), in its own try. Removing follows `cleanup`; sending does not.

- Two rules that keep more than value 4 and 5 say: a style sheet stays while a kept page names it (`tracks-open.css` has no picture of its name). The own story reads `Built:` when its drawing is gone, so a reopened story still has a picture. One case each in drawings-current.

## Built in part C (what D must know)
- In doubt a picture stays. A `Built:` line replaces only the drawings it lists, `(#84, for 1a2b3c4)`, so a redesign squashed with it stays; a line without a list: those named when it was written (`superseded` in `scripts/ship/drawings.js`, from the history): only those leave at the upkeep and are not held in a send. The yes on a redesign drops the line; the yes and `built` keep what origin's base or another open branch names.
- Ship asks for `drawings built <spec>` on a screen change whose own spec (heading names the story), changed, has confirmed `Targets:` and no `Built:` line, for a story with an After picture. Part D changes many specs: check it is not asked there.
- D's texts name `drawings built` (`builder.md`) and the README's plain git line.

## Order and old tests
- `git rm` is the last commit; `phase4b-docs-targets.test.js:101` changes before it. Update this clone right after the merge: the older version reads every removed picture as missing.
- The audit then reports `docs/rules/dashboard-look.md` (lines 6, 30) and `docs/features/story-window-look-notes.md:4`. A path with `@sha7` passes: `dash-35.png@d8058d7`, `dash-35.html@852e0c3`.
- New tests need real first bytes; old ones use plain text and stay valid while the file is in the folder.
- README: `git fetch origin 'refs/trickster/drawings/*:refs/trickster/drawings/*'`, no plus sign: with one it overwrites unsent shelves (without: refused, tried).

## Spec values
In `pictures-apart.md`.

## Test plan
In `pictures-apart.md`.

## Status
Built with `pictures-apart.md`.
