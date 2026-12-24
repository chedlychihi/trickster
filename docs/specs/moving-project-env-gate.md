<!-- template: spec -->
# The gate for `.env` files: what it refuses, what passes

Side file of `docs/specs/moving-project.md`, Spec values 4 and 5.

## Spec values

**One rule**: a command that names an env file is refused, unless every place that names it is a harmless use. A line is
judged part by part (`;`, `&&`, `||`); what stands after a pipe belongs to the part before it.

### Harmless uses

| Harmless | Example |
|---|---|
| The value of `--env-file`, or `-e` of `dotenv` | `node --env-file=.env app.js`, `npx dotenv -e .env.test -- jest` |
| `ls`, `test`, `[`, `Test-Path`, `touch`, `rm`, `chmod`, `mkdir`, `tee`, `New-Item` and their aliases | `[ -f .env ]` |
| `Set-Content`, `Add-Content`, `Out-File` | `Set-Content .env 'A=1'` |
| `source`, `.`, unless a later `echo`/`printf` with `$` or a `printenv` shows a value | `source .env && npm start` |
| `git log` without a patch flag; `git diff` with `--stat` or `--name-only` | `git log --oneline -- .env` |
| A path in the text of `git commit -m`, `gh pr create --title\|--body` | `git commit -m "Stop tracking app/.env"` |
| `vercel env pull` | `vercel env pull .env.local` |
| `git add`, `rm`, `check-ignore`, `status`, `ls-files`, `restore`, `reset` (not with `-p`) | `git restore --staged .env` |
| `cp`, `mv`, `ln`, `Copy-Item`: an env file only as the target, everything taken is one, or into a folder (`.`, `x/`) | `cp .env.example .env` |
| `echo` and `printf` (`echo .env >> .gitignore`); `find` without `-exec` | `find . -name '.env*'` |
| The filter of `jq`, a search pattern, an exclusion, a comment, heredoc text | `grep -rn ".env" src`, `rg KEY -g '!.env'` |
| An answer without values: `grep -c`, `-l`, `-q`; `sed -i` without `p`; `cut -s -d= -f1` | `grep -q PORT .env` |
| The target of `>` and `>>` | `echo "PORT=3000" >> .env` |

A use that prints names (`ls`, `find`, `echo`, a quiet search) may only be piped into a command that reads names:
`ls .env* | xargs cat` is refused.

### Refused

Every other use: `cat .env`, `< .env`, `git show HEAD:.env`, `base64 .env`, `timeout 5 cat .env`,
`KEY=$(grep ^KEY .env)`, `export $(… .env …)`, `cp .env notes.txt`, `cat .env | wc -l`.

| Also refused | Example |
|---|---|
| A file pattern that can match an env file (a Bash word: only one starting with a dot; `--include`, `-g`, `--glob`, `-name`: any) | `cat .e*`, PowerShell `Select-String KEY *` |
| An unfiltered PowerShell listing piped into a reader | `Get-ChildItem -Recurse \| Get-Content` |
| Printing the environment, also behind `timeout`, `nice`, `docker compose exec` | `env`, `printenv`, `set`, `export -p`, `declare -p`, `Get-Item Env:*` |

Passes beside them: `printenv PATH`, `env | cut -d= -f1`, `env | wc -l`, `Get-ChildItem Env: | Select-Object Name`.

### How a command is read

- An env file is what `isEnvFile` in `scripts/checks/secrets.js` accepts: not a name ending in `.example`, `.sample`,
  `.template` or `.dist`. It is asked with `\` turned into `/` and in lower case.
- A word holds names after `=`, `:`, `@` and `,` too. `$(…)` is judged on its own and then counts as part of one name.
- A command word that is an env file is refused: `[IO.File]::ReadAllText('.env')`.
- A line `parse` calls broken is judged by the words it found. It is never refused for being broken alone.

### The refusal

- A command: `Blocked: this can print the secrets in .env. Names only: cut -s -d= -f1 .env; is a key there: grep -q KEY .env. A folder search names its files, e.g. -Include *.js,*.md. Or read .env.example, or ask the user which names are set. If the line does not read .env, split it into two calls.`
- The Read tool: the same, ending instead `To change an existing .env use the shell: >> or sed -i. A new one can be written with Write.`

### Known limits

- A gate that crashes lets the command through; a teammate without the plugin has none.
- Not seen: a file name in a variable, a script, a program that prints its own environment, Bash `grep -r` over the folder, the Grep tool.

## Test plan

Items 5, 6, 7 and 10 of `docs/specs/moving-project.md`.

## Status

- 24-12: written from the builder's read; not built.
- 24-12: built; the early read's finds written in (one rule for a named env file and a reader).
- 24-12: fix round: the list of readers is replaced by the list of harmless uses (both reviews found more readers).
