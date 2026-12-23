# A new project is never stuck (#1193)

Where a project got stuck, trickster finishes the job or names the step that solves it. Spec: `docs/specs/never-stuck.md`.

| Change | Behavior |
|---|---|
| No lane | `check`, `ship`, `merge` and the train are red with one line that names the lane to add; `doctor` warns. Before, they were green and nothing ran. |
| First lane | The PR that adds it is proven by its own lane and `env.pass`; with only an own `prGate.localCheck` the gate runs that. |
| Update | It checks everything before the plugin moves; trickster's own settings lines never block, the user's lines stay. |
| Newer version | Taken and named; a new major waits for its own yes. |
| New install | The two commands to finish by hand are printed before anything is removed. |
| Base config | Found on the base or live branch when the default branch has none. |
