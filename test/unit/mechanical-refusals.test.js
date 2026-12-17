// #1002 (docs/specs/mechanical-check.md Part B, low on the Part A refusal check): the refusal-texts function covers every refusal
// test/unit/hook-refusal-texts.test.js pins, not only fact-guard's: trust-guard, git-flags, the story CLI and pr-format. Each case
// changes the remedy text in a copy of the scripts and expects a problem naming that refusal and the test file as the fix.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, copyTree } = require("../helpers/project");

const SOURCE = "test/unit/hook-refusal-texts.test.js";
const CASES = [
  ["trust-guard", "scripts/hooks/trust-guard.js", "cat, head, tail, rg or ls", "cat"],
  ["git-flags", "scripts/hooks/git-flags.js", "run each git command as its own call", "try again later"],
  ["story CLI", "scripts/story/cli.js", "the owner can run it from a terminal", "nobody can run it"],
  ["pr-format", "scripts/hooks/pr-format.js", "Start from this body", "Fill the body"],
];

const copy = fs.mkdtempSync(path.join(os.tmpdir(), "refus é "));
test.after(() => { try { fs.rmSync(copy, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
for (const part of ["scripts", "bin", "package.json"]) {
  if (part === "package.json") fs.copyFileSync(path.join(ROOT, part), path.join(copy, part));
  else copyTree(path.join(ROOT, part), path.join(copy, part));
}
const mechanical = () => require(path.join(ROOT, SOURCE)).mechanical;
const hooks = ["scripts/hooks/fact-guard.js", "scripts/hooks/trust-guard.js"];

test("untouched scripts: no refusal problem", { timeout: 120000 }, () => {
  assert.deepEqual(mechanical()(copy, hooks), []);
});

test("a changed remedy of each other refusal is a problem naming it, with the test file as the fix", { timeout: 120000 }, async (t) => {
  for (const [name, file, from, to] of CASES) await t.test(name, { timeout: 120000 }, () => {
    const target = path.join(copy, file), text = fs.readFileSync(target, "utf8");
    assert.ok(text.includes(from), `${file} holds "${from}"`);
    fs.writeFileSync(target, text.replace(from, to));
    try {
      const found = mechanical()(copy, [...hooks, file]);
      assert.ok(found.some((one) => one.problem.toLowerCase().includes(name.split(" ")[0].toLowerCase()) && one.fix.includes(SOURCE)), JSON.stringify(found));
    } finally { fs.writeFileSync(target, text); }
  });
});
