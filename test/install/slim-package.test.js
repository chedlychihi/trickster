// early: checks that no shipped text names a file left out of the package
// #1172 part A (docs/specs/workflow-gaps-run-22-12.md, Test plan "Journey slim-package"): an install fetches only the package's
// folders. The folder list is what setup and update write as `sparsePaths`; the repair of update from chat passes `--sparse`.
// Fake `claude` only (test/helpers/fake-claude.js); temp projects with spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, PIN, ROOT, gitIn, minimalConfig, copyTree, DEV_CHANNEL } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { OWNER } = require(path.join(ROOT, "hooks", "pinned.js"));
const { PARTS } = require(path.join(ROOT, "scripts", "install", "source.js"));
const { prepareSettings, SETTINGS } = require(path.join(ROOT, "scripts", "install", "plugin-settings.js"));

const FAKE = path.join(__dirname, "..", "helpers", "fake-claude.js");
const FOLDERS = [".claude-plugin", "agents", "bin", "hooks", "rules", "scripts", "skills"];
const CLI = path.join(ROOT, "bin", "trickster.js");
const temp = (t, prefix = "trickster slim é ü ") => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const sourceOf = (top) => read(path.join(top, SETTINGS)).extraKnownMarketplaces.trickster.source;
const node = (cli, args, cwd) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 100000 });

/** The folders setup writes for a new project on `channel` */
function written(t, channel) {
  const top = temp(t);
  prepareSettings(top, PIN, channel)();
  return sourceOf(top).sparsePaths;
}

for (const channel of ["stable", "dev"]) {
  test(`setup writes the package's folders as sparsePaths beside the ref on channel ${channel}`, { timeout: 120000 }, (t) => {
    assert.deepEqual([...(written(t, channel) || [])].sort(), FOLDERS);
  });
}

test("the folder list is the folders of PARTS and the frozen literal list", { timeout: 120000 }, (t) => {
  const folders = PARTS.filter((part) => fs.statSync(path.join(ROOT, part)).isDirectory()).sort();
  assert.deepEqual(folders, FOLDERS, "PARTS holds the frozen folders");
  assert.deepEqual([...(written(t, "stable") || [])].sort(), folders);
});

test("update writes the folders into a project's settings", { timeout: 120000 }, (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const done = node(CLI, ["update", "--source", sourceRepo(t).dir], p.wt);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.deepEqual([...(sourceOf(p.wt).sparsePaths || [])].sort(), FOLDERS);
});

test("a tree checked out by the folders runs doctor and story list and holds no test/, docs/ or dashboard-src/", { timeout: 120000 }, (t) => {
  const folders = written(t, "stable");
  assert.ok(Array.isArray(folders) && folders.length, "settings name the folders to fetch");
  // what a cone-mode sparse checkout holds: the named folders and every root file
  const tree = temp(t, "trickster tree é ü ");
  const tracked = gitIn(ROOT, "ls-files", "-z").split("\0").filter(Boolean);
  for (const name of tracked.filter((file) => !file.includes("/"))) fs.copyFileSync(path.join(ROOT, name), path.join(tree, name));
  for (const folder of folders) copyTree(path.join(ROOT, folder), path.join(tree, folder));
  for (const gone of ["test", "docs", "dashboard-src"]) assert.equal(fs.existsSync(path.join(tree, gone)), false, gone);
  const p = project(t);
  for (const args of [["doctor"], ["story", "list"]]) {
    const done = node(path.join(tree, "bin", "trickster.js"), args, p.wt);
    assert.doesNotMatch(done.stdout + done.stderr, /Cannot find module|MODULE_NOT_FOUND|ENOENT/, args.join(" "));
    if (args[0] === "story") assert.equal(done.status, 0, done.stderr);
  }
});

// ---------- shipped texts stand without unshipped docs

