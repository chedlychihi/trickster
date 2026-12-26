# Lens: performance

The risky changes' second quality review, once per night or batch, by a `trickster:module-reviewer` with the brief line `Lens: performance` (skill
orchestrate, `batch.md`).
Only the items for what the project is (web, API, database) apply; a finding is low unless it was measured; each names `file:line`.
- Responses: compression on, caching headers or a cache where the data allows it.
- Lists: pagination or a limit, never an unbounded read; images load lazily.
- Calls: no duplicate calls for the same data; no query per row.
- Timeouts: every outside call (network, process, lock) has a timeout, and a retry has a bound.
