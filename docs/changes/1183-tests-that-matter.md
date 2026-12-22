# Tests only for what matters (#1183)

- `docs/rules/team-playbook.md`, "Checks": test-writers test only what would hurt a user if it broke; a test that passes anyway is left out, unless this change could really break what it guards (owner 22-12).
