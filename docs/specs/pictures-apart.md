<!-- template: spec v4 -->
# Drawings live outside the main branch, and only the current one is kept (#1252)

Goal: an **artifact store**: git's main branch holds text and code; the drawings of screens lie beside it, one current picture for each screen.
The owner, 23-12: "the problem is the screens stay in the specs", and "screens should be replaced by new one in the spec so we don't keep old images for nothing".
Who: everyone whose project has screens; first trickster itself.
Targets: none (no screen change).
Not included: taking the 80 MB out of the history (it would move release tags and break open pull requests); pictures on a story (`<state>/pictures/`, never in git, unchanged); reference pictures (`docs/references/`, ignored already).
Reuse: `targetEntries`, `readTargets` (`scripts/lib/ui-targets.js`), `savePicture`'s checks (`scripts/story/pictures.js`), `gitignore` (`scripts/install/setup.js`), the secret scan (`scripts/checks/secrets.js`), the After pictures of #1086.

## Problem
| Today | Effect |
|---|---|
| Rule `feature-spec` saves every drawing in `docs/specs/pictures/`, committed | here 151 files, 23.5 MB, about 80 MB with the history; the same grows in every user's project |
| A new drawing gets a new number, the old one stays | 9 rough looks nobody picked take 10 MB |
| A built screen's drawing stays for good | the spec shows a plan, not what was built |

## Use cases
- Opens a spec and wants to see its screen → Spec value 3
- Gets a drawing changed and wants no leftovers → Spec value 4
- Works on the project from another computer or as a teammate → Spec value 5
- Has a project with drawings in git already → Spec value 6
- Reviews a pull request on GitHub → Spec value 5

## User journeys
First and daily:
- 1. An agent draws a screen for a spec 2. saves it 3. the user says yes 4. builder and reviewers see that picture 5. the pull request holds no picture file. → test: drawings-apart
- 1. The drawing is changed 2. saved again under its name 3. the old one is gone, the spec's line names the new one. → test: drawings-apart
- 1. The screen is built and merged 2. `drawings get` gives the real screen, not the drawing. → test: drawings-built
Failure and recovery:
- 1. No internet at ship 2. ship goes on and says that the drawings are only on this computer 3. the next ship or merge sends them. → test: drawings-shared
- 1. The folder is emptied by hand 2. the next reader puts the picture back. → test: drawings-apart
Another person or machine:
- 1. A teammate opens the spec's story 2. the picture is fetched, that spec's only. → test: drawings-shared
- 1. Two people save a drawing of one spec 2. both are there afterwards. → test: drawings-shared
Leaving and off:
- 1. A project keeps its drawings in git 2. everything works as today. → test: drawings-move
- 1. trickster is removed 2. the drawings stay fetchable with plain git (the README names the line). → test: drawings-shared

## Spec values
1. **A drawing is never committed.** `docs/specs/pictures/` is ignored by git: setup and update add the line to `.gitignore`, as for `docs/references/`. A file git already tracks stays tracked and works as today (value 6).
2. **One place for each spec**, its shelf: the git ref `refs/trickster/drawings/<spec>`, one commit without a parent, holding that spec's current pictures and drawing pages. It is no branch: a clone, a pull and an install never download it.
   - `trickster story drawings save <file>…` puts files of `docs/specs/pictures/` on the shelf of their spec and prints what the spec's line needs: `docs/specs/pictures/menu-1.png@1a2b3c4`.
   - Taken: png, jpg, gif, webp (checked by their first bytes), html and css; 10 MB each. A page passes the secret scan first. A link, or a name with a folder in it, is refused.
   - The spec is the longest spec name the file name starts with (`menu-section-1.png` → `menu-section.md`); none: refused, with the names that exist.
