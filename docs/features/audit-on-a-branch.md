# The audit on a branch

- `trickster doctor --audit` on a branch compares with the merge base and is red only for what the branch added: a new
  finding, or a count, size or number that rose. A file git sees as renamed keeps its older ones. Older ones are one
  line; `--all` lists them.
- On a protected branch, or when the base cannot be read, every finding is listed.
- The merge check does not use this comparison: it counts finding lines per changed file.
