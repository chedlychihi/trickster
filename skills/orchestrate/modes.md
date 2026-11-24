# modes (read from the skill's steps)

`git config trickster.mode <mode>` sets this clone's mode; unset: the config's `modes.default` (Normal). Say it at
session start. Offer Light when the user is busy or a usage limit hit. A mode changes parallelism, never the checks.

- **Light**: one topic in flight, built by the main conversation itself (the failing tests by `trickster:test-writer`,
  `trickster:card-reviewer` on every build and fix). Meanwhile the next 2-3 specs are prepared, each on its own local branch.
- **Normal**: the slots of `notice.md` (2 `trickster:builder` agents); a stronger model for features and shared code, a cheaper one for
  fixes, text rounds, tooling and docs.
- **Turbo**: every slot proposed at once (still the user's pick); the main conversation reads reports only.
- **Night**: a ~5 h plan agreed with the user (stories in order with estimates, every spec Q&A done before they
  leave), then unattended: one `trickster:builder` at a time; a new question becomes a step "morning: …", a covered choice takes
  the recommended option as a step "Decided: …"; stop at 5 h, an empty plan or a usage limit, with the list updated.

Sessions are short: a batch ends after 4-6 merges or ~3 hours, then "Batch done: /clear".