/** The `docs/…md` files a text names that no install holds: URLs, folders, globs, placeholders and the user's own docs pass */
const unshipped = (text) => [...String(text).replace(/https?:\/\/[^\s)`"']+/g, " ").matchAll(/\bdocs\/[\w./<>*-]*\.md\b/g)].map((one) => one[0])
  .filter((file) => !/[<>*]/.test(file) && !file.startsWith("docs/rules/") && !["docs/parity.md", "docs/architecture.md"].includes(file));
const markdown = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? markdown(path.join(dir, one.name)) : one.name.endsWith(".md") ? [path.join(dir, one.name)] : []));

test("the check of shipped texts passes URLs, folders, placeholders and the user's own docs", { timeout: 120000 }, () => {
  assert.deepEqual(unshipped("see https://github.com/x/y/blob/main/docs/onboarding.md, docs/specs/, docs/specs/<feature>.md, docs/changes/**, docs/rules/taste.md, docs/parity.md, docs/architecture.md"), []);
  assert.deepEqual(unshipped("see (docs/specs/ux-round.md, story #892)"), ["docs/specs/ux-round.md"]);
});

test("no agents/, skills/ or rules/ text names a docs/ file the package does not ship", { timeout: 120000 }, () => {
  const found = ["agents", "skills", "rules"].flatMap((folder) => markdown(path.join(ROOT, folder)))
    .flatMap((file) => unshipped(fs.readFileSync(file, "utf8")).map((named) => `${path.relative(ROOT, file).replace(/\\/g, "/")}: ${named}`));
  assert.deepEqual(found, []);
});

test("trickster init names the onboarding guide by its GitHub URL", { timeout: 120000 }, (t) => {
  assert.match(node(CLI, ["init"], temp(t)).stderr, /https:\/\/github\.com\/\S+docs\/onboarding\.md/);
});

// ---------- the repair of update from chat

/** update from chat with a fake claude; `moves` false runs the repair (remove, add, install) */
function chat(t, { moves = false, dev = false, fail = "", local = null, shared = null } = {}) {
  const p = project(t, { config: minimalConfig(dev ? { channel: "dev" } : {}) });
  if (shared !== null) { fs.mkdirSync(path.join(p.main, ".claude"), { recursive: true }); fs.writeFileSync(path.join(p.main, SETTINGS), shared); }
  if (local !== null) { fs.mkdirSync(path.join(p.main, ".claude"), { recursive: true }); fs.writeFileSync(path.join(p.main, ".claude", "settings.local.json"), local); }
  const home = temp(t);
  const files = { log: path.join(home, "calls.jsonl"), state: path.join(home, "state.json"), records: path.join(home, ".claude", "plugins", "installed_plugins.json") };
  fs.writeFileSync(files.state, JSON.stringify({ version: "0.0.1", target: PIN, moves }));
  fs.writeFileSync(files.log, "");
  fs.mkdirSync(path.dirname(files.records), { recursive: true });
  fs.writeFileSync(files.records, JSON.stringify({ version: 2, plugins: { "trickster@trickster": [{ scope: dev ? "local" : "project", projectPath: p.main, version: "0.0.1" }] } }));
  const env = { TRICKSTER_SOURCE: require("../helpers/dev-pin").tagRepo(t, [`v${PIN}`]), FAKE_CLAUDE_RECORDS: files.records, FAKE_CLAUDE_LOG: files.log, FAKE_CLAUDE_STATE: files.state, FAKE_CLAUDE_SETTINGS: path.join(p.main, SETTINGS), FAKE_CLAUDE_FAIL: fail };
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const said = [];
  const updates = [];
  const { updateFromChat } = require(path.join(ROOT, "scripts", "install", "plugin-update.js"));
  const code = updateFromChat(p.main, { version: PIN, claude: [process.execPath, FAKE], home, runUpdate: () => { updates.push(1); return 0; }, out: (line) => said.push(line) });
  const calls = fs.readFileSync(files.log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line).args).filter((args) => args[1] !== "list");
  return { p, code, said, updates, calls, adds: calls.filter((args) => args[2] === "add") };
}
const sparseOf = (args) => (args.includes("--sparse") ? args.slice(args.indexOf("--sparse") + 1).filter((one) => !one.startsWith("-") && one !== "project" && one !== "local").sort() : null);

for (const dev of [false, true]) {
  test(`the repair registers the marketplace with --sparse and the folders on channel ${dev ? "dev" : "stable"}`, { timeout: 120000 }, (t) => {
    const c = chat(t, { dev });
    assert.equal(c.adds.length, 1, JSON.stringify(c.calls));
    assert.deepEqual(sparseOf(c.adds[0]), FOLDERS);
  });
}

test("update from chat keeps the project's own deny rules, in order, with every other key (#1369)", { timeout: 120000 }, (t) => {
  const own = ["git * --no-verify*", "git commit * -n", "git commit * -n *", "*approvals.json*"].flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`]);
  const c = chat(t, { shared: JSON.stringify({ model: "x", permissions: { deny: ["Bash(curl:*)", ...own] } }) });
  assert.equal(c.code, 0, c.said.join(" | "));
  const settings = read(path.join(c.p.main, SETTINGS));
  assert.deepEqual(settings.permissions.deny.slice(0, own.length + 1), ["Bash(curl:*)", ...own]);
  assert.equal(settings.model, "x");
});

