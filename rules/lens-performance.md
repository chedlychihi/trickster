# Lens: performance

Read by a `trickster:card-reviewer` started with the brief line `Lens: performance` (risky route). It reads only this rule
and the diff: one quality verdict, no spec verdict; its verdict line ends `lens=performance`. Only the items for what
the project is (web, API, database) apply; a finding is low unless it was measured. Each finding names `file:line`.

- Responses: compression on, caching headers or a cache where the data allows it.
- Lists: pagination or a limit, never an unbounded read; images load lazily.
- Calls: no duplicate calls for the same data; no query per row.
- Timeouts: every outside call (network, process, lock) has a timeout, and a retry has a bound.
