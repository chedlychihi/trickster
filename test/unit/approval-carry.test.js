// #611 Part 1 (docs/specs/one-proof-per-tree.md, Test plan, Part 1): the carry rule 2a-2f of an approval over a clean merge of
// the base, as rule tests on a throwaway git repo (a bare origin and a clone, folders with spaces and non-ASCII letters).
// The module under test, scripts/ship/approval-carry.js, is required inside each test so a missing module fails that test only.
// Choices of these tests (the spec leaves them): carryOf(ctx, { root, base, headSha: H2, pr, role: "card"|"security", verdictShas })
// with ctx { root, config }; approvedShas(facts, refs, H2, { root }) takes the repository as a fourth argument (an ancestor
// test needs one); a refusal is { carried: false, rule: "2a".."2f", why }. Gate-level tests: test/journeys/approval-carry-merge.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { gitIn } = require("../helpers/project");

const T = { timeout: 120000 };
const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const manifest = (extra = {}) => `${JSON.stringify({ name: "shop", version: "1.0.0", ...extra }, null, 2)}\n`;

/** origin (bare), a clone `work` on feature/x: the base has docs, a shared file and the two version files; the PR (head H) adds src/pr.txt and edits src/f.txt line 1 */
function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster carry é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const origin = path.join(dir, "origin é.git"), work = path.join(dir, "work tree");
  gitIn(dir, "init", "-q", "--bare", "-b", "main", origin);
  fs.mkdirSync(work);
  const git = (...args) => gitIn(work, ...args).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com"); git("config", "user.name", "T"); git("config", "core.autocrlf", "false");
  git("remote", "add", "origin", origin);
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(work, file)), { recursive: true }); fs.writeFileSync(path.join(work, file), text); };
  const commit = (message, ...files) => { git("add", "-A", ...files); git("commit", "-q", "-m", message); return git("rev-parse", "HEAD"); };
  put("docs/readme.md", lines("doc")); put("src/f.txt", lines("f")); put("src/app.js", "// app\n");
  put("package.json", manifest()); put(".claude-plugin/plugin.json", manifest()); put(".github/workflows/ci.yml", lines("step"));
  commit("base"); git("push", "-q", "origin", "main");
  git("switch", "-q", "-c", "feature/x");
  put("src/pr.txt", "pr change\n"); put("src/f.txt", lines("f").replace("f 1\n", "f 1 by the PR\n"));
  const H = commit("PR change");
  const r = { dir, origin, work, git, put, commit, H };
  /** a commit on main (pushed); back on the PR branch */
  r.onMain = (message, files) => {
    git("switch", "-q", "main");
    for (const [file, text] of Object.entries(files)) put(file, text);
    const sha = commit(message); git("push", "-q", "origin", "main"); git("switch", "-q", "feature/x");
    return sha;
  };
  /** the PR branch merges origin/main (what Update branch and `git merge origin/main` do) → the merge commit */
  r.mergeIn = () => { git("fetch", "-q", "origin"); git("merge", "-q", "--no-edit", "origin/main"); return git("rev-parse", "HEAD"); };
  /** the PR head on GitHub: refs/pull/1/head on origin */
  r.publish = (sha = git("rev-parse", "HEAD")) => { git("push", "-q", "-f", "origin", `${sha}:refs/pull/1/head`); return sha; };
  r.publish(H);
  r.pr = (sha) => ({ number: 1, headRefOid: sha, headRefName: "feature/x", baseRefName: "main" });
  /** the carry of `role` to `sha`; verdictShas default: both roles approved at H */
  r.carry = (sha, { role = "card", verdictShas = { card: H, security: H }, pr = r.pr(sha) } = {}) => require("../../scripts/ship/approval-carry").carryOf(
    { root: work, config: { branches: { base: "main" } } }, { root: work, base: "main", headSha: sha, pr, role, verdictShas });
  r.refused = (got, rule) => assert.deepEqual([got.carried, got.rule], [false, rule], JSON.stringify(got));
  return r;
}

test("carries an approval over one clean merge of the base: from H, the PR's two paths unchanged", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const got = r.carry(r.publish(r.mergeIn()));
  assert.equal(got.carried, true, JSON.stringify(got));
  assert.equal(got.from, r.H);
  assert.equal(got.files, 2);
});

test("carries over two merge-ins in a row, the first a docs-only change in main", T, (t) => {
  const r = repo(t);
  r.onMain("docs only", { "docs/readme.md": lines("doc").replace("doc 20\n", "doc 20 changed\n") });
  r.mergeIn();
  r.onMain("main moves again", { "src/app.js": "// app, moved twice\n" });
  const got = r.carry(r.publish(r.mergeIn()));
  assert.equal(got.carried, true, JSON.stringify(got));
});

