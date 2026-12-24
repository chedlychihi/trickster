<!-- template: spec v4 -->
# Drawings live outside the main branch, and only the current one is kept (#1252)

Goal: an **artifact store**: git's main branch holds text and code; the drawings of screens lie beside it, one current picture for each screen.
The owner, 23-12: "the problem is the screens stay in the specs"; "screens should be replaced by new one in the spec so we don't keep old images for nothing"; "the old pictures have to be cleaned up anyway".
Who: everyone whose project has screens; first trickster itself.
Targets: none (no screen change).
Threat model: a careless agent or a stale clone, not an attacker. Bug classes: a picture lost that is still needed, a removed picture that comes back, a forced push over a newer shelf, a link or path out of the folder, a token in a drawing's page.
Not included: taking the 80 MB out of the history (it would move release tags and break open pull requests); pictures on a story (`<state>/pictures/`, never in git, unchanged); pictures on the pull request's page; reference pictures (ignored already).
Reuse: `targetEntries`, `readTargets`, `savePicture`'s checks, `attachTargets` (finds a picture by its fingerprint already), the secret scan, the After pictures and ship's question of #1086, the daily upkeep.

## Problem
| Today | Effect |
|---|---|
| Rule `feature-spec` has every drawing committed in `docs/specs/pictures/` | here 151 files, 23.5 MB, about 80 MB with the history; the same grows in every user's project |
| A new drawing gets a new number, the old one stays | 9 rough looks nobody picked take 10 MB |
| A built screen's drawing stays for good | the spec shows a plan, not what was built |

## Use cases
- Opens a spec and wants to see its screen → Spec value 3
- Gets a drawing changed and wants no leftovers → Spec value 4
- Fixes a screen that was built weeks ago → Spec value 5
- Works on the project from another computer or as a teammate → Spec value 6
- Has a project with drawings in git already → Spec value 7

## User journeys
First and daily:
- 1. An agent draws a screen for a spec 2. saves it 3. the user says yes 4. builder and reviewers see that picture 5. the pull request holds no picture file. → test: drawings-apart
- 1. Three rough looks are saved 2. the user picks one 3. the other two are gone. → test: drawings-current
- 1. The screen is built and merged 2. a later fix gets the real screen as its picture. → test: drawings-current
Failure and recovery:
- 1. No internet at ship 2. ship goes on and says that the drawings are only on this computer 3. a later ship or the daily upkeep sends them. → test: drawings-shared
- 1. An agent forgets to save its drawing 2. ship saves it; a clean-up keeps the folder. → test: drawings-apart
Another person or machine:
- 1. A teammate starts work on the spec 2. its pictures are fetched, no others. → test: drawings-shared
- 1. A removes a look, B still has the older shelf and ships 2. the look stays gone. → test: drawings-shared
Leaving and off:
- 1. A project has drawings in git 2. they stay and keep working; new ones go to the shelf. → test: drawings-apart
- 1. trickster is removed 2. one plain git line in the README fetches all drawings. → test: drawings-shared

## Spec values
1. **A new drawing is never committed.** Setup and each update tell git in this clone to ignore `docs/specs/pictures/` (`.git/info/exclude`, so no project file changes). A file git already tracks stays tracked and works as today.
2. **One place for each spec**, its shelf: the git ref `refs/trickster/drawings/<spec>`, one commit without a parent. It is no branch: a clone, a pull and an install never download it.
   - `trickster story drawings save <spec> <file>…` puts files of that folder on the spec's shelf and prints the piece for its line: `docs/specs/pictures/menu-1.png@1a2b3c4`.
   - Taken: png, jpg, gif, webp (checked by their first bytes), html and css; 10 MB each. A page passes the secret scan first. A link, a path outside the folder and a spec that does not exist are refused, each with its reason.
   - On the shelf a file is named `<sha7>-<name>`: a drawing and its new version can lie side by side until the yes. Spec names are compared without letter case; one that git refuses as a ref is refused with a sentence.
3. **Everyone reads it by its fingerprint.** The `Targets:` and `Components:` lines keep their form. One function looks in this order: the file in the folder, git's own store in this clone (an old drawing is in the history, so it needs no shelf), the shelf on the server; else "missing" as today. It puts the file at its path, so agents open the same path as before.
   - It runs where a picture is checked today (ready check, `card save`), when `worktree add` makes a folder, and by `trickster story drawings get <spec | file@sha7>`.
   - The draft-read check compares the fingerprints that the spec's lines hold at each commit, not the files of the commit. A commit that tracks the file is compared as today.
4. **Only the current picture is kept.** One rule: a shelf holds what its spec's lines name, and what was saved since then.
   - At the yes (`spec-ready`, `--agreed` or `--unattended`) everything the lines do not name goes: the looks nobody picked, the version before. A save alone removes nothing, so "the old one was better" still works until the yes.
   - A drawing's page and style sheet live as long as the picture of the same name.