3. **Everyone reads it by its fingerprint.** The `Targets:` and `Components:` lines stay as they are. One function gives a picture: the file in the folder when its fingerprint fits, else the shelf on this computer, else the shelf on the server, else "missing" as today. It puts the file back at its path, so agents open the same path as before.
   - It runs where a picture is checked today (ready check, `card save`), when `worktree add` makes a folder, and by `trickster story drawings get <spec>`.
   - The draft-read check compares the fingerprints that the spec's lines hold at each commit, no longer the files of that commit. A commit that still tracks the file is compared as today.
4. **Only the current picture is kept.** Nothing old stays on a shelf:

   | When | What goes | What stays |
   |---|---|---|
   | a drawing is saved again under its name | the one before | the new one |
   | the user picked one of the rough looks and the spec is agreed | the looks no line of the spec names | the pictures its lines name |
   | the story is merged | its drawings | its After pictures, the real screens, as `<spec>-built-<screen>-<width>.png` |
   | a later spec says `Replaces: <spec>` and is merged | the older spec's shelf | the new one's |

   - A story merged without an After picture keeps its drawings: a spec never loses its only picture.
   - A spec that another open story still names keeps its drawings until that one is merged.
   - The story itself keeps `Target:`, `Before:` and `After:` as today, so plan and result can still be compared there.
5. **Shared with the pull request.** `trickster ship` sends the shelves of its story's spec after the branch, `trickster merge` after value 4's change.
   - The pull request text gets one line for each picture, linked to its shelf on GitHub: a reviewer there sees it with one click. Without GitHub: no line.
   - Someone else changed the same shelf meanwhile: it is fetched, both sides' files are kept, for the same name the one the spec's line on this branch names.
   - Not sent (no internet, a server that refuses): never stops ship or merge. One line says so, `trickster doctor` keeps `note: drawings of 2 specs are only on this computer`, and every later ship and merge tries again.
   - A story branch that never becomes a pull request sends nothing.
6. **Drawings already in git** go only when the user says so. `trickster story drawings move` lists each file with what happens to it and changes nothing; with `--yes`, on a branch that is not protected, it does it in one commit:

   | The file | Goes |
   |---|---|
   | named by a line of an open story's spec, or by a rule or doc that is no spec | to its shelf, out of git |
   | everything else | out of git; the history still has it |

   - `trickster doctor` offers it: `note: 151 drawings (23.5 MB) are in git: trickster story drawings move`. Setup's take-over (#1212) shows it as one row.
   - This repository does it in this story's own pull request, `docs/pictures/` too.
7. **Texts**: rules `feature-spec` and `component-sheet`, `ux-reviewer`, `ux-draw.md`, `ux-looks.md`, `ux-round.md` say "save it", never "commit the picture"; the README's part on leaving names the plain git line.

## Touches
**Files and callers**:
- A, shelf and reading: new `scripts/story/drawings.js` and `scripts/lib/shelf.js`; `scripts/lib/ui-targets.js`, `scripts/story/draft-read.js`, `scripts/story/ready-check.js`, `scripts/story/cards.js`, `scripts/story/worktrees.js`, `scripts/story/cli.js`, `scripts/install/setup.js`, `scripts/install/update.js`, `scripts/checks/setup.js`
- B, current only and sharing: `scripts/story/spec-ready.js`, `scripts/ship/ship.js`, `scripts/ship/merge.js`, `scripts/checks/doctor.js`
- C, move and texts: `docs/specs/pictures/**`, `docs/pictures/**`, `rules/feature-spec.md`, `rules/component-sheet.md`, `agents/ux-reviewer.md`, `skills/orchestrate/ux-draw.md`, `skills/orchestrate/ux-looks.md`, `skills/orchestrate/ux-round.md`, `docs/rules/dashboard-look.md`, `README.md`, `.gitignore`

**Old tests**:
- `test/docs/phase4b-docs-targets.test.js` "every real spec's Targets SHAs match": gone for finished specs, only the form of the line is checked
- `test/story/draft-read-gate.test.js`, `test/story/ready-check.test.js`, `test/story/reviewers-once.test.js`, `test/unit/target-compare.test.js`, `test/story/story.test.js`: keep, a tracked picture works as before
- `test/unit/approval-subjects.test.js`: keep, the pattern stays for projects that track pictures

