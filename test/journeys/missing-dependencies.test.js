// #1154 (docs/specs/a-checkout-without-node-modules-is-named.md): a check or ship in a checkout where no declared dependency resolves
// stops before any lane with one named line, run reason `dependencies missing`, exit 1 (ship 4). The lanes write a marker file
// (.trickster-count-A/B): the red cases assert it is absent. Guards (pass today): every case the spec says never stops.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { shipping, log, put } = require("../helpers/ship");
const { check, count, seed } = require("../helpers/lanes");

const LINE = /^dependencies missing in this checkout: alpha-lib and the other declared packages do not resolve from .*wt one.*; run npm install here, or link the main checkout's node_modules \(devEnv\.linkDirs\)$/m;
const STOP = /dependencies missing/;
const NODE = (name) => `"${process.execPath}" "${name}.js"`;
const DEPS = { dependencies: { "alpha-lib": "1.0.0", "zeta-lib": "2.0.0" } };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const env = (extra = {}) => { const e = { ...process.env, ...extra }; if (!("NODE_PATH" in extra)) delete e.NODE_PATH; return e; };

/** a shipping project (lanes A and B write their marker) whose branch changes lane A and carries `pkg` as package.json */
function deps(t, { pkg = DEPS, settings = {}, files = { "A/input.txt": "two" }, replay = false } = {}) {
  const p = shipping(t, { check: { replayRedOnBase: replay }, ...settings });
  p.env = env();
  if (replay) put(p.wt, "A.js", "require('node:fs').appendFileSync('.trickster-count-A', 'run\\n'); console.error(\"Error: Cannot find module 'alpha-lib'\"); process.exitCode = 1;");
  if (pkg) put(p.wt, "package.json", typeof pkg === "string" ? pkg : JSON.stringify({ name: "shop", ...pkg }));
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\nnode_modules\n");
  for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "deps");
  p.install = (root = p.wt, name = "alpha-lib") => put(root, `node_modules/${name}/package.json`, `{"name":"${name}"}`);
  return p;
}
const run = (p, args = [], extra = {}) => check(p, args, { env: p.env, ...extra });
const nothingRan = (p) => assert.deepEqual([count(p, "A"), count(p, "B")], [0, 0], "no lane ran: its marker file is absent");
const stopped = (p, done) => {
  assert.equal(done.status, 1, say(done));
  assert.match(done.stderr, LINE, say(done));
  nothingRan(p);
};
/** node_modules as a link whose target is gone (junction on Windows: no privilege; a dir link elsewhere) */
function brokenLink(t, p) {
  const target = path.join(p.dir, "gone target é"), link = path.join(p.wt, "node_modules");
  fs.mkdirSync(target);
  fs.symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
  t.after(() => { for (const one of [link, target]) try { fs.rmSync(one, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  fs.rmSync(target, { recursive: true, force: true });
}

// ---- red: each fails today (the lane runs, the line is missing)
test("check: nothing resolves: the line, no lane, reason `dependencies missing`, no replay on main", { timeout: 60000 }, (t) => {
  const p = deps(t, { replay: true }); seed(p);
  const done = run(p);
  stopped(p, done);
  assert.doesNotMatch(say(done), /replay on main inconclusive/);
  const row = log(p).filter((one) => one.kind === "check").pop();
  assert.equal(row.status, "red", JSON.stringify(row));
  assert.equal(row.reason, "dependencies missing");
  assert.deepEqual(row.lanes, [], "the record lists no lane");
});

test("ship: the line first, then exit 4 (Light check red), nothing pushed", { timeout: 60000 }, (t) => {
  const p = deps(t); seed(p);
  const done = p.run("ship", p.args);
  const text = say(done);
  assert.equal(done.status, 4, text);
  assert.ok(text.search(STOP) >= 0 && text.search(STOP) < text.indexOf("Light check red; fix it and ship again"), `the line comes before the stop: ${text}`);
  nothingRan(p);
  assert.throws(() => gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "--verify", "refs/heads/feature/x"), "no push");
});

test("devDependencies count, and a node lane named by --lane stops", { timeout: 60000 }, (t) => {
  const p = deps(t, { pkg: { devDependencies: { "alpha-lib": "1.0.0" } } }); seed(p);
  stopped(p, run(p));
  stopped(p, run(p, ["--lane", "A"]));
});

test("node_modules a broken link: the line names it", { timeout: 60000 }, (t) => {
  const p = deps(t); seed(p);
  brokenLink(t, p);
  const done = run(p);
  assert.equal(done.status, 1, say(done));
  assert.match(done.stderr, /^dependencies missing in this checkout: .*node_modules here is a broken link, its target is gone/m, say(done));
  nothingRan(p);
});

test("a broken link listed in devEnv.linkDirs: run npm install in the main checkout", { timeout: 60000 }, (t) => {
  const p = deps(t, { settings: { devEnv: { linkDirs: ["node_modules"] } } }); seed(p);
  brokenLink(t, p);
  const done = run(p);
  assert.equal(done.status, 1, say(done));
  assert.match(done.stderr, /^dependencies missing in this checkout: .*its link target is missing: run npm install in the main checkout/m, say(done));
  nothingRan(p);
});

// ---- guards: they pass today and stay green (no stop)
const goes = (p, done, lanes = 1) => {
  assert.equal(done.status, 0, say(done));
  assert.doesNotMatch(say(done), STOP);
  assert.equal(count(p, "A"), lanes, "lane A ran");
};
test("guard: installed here", { timeout: 60000 }, (t) => {
  const p = deps(t); seed(p); p.install();
  goes(p, run(p));
});
test("guard: a parent folder has the package (nested worktree)", { timeout: 60000 }, (t) => {
  const p = deps(t); seed(p); p.install(p.dir);
  goes(p, run(p));
});
test("guard: Yarn PnP (.pnp.cjs) and NODE_PATH", { timeout: 120000 }, (t) => {
  const p = deps(t, { files: { "A/input.txt": "two", ".pnp.cjs": "" } }); seed(p);
  goes(p, run(p));
  const q = deps(t); seed(q);
  goes(q, run(q, [], { env: env({ NODE_PATH: path.join(q.dir, "elsewhere") }) }));
});
test("guard: no dependencies, optional ones only, an unreadable package.json", { timeout: 180000 }, (t) => {
  for (const pkg of [{}, { optionalDependencies: { "alpha-lib": "1.0.0" } }]) { const p = deps(t, { pkg }); seed(p); goes(p, run(p)); }
  const p = deps(t, { pkg: "{ not json" }); seed(p);
  assert.doesNotMatch(say(run(p)), STOP, "the packages gate names it, no stop of ours");
});
test("guard: a lane with no node command, and one that installs itself", { timeout: 120000 }, (t) => {
  const git = [{ name: "A", command: "git --version", files: ["A/**"], cache: true }, { name: "B", command: "git --version", files: ["B/**"], cache: true }];
  const p = deps(t, { settings: { lanes: git } }); seed(p);
  assert.equal(run(p).status, 0); assert.doesNotMatch(say(run(p, ["--lane", "A"])), STOP);
  const lanes = ["A", "B"].map((name) => ({ name, command: `${NODE(name)} npm ci`, files: [`${name}/**`], cache: true }));
  const q = deps(t, { settings: { lanes } }); seed(q);
  goes(q, run(q));
});
test("guard: a docs-only plan, and every lane reused", { timeout: 120000 }, (t) => {
  const p = deps(t, { files: {} }); seed(p);
  gitIn(p.main, "merge", "-q", "--ff-only", "feature/x"); gitIn(p.main, "push", "-q", "origin", "main"); // package.json is on the base: the branch changes only a document
  put(p.wt, "docs/guide.md", "# docs\n"); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "docs");
  const docs = run(p, ["--light"]);
  assert.equal(docs.status, 0, say(docs)); assert.doesNotMatch(say(docs), STOP); assert.match(say(docs), /docs-only plan/); nothingRan(p);
  const q = deps(t); seed(q); q.install();
  goes(q, run(q));
  fs.rmSync(path.join(q.wt, "node_modules"), { recursive: true, force: true });
  const again = run(q);
  assert.equal(again.status, 0, say(again)); assert.doesNotMatch(say(again), STOP);
  assert.equal(count(q, "A"), 1, "reused: lane A did not run again");
});
