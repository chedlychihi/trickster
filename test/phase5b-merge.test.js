const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./helpers/project");
const { shipping, openPr, put, read } = require("./helpers/ship");

test("merge checks latest status for exact PR head and template, preserves body in merge commit", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  // the PR template is the base's (the authority), merged into the branch by ship's base sync
  put(p.main, ".github/pull_request_template.md", "## Changes\nDescribe here\n"); p.git("add", "-A"); p.git("commit", "-qm", "template"); p.git("push", "-q", "origin", "main");
  assert.equal(p.run("ship", p.args).status, 0);
  const prs = read(p.file); const sha = prs[0].headRefOid;
  fs.writeFileSync(`${p.file}.statuses`, JSON.stringify({ [sha]: [{ context: "local checks", state: "failure" }, { context: "local checks", state: "success" }] }));
  assert.equal(p.run("merge", ["1"]).status, 1);
  fs.writeFileSync(`${p.file}.statuses`, JSON.stringify({ [sha]: [{ context: "local checks", state: "success" }] }));
  prs[0].headRefOid = "f".repeat(40); fs.writeFileSync(p.file, JSON.stringify(prs));
  assert.equal(p.run("merge", ["1"]).status, 1);
  prs[0].headRefOid = sha; prs[0].body = "wrong"; fs.writeFileSync(p.file, JSON.stringify(prs));
  assert.equal(p.run("merge", ["1"]).status, 1);
  prs[0].body = fs.readFileSync(p.body, "utf8"); fs.writeFileSync(p.file, JSON.stringify(prs));
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, merged.stderr); assert.equal(read(p.file)[0].mergeBody, prs[0].body);
  const call = p.calls().find((args) => args[1] === "merge"); assert.ok(call.includes("--merge")); assert.ok(call.includes("--match-head-commit"));
  assert.ok(call.includes("--body-file") && !call.includes("--body"), "the body goes through a file");
  assert.ok(p.allRepo(), JSON.stringify(p.calls()));
});

test("merge: the base's config and template are the gate; a branch that weakens its own is still gated", (t) => {
  const p = shipping(t, { ui: { lookStep: true } });
  put(p.main, ".github/pull_request_template.md", "## Changes\nDescribe here\n"); p.git("add", "-A"); p.git("commit", "-qm", "template"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");
  const store = require("../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../scripts/story/stories").addStory(list, { title: "UI change", kind: "chore", branch: "feature/x" }));
  put(p.wt, "trickster.config.json", JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), ui: { lookStep: false }, prGate: { status: "weak", prTemplate: "none.md" } }));
  p.commit("A/input.txt", "two"); p.push();
  openPr(p, { context: "weak" });
  let run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /local checks/);
  openPr(p);
  const prs = read(p.file); prs[0].body = "wrong"; put(p.dir, "github.json", JSON.stringify(prs));
  run = p.run("merge", ["1"]); assert.equal(run.status, 1, "the base's template still applies");
  openPr(p);
  run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /Look OK/);
});

test("merge: Look OK is the user's look-ok fact, not a step text or an agent's fact", (t) => {
  const p = shipping(t, { ui: { lookStep: true } });
  const store = require("../scripts/story/store").openStore(p.wt);
  const { addStory } = require("../scripts/story/stories");
  store.change((list) => addStory(list, { title: "UI change", kind: "chore", branch: "feature/x", doneWhen: ["the UI works"] }));
  store.change((list) => require("../scripts/story/stories").stepStory(list, 1, { add: "Look OK", type: "task", serves: 1, done: true }));
  p.commit("A/input.txt", "two"); openPr(p);
  assert.match(p.run("merge", ["1"]).stderr, /Look OK/);
  store.record({ story: "1", kind: "look-ok", by: "claude", data: { pr: 1 } });
  assert.match(p.run("merge", ["1"]).stderr, /Look OK/);
  store.record({ story: "1", kind: "look-ok", by: "you", data: { pr: 1 } });
  const run = p.run("merge", ["1"]); assert.equal(run.status, 0, run.stderr);
});

test("merge: the story comes from the PR link or branch; a title naming another story is refused", (t) => {
  const p = shipping(t); const store = require("../scripts/story/store").openStore(p.wt); store.setClone("a");
  const { addStory } = require("../scripts/story/stories");
  store.change((list) => addStory(list, { title: "Branch story", kind: "chore", branch: "feature/x" }));
  store.change((list) => addStory(list, { title: "Other story", kind: "docs" }));
  p.commit("A/input.txt", "two"); openPr(p, { title: "a-2: Other story" });
  const run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /title/i);
  openPr(p, { title: "a-1: Branch story" });
  assert.equal(p.run("merge", ["1"]).status, 0);
});

