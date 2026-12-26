# The audit is red only for what your branch added (#1357)

- `trickster doctor --audit` on a branch names only the findings the branch added. Older ones are one line, and
  `--all` lists them.
- On `main` it lists everything, as before.
- The merge check now also notices a count that rose in a file that already had a finding, and reads the base's code
  smell baseline. Before, such a rise passed, so `main` collected findings above its own baseline.
