# Importer contract (phase 9)

Moved out of [trickster.md](trickster.md) (one doc stays under the 800-line limit); the design and phase plan stay there.

An extension `{ "kind": "importer", "name": "old-workflow", "module": "tools/import/old-workflow.js" }`
registers the name for `trickster import --from old-workflow [--dry-run]`. `module` is a relative file inside the
invoking checkout, including after resolving junctions or symlinks. Absolute paths and traversal outside the project
are refused before loading. CommonJS and ES modules export `read(projectRoot)` (sync or async). The project owns and
trusts its adapter: loading it and calling `read` must be read-only, including during a dry run. No adapter ships in
the package; `test/fixtures/importers/old-workflow.js` is a test-only reference reading the fake `old-workflow/` folder.
Unknown, duplicate, unloadable or throwing adapters are named and cause no importer writes.
Shape checks guard against adapter bugs, not hostility: the trusted adapter runs code; accepted facts' `by`/`kind` and story stages are copied as supplied (an extension stage's name becomes the core stage it waits in).

The returned JSON-compatible object requires `cloneId` (one lowercase letter identifying this clone) and all seven
arrays below, including empty arrays. Numeric ids are positive safe integers; references must name an imported story.
Times are ISO UTC strings with milliseconds (`2026-11-23T10:00:00.000Z`). Array order is retained.
Story titles are capped at 300 characters, step text at 2000 and all other strings (including nested values) at 4000; longer strings are refused without clipping.

| Array | Required fields on each entry | Optional fields / meaning |
| --- | --- | --- |
| `stories` | `id`, `title`, `kind`, `stage` | Only these keys and optional `details`, `by`, `addedAt`, `updatedAt`, `link`, `parent`, `after`, `spec`, `tasks`, `parts`, `ext` are kept. Extra keys (including `needs` and `stageLog`) are dropped; steps go in `steps`. `kind` is a core kind or a kind extension; `stage` a core stage id or a stage extension's name, stored as the core stage after its `after` (its `endsWith` fact ends it). Optional `ext`: an object the project owns (e.g. `{ "<project>": {…} }`), at most 2048 bytes as JSON (refused past it, never clipped; an object of JSON values, no BigInt or cycle), kept as supplied and never read or changed by the core. |
| `facts` | `ts`, `story`, `kind`, `by`, `data` | Core fact kinds or fact extensions and their required data (an extension's `requires`) (e.g. tests-written: `branch`, `commit`, `failing`). `story` is a numeric string or this clone's prefixed ref; storyless `hook-failed` uses null. Exactly one `added` fact per story. Lines must fit under 4 KB without clipping. |
| `steps` | `story`, `id`, `text`, `done`, `at`, `stage` | `story` is numeric; step ids are unique within the story and kept, including gaps. |
| `handoffs` | `id`, `status`, `branch`, `worktree`, `prBody`, `tests`, `at` | `id` is the story number; core hand-off statuses, `tests` is passed/total, paths are absolute and exist. The worktree's branch must match when it is a git worktree. |
| `shipQueue` | `id`, `pid`, `branch`, `at` | `id` is a string or number, `pid` a positive integer; extra fields (e.g. `phase: "merging"`, `pr`) are kept. Dead entries are carried over too; the queue's normal dead-pid cleanup still applies on the next ship. |
| `worktrees` | `story`, `path`, `branch` | `path` is an existing absolute directory; optional `agent: { pid, role, since, agentId? }` carries a running agent. No worktree is moved, recreated or stopped. |
| `prs` | `story`, `number`, `branch`, `url`, `head`, `statusContext` | One current PR per story; `head` is its 40-digit SHA. Keep the earlier context in the config's `prGate.status`: a mismatch is refused so the existing merge gate still checks the same status. |

Removed stories may be absent from `stories` while their full facts history remains: one added fact and a final
`removed` or `merged-into` lifecycle fact are required. Their historical ids also floor the next new story id.
Stories an adapter leaves out entirely (e.g. done ones kept in the source, with no facts or steps brought in) keep
their ids reserved through the optional top-level `maxId`: an integer at least the highest id left out; the next new
story id is then at least `maxId + 1` (the larger of it and the imported ids).
Duplicate story, hand-off, worktree, queue and PR ids, dangling references, missing arrays, and missing/duplicate added
facts are refused before writing. Adapters map their workflow's names to this shape; the core has no project adapter.
Dry-run counts and real-import counts use these same arrays. Imported history already applied to the story snapshot
is marked seen, so reconciliation neither adds a second added fact nor repeats automatic steps. Facts retain their
timestamps, authors, refs and data. New stories start after the highest imported id and use `cloneId` in facts, branches
and PR titles. The old workflow's files are never modified by the importer and remain the backup until deleted. A
story's `ext` is also put in its `added` fact's data, so `doctor --restore` brings it back; that line must fit
under 4000 bytes, which is why `ext` is capped at 2048.

Stories, facts, steps and hand-offs use the existing store/fact/hand-off writers in the main checkout's configured
`state.dir`. `worktrees.json` and `prs.json` retain their arrays; running agents go to `agents-active.json` with their
pid, role, job, worktree and branch. The ship queue goes to `<git common dir>/trickster/ship-queue.json`. Existing story,
fact, clone, hand-off or in-flight artifacts and a nonempty queue are refused. Package-only state is retained. The
import removes orphan `<state>.import-*` directories under the import lock, then locks the queue, stages state beside its
destination, renames the state first and writes the queue last, retaining the previous destination until success;
ordinary publication errors roll back the queue and restore the previous destination. The old source is still the
backup after a process or machine crash; publication across state and the git common dir is not one atomic rename.
If a crash interrupts the state renames, the next import restores the staged `.previous` directory when the destination
is absent before removing abandoned stages. State is published with `queued: false` in `import.json`; it becomes
`queued: true` only after the queue write. If state was published but the queue write was lost (`queued: false`),
rerun the same adapter with the same source: it rewrites the queue from the adapter's data even over an existing empty
queue, then sets the mark. An `import.json` from before the mark (no `queued` key) counts as queued when its queue file
exists, and gets `queued: true` written. Once queued, a queue emptied later (e.g. by shipping) is never refilled, so its
entries never ship twice; only a missing queue file is written again. One narrow window remains: a crash after the queue
write but before the mark write, then shipping that drains the queue, then a rerun refills it from the source.
For an older importer crash that left a queue without `import.json`, stop shipping, move that queue aside as a backup,
and rerun the import from the untouched old source; inspect the saved queue before resuming shipping. Keep the old
source and any saved queue until recovery has been verified.

`<state>/import.json` records `version`, `adapter`, `sourceHash`, `counts`, `queued` and the adapter's `maxId` if any
(the story store floors the next id with it, so a list rebuilt by `doctor --restore` keeps the floor; an unreadable
`import.json` gives no floor and is left in place).
The source hash is SHA-256 over the adapter's returned object with object keys recursively sorted (array order
retained). The same adapter/hash preserves state, including after new work, and writes the queue only as the recovery
rule above says; a changed source is refused. Each clone runs its own import. With an importer configured and neither
`import.json` nor `facts.jsonl`, story commands name `trickster import --from <adapter>` and create no state. An
imported clone can rebuild a deleted story list with `doctor --restore`. Reverting the adoption PR
(config and project extensions) makes the old workflow read the untouched old files: all post-import stories and facts
are dropped. No reverse migration exists; `import --back` is an unknown flag (exit 2).

The page/stage extension registry is still phase 6; phase 9 adds only importer loading. Existing lane extensions keep
using the lane engine. Imports perform no GitHub writes or chat posts; the existing check/merge commands still use `gh`.