test("carries both roles by the one rule, each from its own approved head", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const second = r.mergeIn();
  r.onMain("main moves again", { "src/app.js": "// app, moved twice\n" });
  const head = r.publish(r.mergeIn());
  const verdictShas = { card: r.H, security: second }; // the security review was of the first merge-in
  assert.equal(r.carry(head, { role: "card", verdictShas }).from, r.H);
  assert.equal(r.carry(head, { role: "security", verdictShas }).from, second);
});

test("refuses a head with a commit added after the approval (2b)", T, (t) => {
  const r = repo(t);
  r.put("src/pr.txt", "pr change, later\n"); r.commit("a later PR commit");
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  r.refused(r.carry(r.publish(r.mergeIn())), "2b");
});

test("refuses a rebased head: H is not an ancestor of it (2a)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  r.git("fetch", "-q", "origin"); r.git("rebase", "-q", "origin/main");
  r.refused(r.carry(r.publish()), "2a");
});

test("refuses a merge whose conflict was resolved by hand (2c)", T, (t) => {
  const r = repo(t);
  r.onMain("main edits the line the PR edits", { "src/f.txt": lines("f").replace("f 1\n", "f 1 by main\n") });
  r.git("fetch", "-q", "origin");
  assert.throws(() => r.git("merge", "-q", "--no-edit", "origin/main"), /conflict|CONFLICT|Command failed/i);
  r.put("src/f.txt", lines("f").replace("f 1\n", "f 1 by the PR\n"));
  r.git("add", "-A"); r.git("commit", "-q", "--no-edit");
  r.refused(r.carry(r.publish()), "2c");
});

test("refuses a clean merge with a hand edit in its tree (2c)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  r.git("fetch", "-q", "origin"); r.git("merge", "-q", "--no-commit", "--no-ff", "origin/main");
  r.put("docs/readme.md", lines("doc").replace("doc 1\n", "doc 1 edited by hand\n"));
  r.git("add", "-A"); r.git("commit", "-q", "-m", "Merge origin/main plus an edit");
  r.refused(r.carry(r.publish()), "2c");
});

test("refuses a merge whose second parent is not in the base (2b)", T, (t) => {
  const r = repo(t);
  r.git("switch", "-q", "-c", "side", "main"); r.put("src/side.txt", "side\n"); r.commit("side work");
  r.git("switch", "-q", "feature/x"); r.git("merge", "-q", "--no-edit", "side");
  r.refused(r.carry(r.publish()), "2b");
});

test("refuses a merge made without rename detection that differs from git's own merge (2c)", T, (t) => {
  const r = repo(t);
  // the PR renames src/app.js (an exact rename); main edits it: git's merge puts main's edit in the renamed file
  r.git("mv", "src/app.js", "src/renamed.js");
  const renamed = r.commit("the PR renames app.js");
  r.publish(renamed);
  r.onMain("main edits app.js", { "src/app.js": "// app, edited by main\n" });
  r.git("fetch", "-q", "origin");
  assert.throws(() => r.git("merge", "-q", "--no-edit", "-X", "no-renames", "origin/main"), /conflict|CONFLICT|Command failed/i);
  r.git("rm", "-q", "-f", "src/app.js"); r.git("add", "src/renamed.js"); r.git("commit", "-q", "--no-edit");
  const got = require("../../scripts/ship/approval-carry").carryOf({ root: r.work, config: { branches: { base: "main" } } },
    { root: r.work, base: "main", headSha: r.publish(), pr: r.pr(r.git("rev-parse", "HEAD")), role: "card", verdictShas: { card: renamed, security: renamed } });
  r.refused(got, "2c");
});

test("refuses when main changes a file the PR also changes: its blob moved (2d), for the card and the security carry alike", T, (t) => {
  const r = repo(t);
  r.onMain("main edits line 20 of the shared file", { "src/f.txt": lines("f").replace("f 20\n", "f 20 by main\n") });
  const head = r.publish(r.mergeIn()); // a clean merge: the lines differ
  r.refused(r.carry(head, { role: "security" }), "2d");
  r.refused(r.carry(head, { role: "card" }), "2d");
});

test("refuses a strict file whose blob moved with main's merge-in, the card carry too (2d)", T, (t) => {
  const r = repo(t);
  r.put(".github/workflows/ci.yml", lines("step").replace("step 1\n", "step 1 by the PR\n"));
  const base = r.publish(r.commit("the PR edits a workflow")); // the approved head
  r.onMain("main edits the workflow", { ".github/workflows/ci.yml": lines("step").replace("step 20\n", "step 20 by main\n") });
  const head = r.publish(r.mergeIn());
  r.refused(r.carry(head, { role: "card", verdictShas: { card: base, security: base } }), "2d");
  r.refused(r.carry(head, { role: "security", verdictShas: { card: base, security: base } }), "2d");
});

