// #720 (docs/specs/dev-pin-rewrite.md, Test plan 1-6, 8, 9; row 7 is in test/dev-pin-merge.test.js): `trickster update`
// rewrites the generated CI workflow's pin only on a release move, a --workflow run, a config write or an unsaved
// commit; a dev update leaves a workflow canonical for another saved pin alone. A plain update by a plugin older than
// the clone's pin is refused unless --to names it. Interfaces the tests fix: `update --workflow`, `update --to <v>`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, bareRemote, PIN, ROOT } = require("./helpers/project");
const { sourceRepo } = require("./helpers/source");
const { NEWER, setCurrent, currentOf, devPackage, claudeHome } = require("./helpers/dev-pin");
const { FLOW, configured, setup } = require("./helpers/ci-flow");
const { NAMES } = require("./helpers/ci-clock");
const { generate } = require("../scripts/install/ci-workflow");
const { FORMAT } = require("../scripts/lib/config");

const slow = { timeout: 240000 };
const OLD = "0.0.1-dev.1", A = "a".repeat(40);
const GITHUB = { ci: "github", requiredChecks: NAMES };
const REWROTE = `Rewrote the pin in ${FLOW}: commit it in a PR`;
const left = (held, commit, version) => `${FLOW}: left on the pin of trickster ${held} (commit ${commit.slice(0, 12)}); this clone is on ${version}. To move it: trickster update --workflow, then commit it in a PR`;
const run = (cwd, args, { pkg = ROOT, env = {} } = {}) => {
  const done = spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...env } });
  return { status: done.status, text: `${done.stdout}\n${done.stderr}` };
};
const bytes = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const record = (p, version, commit) => put(path.join(p.main, ".trickster", "pkg", `v${version}.json`), JSON.stringify({ version, commit }));
const commitOf = (p, version) => JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "pkg", `v${version}.json`), "utf8")).commit;
/** What an update must not change when it refuses: the config, the pin files and the saved copies' names */
const state = (p) => JSON.stringify([bytes(p.config)?.toString(), bytes(p.flow)?.toString(), fs.existsSync(path.join(p.main, ".trickster", "pkg")) ? fs.readdirSync(path.join(p.main, ".trickster", "pkg")).sort() : null,
  bytes(path.join(p.main, ".trickster", "pkg", "current.json"))?.toString()]);

/** A dev project (CI on `ci`) after its first update to PIN, committed, then put back on saved pin OLD with the workflow generated for OLD */
function dev(t, ci = GITHUB) {
  const p = project(t, { config: minimalConfig({ trickster: "dev", channel: "dev", branches: { base: "main" }, prGate: ci }) });
  Object.assign(p, { flow: path.join(p.main, FLOW), config: path.join(p.main, "trickster.config.json"), source: sourceRepo(t).dir });
  const first = run(p.main, ["update", "--source", p.source]);
  assert.equal(first.status, 0, first.text);
  p.commit = commitOf(p, PIN);
  record(p, OLD, A);
  setCurrent(p.main, OLD);
  if (ci.ci === "github") put(p.flow, generate(A));
  p.git("add", "-A"); p.git("commit", "-qm", "the project on its saved pin");
  p.update = (...args) => run(p.main, ["update", "--source", p.source, ...args]);
  return p;
}

test("dev update leaves a workflow canonical for another saved pin alone, names the held pin, and leaves git clean", slow, (t) => {
  const p = dev(t);
  fs.utimesSync(p.flow, 1000000000, 1000000000);
  const [before, stamp] = [bytes(p.flow), fs.statSync(p.flow).mtimeMs];
  const done = p.update();
  assert.equal(done.status, 0, done.text);
  assert.ok(done.text.includes(left(OLD, A, PIN)), done.text);
  assert.ok(!done.text.includes(REWROTE), done.text);
  assert.ok(bytes(p.flow).equals(before), "the workflow's bytes");
  assert.equal(fs.statSync(p.flow).mtimeMs, stamp, "the workflow's time stamp");
  assert.equal(p.git("status", "--porcelain").trim(), "");
});

test("release update from a saved pin rewrites the workflow to the new version's commit, as today", slow, (t) => {
  const p = project(t, { config: minimalConfig({ version: FORMAT, trickster: "0.0.1", branches: { base: "main" }, prGate: GITHUB }) });
  const flow = path.join(p.main, FLOW), pkg = devPackage(t, "0.9.0");
  record(p, "0.0.1", A);
  put(flow, generate(A));
  const done = run(p.main, ["update", "--source", pkg], { pkg });
  assert.equal(done.status, 0, done.text);
  assert.ok(done.text.includes(REWROTE), done.text);
  assert.equal(fs.readFileSync(flow, "utf8"), generate(commitOf(p, "0.9.0")));
});

