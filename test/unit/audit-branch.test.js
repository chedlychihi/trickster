// Story #1357: on a branch `doctor --audit` is red only for what the branch added since its merge base; the merge
// gate's audit also sees a count that rose in an already red file. Each case is a throwaway project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, projectTemplate, minimalConfig } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const HEAD = "// a fixture script\n";
const SILENT = "try { a(); } catch {}\n";
const template = projectTemplate({ config: minimalConfig({ runtime: { scanRoots: ["src"] }, branches: { base: "main", live: "main" } }) });
test.after(() => template.dispose());

/** main (and origin/main) holds src/old.js with one silent catch; the checkout is on feature/y */
function branch(t, { onOrigin = true } = {}) {
  const p = template.copy(t);
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(p.main, name)), { recursive: true });
    fs.writeFileSync(path.join(p.main, name), text);
  };
  const commit = (message) => { p.git("add", "-A"); p.git("commit", "-q", "-m", message); };
  put("src/old.js", HEAD + SILENT);
  commit("old finding");
  if (onOrigin) p.git("update-ref", "refs/remotes/origin/main", "HEAD");
  p.git("switch", "-q", "-c", "feature/y");
  const run = (...args) => spawnSync(process.execPath, [CLI, "doctor", "--audit", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  return { p, put, commit, run };
}

test("a branch with no new finding exits 0 and counts the older ones", { timeout: 120000 }, (t) => {
  const { put, commit, run } = branch(t);
  put("src/fine.js", `${HEAD}module.exports = 1;\n`);
  commit("fine");
  const out = run();
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /1 older finding, none from this branch: trickster doctor --audit --all/);
  assert.doesNotMatch(out.stdout, /src\/old\.js/);
});

test("a branch that adds a finding, not yet committed, exits 1 and names only that one", { timeout: 120000 }, (t) => {
  const { put, run } = branch(t);
  put("src/new.js", HEAD + SILENT);
  const out = run();
  assert.equal(out.status, 1, out.stdout + out.stderr);
  assert.match(out.stdout, /src\/new\.js: 1 silent-catch/);
  assert.doesNotMatch(out.stdout, /src\/old\.js/);
});

test("a count that rose in an already red file is the branch's finding", { timeout: 120000 }, (t) => {
  const { put, commit, run } = branch(t);
  put("src/old.js", HEAD + SILENT + SILENT);
  commit("one more");
  const out = run();
  assert.equal(out.status, 1, out.stdout + out.stderr);
  assert.match(out.stdout, /src\/old\.js: 2 silent-catch/);
});

test("--all on a branch and a run on main give the full list", { timeout: 120000 }, (t) => {
  const { p, run } = branch(t);
  const all = run("--all");
  p.git("switch", "-q", "main");
  for (const out of [all, run()]) {
    assert.equal(out.status, 1, out.stdout + out.stderr);
    assert.match(out.stdout, /src\/old\.js: 1 silent-catch/);
  }
});

test("a base that cannot be read gives the full list", { timeout: 120000 }, (t) => {
  const { run } = branch(t, { onOrigin: false });
  const out = run();
  assert.equal(out.status, 1, out.stdout + out.stderr);
  assert.match(out.stdout, /src\/old\.js: 1 silent-catch/);
});

test("the merge gate's audit blocks a count that rose over the base's baseline, not one under it", { timeout: 120000 }, async (t) => {
  const { p, put, commit } = branch(t);
  const { loadConfig } = require("../../scripts/lib/config");
  const { auditChanged } = require("../../scripts/ship/merge-gate");
  p.git("switch", "-q", "main");
  put(".trickster-baselines/code-smells.json", `${JSON.stringify({ "src/room.js:silent-catch": 2 })}\n`);
  put("src/room.js", HEAD + SILENT);
  commit("ratchet");
  p.git("update-ref", "refs/remotes/origin/main", "HEAD");
  p.git("switch", "-q", "-C", "feature/y");
  put("src/room.js", HEAD + SILENT + SILENT);
  put("src/old.js", HEAD + SILENT + SILENT);
  commit("more");
  const config = loadConfig(p.main);
  const done = await auditChanged({ root: p.main, config }, { config }, { dir: p.main, base: "main", files: ["src/room.js", "src/old.js"] });
  assert.deepEqual(done.blocked.map((one) => one.file), ["src/old.js"]);
});