test("refuses when main changes only the mode of a file the PR changes (2d)", T, (t) => {
  const r = repo(t);
  r.git("switch", "-q", "main");
  r.git("update-index", "--chmod=+x", "src/f.txt"); r.git("commit", "-q", "-m", "main makes f.txt executable"); r.git("push", "-q", "origin", "main");
  r.git("switch", "-q", "feature/x");
  r.refused(r.carry(r.publish(r.mergeIn())), "2d");
});

test("carries when main removes a file and puts back the same blob (no PR path moves)", T, (t) => {
  const r = repo(t);
  r.git("switch", "-q", "main");
  r.git("rm", "-q", "src/app.js"); r.git("commit", "-q", "-m", "main removes app.js");
  r.put("src/app.js", "// app\n"); r.commit("main puts it back");
  r.git("push", "-q", "origin", "main"); r.git("switch", "-q", "feature/x");
  assert.equal(r.carry(r.publish(r.mergeIn())).carried, true);
});

test("refuses a verdict sha whose object is missing here: no carry, never a guess (fail closed)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const got = r.carry(r.publish(r.mergeIn()), { verdictShas: { card: "b".repeat(40), security: "b".repeat(40) } });
  assert.equal(got.carried, false, JSON.stringify(got));
  assert.match(got.rule, /^2[a-f]$/);
});

test("refuses when the PR ref cannot be fetched: no carry (fail closed)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const head = r.publish(r.mergeIn());
  r.git("remote", "set-url", "origin", path.join(r.dir, "no such origin é.git"));
  assert.equal(r.carry(head).carried, false);
});

test("refuses when the PR head on GitHub is not the head asked about (2a)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const merged = r.mergeIn(); // pushed to nowhere: refs/pull/1/head stays at H
  r.refused(r.carry(merged), "2a");
});

test("the Version commit ends a chain: one commit that changes `version` alone carries, adding no PR path", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  r.mergeIn();
  r.put("package.json", manifest({ version: "1.0.1" })); r.put(".claude-plugin/plugin.json", manifest({ version: "1.0.1" }));
  const got = r.carry(r.publish(r.commit("Version 1.0.1")));
  assert.equal(got.carried, true, JSON.stringify(got));
  assert.equal(got.files, 2, "the two version files are not PR paths");
});

test("two commits after the merge-in do not carry: one Version commit only (2b)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  r.mergeIn();
  r.put("package.json", manifest({ version: "1.0.1" })); r.put(".claude-plugin/plugin.json", manifest({ version: "1.0.1" }));
  r.commit("Version 1.0.1");
  r.put("package.json", manifest({ version: "1.0.2" })); r.put(".claude-plugin/plugin.json", manifest({ version: "1.0.2" }));
  r.refused(r.carry(r.publish(r.commit("Version 1.0.2"))), "2b");
});

test("a last commit that changes more than `version` is no Version commit (2b)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  r.mergeIn();
  r.put("package.json", manifest({ version: "1.0.1", name: "another" }));
  r.refused(r.carry(r.publish(r.commit("Version 1.0.1 and a rename"))), "2b");
});

// ---------- approvedShas: H per role

const verdict = (role, value, sha, story = "1") => ({ story, kind: "verdict", by: "hook", via: "hook", data: { role, verdict: value, sha } });
const shas = (r, facts, head) => require("../../scripts/ship/approval-carry").approvedShas(facts, ["1"], head, { root: r.work });

test("approvedShas returns the latest APPROVED verdict that is an ancestor of the head, per role", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const second = r.mergeIn();
  const facts = [verdict("card-reviewer", "APPROVED", r.H), verdict("card-reviewer", "APPROVED", second), verdict("security-reviewer", "APPROVED", r.H)];
  assert.deepEqual(shas(r, facts, second), { card: second, security: r.H });
});

test("approvedShas gives null for a role with no APPROVED ancestor: a CHANGES, a verdict of another story or of a head not behind it", T, (t) => {
  const r = repo(t);
  r.git("switch", "-q", "-c", "side", "main"); r.put("src/side.txt", "side\n"); const side = r.commit("side work");
  r.git("switch", "-q", "feature/x");
  const facts = [verdict("card-reviewer", "CHANGES", r.H), verdict("security-reviewer", "APPROVED", side), verdict("card-reviewer", "APPROVED", r.H, "2")];
  assert.deepEqual(shas(r, facts, r.H), { card: null, security: null });
});

// ---------- the switch row

test("the switch approvalCarry is an owner onoff row, default on, never one of the gates that cannot be switched", T, (t) => {
  const S = require("../../scripts/lib/switches");
  const row = S.SWITCHES.find((one) => one.name === "approvalCarry");
  assert.ok(row, "a row approvalCarry");
  assert.deepEqual([row.type, row.default, row.owner], ["onoff", "on", true]);
  assert.ok(!S.NOT_SWITCHABLE.includes("approvalCarry"));
  assert.equal(row.line("off"), "approval carry: off");
  assert.equal(row.line("on"), "approval carry: on");
});
