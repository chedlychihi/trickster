Calls through `trickster` or `trickster.cmd` that Windows would cut at a line break now exit 1 before saving anything, with a message to put the text on one line (#1241).

| Change | Result |
|---|---|
| Raw command line | Both Windows launchers pass `TRICKSTER_RAW`; the CLI and standalone installed runner read and delete it first in `main()`, before `git` or any other child runs. Their checks are kept equal by a test. |
| Older pinned copies | The refreshed runner refuses cut text even when the pinned CLI has no check, and no child inherits the raw variable. |
| Launcher names | Plain `trickster` through `cmd /c` or Node `shell: true` is covered; a longer program name alone never triggers the refusal. |
| Refusal | Only "Put it on one line" is offered; the raw command line is never repeated. |
| Installed shim | Setup and update write the same launcher; doctor flags stale launcher bytes as well as a stale runner. |
| Updating through an old shim | An exit at byte 45 lets the running batch file end cleanly after its replacement. |
| Text and cleanup | One-line text keeps `!` and `%`; launchers use local variables and CRLF line endings. |
| Limits | npm's `npx` launcher and calls above about 8,100 characters remain outside this check. |