test("a claude that refuses the folders gets the full package",{ timeout: 120000 }, (t) => {
  const c = chat(t, { fail: "sparse" });
  assert.equal(c.code, 0, c.said.join(" | "));
  assert.deepEqual(c.adds.map((args) => args.includes("--sparse")), [true, false]);
  assert.deepEqual(c.calls.at(-1), ["plugin", "install", "trickster@trickster", "--scope", "project"]);
  assert.equal(c.updates.length, 1);
});

test("when the add fails both ways after the remove, the settings come back and the two commands are printed", { timeout: 120000 }, (t) => {
  const c = chat(t, { fail: "add" });
  assert.notEqual(c.code, 0);
  const settings = read(path.join(c.p.main, SETTINGS));
  assert.equal(settings.extraKnownMarketplaces?.trickster?.source?.ref, "stable", "the marketplace is declared again");
  assert.equal(settings.enabledPlugins?.["trickster@trickster"], true);
  const said = c.said.filter((line) => !/^(ok|FAIL)\s/.test(line)).join("\n");
  assert.ok(said.includes(`claude plugin marketplace add ${OWNER}/trickster#stable --scope project --sparse `), said);
  assert.ok(said.includes("claude plugin install trickster@trickster --scope project"), said);
});

test("a failed add on the dev channel puts settings.local.json back to the exact text", { timeout: 120000 }, (t) => {
  const text = '{ "enabledPlugins": {"trickster@trickster": true},\n\n  "mine é": 1 }\n';
  const c = chat(t, { dev: true, fail: "add", local: text });
  assert.notEqual(c.code, 0);
  assert.equal(fs.readFileSync(path.join(c.p.main, ".claude", "settings.local.json"), "utf8"), text);
});

test("when the install fails after the add, the settings text read before the remove comes back", { timeout: 120000 }, (t) => {
  const c = chat(t, { fail: "install" });
  assert.notEqual(c.code, 0);
  assert.equal(sourceOf(c.p.main).ref, "stable");
  assert.ok(c.said.some((line) => line.startsWith("claude plugin marketplace add ")), c.said.join(" | "));
});

test("a healthy full install is never removed", { timeout: 120000 }, (t) => {
  const c = chat(t, { moves: true });
  assert.equal(c.code, 0, c.said.join(" | "));
  assert.equal(c.calls.some((args) => args.includes("remove") || args.includes("add")), false, JSON.stringify(c.calls));
});
