const test = require("node:test");
const assert = require("node:assert/strict");
const { shipping, put } = require("../helpers/ship");

const pr = (extra) => ({ number: 1, state: "OPEN", title: "A change", body: "", headRefName: "feature/x", baseRefName: "main",
  url: "https://example.test/pr/1", isCrossRepository: false, ...extra });
const creates = (p) => p.calls().filter((args) => args[1] === "create");

test("re-ship after a push: the open PR has a stale head SHA, so it is reused, not created again", (t) => {
  const p = shipping(t); const sha = p.commit("A/input.txt", "two");
  put(p.dir, "github.json", JSON.stringify([pr({ headRefOid: "a".repeat(40), stale: true })]));
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /example.test\/pr\/1\b/);
  assert.equal(creates(p).length, 0);
  assert.ok(p.calls().some((args) => args[0] === "api" && args[1] === `repos/${p.repo}/statuses/${sha}`), "status posted on the pushed HEAD");
});

test("a same-name PR from another repository is never ours, even with our head SHA", (t) => {
  const p = shipping(t); const sha = p.commit("A/input.txt", "two");
  put(p.dir, "github.json", JSON.stringify([pr({ number: 7, headRefOid: sha, fork: true, isCrossRepository: true, url: "https://example.test/pr/7" })]));
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /example.test\/pr\/8/);
  assert.equal(creates(p).length, 1);
});

test("pr create says 'already exists' (PR opened between list and create): find again and reuse it", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  put(p.dir, "github.json", JSON.stringify([pr({ headRefOid: "a".repeat(40), stale: true })]));
  const run = p.run("ship", p.args, { env: { ...p.env, FAKE_GH_RACE: "1" } });
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /example.test\/pr\/1\b/);
  assert.equal(creates(p).length, 1);
});

test("an untracked file refuses the ship (exit 2), names the file and says how to fix it", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  put(p.wt, "scratch/untracked.txt", "x");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 2); assert.match(run.stderr, /scratch\/untracked\.txt/);
  assert.match(run.stderr, /commit/); assert.match(run.stderr, /\.gitignore/);
  assert.equal(p.calls().length, 0);
});
