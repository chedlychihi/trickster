# Lens: Windows and processes

Read by a `trickster:module-reviewer` started with the brief line `Lens: windows-process`, once per night or batch (skill
orchestrate, `batch.md`). It reads only this rule and the diff of the risky changes: quality only, no spec verdict. Each item that
the diff breaks is a finding with `file:line`.

- Paths: compared through `fs.realpathSync.native` (8.3 short names, case), never as strings.
- Processes: an argument array, never a shell string or `shell: true`; every child a script starts is stopped, also on
  failure; a child that writes a lot sets `process.exitCode`, never `process.exit()` (pipe writes are lost).
- Temp folders in tests use spaces and non-ASCII letters; removal retries and never throws (a throwing cleanup skips the
  later ones).
- Copying folders refuses links (`copyTree`, never `fs.cpSync`).
- Timing: nothing waits a fixed time; wait on the event or poll with a deadline.
