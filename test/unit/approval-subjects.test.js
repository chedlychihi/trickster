// #1089 A: docs/specs/path-by-risk.md, behaviour 2; first match wins, risky paths first.
const test = require("node:test");
const assert = require("node:assert/strict");
const { template, T } = require("../helpers/carry-repo");
const AC = require("../../scripts/ship/approval-carry");

const tpl = template();
test.after(tpl.dispose);

/** #1265: the security approval stays only on a branch with a risky file: the approval is at the commit that adds one */
const risky = (r) => { r.put("app/hooks/guard.js", "// guard\n"); return r.commit("risky work"); };

const rows = [
  ["docs/changes/1089.md", true, true], ["CHANGELOG.md", true, true],
  ["test/unit/plain.test.js", false, true], ["web/plain.css", false, true],
  ["docs/pictures/plain.png", false, true], ["docs/pictures/plain.svg", false, true],
  ["docs/pictures/notes.md", false, true], ["docs/guide.md", false, true],
  ["CLAUDE.md", false, false], ["agents/reviewer.md", false, false],
  ["scripts/plain.test.js", false, true], ["scripts/plain.css", false, true],
  ["test/auth.test.js", false, true], ["web/secret.css", false, false],
];
for (const [file, card, security] of rows) test(`carry table: ${file}`, T, (t) => {
  const r = tpl.copy(t), A = risky(r);
  r.put(file, "changed\n");
  const head = r.publish(r.commit("change the subject"));
  for (const [role, expected] of [["card", card], ["security", security]]) {
    const got = r.carry(head, { role, verdictShas: { [role]: A } });
    assert.equal(got.carried, expected, `${role}: ${JSON.stringify(got)}`);
  }
});

for (const [config, file] of [
  [{ prGate: { router: false } }, ".husky/plain.test.js"],
  [{ prGate: { router: { riskyPaths: ["test/plain.test.js"] } } }, "test/plain.test.js"],
  [{ runtime: { protected: ["docs/changes/**"] } }, "docs/changes/1089.md"],
]) test(`risky list precedes harmless rows: ${file}`, T, (t) => {
  const r = tpl.copy(t);
  r.put(file, "changed\n");
  const head = r.publish(r.commit("risky file"));
  for (const role of ["card", "security"]) {
    const got = AC.carryOf({ root: r.work, config }, { base: "main", headSha: head, pr: r.pr(head), role, verdictShas: { [role]: r.H } });
    assert.equal(got.carried, false, JSON.stringify(got));
  }
});

test("only the PR's own delta counts: risky base files do not void a changelog approval", T, (t) => {
  const r = tpl.copy(t), A = risky(r); // #1265: the security approval stays only on a branch with a risky file
  r.put("CHANGELOG.md", "release note\n"); r.commit("changelog");
  r.onMain("base edits risky code", { "scripts/auth.js": "base only\n" });
  const head = r.publish(r.mergeIn());
  for (const role of ["card", "security"]) assert.equal(r.carry(head, { role, verdictShas: { [role]: A } }).carried, true);
});

test("an unread base carries nothing, including harmless changelog changes", T, (t) => {
  const r = tpl.copy(t);
  r.put("CHANGELOG.md", "release note\n");
  const head = r.publish(r.commit("changelog"));
  r.git("--git-dir", r.origin, "update-ref", "-d", "refs/heads/main");
  for (const role of ["card", "security"]) assert.equal(r.carry(head, { role }).carried, false);
});

test("code renamed into test changes the card review's subject; the security approval stays (#1265)", T, (t) => {
  const r = tpl.copy(t), A = risky(r);
  require("node:fs").mkdirSync(require("node:path").join(r.work, "test"));
  r.git("mv", "src/pr.txt", "test/plain.test.js");
  const head = r.publish(r.commit("rename into test"));
  for (const [role, expected] of [["card", false], ["security", true]]) assert.equal(r.carry(head, { role, verdictShas: { [role]: A } }).carried, expected, role);
});

test("even a changelog hand edit in a clean base merge voids both approvals", T, (t) => {
  const r = tpl.copy(t);
  r.onMain("base moves", { "src/base.js": "base\n" });
  r.git("fetch", "-q", "origin"); r.git("merge", "-q", "--no-ff", "--no-commit", "origin/main");
  r.put("CHANGELOG.md", "hand edit\n");
  const head = r.publish(r.commit("merge with hand edit"));
  for (const role of ["card", "security"]) r.refused(r.carry(head, { role }), "2c");
});
