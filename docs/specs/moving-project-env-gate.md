<!-- template: spec -->
# The gate for `.env` files: what it refuses, what passes

Side file of `docs/specs/moving-project.md`, Spec values 4 and 5.

## Spec values

### Refused

**One rule**: a line that names an env file, also as a pattern, is refused when a reader stands anywhere on it (after `|`,
`;`, `&&`, inside `{ }`, `( )`, `do`, after `xargs` and `-exec`).

| Refused | Shell | Example |
|---|---|---|
| A reader and an env file on one line | both | `cat .env`, `cat < .env`, `find . -name '.env*' \| xargs cat`, `for f in .env*; do cat "$f"; done` |
| A reader's file pattern that can match an env file | both | PowerShell `Select-String KEY *`; Bash `cat .env*`, `grep -r KEY . --include=.env` |
| A listing without a filter, or with one that can match an env file, piped into `Get-Content`, `Select-String` or their aliases | PowerShell only | `Get-ChildItem -Recurse \| Get-Content` |
| `env` or `printenv` without a command or a name, also piped or redirected | both | `env`, `printenv \| sort`, `env 2>&1 \| head` |
| `Get-ChildItem Env:` or `Env:*`, also piped | PowerShell | `Get-ChildItem Env: \| Out-String` |

- Readers: `cat`, `Get-Content`, `head`, `tail`, `less`, `more`, `grep`, `rg`, `Select-String`, `findstr`, `sed`, `awk`,
  `diff`, `nl`, `tac`, `bat`, their aliases; Bash `sort`; `rtk read`; `cut` without `-d= -f1`.
- A pattern of a reader in Bash, and of any other command, counts only when it starts with a dot.
- The rule also refuses a line whose env file and reader have nothing to do with each other
  (`cp .env.example .env && cat README.md`, `source .env; npm start | tail`): split it into two calls.

### Passes

| Passes | Example |
|---|---|
| Files that are no env file | `*.js`, a name ending in `.example`, `.sample`, `.template` or `.dist` |
| Names or a count at any later stage, or output dropped | `env \| wc -l`, `(Get-Content .env).Count`, `cat .env > /dev/null` |
| A PowerShell search of one named file, of names or of the listing's text | `Get-ChildItem src\a.js \| Get-Content`, `-Name \| Select-String` |
| The name as a search pattern | `grep -rn ".env" src` |
| An answer without values | `grep -c`, `grep -l`, `grep -q` on `.env` |
| One value by its name | `printenv PATH`, `$env:PATH`, `Get-ChildItem Env:PATH` |
| Names only | `env \| cut -d= -f1`, `Get-ChildItem Env: \| Select-Object Name` |
| A command with values set for it | `env NAME=x command` |
| An env file only as the target of `>` or `>>` | `echo "PORT=3000" >> .env` |
| `sed -i` without `-n` or a `p` command | `sed -i "s/3000/4000/" .env` |
| Copying | `cp .env.example .env` |
| Text of a heredoc | a document that mentions `cat .env` |
| An env file only in an exclusion | `grep -r KEY . --exclude=.env`, `rg KEY -g '!.env'` |

### How a command is read

- An env file is what `isEnvFile` in `scripts/checks/secrets.js` accepts. It is asked with `\` turned into `/` and in lower case.
- `env` alone is read from the stage's words before `commandOf`, which would drop it as a wrapper.
- A printing command inside `( )`, `{ }`, `$( )` or after `$x =` is judged too. A Bash assignment, `KEY=$(grep ^KEY .env)`, also with backticks, `local` or `export`, passes: it prints nothing.
- Comments are dropped first. A digit before `>` is no word: `2>/dev/null` hides errors, not values.
- A line `parse` calls broken is judged by the words it found. It is never refused for being broken alone.

### The refusal

- A command: `Blocked: this can print the secrets in .env. Names only: cut -d= -f1 .env; is a key there: grep -q KEY .env. A folder search names its files, e.g. -Include *.js,*.md. Or read .env.example, or ask the user which names are set.`
- The Read tool: the same, then `To change an existing .env use the shell: >> or sed -i. A new one can be written with Write.`

### Known limits

- A gate that crashes lets the command through; a teammate without the plugin has none.
- Not seen: a file name in a variable, a script, a program that prints its own environment, Bash `grep -r` over the folder, the Grep tool.

## Test plan

Items 5, 6, 7 and 10 of `docs/specs/moving-project.md`.

## Status

- 24-12: written from the builder's read; not built.
- 24-12: built; the early read's finds written in (one rule for a named env file and a reader).