5. **After the merge the real screen takes the drawing's place.**
   - `trickster story drawings built <spec>` puts the story's After pictures on the shelf and writes them into the spec: `Built: docs/specs/pictures/menu-built-1.png@5d6e7f8 (#84)`. Ship's question for the After picture names this command until the line is there.
   - The spec's own story reads `Targets:`; every other story, such as a later fix, reads `Built:`.
   - The daily upkeep takes the drawings off a shelf whose spec stands on the main branch with a `Built:` line. It works the same for a merge made on GitHub or on another computer. Skipped while an open story's branch changes that spec.
   - No After picture, no `Built:` line: the drawing stays. A spec never loses its only picture. The story keeps `Target:`, `Before:` and `After:` as today.
6. **Shared at ship.** `trickster ship` sends the shelves of the specs its branch changes, in one push, after the branch.
   - Changed by someone else meanwhile: a **three-way merge** of the file lists, theirs, mine and the last one this clone has seen. What one side removed stays removed. The push replaces only the version just read (`--force-with-lease`); refused: fetched and joined once more.
   - Not sent (no internet, a server that takes no such refs): ship goes on, one line says so, `trickster doctor` keeps `note: drawings of 2 specs are only on this computer`, and later ships and the daily upkeep try again.
   - A drawing named by the spec that lies only in the folder: ship saves it first. A clean-up keeps a folder with a picture that is neither tracked nor on a shelf, and names it.
7. **Drawings already in git** stay until the user takes them out; the history keeps them readable for value 3. `trickster doctor` says how: `note: 151 drawings (23.5 MB) are in git. Out of it: git rm -r docs/specs/pictures, in a pull request; old specs still find them`.
   - This repository does it in this story's own pull request, `docs/pictures/` too. The one drawing a rule names as the model (`dash-35`, in `dashboard-look.md`) gets its fingerprint there and the `get` line.
8. **Texts**: rules `feature-spec` and `component-sheet`, `ux-reviewer`, `ux-draw.md`, `ux-looks.md`, `ux-round.md` say "save it", never "commit the picture"; `builder.md` names `drawings built`; the README's part on leaving names the plain git line.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The shelf and its one reader: save, get, ignore, draft read, clean-up | 4 |
| B | Shared: ship sends, three-way merge, doctor's notes | 2 |
| C | Current only: at the yes, `built`, the daily upkeep | 3 |
| D | This repository's pictures go, texts | 2 |

Order: A, B, C, D.