test("update --workflow moves a left-alone pin to the current one, with today's line", slow, (t) => {
  const p = dev(t), before = bytes(p.flow);
  assert.equal(p.update().status, 0);
  assert.ok(bytes(p.flow).equals(before), "the plain update left it");
  const done = p.update("--workflow");
  assert.equal(done.status, 0, done.text);
  assert.ok(done.text.includes(REWROTE), done.text);
  assert.equal(fs.readFileSync(p.flow, "utf8"), generate(p.commit));
});

test("update --workflow on prGate.ci local says there is no workflow to rewrite and exits 0", slow, (t) => {
  const p = dev(t, { ci: "local" });
  const done = p.update("--workflow");
  assert.equal(done.status, 0, done.text);
  assert.ok(done.text.includes('--workflow: prGate.ci is not "github", no workflow to rewrite'), done.text);
  assert.equal(fs.existsSync(p.flow), false);
});

test("dev update never writes an absent or hand-edited workflow, with or without --workflow", slow, async (t) => {
  for (const flag of [[], ["--workflow"]]) for (const edited of [null, "name: mine\n"]) await t.test(`${edited === null ? "absent" : "hand-edited"} ${flag.join("")}`, (t) => {
    const p = dev(t);
    if (edited === null) fs.unlinkSync(p.flow); else fs.writeFileSync(p.flow, edited);
    const before = bytes(p.flow);
    const done = p.update(...flag);
    assert.equal(done.status, 0, done.text);
    assert.ok(done.text.includes(`${FLOW}: ${edited === null ? "absent" : "hand-edited or changed"}; left unchanged, run trickster setup/update`), done.text);
    assert.deepEqual(bytes(p.flow), before);
  });
});

test("dev update rewrites generated text for a commit this clone never saved", slow, (t) => {
  const p = dev(t);
  fs.writeFileSync(p.flow, generate("b".repeat(40)));
  const done = p.update();
  assert.equal(done.status, 0, done.text);
  assert.ok(done.text.includes(REWROTE), done.text);
  assert.equal(fs.readFileSync(p.flow, "utf8"), generate(p.commit));
});

test("dev update that migrates the config rewrites the workflow and its closing line names it", slow, (t) => {
  const p = dev(t);
  fs.writeFileSync(p.config, minimalConfig({ trickster: "dev", channel: "dev", branches: { base: "main" }, prGate: GITHUB }));
  p.git("add", "-A"); p.git("commit", "-qm", "an old config format");
  const done = p.update();
  assert.equal(done.status, 0, done.text);
  assert.ok(done.text.includes(REWROTE), done.text);
  assert.equal(fs.readFileSync(p.flow, "utf8"), generate(p.commit));
  assert.match(done.text, new RegExp(`commit trickster\\.config\\.json and \\.claude/settings\\.json and ${FLOW.replace(/[./]/g, "\\$&")} in a PR`));
});

test("a plain update by a plugin older than the dev pin is refused, naming both versions, and changes nothing", slow, (t) => {
  const p = dev(t);
  setCurrent(p.main, NEWER);
  const before = state(p);
  const done = p.update();
  assert.equal(done.status, 1, done.text);
  assert.ok(done.text.includes(`this plugin is trickster ${PIN}, older than this clone's pin ${NEWER}`), done.text);
  assert.ok(done.text.includes("trickster update --from-chat"), done.text);
  assert.equal(state(p), before);
});

test("a plain update by a plugin older than the release pin is refused, naming both versions, and changes nothing", slow, (t) => {
  const p = project(t, { config: minimalConfig({ version: FORMAT, trickster: "0.0.9", branches: { base: "main" } }) });
  Object.assign(p, { flow: path.join(p.main, FLOW), config: path.join(p.main, "trickster.config.json") });
  const pkg = devPackage(t, "0.0.5"), before = state(p);
  const done = run(p.main, ["update", "--source", pkg], { pkg });
  assert.equal(done.status, 1, done.text);
  assert.ok(done.text.includes("this plugin is trickster 0.0.5, older than this clone's pin 0.0.9"), done.text);
  assert.equal(state(p), before);
});

test("update --to this plugin's version moves the pin back on purpose", slow, (t) => {
  const p = dev(t);
  setCurrent(p.main, NEWER);
  const done = p.update("--to", PIN);
  assert.equal(done.status, 0, done.text);
  assert.equal(currentOf(p.main).version, PIN);
});

