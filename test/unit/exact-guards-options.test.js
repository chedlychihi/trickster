// #1366: shell quoting must not turn an excluded option into a positional pattern.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { clock } = require("../../scripts/hooks/git-flags-parse");
const { dataless } = require("../../scripts/hooks/shell-data");

test("grep option spellings and expanding arguments keep a guarded operand visible", { timeout: 120000 }, () => {
  for (const option of ['"-""e"', "-\\e", "-\\\ne", '"$(echo -e)"']) {
    const line = `grep dashboard-key ${option} .`;
    clock.start = performance.now();
    assert.equal(dataless(line), line, line);
  }
});

test("rg preprocessors prevent note blanking through quoted or escaped option letters", { timeout: 120000 }, () => {
  for (const option of ['--p"re"', "--pr\\e", "--p\\\nre", "'--pre'", '"--pre=sh"']) {
    const line = `cat <<'EOF'\ntrickster setup\nEOF\nrg ${option} sh f`;
    clock.start = performance.now();
    assert.equal(dataless(line), line, line);
  }
});

test("an expanding rg argument cannot prove the absence of a preprocessor", { timeout: 120000 }, () => {
  for (const option of ['"$option"', '"$(echo --pre)"', "--{pre,pre}=sh", "--pr?"]) {
    const line = `cat <<'EOF'\ntrickster setup\nEOF\nrg ${option} sh f`;
    clock.start = performance.now();
    assert.equal(dataless(line), line, line);
  }
});

test("grep file expansions keep potential option operands while a quoted regex is data", { timeout: 120000 }, () => {
  for (const files of ["*", "{a,-e}"]) {
    const line = `grep dashboard-key ${files} .`;
    clock.start = performance.now();
    assert.equal(dataless(line), line, line);
  }
  clock.start = performance.now();
  assert.equal(dataless("grep 'switch-chat.*' f"), "grep '' f");
});