## Touches
**Files and callers**:
- A: new `scripts/story/drawings.js`, `scripts/lib/shelf.js`; `scripts/lib/ui-targets.js`, `scripts/lib/git-hooks.js` and `scripts/install/update-parts.js` (the ignore line, at setup and update), `scripts/story/draft-read.js`, `scripts/story/ready-check.js`, `scripts/story/cards.js`, `scripts/story/cli-cards.js`, `scripts/story/worktrees.js`, `scripts/story/worktree-rule.js`, `scripts/story/cli.js`
- B: new `scripts/ship/drawings.js`; `scripts/ship/ship.js`, `scripts/checks/doctor.js`
- C: new `scripts/story/drawings-current.js`; scripts/story/spec-ready.js, `scripts/story/spec-agree.js`, `scripts/lib/after-picture.js`, `scripts/story/daily.js`
- D: docs/specs/pictures/**, docs/pictures/**, `rules/feature-spec.md`, `rules/component-sheet.md`, `agents/ux-reviewer.md`, `agents/builder.md`, `skills/orchestrate/ux-draw.md`, `skills/orchestrate/ux-looks.md`, `skills/orchestrate/ux-round.md`, `docs/rules/dashboard-look.md`, `docs/features/story-window-look-notes.md`, `README.md`. The first two stand without code marks: other stories in work add their own pictures there, theirs stay. dashboard-look.md is declared: #1252 changes its two picture paths only
- Fix round: `scripts/lib/git-bounded.js` (new), `scripts/story/check-invariants.js`, `scripts/dashboard/tokens.js` (one comment; #1271 also edits this file)

**Old tests**:
- `test/docs/phase4b-docs-targets.test.js` "every real spec's Targets SHAs match": update, only the form of the line is checked (GitHub's checkout has no history)
- `test/docs/phase4b-docs.test.js` "every trickster command ... exists": update, `drawings` joins the story commands (#1273 also edits this file; one word here)
- `test/docs/draft-way-texts.test.js`: keep, the texts still say commit before the draft read
- `test/story/draft-read-gate.test.js`, `test/story/ready-check.test.js`, `test/story/reviewers-once.test.js`, `test/unit/target-compare.test.js`, `test/story/story.test.js`, `test/story/gaps-run-22-12-specs.test.js`: keep, a tracked picture works as before
- The approval-subjects test (unit): keep, the pattern stays for projects that track pictures

**Lanes**: story, unit, docs, ship, install
**Build items**: 11
**Route**: risky (writes and sends git refs, removes files): security-reviewer, test-writer first.
**In flight**: #1208 merges first (ready-check.js, worktrees.js, ship.js, cards.js, feature-spec.md). #1211 and #1212 share only README.md and doctor.js: the later one merges main.
Depends on #1208

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Git LFS, the usual tool for this | every user must install a program, and GitHub counts its storage and downloads |
| A side branch for pictures | every clone downloads it |
| Deleting the pictures at the merge | the branch's commits stay in the history, so nothing gets smaller |
| Only on this computer | a teammate and a second computer see no drawing |
| Smaller picture files | still grows, only slower |
| A command that moves old drawings to shelves | the history holds them already; a plain `git rm` does it |

## Design probe
Relies on it: every screen story, from the first drawing to the merge. The reader fails as today, with "missing"; sending never stops a ship.
Uncovered: a server that takes no refs beside branches and tags → Spec value 6 (stays on this computer, said each time).
General form: git keeps what is compared line by line; what is only looked at lies beside it, named by its fingerprint.
Wins: main stops growing from pictures, in every project; a later fix starts from the real screen.
Cost: one more place to know; a drawing is not visible in a pull request's file list.
Changeability: one module knows the shelf; another store is one more reader there.
Loop: a saved drawing opens it; the real screen on the shelf closes it; `doctor` notices a shelf not sent and drawings still in git.

## Rollout
- The new version reads both ways: a project changes nothing on its update. An older version sees a new spec's picture as missing; the way out is the update.
- No config key and no format step.

## Contract
| Item | Change |
|---|---|
| Commands | new `trickster story drawings save`, `get`, `built` |
| Git | new refs `refs/trickster/drawings/<spec>`, on this computer and on `origin`; one line in `.git/info/exclude` |
| Spec | new optional line `Built:` |

## Test plan
Journey drawings-apart (`test/story/drawings-apart.test.js`), a real project with a spec:
  1. Save → the shelf holds it, `git status` shows nothing, the printed piece passes the ready check
  2. Folder emptied → `card save` works and the file is back; a wrong fingerprint → "missing"; a new story folder holds the pictures
  3. Tracked drawing → works as today; taken out with `git rm` → still found; a new one beside it → shelf
  4. Draft read at a commit, then a changed fingerprint → refused; the same fingerprint → ready
  5. Refused: a link, `../x.png`, a text named .png, a page with a token, 11 MB, an unknown spec
  6. A drawing never saved → the clean-up keeps the folder and names it
Journey drawings-current (`test/story/drawings-current.test.js`):
  1. Three looks and a page, a new version of one → nothing goes at a save; at the yes only the named one and its page stay
  2. `built` → the line, both pictures there; the own story reads the drawing, another story the built screen
  3. The upkeep after the merge → only the built one; no `Built:` line → the drawing stays; an open branch changes the spec → untouched
Journey drawings-shared (`test/ship/drawings-shared.test.js`), a real local origin and two clones:
  1. Ship → the origin has the ref, a fresh clone has not downloaded it, `get` fetches that spec's only
  2. Both clones add a picture → both there; one removed a look, the other ships an older shelf → the look stays gone
  3. A push in between → joined once more, nothing lost
  4. The origin refuses the ref → ship goes on, doctor's note; accepted later → sent, the note is gone
  5. The README's git line fetches every shelf in a clone without trickster
First real run: this repository's own clean-up, then one new screen story from drawing to merge.
Can still fail: a clone without history (`--depth`) misses old drawings; `git push --mirror` from a clone without a shelf deletes it on the server.
Test files: `test/story/drawings-apart.test.js`, `test/story/drawings-current.test.js`, `test/ship/drawings-shared.test.js`

## Critique
Critic: spec-reviewer 23-12 at 79babb33, 8 findings, 7 taken, 1 taken in part
- 1: the caller names the spec; the model drawing of the dashboard gets its fingerprint
- 2: in part: the owner wants the real screen in the drawing's place, so a `Built:` line gives later fixes their picture; `Replaces:` dropped
- 3: one rule in place of the table; nothing goes at a save, a page lives with its picture
- 4: three-way merge of the lists, push with a lease, one push
- 5: ship saves a forgotten drawing, the clean-up keeps the folder
- 6: old drawings are read from the history; no `move`, no links in the pull request
- 7: parts, threat model, in flight, room in the files
- 8: old drawings stay and work, new ones always go to the shelf
Owner: agreed 23-12, values ad0d2493, main 09d3c6719

## Status
- 23-12: critic, the owner's yes and the builder's read done; rules for the builder in `pictures-apart-builder.md`, which decides where the two differ. Built after #1208.
- 23-12: tests first, commit "Tests first: drawings apart (failing)" (17 failing). Next: build, after #1208.
