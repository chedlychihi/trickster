// Story #1357: on a branch `doctor --audit` is red only for what the branch added since its merge base.
// Each case is a throwaway project.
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

/** main (and origin/main) holds src/old.js with one silent catch and `base`; the checkout is on feature/y */
function branch(t, { onOrigin = true, base = {} } = {}) {
  const p = template.copy(t);
  const put = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(p.main, name)), { recursive: true });
    fs.writeFileSync(path.join(p.main, name), text);
  };
  const commit = (message) => { p.git("add", "-A"); p.git("commit", "-q", "-m", message); };
  put("src/old.js", HEAD + SILENT);
  for (const [name, text] of Object.entries(base)) put(name, text);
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

// One already red measure of each kind that has no smell count: [file, its text at a size, base files beside it, the finding]
const MEASURES = {
  "an over-limit doc": ["docs/long.md", (n) => "line\n".repeat(800 + n), {}, /docs\/long\.md: \d+ lines/],
  "a rule file over its size": ["docs/rules/big.md", (n) => `${"x".repeat(16000 + n * 100)}\n`, {}, /docs\/rules\/big\.md: new doc over/],
  "a budget": ["agents/a.md", (n) => `---\nname: a\ndescription: ${"d".repeat(20 + n)}\n---\n`,
    { ".trickster-baselines/budgets.json": `{ "text": { "sessionChars.descriptions": 1 } }\n` }, /sessionChars\.descriptions: \d+, ceiling 1/],
};
for (const [name, [file, at, extra, finding]] of Object.entries(MEASURES)) {
  test(`${name} that grows is the branch's finding; one that shrinks and stays over is older`, { timeout: 180000 }, (t) => {
    const { put, run } = branch(t, { base: { ...extra, [file]: at(10) } });
    put(file, at(20));
    const grown = run();
    assert.equal(grown.status, 1, grown.stdout + grown.stderr);
    assert.match(grown.stdout, finding);
    put(file, at(5));
    const shrunk = run();
    assert.equal(shrunk.status, 0, shrunk.stdout + shrunk.stderr);
    assert.match(shrunk.stdout, /older findings?, none from this branch/);
  });
}

test("a renamed file keeps its older finding older", { timeout: 120000 }, (t) => {
  const { p, commit, run } = branch(t);
  p.git("mv", "src/old.js", "src/moved.js");
  commit("moved");
  const out = run();
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /1 older finding, none from this branch/);
});

test("the merge gate counts a grown over-limit doc as one finding, as the base has", { timeout: 120000 }, async (t) => {
  const { p, put, commit } = branch(t, { base: { "docs/long.md": "line\n".repeat(810) } });
  put("docs/long.md", "line\n".repeat(900));
  commit("grown");
  const { loadConfig } = require("../../scripts/lib/config");
  const { auditChanged } = require("../../scripts/ship/merge-gate");
  const out = await auditChanged({ root: p.main, trust: {} }, { config: loadConfig(p.main) }, { dir: p.main, base: "main", files: ["docs/long.md"] });
  assert.deepEqual(out.blocked, []);
  assert.ok(out.notes.includes("docs/long.md"), out.notes.join(", "));
});
