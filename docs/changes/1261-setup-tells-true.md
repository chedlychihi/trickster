# The take-over check says what is true (#1261)

`trickster audit --check` passed or said too little in cases where something was still open.

| Case | Now |
|---|---|
| `package.json` deleted after a `check` row was retired | open |
| `prepare` retired but still in `package.json`, or kept but gone | open |
| `.claude/settings.json`, `.mcp.json` or `package.json` is not valid JSON | open |
| A lane command only lints or prints a test file (`eslint`, `prettier`, `tsc`, `node --check`, `echo` and the like) | the file is listed as not proven to run |
| Elixir, Dart, Scala, C and C++ files | named as not looked at |
