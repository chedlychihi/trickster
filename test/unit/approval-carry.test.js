// #611 Part 1 (spec one-proof-per-tree, Test plan, Part 1): the carry rule 2a-2f of an approval over a clean merge of
// the base, as rule tests on a throwaway git repo (a bare origin and a clone, folders with spaces and non-ASCII letters).
// The module under test, scripts/ship/approval-carry.js, is required inside each test so a missing module fails that test only.
// Choices of these tests (the spec leaves them): carryOf(ctx, { root, base, headSha: H2, pr, role: "card"|"security", verdictShas })
// with ctx { root, config }; approvedShas(facts, refs, H2, { root }) takes the repository as a fourth argument (an ancestor
// test needs one); a refusal is { carried: false, rule: "2a".."2f", why }. Gate-level tests: test/ship/approval-carry-merge.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { repo, T, lines, manifest } = require("../helpers/carry-repo");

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
  r.git("config", "core.fileMode", "false"); // the index-only chmod below leaves the file mode differing on Linux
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

// #730 spec value 1 (the owner's decision): version commits and clean base merges may follow the approval in a row, in any order, any number
test("two Version commits after the merge-in carry (#730)", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  r.mergeIn();
  r.put("package.json", manifest({ version: "1.0.1" })); r.put(".claude-plugin/plugin.json", manifest({ version: "1.0.1" }));
  r.commit("Version 1.0.1");
  r.put("package.json", manifest({ version: "1.0.2" })); r.put(".claude-plugin/plugin.json", manifest({ version: "1.0.2" }));
  const got = r.carry(r.publish(r.commit("Version 1.0.2")));
  assert.equal(got.carried, true, JSON.stringify(got));
});

test("a Version commit, then a merge of the base, carries (#730: the dev release order)", T, (t) => {
  const r = repo(t);
  r.put("package.json", manifest({ version: "1.0.1" })); r.put(".claude-plugin/plugin.json", manifest({ version: "1.0.1" }));
  r.commit("Version 1.0.1");
  r.onMain("main moves", { "src/app.js": "// app, moved\n" });
  const got = r.carry(r.publish(r.mergeIn()));
  assert.equal(got.carried, true, JSON.stringify(got));
});

test("a code commit between Version commits still breaks the carry (2b)", T, (t) => {
  const r = repo(t);
  r.put("package.json", manifest({ version: "1.0.1" })); r.put(".claude-plugin/plugin.json", manifest({ version: "1.0.1" }));
  r.commit("Version 1.0.1");
  r.put("src/more.js", "// more\n"); r.commit("more code");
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

// #1028 part A, R2: a local carry never fetches into its ref, so it never runs update-ref -d (a hook takes no packed-refs lock).
// The ref name is carry-<pid>-<pr number>: planted here, so a delete shows.
test("a local carry leaves the carry ref alone; a non-local carry whose fetch fails still deletes it (R2)", T, (t) => {
  const r = repo(t);
  const ref = `refs/trickster-merge/carry-${process.pid}-7`;
  const ask = (local) => require("../../scripts/ship/approval-carry").carryOf({ root: r.work, config: { branches: { base: "main" } } },
    { root: r.work, base: "main", headSha: r.H, pr: { ...r.pr(r.H), number: 7 }, role: "card", verdictShas: { card: r.H, security: r.H }, local });
  r.git("update-ref", ref, r.H);
  ask(true);
  assert.equal(r.git("for-each-ref", "--format=%(objectname)", ref), r.H, "local mode must not run update-ref -d");
  assert.equal(ask(false).carried, false); // refs/pull/7/head does not exist on origin: the fetch fails
  assert.equal(r.git("for-each-ref", ref), "", "non-local mode deletes the ref when its fetch fails");
});


// #1427: sinceBuilt (steps-ship.js) and the noTick it asks (steps.js) decide which approvals count, so both are gate files.
// #1490: the security review reads every gate file, so its own list (2b) ends the approval before the gate-file rule (2g) is asked.
for (const file of ["scripts/story/steps-ship.js", "scripts/story/steps.js"]) {
  test(`an approval does not carry over an edit of ${file} on the PR (2b)`, T, (t) => {
    const r = repo(t);
    r.put("scripts/git-guard.js", "// risky work\n");
    r.put(file, "// as reviewed\n");
    const from = r.commit("risky work and the gate file, as reviewed");
    r.put(file, "// edited after the review\n");
    const head = r.publish(r.commit("the gate file, edited"));
    r.refused(r.carry(head, { role: "security", verdictShas: { security: from } }), "2b");
  });
}

test("an approval of a PR that edits a gate file does not carry over a merge that changes another gate file (2g)", T, (t) => {
  const r = repo(t);
  r.put("scripts/story/steps.js", "// as reviewed\n");
  const from = r.commit("a gate file, as reviewed");
  r.onMain("another gate file changes on main", { "scripts/story/steps-ship.js": "// changed on main\n" });
  r.mergeIn();
  r.refused(r.carry(r.publish(), { role: "security", verdictShas: { security: from } }), "2g");
});
