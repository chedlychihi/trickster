// #905 (docs/specs/guard-message.md), texts since docs/specs/smoother-work.md value 6: a refused line that is only text points to
// the file tool; a shell runner's line keeps both sentences; the other messages do not hold the second.
const test = require("node:test");
const assert = require("node:assert/strict");
const { run, refusesAll, nested, coded } = require("../helpers/git-flags");

const FILE_TOOL = "If it is only text, write it with the Write or Edit tool, not through the shell.";
const PUSH = "sh -c 'git push --no-verify'";

test("a refused line that is only text points to the Write tool: backstop, interpreter and runner", { timeout: 60000 }, () => {
  const lines = {
    "a cat heredoc with a live body": [`cat > notes.sh <<EOF\n#!/bin/sh\necho "$(true)"\n${PUSH}\nEOF`, /^git-flags: \$\( \) or a backtick with .* use the Write tool\.$/m],
    "a node -e": ["node -e \"require('fs').writeFileSync('a.txt','git push')\"", coded("git", "node")],
    "a python -": ["python - <<'EOF'\nimport os; os.system('git push')\nEOF", coded("git", "python")],
    "a shell -c": [PUSH, new RegExp(`git reached through sh can't be checked; run it as a plain command: .*? …\\. ${FILE_TOOL}`)],
  };
  for (const [kind, [line, said]] of Object.entries(lines)) {
    const done = run(line, "Bash");
    assert.equal(done.code, 2, `${kind}: refused (stderr: ${done.stderr})`);
    assert.match(done.stderr, said, kind);
  }
});

test("a quoted cat heredoc naming a guarded command passes as data", { timeout: 120000 }, () => {
  const note = run(`cat > notes.sh <<'EOF'\n${PUSH}\nEOF`, "Bash");
  assert.equal(note.code, 0, note.stderr);
});

test("keeps the other refusals without the file-tool sentence", { timeout: 60000 }, () => {
  refusesAll(["pwsh -EncodedCommand ZwBpAHQA"], "PowerShell", /-EncodedCommand can't be checked/);
  refusesAll(["git commit --no-verify -m x"], "Bash", /--no-verify skips git hooks/);
  for (const [line, tool] of [["pwsh -EncodedCommand ZwBpAHQA", "PowerShell"], ["git commit --no-verify -m x", "Bash"]]) {
    assert.ok(!run(line, tool).stderr.includes(FILE_TOOL), `${line}: no file-tool sentence`);
  }
});

test("still refuses the same runner line with exit 2 and the plain-command first sentence", { timeout: 30000 }, () => {
  refusesAll([PUSH], "Bash", nested("git", "sh"));
});
