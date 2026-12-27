Calls through `trickster.cmd` that Windows would cut at a line break now exit 1 before saving anything, with a message to use one line or Git Bash (#1241).

| Change | Result |
|---|---|
| Raw command line | Both Windows launchers pass `TRICKSTER_RAW`; the CLI reads and deletes it before any verb or child runs. |
| Installed shim | Setup and update write the same launcher; doctor flags stale launcher bytes as well as a stale runner. |
| Updating through an old shim | An exit at byte 45 lets the running batch file end cleanly after its replacement. |
| Text and cleanup | One-line text keeps `!` and `%`; launchers use local variables and CRLF line endings. |
| Limits | npm's `npx` launcher and calls above about 8,100 characters remain outside this check. |
