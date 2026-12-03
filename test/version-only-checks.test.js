// #445 part 2a: a true version-only head carries green required checks, with one final read before each merge.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train, VERSION_FILES, ROOT } = require("./helpers/merge-train");
const { gitIn } = require("./helpers/project");
const { put, read } = require("./helpers/ship");
const { save } = require("../scripts/ship/status");

const TIMEOUT = { timeout: 180000 };
const REQUIRED = ["ci/test"];
const ci = (name, bucket) => ({ name, state: bucket.toUpperCase(), bucket });
const green = [ci(REQUIRED[0], "pass")], pending = [ci(REQUIRED[0], "pending")];
const say = (run) => `${run.stdout}\n${run.stderr}`;
const checksCalls = (p, number = 1) => p.calls().filter((args) => args[0] === "pr" && args[1] === "checks" && args[2] === String(number));
const versionParent = (...args) => require("../scripts/ship/merge-gate").versionParent(...args);

// Delegate to the existing fake gh, replacing only the checks response on successive reads of each PR.
// A read past a scenario's last response is unread, so an accidental CI loop ends deterministically.
function route(p, responses) {
  const script = path.join(p.dir, "checks router.js");
  fs.writeFileSync(script, `const fs = require('node:fs');
const args = process.argv.slice(2), file = process.env.FAKE_GH_FILE;
if (args[0] === 'pr' && args[1] === 'checks') {
  const calls = fs.existsSync(file + '.calls') ? fs.readFileSync(file + '.calls', 'utf8').trim().split('\\n').filter(Boolean).map(JSON.parse) : [];
  const seen = calls.filter((one) => one[0] === 'pr' && one[1] === 'checks' && one[2] === args[2]).length;
  const response = (${JSON.stringify(responses)})[args[2]]?.[seen];
  fs.writeFileSync(file + '.checks', response ? JSON.stringify({ [args[2]]: response }) : 'unread checks');
}
require(${JSON.stringify(path.join(ROOT, "test/helpers/fake-gh.js"))});
`);
  p.env.TRICKSTER_GH = script;
  // Only the CI polling delay is accelerated. The file records whether publish waited at all.
  const preload = path.join(p.dir, "fast checks.js");
  fs.writeFileSync(preload, `const fs = require('node:fs'), timer = global.setTimeout;
global.setTimeout = (done, ms, ...args) => {
  if (ms === 15000) { fs.appendFileSync(process.env.FAKE_GH_FILE + '.waits', 'wait\\n'); ms = 0; }
  return timer(done, ms, ...args);
};
`);
  p.env.NODE_OPTIONS = `${p.env.NODE_OPTIONS || ""} --require ${JSON.stringify(preload)}`.trim();
}

