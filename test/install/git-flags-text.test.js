// Text is not a command (#851, docs/specs/safety-before-release.md, value 6): hook git-flags does not read a note's
// heredoc fed to cat or tee, nor a message or text argument's quoted value. Whatever could run stays refused: the
// refusals below hold before and after the change.
const test = require("node:test");
const { refusesAll, allowsAll, nested } = require("../helpers/git-flags");

const PUSH = "git push --no-verify";
const REFUSAL = /can't be checked|skips git hooks|trust file/;
const note = (body, head = "cat > note.md", end = "") => `${head} <<'EOF'\n${body}\nEOF${end}`;
const START = `Start here: never run \`${PUSH}\`.`;

test("passes a note written by cat or tee that names a guarded command", { timeout: 120000 }, () => {
  allowsAll([
    note(START),
    note("source of the bug: `git commit -n` in a note", "cat >> note.md"),
    note(`sh -c '\`${PUSH}\`' is refused`),
    note("find the `gh pr merge` call", "tee note.md"),
    note("find it: `trickster merge 7`"),
    note(`eval of \`${PUSH}\` is refused`, "cat"),
  ], "Bash");
});

test("passes a subagent's note that names trickster setup on its own line", { timeout: 60000 }, () => {
  allowsAll([note("trickster setup")], "Bash", true);
});

test("passes the quoted value of a message or text argument that names a guarded command", { timeout: 120000 }, () => {
  allowsAll([
    `git commit -m 'find why \`${PUSH}\` is refused'`,
    `git commit -am 'start: \`${PUSH}\`'`,
    `git commit --message='source: \`${PUSH}\`'`,
    `gh pr create --title t --body 'the env guard reads \`${PUSH}\`'`,
    "gh issue create --title 'start: `git commit -n` in a note' --body x",
    "trickster story idea 'eval reads `git commit -n` in notes'",
    "git commit -m \"$(cat <<'EOF'\nfix: the eval guard refuses git push in notes\nEOF\n)\"",
    "git commit -m \"$(cat <<'EOF'\nrun sh -c 'git push --no-verify'\nEOF\n)\"",
  ], "Bash");
  allowsAll([`git commit -m 'find why \`${PUSH}\` is refused'`], "PowerShell");
});

test("keeps refusing a heredoc or a string that reaches a shell or an interpreter", { timeout: 180000 }, () => {
  refusesAll([
    `bash <<'EOF'\n${PUSH}\nEOF`,
    note(`\`${PUSH}\``, "cat", "").replace("<<'EOF'", "<<'EOF' | sh"),
    note(`\`${PUSH}\``, "cat > x.sh", "\nbash x.sh"),
    note(`\`${PUSH}\``, "cat > x.sh", "\nsource x.sh"),
    `bash <(cat <<'EOF'\n${PUSH}\nEOF\n)`,
    `bash -c "$(cat <<'EOF'\n${PUSH}\nEOF\n)"`,
    `eval 'echo \`${PUSH}\`'`,
    `node -e 'require("child_process").execSync("${PUSH}")'`,
    `alias cat=bash\ncat <<'EOF'\n\`${PUSH}\`\nEOF`,
    `cat() { bash; }\ncat <<'EOF'\n\`${PUSH}\`\nEOF`,
    `{ cat <<'EOF'\n\`${PUSH}\`\nEOF\n} | sh`,
    `tee >(sh) <<'EOF'\n\`${PUSH}\`\nEOF`,
    `cat <<'EOF' | xargs git\npush --no-verify\nEOF`,
    `ssh h '${PUSH}'`,
  ], "Bash", nested("(?:git|trickster)"));
  refusesAll([`pwsh -c '${PUSH}'`, `@'\n${PUSH}\n'@ | iex`], "PowerShell", nested("git"));
});

test("keeps refusing a substitution in double quotes or an unquoted heredoc, and a command beside a message", { timeout: 120000 }, () => {
  refusesAll([
    `git commit -m "$(${PUSH})"`,
    `git commit -m "see \`${PUSH}\`"`,
    `gh pr create --title t --body "run \`${PUSH}\`"`,
    `cat <<EOF\nfind $(${PUSH})\nEOF`,
    `git commit -m 'x' && ${PUSH}`,
    `git rebase --exec '${PUSH}' main`,
    `git commit -m 'x' '--no-verify'`,
  ], "Bash", REFUSAL);
});

test("keeps refusing a line whose heredoc or quotes cannot be placed", { timeout: 120000 }, () => {
  refusesAll([
    `echo '<<EOF' "$(true # )\nsh -c '${PUSH}')"\nEOF=1`,
    `cat <<<EOF "$(true # )\nsh -c '${PUSH}')"\nEOF=1`,
    `echo $((1<<EOF\n))\nsh -c '${PUSH}'\nEOF`,
    `x=$(cat <<EOF\nhi\nEOF)\nsh -c '${PUSH}'`,
    `echo "$(true)" # don't\ngit commit -m 'x'; sh -c '${PUSH}'`,
    `echo $'\\'' "$(true)" ; sh -c '${PUSH}' ; git commit -m 'x'`,
  ], "Bash", REFUSAL);
});
