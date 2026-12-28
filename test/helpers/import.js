const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, copyTree, gitIn } = require("./project");
const { record } = require(path.join(ROOT, "scripts/lanes/approval.js"));
const { trustDir } = require(path.join(ROOT, "scripts/lib/main-checkout.js"));

const extensions = [{ kind: "importer", name: "old-workflow", module: "tools/import/old-workflow.js" }];
const config = (extra = {}) => minimalConfig({ extensions, branches: { base: "main" }, prGate: { status: "earlier checks" }, ...extra });
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const put = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value)); };

function setup(p, root = p.main, letter = "a") {
  const old = path.join(root, "old-workflow");
  copyTree(path.join(ROOT, "test/fixtures/old-workflow"), old);
  const module = path.join(root, "tools/import/old-workflow.js");
  fs.mkdirSync(path.dirname(module), { recursive: true });
  fs.copyFileSync(path.join(ROOT, "test/fixtures/importers/old-workflow.js"), module);
  const data = read(path.join(old, "state.json"));
  data.cloneId = letter;
  const at = new Date().toISOString();
  const prBody = path.join(old, "pr-body.md");
  fs.writeFileSync(prBody, "## Changes\nKeep the change.\n");
  data.handoffs = [{ id: 7, status: "DONE", branch: "feature/x", worktree: p.wt, prBody, tests: "2/2", at }];
  data.worktrees = [{ story: 7, path: p.wt, branch: "feature/x", agent: { pid: process.pid, role: "builder", since: at, agentId: "old-agent" } }];
  data.shipQueue = [{ id: "old-merge", pid: process.pid, branch: "feature/x", at, phase: "merging", pr: 19 }];
  put(path.join(old, "state.json"), data);
  return { old, data, module };
}

function fixture(t, extra = {}) {
  const p = project(t, { config: config(extra) });
  Object.assign(p, setup(p));
  p.state = path.join(p.main, extra.state?.dir || ".trickster");
  p.queue = path.join(p.main, ".git/trickster/ship-queue.json");
  p.run = (args, cwd = p.main, env = process.env) => spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), ...args], {
    cwd, env, encoding: "utf8", shell: false, windowsHide: true, timeout: 30000,
  });
  p.import = (...args) => p.run(["import", "--from", "old-workflow", ...args]);
  return p;
}

function snapshot(dir) {
  if (!fs.existsSync(dir)) return null;
  return Object.fromEntries(fs.readdirSync(dir).sort().map((name) => {
    const file = path.join(dir, name);
    return [name, fs.statSync(file).isDirectory() ? snapshot(file) : { bytes: fs.readFileSync(file).toString("base64"), mtime: fs.statSync(file).mtimeMs }];
  }));
}
function ok(ran) { require("node:assert/strict").equal(ran.status, 0, ran.stderr || ran.error?.message); return ran.stdout; }
/** An origin holding PR #19 of feature/old-change, green under the imported status context, and the env of a fake gh */
function openImportedPr(p) {
  // a project without a lane merges nothing (#1193): one lane on the base, approved in this clone
  const lane = { name: "unit", command: "node --version", files: ["**"] };
  put(path.join(p.main, "trickster.config.json"), { ...read(path.join(p.main, "trickster.config.json")), lanes: [lane], prGate: { ...read(path.join(p.main, "trickster.config.json")).prGate, profiles: { standard: { review: "none" } } } }); // #1307: about the import, not the review
  p.git("commit", "-qm", "a lane", "trickster.config.json");
  record(trustDir(p.main), lane.command);
  const remote = path.join(p.dir, "remote.git");
  gitIn(p.dir, "init", "--bare", "-q", remote);
  p.git("remote", "add", "origin", remote);
  p.git("push", "-q", "origin", "main");
  p.git("config", `url.${remote}.insteadOf`, "https://github.com/example/project.git");
  p.git("remote", "set-url", "origin", "https://github.com/example/project.git");
  const gh = path.join(p.dir, "github.json");
  // The imported fact names a real "Tests first:" commit, with code after it: merge counts tests-first again (#671)
  p.git("switch", "-q", "-c", "feature/old-change");
  fs.mkdirSync(path.join(p.main, "test"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "test/old.test.js"), "// old\n");
  p.git("add", "test/old.test.js"); p.git("commit", "-qm", "Tests first: earlier change (failing)");
  p.data.facts.find((fact) => fact.kind === "tests-written").data.commit = p.git("rev-parse", "HEAD").trim();
  fs.mkdirSync(path.join(p.main, "src"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "src/old.js"), "// old\n");
  p.git("add", "src/old.js"); p.git("commit", "-qm", "earlier change");
  const head = p.git("rev-parse", "HEAD").trim();
  p.git("switch", "-q", "main");
  put(path.join(p.old, "state.json"), p.data);
  p.git("push", "-q", "origin", `${head}:refs/pull/19/head`);
  put(gh, [{ number: 19, state: "OPEN", title: "Earlier change", body: "## Changes\nKeep it.\n", headRefName: "feature/old-change", headRefOid: head, baseRefName: "main" }]);
  put(`${gh}.statuses`, { [head]: [{ context: "earlier checks", state: "success" }] });
  const env = { ...process.env, TRICKSTER_GH: path.join(__dirname, "fake-gh.js"), FAKE_GH_FILE: gh };
  return { gh, env };
}

module.exports = { openImportedPr, fixture, setup, config, read, put, snapshot, ok };