**Lanes**: story, unit, docs, ship, merge, install
**Build items**: 6
**Route**: risky (writes git refs, sends them, removes files): security-reviewer, test-writer first.
Depends on #1208
Depends on #1211

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Git LFS, the usual tool for this | every user must install a program, and GitHub counts its storage and downloads |
| A side branch for pictures | every clone downloads it |
| Deleting the pictures at the merge | the branch's commits stay in the history, so nothing gets smaller |
| Only on this computer | a teammate and a second computer see no drawing |
| Smaller picture files | still grows, only slower |

## Design probe
Uncovered: a server that takes no refs beside branches and tags → Spec value 5 (stays on this computer, said each time).
General form: git keeps what is compared line by line; what is only looked at lies beside it, named by its fingerprint.
Wins: main stops growing from pictures, in every project.
Cost: one more place to know; a drawing is not visible in a pull request's file list.
Changeability: one module knows the shelf.
Loop: a saved drawing opens it; the merge closes it with the real screen; `doctor` notices a shelf not sent and drawings still in git.

## Rollout
- The new version reads both ways, so a project changes nothing on its update but one `.gitignore` line. An older version sees a new spec's picture as missing: the way out is the update, and its message says so already for a new config.
- No config key and no format step.

## Contract
| Item | Change |
|---|---|
| Commands | new `trickster story drawings save`, `get`, `move` |
| Git | new refs `refs/trickster/drawings/<spec>`, on this computer and on `origin` |
| Spec | new optional line `Replaces: <spec>` |
| `.gitignore` | one line, `docs/specs/pictures/*` |

## Test plan
Journey drawings-apart (`test/story/drawings-apart.test.js`), a real project with a spec:
  1. Save → the shelf holds it, `git status` shows nothing, the printed line passes the ready check
  2. Saved again → the shelf holds one file of that name, the new one
  3. Folder emptied → `card save` works and the file is back; a wrong fingerprint → "missing"
  4. A new story folder holds the spec's pictures
  5. Draft read at a commit, then a changed fingerprint → refused; the same fingerprint → ready
  6. Refused: a link, `../x-1.png`, a text named .png, a page with a token, 11 MB, a name of no spec
Journey drawings-built (`test/merge/drawings-built.test.js`):
  1. Agreed with one of three looks → the other two are off the shelf
  2. Merged with an After → only the built screen is on the shelf; without one → the drawing stays
  3. A second open story names the spec → the drawings stay
  4. `Replaces: menu` merged → the shelf of `menu` is gone; a spec that does not exist → one line, nothing removed
Journey drawings-shared (`test/ship/drawings-shared.test.js`), a real local origin and two clones:
  1. Ship → the origin has the ref, a fresh clone has not downloaded it, `drawings get` fetches that spec's only
  2. Both clones save another picture of one spec → both files on the origin
  3. The origin refuses the ref → ship and merge go on, doctor's note; accepted later → sent, the note is gone
  4. The pull request text names each picture with its link; an origin that is not GitHub → no line
Journey drawings-move (`test/story/drawings-move.test.js`):
  1. Tracked drawings → list, nothing changed; `--yes` → named ones on the shelf, all out of git in one commit
  2. On a protected branch, or with uncommitted changes in the folder → refused
  3. Stopped halfway → shelf first, so a second run finishes and nothing is lost
  4. Never moved → ready check and `card save` as today
First real run: this repository's own move, then one new screen story from drawing to merge.
Can still fail: GitHub may change how it shows a file of such a ref; the link then opens an error page, the picture stays fetchable.
Test files: `test/story/drawings-apart.test.js`, `test/merge/drawings-built.test.js`, `test/ship/drawings-shared.test.js`, `test/story/drawings-move.test.js`

## Status
Draft 23-12, before the critic.
