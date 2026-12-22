// Workflow tooling edge cases: renames use their destination, deletion-only code changes qualify,
// and a glob's text participates in whole-lane cache keys as well as file-cache keys.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");
const { withDefaults } = require("../../scripts/lib/config");
const { ruleChurn } = require("../../scripts/checks/rule-churn");
const { fingerprint } = require("../../scripts/lanes/cache");

const lines = (n) => Array.from({ length: n }, (_, i) => `Rule ${i + 1}\n`).join("");
const commit = (p) => { gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change"); };
function rules(t, base) {
  const p = fixture(t);
  base(p);
  commit(p);
  p.git("reset", "--hard", "feature/x");
  p.ctx = { root: p.wt, branch: "feature/x", config: withDefaults({ branches: { base: "main" }, rules: { churn: { paths: ["rules/**"] } } }) };
  return p;
}

test("rule growth in a renamed file counts at its destination", (t) => {
  const p = rules(t, (p) => put(p.wt, "draft/a.md", lines(20)));
  put(p.wt, "rules/keep.md", "Keep\n");
  gitIn(p.wt, "mv", "draft/a.md", "rules/a.md");
  put(p.wt, "rules/a.md", lines(23));
  commit(p);
  assert.match(ruleChurn(p.ctx), /rule-churn: \+4 -0 in 2 files/);
});

test("a deletion-only implementation change with its test can replace a rule", (t) => {
  const p = rules(t, (p) => {
    put(p.wt, "rules/a.md", lines(2));
    put(p.wt, "scripts/checks/example.js", "const unused = 1;\nmodule.exports = {};\n");
  });
  put(p.wt, "rules/a.md", lines(5));
  put(p.wt, "scripts/checks/example.js", "module.exports = {};\n");
  put(p.wt, "test/example.test.js", "require('node:test')('example', () => {});\n");
  commit(p);
  assert.equal(ruleChurn(p.ctx), null);
});

test("whole-lane cache fingerprints include the glob text", (t) => {
  const p = fixture(t);
  const lane = { name: "T", command: "node --test --test-timeout=60000 test/a.test.js", files: ["test/**"], testGlob: "test/*.test.js" };
  assert.notEqual(fingerprint(p.wt, lane), fingerprint(p.wt, { ...lane, testGlob: "test/**/*.test.js" }));
});
