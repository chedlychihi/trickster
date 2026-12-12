// #905 (docs/specs/guard-message.md): the refusal of a guarded word reached through a runner ends with one more sentence
// naming the file tool; the first sentence stays word for word; the other messages do not hold it.
const test = require("node:test");
const assert = require("node:assert/strict");
const { run, refusesAll, nested } = require("../helpers/git-flags");

const FILE_TOOL = "If it is only text, write it with the Write or Edit tool, not through the shell.";
const PUSH = "sh -c 'git push --no-verify'";

test("a refused runner line that is only text ends with the file-tool sentence, after the first one", { timeout: 60000 }, () => {
  const lines = {
    "a cat heredoc": `cat > notes.sh <<'EOF'\n#!/bin/sh\necho "$(true)"\n${PUSH}\nEOF`,
    "a node -e": "node -e \"require('fs').writeFileSync('a.txt','git push')\"",
    "a python -": "python - <<'EOF'\nimport os; os.system('git push')\nEOF",
  };
  for (const [kind, line] of Object.entries(lines)) {
    const done = run(line, "Bash");
    assert.equal(done.code, 2, `${kind}: refused (stderr: ${done.stderr})`);
    assert.match(done.stderr, /git reached through .+? can't be checked; run it as a plain command: .*? …/, `${kind}: first sentence as today`);
    assert.ok(done.stderr.indexOf(FILE_TOOL) > done.stderr.indexOf("run it as a plain command"), `${kind}: the new sentence follows it (stderr: ${done.stderr})`);
  }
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