const fixture = (t, prs = [{}], extra = {}) => train(t, prs, { dev: true, prGate: { requiredChecks: REQUIRED }, ...extra });
const waits = (p) => fs.existsSync(`${p.file}.waits`) ? fs.readFileSync(`${p.file}.waits`, "utf8").trim().split("\n").length : 0;
function commit(p, files, parent = p.heads[0]) {
  gitIn(p.wt, "checkout", "-q", "--detach", parent);
  for (const [file, text] of Object.entries(files)) put(p.wt, file, typeof text === "string" ? text : `${JSON.stringify(text)}\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Version with test changes");
  return gitIn(p.wt, "rev-parse", "HEAD").trim();
}

test("a dev version-only head merges with its parent's required check still pending, including the final read", TIMEOUT, (t) => {
  const p = fixture(t);
  route(p, { 1: [green, pending, pending] });
  const run = p.merge();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.equal(versionParent(p.wt, p.merges()[0].head), p.heads[0]);
  assert.equal(checksCalls(p).length, 3, "ready, publish, final: no second CI loop");
  assert.equal(waits(p), 0);
});

test("publish refuses any red or cancelled head check even with a carried pending required check", TIMEOUT, async (t) => {
  for (const bucket of ["fail", "cancel"]) await t.test(bucket, TIMEOUT, (t) => {
    const p = fixture(t);
    route(p, { 1: [green, [...pending, ci("optional/lint", bucket)]] });
    const run = p.merge();
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), new RegExp(`optional/lint ${bucket}`));
    assert.deepEqual(p.states(), { 1: "OPEN" });
    assert.equal(waits(p), 0, "red is refused immediately");
  });
});

test("the final single-PR read refuses a head that turned red after publish", TIMEOUT, (t) => {
  const p = fixture(t);
  route(p, { 1: [green, pending, [...pending, ci("optional/lint", "fail")]] });
  const run = p.merge();
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /optional\/lint fail/);
  assert.deepEqual(p.states(), { 1: "OPEN" });
  assert.equal(waits(p), 0);
});

test("publish waits until a carried required check is listed on the fresh version head, then merges while it is pending", TIMEOUT, (t) => {
  const p = fixture(t);
  route(p, { 1: [green, [], pending, pending] });
  const run = p.merge();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.equal(checksCalls(p).length, 4);
  assert.equal(waits(p), 1);
});

// Direct publish exercises guards that ready() normally rejects before the version commit is built.
async function publish(t, p, head, before) {
  const previous = Object.fromEntries(Object.keys(p.env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, p.env);
  t.after(() => { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const timer = global.setTimeout;
  let slept = 0;
  t.mock.method(global, "setTimeout", (done, ms, ...args) => {
    if (ms === 15000) { slept += 1; ms = 0; }
    return timer(done, ms, ...args);
  });
  const { context, baseGate } = require("../scripts/ship/context");
  const ctx = context(p.wt), gate = baseGate(p.wt, "main");
  const result = await require("../scripts/ship/dev-release").publish(ctx, gate, p.repo, read(p.file)[0], { head, version: "0.1.3-dev.1", before });
  assert.equal(result, head);
  return slept;
}

test("a commit changing a non-version file still waits for its own required check", TIMEOUT, async (t) => {
  const p = fixture(t);
  const head = commit(p, { "A/extra.txt": "new code\n" });
  route(p, { 1: [pending, green] });
  assert.equal(await publish(t, p, head, { checks: green }), 1);
  assert.equal(checksCalls(p).length, 2);
  assert.equal(versionParent(p.wt, head), null);
});

test("a version-only commit whose parent was not green still waits", TIMEOUT, async (t) => {
  const p = fixture(t);
  const head = commit(p, { "package.json": { name: "shop", version: "0.1.3-dev.1" } });
  route(p, { 1: [pending, green] });
  assert.equal(await publish(t, p, head, { checks: pending }), 1);
  assert.equal(checksCalls(p).length, 2);
  assert.equal(versionParent(p.wt, head), p.heads[0]);
});

test("version plus scripts changes neither carry checks nor reuse the parent's green lanes", TIMEOUT, async (t) => {
  const p = fixture(t);
  save({ trust: p.trust }, p.heads[0], p.config.lanes.filter((lane) => lane.name === "A"));
  const head = commit(p, { "package.json": { name: "shop", version: "0.1.3-dev.1", scripts: { test: "node changed.js" } } });
  route(p, { 1: [pending, green] });
  assert.equal(await publish(t, p, head, { checks: green }), 1);
  assert.equal(checksCalls(p).length, 2, "the altered scripts require a settled head");
  const { context, baseGate } = require("../scripts/ship/context");
  await require("../scripts/ship/merge-gate").localGate(context(p.wt), baseGate(p.wt, "main"), { ...read(p.file)[0], headRefOid: head }, { local: true });
  assert.deepEqual(p.ran().sort(), ["A", "B"]);
  assert.equal(versionParent(p.wt, head), null);
});

test("versionParent compares parsed JSON deeply, rejects unread JSON and requires one parent and only version files", TIMEOUT, (t) => {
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

test("versionParent refuses a version file that is not a plain file on either side", TIMEOUT, (t) => {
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

test("refusal carries only named pending requirements and still refuses red, cancelled, missing and unread checks", TIMEOUT, () => {
  const { refusal } = require("../scripts/ship/pr-checks");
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

test("the train carries its version commit's pending check through its final read", TIMEOUT, (t) => {
  const p = fixture(t, [{}, {}]);
  route(p, { 1: [green, green], 2: [green, pending, pending] });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
  assert.equal(checksCalls(p, 1).length, 2);
  assert.equal(checksCalls(p, 2).length, 3);
  assert.equal(waits(p), 0);
});

test("the train leaves out a PR whose checks turned red after its gate, then re-gates and merges the later members", TIMEOUT, (t) => {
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
