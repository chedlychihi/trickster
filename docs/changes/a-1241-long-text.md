Calls through `trickster` or `trickster.cmd` that Windows would cut at a line break now exit 1 before saving anything, with a message to put the text on one line (#1241).

| Change | Result |
|---|---|
| Raw command line | Both Windows launchers pass `TRICKSTER_RAW`; the CLI and standalone installed runner read and delete it first in `main()`, before `git` or any other child runs. Their checks are kept equal by a test. |
| Older pinned copies | Windows starts `trickster-shim-win.js`, so an older runner-only refresh that writes `trickster-shim.js` leaves the checked runner active. It refuses cut text before any child starts, even when the pinned CLI has no check; accepted calls pass no raw variable to children. |
| Launcher names | Both entry points use the same negative lookbehind for word characters, dots and hyphens; names after `&&`, `\|`, `(` or `@`, and Windows or slash-separated paths match. `my-trickster`, `x.trickster` and `tricksters` do not. |
| Refusal | Only "Put it on one line" is offered; the raw command line is never repeated. |
| Installed shim | Windows setup and update write the new runner before the launcher; doctor checks both active files, and removal cleans both runner names. Other systems keep their existing runner name and shell launcher. |
| Updating through an old shim | An exit at byte 45 lets the running batch file end cleanly after its replacement. |
| Text and cleanup | One-line text keeps `!` and `%`; launchers use local variables and CRLF line endings. |
| Limits | npm's `npx` launcher and calls above about 8,100 characters remain outside this check. |