// #671 (docs/specs/merge-base-holes.md): merge counts tests-first again at the PR head, and merges into base or live only
/** A fix story on feature/x whose tests-written fact names `commit` */
function fixStory(p, commit) {
  const store = require("../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../scripts/story/stories").addStory(list, { title: "Gate fix", kind: "fix", branch: "feature/x" }, { kinds: store.kinds }));
  store.record({ story: "1", kind: "tests-written", by: "test-writer", data: { branch: "feature/x", commit, failing: 1 } });
}
const refusedUnmerged = (p, run, why) => {
  assert.equal(run.status, 1, run.stdout + run.stderr); assert.match(run.stderr, why);
  assert.equal(read(p.file)[0].state, "OPEN", "nothing merged");
};

test("merge: code committed before its tests is refused though a tests-written fact exists", { timeout: 300000 }, (t) => {
  const p = shipping(t);
  p.commit("src/gate.js", "module.exports = 1;\n", "code first");
  fixStory(p, p.commit("test/gate.test.js", "// gate\n", "Tests first: gate (failing)"));
  openPr(p);
  refusedUnmerged(p, p.run("merge", ["1"]), /Tests first/);
});

test("merge: tests-first is read at the PR head, not the local branch that still holds the fact's commit", { timeout: 300000 }, (t) => {
  const p = shipping(t);
  const tests = p.commit("test/gate.test.js", "// gate\n", "Tests first: gate (failing)");
  fixStory(p, tests);
  gitIn(p.wt, "reset", "-q", "--hard", "HEAD~1");
  p.commit("src/gate.js", "module.exports = 1;\n", "code, no tests");
  openPr(p);
  gitIn(p.wt, "update-ref", "refs/heads/feature/x", tests);
  refusedUnmerged(p, p.run("merge", ["1"]), /Tests first/);
});

test("merge: a PR into a branch that is neither base nor live is refused; into the live branch it merges", { timeout: 300000 }, (t) => {
  const p = shipping(t, { branches: { base: "main", live: "release" } });
  p.git("push", "-q", "origin", "main:release");
  // `other` and the checkout merge runs in both call `other` the base and live branch
  const forged = (dir) => put(dir, "trickster.config.json", JSON.stringify({ ...read(path.join(dir, "trickster.config.json")), branches: { base: "other", live: "other" } }));
  p.git("switch", "-q", "-c", "other"); forged(p.main); p.git("commit", "-qam", "other's own config"); p.git("push", "-q", "origin", "other"); p.git("switch", "-q", "main");
  p.commit("A/input.txt", "two"); openPr(p);
  forged(p.wt);
  const into = (base) => put(p.dir, "github.json", JSON.stringify([{ ...read(p.file)[0], baseRefName: base }]));
  into("other");
  refusedUnmerged(p, p.run("merge", ["1"]), /\bother\b/);
  into("release");
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stdout + run.stderr); assert.equal(read(p.file)[0].state, "MERGED");
});

// #797: Look OK is asked for a PR whose diff touches the base's ui.files; unset, empty or unread asks as before
const LIMIT = { timeout: 300000 };
/** A chore story on feature/x, ui.lookStep on, `files` as the base's ui.files */
function lookProject(t, files = ["web/**"]) {
  const p = shipping(t, { ui: { lookStep: true, files } });
  p.store = require("../scripts/story/store").openStore(p.wt);
  p.store.change((list) => require("../scripts/story/stories").addStory(list, { title: "A change", kind: "chore", branch: "feature/x" }));
  return p;
}
/** The environment with a PATH that has no `trickster`, or only the one in `shim` before it */
function pathEnv(env, shim) {
  const { onPath } = require("../scripts/install/analyse");
  const kept = Object.entries(env).filter(([key]) => key.toUpperCase() !== "PATH");
  const dirs = String(env.PATH ?? env.Path).split(path.delimiter).filter((dir) => dir && !onPath("trickster", { PATH: dir, PATHEXT: env.PATHEXT }));
  return { ...Object.fromEntries(kept), PATH: [...(shim ? [shim] : []), ...dirs].join(path.delimiter) };
}