test("update --to another version than the plugin's is refused and changes nothing", slow, (t) => {
  const p = dev(t);
  setCurrent(p.main, NEWER);
  const before = state(p);
  const done = p.update("--to", "9.9.9");
  assert.equal(done.status, 1, done.text);
  assert.ok(done.text.includes(`--to 9.9.9: this plugin is trickster ${PIN}`), done.text);
  assert.equal(state(p), before);
});

test("update --from-chat <version> starts the plugin's update with --to <version>", slow, (t) => {
  const p = dev(t);
  setCurrent(p.main, NEWER);
  const claude = claudeHome(t, { main: p.main, from: NEWER, to: PIN });
  const done = run(p.main, ["update", "--from-chat", PIN], { env: claude.env });
  assert.equal(done.status, 0, done.text);
  const [started] = claude.updates();
  assert.ok(started, "the plugin's update ran");
  assert.equal(started.args[started.args.indexOf("--to") + 1], PIN, JSON.stringify(started.args));
});

test("setup rewrites an existing workflow generated for another pin to the current one, with its line", slow, (t) => {
  const p = configured(t);
  record(p, "0.0.1", A);
  put(p.flow, generate(A));
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  assert.ok(done.text.includes(`Rewrote the pin in ${FLOW}: commit it in the setup PR`), done.text);
  assert.equal(fs.readFileSync(p.flow, "utf8"), generate(p.commit));
});

// ---------- round 1 (security review): the move-back refusal's skips are narrow

test("the merge's own update never moves a newer dev pin back: it says so, leaves the clone, and the merge exits 0", slow, (t) => {
  const p = dev(t);
  bareRemote(p); p.git("push", "-q", "-u", "origin", "main");
  setCurrent(p.main, NEWER); // another merge finished first: the clone is on the newer dev version
  const claude = claudeHome(t, { main: p.main, from: NEWER, to: PIN });
  const saved = {};
  for (const [key, value] of Object.entries(claude.env)) { saved[key] = process.env[key]; process.env[key] = value; }
  t.after(() => { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const lines = [];
  const code = require("../scripts/install/latest").afterMerge(p.main, { version: PIN, base: "main", out: (line) => lines.push(line) });
  assert.equal(code, 0, lines.join("\n"));
  assert.deepEqual(claude.updates(), [], "the plugin's update never ran");
  assert.equal(currentOf(p.main).version, NEWER);
  assert.ok(lines.some((line) => line.includes(NEWER) && line.includes(PIN)), `a line names both versions:\n${lines.join("\n")}`);
});

test("a dev channel config that still holds an exact pin is compared with current.json: an older plugin is refused", slow, (t) => {
  const p = project(t, { config: minimalConfig({ trickster: "0.0.1", channel: "dev", branches: { base: "main" } }) });
  Object.assign(p, { config: path.join(p.main, "trickster.config.json") });
  setCurrent(p.main, NEWER);
  const before = state(p);
  const done = run(p.main, ["update", "--source", sourceRepo(t).dir]);
  assert.equal(done.status, 1, done.text);
  assert.ok(done.text.includes(`this plugin is trickster ${PIN}, older than this clone's pin ${NEWER}`), done.text);
  assert.equal(state(p), before);
});

test("a release update that would move the pin back is refused even when the state is newer than the plugin reads", slow, (t) => {
  const p = project(t, { config: minimalConfig({ version: FORMAT, trickster: "0.0.9", branches: { base: "main" } }) });
  Object.assign(p, { config: path.join(p.main, "trickster.config.json") });
  const stateDir = path.join(p.main, ".trickster");
  put(path.join(stateDir, "kept.txt"), "state");
  require("../scripts/install/backup").backUp(stateDir, p.config, { from: "0.0.5", to: "0.0.9" }); // the backup 0.0.5 left
  put(path.join(stateDir, "format.json"), JSON.stringify({ format: FORMAT + 1, version: "0.0.9" }));
  const before = state(p), marker = bytes(path.join(stateDir, "format.json"));
  const pkg = devPackage(t, "0.0.5");
  const done = run(p.main, ["update", "--source", pkg], { pkg });
  assert.equal(done.status, 1, done.text);
  assert.ok(done.text.includes("this plugin is trickster 0.0.5, older than this clone's pin 0.0.9"), done.text);
  assert.equal(state(p), before);
  assert.ok(bytes(path.join(stateDir, "format.json")).equals(marker), "the state marker unchanged");
});
