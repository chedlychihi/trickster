<!-- template: spec -->
# Picture steps: a picture after clicks and keys (story #670)

Feature: `trickster shot` and the screenshot lane's pages take `steps` (a click, a key, a wait) that run in the
  shooter's browser before the picture, so a popover, an open menu, a dialog or a confirm gets a picture.
Goal: the owner's words (05-12): "Shot and lane pages". The three screens checks of the 05-12 night reported
  "not checked" for everything behind a click; half of what the dashboard parts change is there.
Who: the screens-checker and builders (`trickster shot`); every UI story's check (the lane).
Flow: `trickster shot <url> <out.png> --steps <file.json>`; or a `ui.screenshotLane.pages` entry
  `{ "name": "needs menu", "path": "/", "steps": [{ "click": "[data-ui=menu] summary" }] }`; the lane pictures it on
  the base side and the branch side like any page.
Who can do what: unchanged. Steps come from the project's config or the caller's file; they are data, never code.
Created / changed: nothing kept; the lane's pictures carry the entry's `name` as their label.
Ends / cleanup: the browser and its temp profile are removed as today.
Settings: `ui.screenshotLane.pages` entries: a path string (as today) or `{ name, path, steps }`. Every string config
  stays valid: no migration.
Notifications: none.
Reuse: the DevTools pipe in `scripts/lib/browser.js` (`withBrowser`, `devtoolsHeight`: `--remote-debugging-pipe`, no
  dependency), `takeShot`, `scripts/lanes/shoot.js`, `scripts/lanes/screenshots.js`, the config check
  (`scripts/lib/config.js`), `docs/specs/dashboard-plan.md` "Screens page" (the entry's shape, decided 01-12).
Not included: this repo's own screenshot lane and `ui.lookStep` (it has no `ui.screenshotLane` today: a follow-up
  chore names the serve command, the pages and their selectors); the Screens page, `.trickster/screens/`, the picture
  diff (#404 part 5 and part 2); hover, drag, typing text into a field, a scroll step; steps in measure mode.
Open questions: none.

## Spec values

1. A step is exactly one of: `{ "click": "<css selector>" }`, `{ "key": "<key>" }`, `{ "waitMs": <n> }`.
   - `click`: one `Runtime.evaluate` finds the first element matching the selector, scrolls it into view
     (`scrollIntoView({ block: "center" })`) and returns the centre of its `getBoundingClientRect()`; then
     `Input.dispatchMouseEvent` `mouseMoved`, `mousePressed` and `mouseReleased` (left button, clickCount 1) at that
     point, so focus, `<details>` and listeners behave as for a person.
   - `key`: one of `Escape`, `Enter`, `Space`, `Tab`, `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`, or one
     printable character; optional `"ctrl": true` or `"shift": true`. Sent as `Input.dispatchKeyEvent` `keyDown` then
     `keyUp` with `key`, `code`, `windowsVirtualKeyCode` and `modifiers` (a printable character also carries `text`),
     to whatever has focus.
   - `waitMs`: a whole number from 0 to 5000.
   - At most 20 steps per page; a selector is at most 200 characters. After each click or key the shooter waits 150 ms.
2. The selector is passed as a JSON string to `document.querySelector`; no step value is ever run as script.
3. A page with at least one step is pictured in one DevTools session: navigate, run the steps, measure the height
   (today's rule and cap), set it, bring the page to front, `Page.captureScreenshot`. A page with no `steps` or `steps: []` keeps today's path
   (height measured, then the `--screenshot` run).
4. A step that fails fails that page only, naming the step: `step 2 (click "[data-x]"): no element`, or
   `: invalid selector`. `trickster shot` exits 1. In the lane the shooter answers `pictures[at] = null` with
   `errors[at]` for that page and still pictures the others; the lane keeps the pictures it has; a failed page on the
   branch side makes the lane red naming each failed page, on the base side it is one logged line (the base may not
   have the element yet). A page without steps that cannot be pictured fails the side as today.
5. Config check (a rule function of its own, so the message names the entry and the step, e.g.
   `ui.screenshotLane.pages[2].steps[1]: unknown key "F13"`): an entry is a string or an object with `path`
   (required), `name` and `steps` (optional); any other key, a bad step or a bad `path` is refused. `name` is 1 to 100
   characters and passes the picture label rule (`scripts/story/pictures.js` `labelProblem`); it defaults to the
   path. Names are unique among object entries; string entries are not checked for repeats (valid today). The origin
   rule applies to `path` as today. Every reader of `pages` takes the entry's path: the lane, and
   `ui.reference.pages`, which pairs with an entry by its path.
6. `trickster shot --steps <file.json>`: the file holds the steps array; an unreadable or invalid file is refused
   before the browser starts.
7. Steps reach `shoot.js` over IPC (one message after the start), never in the argument list (Windows' command line
   limit). A fake screenshotter (the tests' `TRICKSTER_SCREENSHOTTER`) is called `fake(urls, stepsPerUrl)`: a second
   array, parallel to the urls, `[]` for a page without steps.

## Touches

`scripts/lib/browser.js` (steps over the pipe; split into `scripts/lib/browser-steps.js` to stay under 260 lines),
`scripts/lanes/shoot.js`, `scripts/lanes/screenshots.js` (entries, names, steps passed to the shooter, a failed page),
`scripts/lib/config.js` and a new rule file beside `scripts/lib/config-check.js` (the entry's shape), the readers of
`ui.reference.pages` (`docs/specs/target-compare.md`, `rules/feature-spec.md`: pair by path),
`test/helpers/fake-browser.js` (it answers the step calls), `bin/trickster.js` (usage line),
`agents/screens-checker.md` and `rules/screens.md` (one line each: steps exist), `docs/checks.md`,
`docs/specs/trickster.md` `## Status`.

## Alternatives and non-goals

- Playwright or another driver: refused (no dependency; the pipe is already there).
- A script step (`{ "eval": … }`): refused; steps stay data.

## Rollout

No format change: a string entry means what it meant. A pinned copy older than this version refuses an object entry,
so a project adds one only after its pin moves.

## Contract

- A config with only string pages behaves exactly as before.
- No step value reaches the page as code; a step can only click, press a key or wait.
- A failing step never fails silently: the page is named.

## Test plan

Failing first (`Tests first: #670 picture steps (failing)`). Files: `test/picture-steps.test.js` (unit: validation,
the step runner against the fake browser), `test/journeys/picture-steps.test.js` (a real browser when one is
installed, skipped and named otherwise; a local server the test starts and stops on port 0, temp folder with spaces
and non-ASCII).

1. Config check: string, `{ path }`, `{ name, path, steps }` accepted, and `["/", "/"]` still accepted; refused by
   name: an unknown key, a missing path, a duplicate name, an off-origin path, 21 steps, a step with two kinds, an
   unknown key name, `waitMs` 5001, a 201-character selector, a name with a quote.
2. The runner sends, in order, value 1's DevTools calls for click, key and wait (the fake browser records them); a
   selector holding quotes and `");alert(1)//` is sent as one JSON string and fails as `invalid selector`; no
   expression sent holds it outside that string.
3. A click on a missing element (the fake browser answers "no element") fails with value 4's message; the lane still
   pictures the other pages; red on the branch side, a logged line on the base side.
4. The fake screenshotter receives `(urls, stepsPerUrl)`; labels use `name`; `ui.reference.pages` pairs by path.
5. `trickster shot --steps`: a missing file, bad JSON and a bad step each exit 1 before a browser starts.
6. Journey: a page with a closed `<details>` and a button that shows a dialog: the picture after
   `[{ "click": "summary" }]` differs from the baseline (the same page with `[{ "waitMs": 0 }]`, so both use the pipe
   path); after the dialog's button then `{ "key": "Escape" }` it equals the baseline.
Not testable by a test: the dashboard's own click states (the first real run: `trickster shot --steps` on the Board's
needs popover).

## Failure modes

- No browser: as today (skipped and named).
- The page never settles after a step: the fixed 150 ms wait, plus `waitMs` where the project knows better.
- The pipe breaks mid-steps: that page fails with the pipe's error; the temp profile is still removed.

## Known limits

- No hover, drag or typed text; a state that needs them is not pictured.
- A click uses the element's centre: an element covered by another receives no click (as for a person).

## Status

Spec written 05-12 (story #670, branch `feature/a-670-picture-steps`), from the owner's answer "Shot and lane pages".
Spec review round 1 (05-12): 7 findings folded in (this repo's lane moved to a follow-up; the picture path after
steps; the config rule; the readers of `pages`; steps over IPC; the runner's calls; a failed page). Next: tests first.
Tests first: the commit "Tests first: #670 picture steps (failing)" (48 tests, all failing for the missing feature).
Review round 1 (05-12): key type, cap note. Tests first: 2923a83. Built 05-12: browser-steps.js, config-pages.js, shot, shoot.js, the lane. The journey tests cannot pass as written (see the build report): they serve the page from the test's own process and then block it with spawnSync.
