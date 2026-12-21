// #445 part 2a, part 2 (#708): see version-only-checks.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { train, VERSION_FILES } = require("../helpers/merge-train");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/ship");
const { REQUIRED, ci, green, pending, say, checksCalls, versionParent, route, fixture, waits, commit, publish } = require("../helpers/version-only");


test("version plus scripts changes neither carry checks nor reuse the parent's green lanes", { timeout: 180000 }, async (t) => {
  const p = fixture(t);
  require("../helpers/saved-green").savedGreen(p, p.heads[0], ["A"]);
  const head = commit(p, { "package.json": { name: "shop", version: "0.1.3-dev.1", scripts: { test: "node changed.js" } } });
  route(p, { 1: [pending, green] });
  assert.equal(await publish(t, p, head, { checks: green }), 1);
  assert.equal(checksCalls(p).length, 2, "the altered scripts require a settled head");
  const { context, baseGate } = require("../../scripts/ship/context");
  await require("../../scripts/ship/merge-gate").localGate(context(p.wt), baseGate(p.wt, "main"), { ...read(p.file)[0], headRefOid: head }, { local: true });
  assert.deepEqual(p.ran().sort(), ["A", "B"]);
  assert.equal(versionParent(p.wt, head), null);
});

test("versionParent compares parsed JSON deeply, rejects unread JSON and requires one parent and only version files", { timeout: 180000 }, (t) => {
  const p = fixture(t);
  const parent = commit(p, Object.fromEntries(VERSION_FILES.map((file) => [file, { version: "old", nested: { a: 1, b: [2, 3] } }])));
  const head = commit(p, Object.fromEntries(VERSION_FILES.map((file) => [file, { nested: { b: [2, 3], a: 1 }, version: "new" }])), parent);
  assert.equal(versionParent(p.wt, head), parent, "JSON key order is immaterial");
  const only = commit(p, { "package.json": { nested: { a: 1, b: [2, 3] }, version: "new" } }, parent);
  assert.equal(versionParent(p.wt, only), parent, "one version file can change");
  for (const files of [{ "package.json": "{" }, { "package.json": { version: "new", nested: { a: 2, b: [2, 3] } } }, { "notes.txt": "extra" }]) {
    assert.equal(versionParent(p.wt, commit(p, files, parent)), null);
  }
  const broken = commit(p, { "package.json": "{" }, parent);
  assert.equal(versionParent(p.wt, commit(p, { "package.json": { version: "new" } }, broken)), null, "unread parent JSON");
  const empty = gitIn(p.wt, "commit-tree", `${head}^{tree}`, "-p", head, "-m", "empty").trim();
  const merge = gitIn(p.wt, "commit-tree", `${head}^{tree}`, "-p", head, "-p", p.heads[0], "-m", "merge").trim();
  const root = gitIn(p.wt, "commit-tree", `${head}^{tree}`, "-m", "root").trim();
  for (const sha of [empty, merge, root]) assert.equal(versionParent(p.wt, sha), null);
});

test("versionParent refuses a version file that is not a plain file on either side", { timeout: 180000 }, (t) => {
  const p = fixture(t);
  const plain = commit(p, { "package.json": { name: "shop", version: "old" } });
  put(p.wt, "link.txt", '{"name":"shop","version":"new"}');
  const blob = gitIn(p.wt, "hash-object", "-w", "link.txt").trim();
  gitIn(p.wt, "update-index", "--cacheinfo", `120000,${blob},package.json`);
  const link = gitIn(p.wt, "commit-tree", gitIn(p.wt, "write-tree").trim(), "-p", plain, "-m", "link").trim();
  const back = gitIn(p.wt, "commit-tree", `${plain}^{tree}`, "-p", link, "-m", "back").trim();
  assert.equal(versionParent(p.wt, link), null);
  assert.equal(versionParent(p.wt, back), null);
});

test("refusal carries only named pending requirements and still refuses red, cancelled, missing and unread checks", { timeout: 180000 }, () => {
  const { refusal } = require("../../scripts/ship/pr-checks");
  const options = { anyRed: true, parentGreen: REQUIRED };
  assert.equal(refusal({ checks: pending }, REQUIRED, options), null);
  assert.match(refusal({ checks: pending }, REQUIRED), /pending/);
  assert.match(refusal({ checks: pending }, REQUIRED, { ...options, parentGreen: ["other"] }), /pending/);
  for (const bucket of ["fail", "cancel", "unknown"]) {
    assert.ok(refusal({ checks: [...pending, ci(REQUIRED[0], bucket)] }, REQUIRED, options));
  }
  for (const bucket of ["fail", "cancel"]) assert.match(refusal({ checks: [...pending, ci("optional", bucket)] }, REQUIRED, options), /optional/);
  assert.match(refusal({ checks: [] }, REQUIRED, options), /missing/);
  assert.match(refusal({ error: "offline" }, REQUIRED, options), /not read/);
});

test("the train carries its version commit's pending check through its final read", { timeout: 180000 }, (t) => {
  const p = fixture(t, [{}, {}]);
  route(p, { 1: [green, green], 2: [green, pending, pending] });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
  assert.equal(checksCalls(p, 1).length, 2);
  assert.equal(checksCalls(p, 2).length, 3);
  assert.equal(waits(p), 0);
});

test("the train leaves out a PR whose checks turned red after its gate, then re-gates and merges the later members", { timeout: 180000 }, (t) => {
  const p = fixture(t, [{}, {}, {}], { dev: false });
  route(p, { 1: [green, green], 2: [green, [ci("optional/lint", "fail"), ...green]], 3: [green, green] });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN", 3: "MERGED" }, say(run));
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0], p.heads[2]]);
  assert.match(say(run), /PR #2 left the train: .*optional\/lint fail/);
  assert.match(say(run), /Needs you: PR #2 is red in the merge train/);
  assert.equal(p.facts("red").some((one) => String(one.story) === "2"), true);
  assert.equal(p.facts("merged").some((one) => String(one.story) === "2"), false);
  assert.equal(say(run).match(/^Merge gate: PR #3 at /gm).length, 2, "PR #3 is gated again without PR #2");
});
