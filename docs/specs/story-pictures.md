<!-- template: spec v4 -->
# A screen story keeps its own pictures (#1086)

Feature: a story shows how its screen came about: the accepted drawing, the drafts, the critic's findings and small examples, before and after. When it is finished only the key ones stay.
Goal: the owner, 22-12: "the drafts, the reviewers' drafts and showing mistakes like you are sending me in this chat should be in the story".
Who: the user who follows a screen; the builder and the next critic, who see what was tried. Notifications: none. Settings: none.
Screens: none new. The cards that show a picture are the board's story, the story window is its own.
Way: none (no screen).

**Build items:** 1 the accepted drawing comes by itself · 2 working pictures · 3 no screen ships without its After · 4 only the key ones stay

## Problem
| Today | Effect | Where |
|---|---|---|
| The accepted drawing stands only in the repository | the story, and so its card, has no picture | `scripts/story/spec-ready.js` |
| Drafts, findings and small examples are shown in the chat and lie in a temporary folder | gone with the chat; the next critic starts blind | `skills/orchestrate/ux-round.md` |
| Only a builder's stop asks for an After picture, and never in Light mode | a screen built in Light mode or by the main conversation ships without one | `scripts/hooks/built-gate.js` |
| Nothing removes a story's old pictures | the folder only grows | `scripts/story/daily.js` |

18 of 967 stories have a picture (22-12).

## Use cases
- Accepts a drawing and finds it on the story → Spec value 1
- Opens a running story and sees the drafts and what the critic found → Spec value 2
- Finds a before and after on every shipped screen → Spec value 3
- Opens a finished story and sees only what counts → Spec value 4

## User journeys
First and daily:
- 1. The user accepts a drawing 2. the spec is marked agreed 3. the story holds it as "Target: <name>". → test: story-pictures
- 1. A critic finds a weak spot 2. its cut-out and its better version stand on the story 3. a new draft joins them, the old one stays. → test: story-pictures
- 1. A screen is built in Light mode 2. ship says which After picture is missing and the command 3. it is added, ship goes on. → test: story-pictures-ship
Failure and recovery:
- 1. A picture cannot be shot 2. "no picture: <reason>" stands in the story's log 3. ship goes on and names the reason in the PR. → test: story-pictures-ship
- 1. A drawing's file is missing or no picture 2. the spec is still marked agreed, one line names the file. → test: story-pictures
Another person or machine:
- 1. A project without a UI 2. nothing asks, nothing is attached. → test: story-pictures-ship
Leaving and off:
- 1. The story is done for seven days 2. drafts and findings are gone, Target, Before, After and lessons are there. → test: story-pictures-end
- 1. The story is opened again after three days 2. every picture is still there. → test: story-pictures-end

## Spec values
1. **The accepted drawing comes by itself.** `trickster story spec-ready <id> --agreed` stores each picture of the spec's `Targets:` line on the story as `Target: <file name without its ending>`. A changed drawing replaces the one with that label; the same bytes are not stored twice.
   - It reads the committed picture of the story's branch, as the ready check does. A failure never stops the agreement: one line says which file.
2. **Working pictures** (design history) are known by the first word of their label:

   | Label | What | Who adds it |
   |---|---|---|
   | `Draft: <screen>` | a drawing shown to the user | the drawing agent, before it reports |
   | `Critic: <what the user sees>` | a finding cut out, or now beside better | the critic, the findings that stop the draft |
   | `Lesson: <what was learned>` | a remark's picture worth keeping | the main conversation, with the remark's log line |

   - `Draft:` and `Critic:` are working pictures; `Lesson:`, `Target:`, `Before:`, `After:` and every other label, or none, are not. A label is its sentence: it must be understood without the chat.
   - At most 20 working pictures a story: a new one takes the place of the oldest, the command says which.
   - Said once, in "The story's pictures" of `ux-round.md`; the agent file names that section.
3. **No screen ships without its After picture**, whoever built it and in every work profile: `trickster ship` asks the same question as the builder's stop (`picturesAsk`), and names the missing screens with the command.
   - Free: no `ui` in the config, no screen change, the tiny route, a text-only change on the short route, a "no picture: <reason>" line (of the builder's report or `trickster story log <id> --kind note "no picture: <reason>"`), which then stands in the PR.
   - It stops ship, not the merge: a picture is shot from the branch, before the review.
   - An After older than the last change of the screen's files does not count.
4. **Only the key ones stay** (artifact lifecycle). Seven days after a story is done or dropped, the daily upkeep removes its working pictures, from the list and from the folder.
   - Never: a picture the user added, an unlabelled one, one of an open story. A story opened again within the seven days still has all.
   - The archive of old stories keeps the key pictures' files.

## Reuse
`savePicture`, `removePictures` and `--replace` of `scripts/story/pictures.js` and `cli.js`; `readTargets` of `scripts/lib/ui-targets.js`; `picturesAsk` of `built-gate.js`; the daily run of `scripts/story/daily.js`.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Pictures come and go: attach, working, end | 1, 2, 4 |
| B | Ship asks | 3 |

## Touches
| What | Files |
|---|---|
| Story | `scripts/story/spec-ready.js`, `scripts/story/pictures.js`, `scripts/story/cli.js`, `scripts/story/daily.js` |
| Ship | `scripts/ship/ship.js`, new `scripts/lib/after-picture.js` (the question, moved from the hook), `scripts/hooks/built-gate.js` |
| Texts | `skills/orchestrate/ux-round.md`, `agents/ux-reviewer.md` |
| Docs | new `docs/changes/1086-story-pictures.md` |
| New tests | `test/story/story-pictures.test.js`, `test/story/story-pictures-end.test.js`, `test/ship/story-pictures-ship.test.js` |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Every picture stays | the owner: "only the key ones"; no loose files |
| Drafts in the repository | they would stay in its history for ever |
| The end at the moment the story is done | a story opened again would have lost its drafts |
- Out: how cards and the story window show pictures; pictures for old stories; the general cleanup of agents' folders.

## Design probe
Uncovered: a screen story whose drawing was made outside trickster.
General form: a picture's label says how long it lives.
Wins: one place for a screen's story, and nothing to clean by hand.
Cost: about 0.3 MB a working picture, at most 6 MB an open screen story.
Changeability: a new kind is one word in one list.

## Rollout
- After #1181: both change `ux-round.md` and the critic's file. Before the board's build (#965), whose cards show the pictures.
- No setting, no migration. Old stories stay as they are.

## Contract
| New | Shape |
|---|---|
| label words | `Target:`, `Draft:`, `Critic:`, `Lesson:` beside today's `Before:`, `After:` and `…: final` |
| `pictures[]` of a story | unchanged: `{ path, by, at, label }` |

## Test plan
Journey story-pictures (`test/story/story-pictures.test.js`):
- agreed attaches each target once, a changed one replaces it, a missing file is one line and no refusal; the 21st working picture takes the oldest working one's place, never a key one
Journey story-pictures-end (`test/story/story-pictures-end.test.js`):
- after seven days only working pictures go, list and files; not after three, not on an open story, not a user's or unlabelled one
Journey story-pictures-ship (`test/ship/story-pictures-ship.test.js`):
- ship refuses a screen change without After, Light too, and names screen and command; goes on with one, with a "no picture" line, without a UI, on a text-only change; an After older than the screen's last change does not count

## Critique

## Status
- 22-12: drafted after the owner's answers. Next: a critic, then the tests. Build after #1181.
