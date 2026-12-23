// #1200 part A1 (docs/specs/guards-judge-what-runs.md, values 1 and 2): git-flags judges what a command really runs.
// Every command is only text on the hook's stdin; none is run.
const test = require("node:test");
const { refusesAll, allowsAll, nested } = require("../helpers/git-flags");

const PUSH = "git push --no-verify";
const FLAG = /--no-verify skips git hooks/;
const RUNNER = nested("git", "sh");
const STASH = /git stash is shared/;

test("refuses a substitution that runs inside an open heredoc body or a PowerShell expanding text", { timeout: 120000 }, () => {
  refusesAll([
    `cat <<EOF\n$(${PUSH})\nEOF`,
    `cat <<EOF\nnote \`${PUSH}\`\nEOF`,
    `echo "$(cat <<EOF\n$(${PUSH})\nEOF\n)"`, // at every level
  ], "Bash", FLAG);
  refusesAll(["git commit -F - <<EOF\n$(git stash)\nEOF"], "Bash", STASH);
  refusesAll([`$x = @"\n$(${PUSH})\n"@`], "PowerShell", FLAG);
});

test("an escaped or quoted substitution in a body stays text", { timeout: 120000 }, () => {
  allowsAll([`cat <<EOF\n\\$(${PUSH})\nEOF`, `cat <<'EOF'\n$(${PUSH})\nEOF`], "Bash");
  allowsAll([`$x = @'\n$(${PUSH})\n'@`, `$x = @"\n\`$(${PUSH})\n"@`], "PowerShell");
});

// what stands before the forbidden line: today each one swallows it
const BEFORE = {
  Bash: [
    "cat <<\\EOF\nx\nEOF\n",
    "cat <<E\"O\"F\nx\nEOF\n",
    "# don't\n",
    "cat <<EOF\n  EOF\ndon't\nEOF\n", // the indented line is no end
    "echo $'it\\'s'\n",
  ],
  PowerShell: ["<# don't #>\n", "# don't\n"],
};

test("refuses a push after a comment, a quoted heredoc word, a false heredoc end or a $'...' text", { timeout: 120000 }, () => {
  for (const [tool, texts] of Object.entries(BEFORE)) {
    refusesAll(texts.map((text) => text + PUSH), tool, FLAG);
    refusesAll(texts.map((text) => `${text}sh -c '${PUSH}'`), tool, RUNNER);
  }
});

test("everyday lines still pass", { timeout: 120000 }, () => {
  allowsAll([
    "git commit -m \"don't break #12\"",
    "git commit -F - <<'EOF'\nIt's done (#12)\nEOF",
    "git commit -m \"$(cat <<'EOF'\nDon't skip # this\nEOF\n)\"",
    "cat <<EOF\nbuilt on $(date) # it's fine\nEOF",
    "echo issue#12 && git status",
    "grep -rn \"don't # run\" docs",
    "cd sub && node --test test/a.test.js # one file",
  ], "Bash");
  allowsAll(["git commit -m @\"\nDon't break #12 $(Get-Date)\n\"@", "<# a note #> git status"], "PowerShell");
});

test("refuses a push that a PowerShell assignment or a try, catch or else block holds", { timeout: 120000 }, () => {
  refusesAll([
    "$out = ${PUSH}",
    "$out=${PUSH}",
    "if ($x) { $o = git commit -n -m x }",
    "try { ${PUSH} } catch { }",
    "try { git status } catch { ${PUSH} }",
    "if ($x) { git status } else { $o = ${PUSH} }",
  ].map((one) => one.replaceAll("${PUSH}", PUSH)), "PowerShell", /skips git hooks/);
  allowsAll(["$msg = \"git push --no-verify\"", "$h = @{ a = 'git push --no-verify' }", "$o = git status", "try { git status } finally { Get-Date }"], "PowerShell");
});

test("refuses a push on the line after an arithmetic shift", { timeout: 120000 }, () => {
  refusesAll(["echo $((1<<2))\n", "((x = 1<<2))\n", "echo \"$((1<<2))\"\n"].map((text) => text + PUSH), "Bash", FLAG);
  allowsAll(["echo $((1<<2))\ngit status"], "Bash");
});