test("merge: a PR that touches no ui.files path merges without a Look OK", LIMIT, (t) => {
  const p = lookProject(t);
  p.commit("A/input.txt", "two"); openPr(p);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(read(p.file)[0].state, "MERGED");
});

test("merge: a PR with one ui.files path among others needs the owner's Look OK, an agent's is refused", LIMIT, (t) => {
  const p = lookProject(t, ["web/**/*.{html,css}"]);
  p.commit("A/input.txt", "two"); p.commit("web/page.css", "a {}\n"); openPr(p);
  p.store.record({ story: "1", kind: "look-ok", by: "claude", data: { pr: 1 } });
  refusedUnmerged(p, p.run("merge", ["1"]), /Look OK/);
});

test("merge: moving a screen file out of ui.files still needs the Look OK", LIMIT, (t) => {
  const p = lookProject(t);
  put(p.main, "web/page.html", "<p>the page</p>\n"); p.git("add", "-A"); p.git("commit", "-qm", "page"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");
  fs.mkdirSync(path.join(p.wt, "A"), { recursive: true });
  gitIn(p.wt, "mv", "web/page.html", "A/page.txt"); gitIn(p.wt, "commit", "-qm", "move"); openPr(p);
  refusedUnmerged(p, p.run("merge", ["1"]), /Look OK/);
});

test("merge: a branch that narrows its own ui.files is still asked by the base's", LIMIT, (t) => {
  const p = lookProject(t);
  const own = read(path.join(p.wt, "trickster.config.json"));
  put(p.wt, "trickster.config.json", JSON.stringify({ ...own, ui: { lookStep: true, files: ["none/**"] } }));
  p.commit("web/page.html", "<p>new</p>\n"); openPr(p);
  refusedUnmerged(p, p.run("merge", ["1"]), /Look OK/);
});

test("merge: an empty ui.files asks the Look OK as an unset one does", LIMIT, (t) => {
  const p = lookProject(t, []);
  p.commit("A/input.txt", "two"); openPr(p);
  refusedUnmerged(p, p.run("merge", ["1"]), /Look OK/);
});

test("merge: a diff that cannot be read asks the Look OK", LIMIT, (t) => {
  const p = lookProject(t);
  p.commit("A/input.txt", "two"); openPr(p);
  gitIn(p.dir, "--git-dir", p.remote, "update-ref", "-d", "refs/pull/1/head");
  refusedUnmerged(p, p.run("merge", ["1"]), /Look OK/);
});

test("merge: a screen path in another letter case than ui.files still needs the Look OK", LIMIT, (t) => {
  const p = lookProject(t);
  p.commit("Web/page.html", "<p>new</p>\n"); openPr(p);
  refusedUnmerged(p, p.run("merge", ["1"]), /Look OK/);
});

test("merge: with no shim on PATH the Look OK refusal names the command and how to get the shim", LIMIT, (t) => {
  const p = lookProject(t);
  p.commit("web/page.html", "<p>new</p>\n"); openPr(p);
  const run = p.run("merge", ["1"], { env: pathEnv(p.env) });
  refusedUnmerged(p, run, /trickster story fact 1 look-ok --by you/);
  assert.match(run.stderr, /trickster setup --shim/);
});

test("merge: with a trickster on PATH the Look OK refusal does not send the owner to get a shim", LIMIT, (t) => {
  const p = lookProject(t);
  p.commit("web/page.html", "<p>new</p>\n"); openPr(p);
  const shim = path.join(p.dir, "shim bin");
  for (const name of ["trickster", "trickster.cmd"]) put(shim, name, "");
  const run = p.run("merge", ["1"], { env: pathEnv(p.env, shim) });
  refusedUnmerged(p, run, /trickster story fact 1 look-ok --by you/);
  assert.doesNotMatch(run.stderr, /setup --shim/);
});

test("merge: for a story in Your look the refusal names the dashboard's Look OK button", LIMIT, (t) => {
  const p = lookProject(t);
  p.commit("web/page.html", "<p>new</p>\n"); openPr(p);
  require("./helpers/stage-moves").legacyMove(p.store, 1, "look"); // Your look: the card with the button
  assert.equal(p.store.read().items[0].stage, "look", "the dashboard shows its button on this card");
  refusedUnmerged(p, p.run("merge", ["1"]), /dashboard/i);
});
