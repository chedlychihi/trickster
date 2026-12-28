# ux-try: the built screen tried in the running app (read from `ux-built.md`)

A change of only words or colours skips it (Task: `nothing found: only words or colours`).

## Start
- From the reviewed commit, with the builder's `App: <command> -> <address>, data: <local, test or none>` line, else `ui.screenshotLane`, else the project's run scripts, README or `.claude/launch.json`.
- Only an address on this machine, a free port, never the owner's server.

## Try
- Each step of the story, only what it changed; then a reload, a window 700 px wide and 80 % zoom (`--width` 1.25 times as wide). The story may name other sizes.
- `trickster shot --steps` with `click`, `key`, `type`, `drag`, `reload`, in the real environment (no temporary home).
- A step that saves, sends or deletes runs only when project files or `App:` call the data local or test; else report it as not tried.
- No deploy, migration or secret file; a login only with a test account the project names.
- Stop the app and the browser after.

## The result, on the Task lens
| Text | Meaning |
|---|---|
| `nothing found: <steps tried>` | it works |
| `fix <part>: Broken: <what>` | CHANGES: a step does not work, the page freezes, something is cut off or out of reach. Steps and picture go into the hand-off and the fix brief; the builder fixes it and adds a test |
| `not tried: <reason>` | APPROVED allowed. Only after the start command ran and its answer is in the hand-off (`App: none` is not enough); plain words, no path or file ending |

What does not block is a proposal; after the round it is kept as an idea.
