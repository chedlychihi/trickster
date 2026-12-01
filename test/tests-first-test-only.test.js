const test = require("node:test");
const assert = require("node:assert/strict");
const { withDefaults } = require("../scripts/lib/config");
const { checkFeatureTests } = require("../scripts/checks/feature-tests");

const config = withDefaults({ branches: { base: "main" }, runtime: { paths: ["src/"], protected: ["core/"] } });
const history = [{ hash: "a", subject: "Spec agreed", files: ["docs/specs/x.md"] }];
const feature = (changes = {}) => ({ story: { id: 1, kind: "feature" }, config, commits: history, fact: null, factCommit: null, ...changes });

test("feature tests: a test-only branch (no code commit) needs no Tests first commit and no fact, even a stale one", () => {
  const testOnly = [{ hash: "t", subject: "#390 priority test", files: ["test/x.test.js", "test/helpers/h.js"], added: ["test/x.test.js"] }, { hash: "d", subject: "Docs", files: ["docs/x.md"] }];
  assert.deepEqual(checkFeatureTests(feature({ commits: testOnly })), []);
  assert.deepEqual(checkFeatureTests(feature({ commits: testOnly, fact: { data: { commit: "gone" } } })), []);
  assert.deepEqual(checkFeatureTests(feature({ commits: [{ hash: "m", subject: "Merge main", files: ["src/base.js"], merge: true }, ...testOnly] })), []);
});

test("feature tests: code still needs Tests first, whether added, deleted or carried by a side-branch merge", () => {
  for (const code of [
    { hash: "c", subject: "Build x", files: ["src/x.js"], added: ["src/x.js"] },
    { hash: "c", subject: "Remove x", files: ["src/old.js"], added: [] },
    { hash: "c", subject: "Merge side", files: ["src/side.js"], added: ["src/side.js"], merge: false },
  ]) assert.ok(checkFeatureTests(feature({ commits: [...history, code] })).length, code.subject);
});
