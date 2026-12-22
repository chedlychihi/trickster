# Hook calls start faster (#825)

Spec: `docs/specs/fast-hooks.md`.

- One command per hook event: `node "${CLAUDE_PLUGIN_ROOT}/hooks/pinned.js" <hook> <hook> …`. The pinned copy is hashed once per event; `scripts/hooks/run.js` runs the hooks in one process and joins their answers.
- A commit, push or PR merge runs its hooks in one own process. A safety hook that throws, exits or hangs refuses it; a status hook that throws blocks nothing.
- The git folder is read from disk; git is asked on a commit, push or merge, in git hooks, and when `GIT_DIR`, `GIT_WORK_TREE` or `GIT_COMMON_DIR` is set.
- A clone with an older pinned copy runs its hooks as before until its update.
- No config or state format change: no migration. Type `/reload-plugins` after the update.
