# A changed text runs the tests that name it (#1400)

- A test file that names a changed file now runs before the merge, alone, also when its lane's file patterns do not cover the change (CI job `_reads`). The raw text counts, comments too.
- The plan prints what it could not judge: folder walks, helper reads, built file names, lanes without a test list, and a failed scan (red).
