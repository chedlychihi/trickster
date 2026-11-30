<!-- template: spec -->
# Dashboard part 4, routes: steps, note, Edit, pictures, Undo (story #75)

Part of `docs/specs/dashboard-part4.md` (its head lines hold for this file: feature, flow, touches, reuse, after):
who acts in the panel, the POST routes, the picture GET, the Undo rules and what stays off the page.
Pictures: `docs/specs/pictures/dashboard-part4-2.png` (steps), `-3.png` (Answer, note), `-4.png` (Edit), `-6.png`
(Move, Undo).
Targets: `docs/specs/pictures/dashboard-part4-2.png@7af3506`, `-3.png@09fba81`, `-4.png@8dcb74d`, `-6.png@17310ae` (owner confirmed)

## Spec values

### Who acts (part 3's rule, unchanged)

- Every route is a POST with part 2's checks: the start token (`x-trickster-token`), JSON only (415), Host and Origin
  (403 with today's texts), the body cap (16 KiB, 413 `Body too large`), except the picture route's own cap below.
- Whoever posts acts as `you`: every write passes `by: "you"`; `typedSet` is called with `agent: false`, so the server
  never reads `TRICKSTER_AGENT` or a git or GitHub login. A fact-decided field or a card-fixed kind is refused with
  the command line's text; the page never sends `force`.
- `expect` is the story's `updatedAt` as the page holds it (`data-updated` on the panel's aside, set from each 200's
  `updatedAt` on the aside and the card, part4.md "Live"). It is checked inside
  the store lock before the rule runs (`setStory`'s check; the step, note and picture routes do the same check in
  their `store.change`). A stale one: 409 `{ error: "#<id> changed since you read it: read it again", code:
  "changed" }`, nothing written.
- Every refusal is JSON `{ error, code? }`; its toast is its `error` text unless a row below says otherwise. A form
  keeps its typed text on a refusal.

### Routes

Every 200 answers `{ status, id, updatedAt, ... }` (the extra fields in the row); `<id>` and `<n>` are digits only,
else 404 `Not found`; an unknown story 404 `No story #<id>`.

