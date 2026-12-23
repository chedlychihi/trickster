# Night cap, day estimate, weekly stop (#1003)

Spec: `docs/specs/usage-cap-profile-knob.md`.

- The night run phrase takes a night cap: `night run until HH:MM, cap N%` (1-100). It is stored on the `nightRun` switch entry and ends with its night run.
- `trickster set modes.usageCap <50-100|off>` changes or turns off the weekly stop for one clone; the committed key is unchanged.
- `trickster story orchestrate` prints the weekly stop and the night run first; `--limits` prints only those two lines.
- Orchestrate texts name three limits (night cap, weekly stop, day estimate); the day estimate never stops work.
- No config or state format change: no migration.
