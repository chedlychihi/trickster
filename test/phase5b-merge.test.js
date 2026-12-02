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