| Route | Body | 200 extras | Refusals (status, text) | Toast |
|---|---|---|---|---|
| `POST /api/stories/<id>/answer` | part 3's | part 3's | part 3's | part 3's (no Undo) |
| `POST /api/stories/<id>/stage` (Move) | `{ stage, expect }` | part 2's `from` | part 2's | part 2's `#<id> moved to <Stage>` + Undo |
| `POST /api/stories/<id>/undo` (Undo last move, #376: `story undo`) | `{ expect }` | `updatedAt` | 403 without Sec-Fetch-Site same-origin and an Origin (the page's own fetch only); 409 changed; 409 changed after its last move | `#<id> moved back to <Stage>` (no Undo) |
| `POST /api/stories/<id>/steps` (add) | `{ text, expect }`; `text` 1-120 characters after trim | `step` (its id) | 400 `A step is 1 to 120 characters: longer words go in the details`; 400 `A story keeps at most 30 open steps`; 409 `#<id> is <Stage>: a new step goes to the Inbox` (Inbox, Done); 409 changed | `Added step <n> to #<id>` |
| `POST /api/stories/<id>/steps/<n>` (tick, untick) | `{ done, expect }`; `done` a boolean | `step`, `done` | 400 `done is true or false`; 404 `No step <n> in #<id>`; 409 `Step <n> is resolved <kind>: it has no tick` (`changeStep`'s); 400 `A story keeps at most 30 open steps` (an untick); #22's rule refusals verbatim (a Done story's); 409 changed | `Step <n> done` / `Step <n> open again` + Undo |
| `POST /api/stories/<id>/note` (save) | `{ text, expect }` | `was` (the text before, or `null`) | 400 `Write the note first`; 400 `A note is 2000 characters at most`; 409 changed | `#<id>: your note saved` + Undo |
| `POST /api/stories/<id>/note` (clear) | `{ clear: true, expect }` | `was` (the cleared text) | 409 `#<id> has no note`; 400 `A note is { text } or { clear: true }` (both, neither); 409 changed | `#<id>: note cleared` + Undo |
| `POST /api/stories/<id>/edit` | `{ fields, expect }` | `before` (each sent field's old value) | below | `#<id> saved` + Undo |
| `POST /api/stories/<id>/pictures` | `{ type, data, expect }`; `data` base64 | `picture` (its file name) | below | `Picture added to #<id>` |

- The five handlers live in `actions-panel.js` (part 3's `actions.js` keeps its three); `server.js` only routes. Step
  routes call `stepStory(list, id, { add } | { step, done }, { now, by: "you" })` (#22's `changeStep`, which holds the
  resolved-step guard). The note routes call `extras.saveNote` and a new `extras.clearNote` (removes `note`; none: the
  409 above), both marking the story `changedByYou` as `saveNote` does today.

### Edit (`POST /api/stories/<id>/edit`)

- `fields` holds only the changed fields, at least one: `title` (string), `details` (string), `doneWhen` (array of
  strings), `needs` (string, its lines kept; empty clears), `kind` (string), `size` (`S`, `M`, `L` or `none`), `milestone` (string;
  empty: none), `parent` (a main story's id or `null`), `pr` (a whole number or `null`), `branch` (string; empty:
  none). The route checks the shape first: 400 `Edit: nothing changed` (empty or missing `fields`); 400 `Edit: <key>
  is not an Edit field` (any other key, `stage` and `__proto__` included); 400 `Edit: <key> must be <a string | a list
  of lines | a number or null>`.
- Then `typedSet(store, id, fields, { by: "you", agent: false, now, expect })`, one store change; its refusals with
  their status and text verbatim: 400 `Write the story first`; 400 `A title is 120 characters at most (the rest goes
  in its details)`; 400 `Details are 60000 characters at most`; 400 `Done when needs at most <max> nonempty lines,
  each at most 120 characters`; 400 `A kind is one of: <kinds>`; 400 `A size is one of: S, M, L (or none)`; 400 `A PR
  is its number`; 400 `A branch name only`; 400 `A main story is its number, not "<value>"`, the parent rule's other
  refusals (`links.parentFrom`, a full main story 409 `#<m>: <c>/<c> open`); 400 `A needs text is 20000 characters at
  most`; 409 the PR gate `#<id> pr follows from <fact>: record a fact, or --force "<reason>"`; 409 the card's kind
  refusal; every other `setStory` and story-rule (`rules.js`) refusal verbatim; 409 changed.
- `before` is read under the same lock, in the Edit's own encoding so its Undo passes the shape check: each sent key's
  old value, a missing string (`needs`, `milestone`, `branch`) as `""`, `size` absent as `"none"`, `pr` (from `link`)
  and `parent` absent as `null`, `doneWhen` as its list.

### Pictures

- `POST /api/stories/<id>/pictures`: its own body cap, 14 MiB (a 10 MB picture in base64 plus JSON); past it 413 `Body
  too large`. `type` one of `image/png`, `image/jpeg`, `image/gif`, `image/webp`; `data` decoded strictly (400 `A
  picture is base64 data`). Then `savePicture` (its refusals verbatim: 400 `A picture is a png, jpg, gif or webp`, 400
  `That picture is empty`, 413 `A picture is 10 MB at most`, 400 `That file is not a <ext> picture`), then under the
  store lock `expect` and the story checked and `{ path, by: "you" }` appended to `pictures` through `withItem` (as
  `trickster story picture` stores it; an entry may also carry `label`). A refusal after the file is written (the
  story gone, 409 changed) removes that file.
- `GET /api/pictures/<name>`: `name` matches `^\d{14}-[0-9a-f]{8}\.(png|jpg|gif|webp)$` and is the basename of an
  entry's `.path` on a story, else 404 `Not found`; the bytes from `<state>/pictures/` sent raw (not `send()`'s JSON)
  with its type, `x-content-type-options: nosniff`, `cache-control: private, max-age=3600`; Host and Origin checked as
  every GET. The panel's `img` uses this URL, never a file path.

### Undo rules

- An Undo toast lasts 8 s (part 2). Its Undo posts the inverse to the same route with `expect` = the `updatedAt` of the
  answer it undoes. The inverse is held in the page only (the toast's closure), so a reload drops it.

| Action | Undo | The inverse it posts |
|---|---|---|
| Move (the Move form) | toast | `stage` route `{ stage: from }` (part 2) |
| Tick / untick a step | toast | the same step `{ done: !done }` |
| Edit, Save | toast | `edit` route `{ fields: before }` |
| Save or clear the note | toast | `note` route `{ text: was }` (`was` null: `{ clear: true }`) |
| Answer | none: the answer is a `decision` in the log; answer again to change it | |
| Add a step | none: core deletes no step; `trickster story resolve <id>.<n> wont-do --reason "…"` ends it | |
| Add a picture | none | |

- An Undo is itself a logged change by `you` and has no Undo of its own. A story changed since: 409 `changed`, toast
  `Not undone: #<id> changed since`; a story gone: 404, toast `#<id> is gone`; any other refusal (the fact gate, the
  Done-when gate): its text. Nothing is written by a refused Undo.
- `Undo last move` (the Move log's button) shows when the story's `stageLog` has two entries or more, the last is by
  `you` and its stage is the story's stage, neither its stage nor the one before is Inbox or Done, and its `why` is not a triage or resolve one
  (`accepted`, `duplicate`, `decline`, `snooze`, `resolved`); it posts `{ stage: <the entry before the last>'s stage,
  expect }` to the stage route, so it obeys the same gates (a fact-decided stage 409, Done when 400). An agent's or a
  fact's move has no button (undoing it would be a force).

### Not on the page (#22: nothing is deleted; an item ends with a resolution)

No Delete story and no step delete. The way out is the command line: `trickster story resolve <id> wont-do --reason
"…"` (a story), `trickster story resolve <id>.<n> wont-do --reason "…"` (a step).

## Test plan

Journey Actions (`test/dashboard-part4-actions.test.js`, a server the test starts and stops on port 0, the part 4
fixture, `TRICKSTER_AGENT=builder` set on the server):
1. Add a step: 200 with its id and the open step on the story; tick it: `doneBy: "you"`; untick it.
2. Save a note over another (`was` returned), Undo: the old text is back; clear it, Undo: the note is back.
   A CLI `story step-done` of a `wont-do` step is refused with the guard's text; its resolution stays.
3. Edit title, Done when, milestone, parent and branch in one Save: each changed, `before` holds the old values;
   Undo puts every one back; the stage never changes through Edit.
4. Add a png picture: the file in `<state>/pictures/`, `{ path, by: "you" }` on the story, `GET /api/pictures/<name>`
   returns its bytes with `image/png` and `nosniff`.
5. Move by the form, `Undo last move` from the panel's data: the stage is back, the log has both moves by `you`;
   no button after a move to or from Inbox or Done, nor after an `accepted` triage move.
6. Each Undo of the table posts its inverse with the answer's `updatedAt` and the story ends as before the action.
Refused (nothing written in each case; the toast text is the `error`): step add empty, 121 characters, the 31st open
  step, on a Done story; tick of an unknown step, of a `wont-do` step, `done: "yes"`; note empty, 2001 characters,
  clear without a note, both `text` and `clear`; Edit with `fields: {}`, `stage`, `__proto__`, `pr: "x"`, a 121-
  character title, 6 Done-when lines, a full main story, a fact-decided PR (409 with the gate's text), a card-fixed
  kind; a picture of 10 MB + 1 byte (413), a text file posted as `image/png` (400), non-base64 data, a 14 MiB + 1 body
  (413); every route without the token, with a foreign Host or Origin (403), a non-JSON body (415); `/api/pictures/`
  with `..%2F`, an unlisted valid name, `__proto__` (404).
Abuse: a step, note, title, milestone and branch with `<script>` come back escaped in the panel and the toast; a
  picture named in the body is never used as a path (the server names the file).
Race: two ticks with the same `expect`: one 200, one 409 `changed`; an Edit and a CLI `story set` on one story: one
  wins, the other is refused under the lock; an Undo after another change: 409, toast `Not undone: #<id> changed
  since`; a picture whose story changes while it uploads: 409 and the written file removed.
Cleanup: after every refused picture the pictures folder holds the same files as before; the server and every child
  are stopped and the temp project removed in `after`, even when a test fails.
Rules (unit, `test/dashboard-part4-rules.test.js`): the Edit shape check per key and type; `before` per key in the
  Edit's encoding (each passes the shape check: `""`, `"none"`, `null`); `clearNote`; the base64 check; the picture
  name pattern; the inverse per Undo row; the `Undo last move` rule (two entries, last by `you`; none for an agent's
  move, Inbox or Done on either side, a triage or resolve `why`).
Test files: `test/dashboard-part4-actions.test.js`, `test/dashboard-part4-rules.test.js`

## Status

Specced 26-11 with `dashboard-part4.md`; owner confirmed 26-11; spec review 26-11 applied. Built 27-11 (actions-panel.js). Tests first:
commit "Tests first: #75 dashboard part 4" (dashboard-part4-actions.test.js; the named rules in -rules.test.js).
