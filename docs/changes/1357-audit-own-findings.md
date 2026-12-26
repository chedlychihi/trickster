# The audit is red only for what your branch added (#1357)

- `trickster doctor --audit` on a branch names only the findings the branch added. Older ones are one line, and
  `--all` lists them.
- On `main` it lists everything, as before.
- The merge check is unchanged.
