// Journey first-hour (#1326, docs/specs/first-hour.md, build items 9, 10 and 12): what setup and the first commands say in a
// new project is true. Local git only; `claude` and the trickster source are fakes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, DEV_CHANNEL, minimalConfig, project, saveCopy, gitIn, tryGit, bareRemote, withoutPlatformNote } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { tagRepo } = require("../helpers/dev-pin");

delete process.env.CLAUDE_CONFIG_DIR; // the machine's own Claude folder never takes part
const T = { timeout: 180000 };
const CLI = path.join(ROOT, "bin", "trickster.js");
const run = (cwd, args, { env = {}, input } = {}) => {
  const ran = spawnSync(process.execPath, [CLI, ...args], { cwd, input, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...env } });
  return { status: ran.status, stdout: ran.stdout, text: withoutPlatformNote(`${ran.stdout}${ran.stderr}`) };
};
const put = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
const commit = (dir, files) => {
  for (const [file, text] of Object.entries(files)) put(dir, file, text);
  gitIn(dir, "add", "-A");
  gitIn(dir, "commit", "-qm", "change");
};
const stories = (root) => require("../../scripts/story/store").openStore(root).read().items;
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "first hour é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}
/** A Claude folder outside the home, with one installed plugin */
function claudeFolder(t, records = [{ scope: "user", version: "1.0.0" }], name = "myplugin@market") {
  const dir = temp(t);
  put(dir, "plugins/installed_plugins.json", JSON.stringify({ version: 2, plugins: { [name]: records } }));
  return dir;
}
/** process.env changed for one test */
function withEnv(t, values) {
  const before = Object.keys(values).map((key) => [key, process.env[key]]);
  Object.assign(process.env, values);
  t.after(() => { for (const [key, value] of before) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
}

test("an unapproved lane is 'not approved yet' and no retro problem; a red approved lane still records one", T, (t) => {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, lanes: [{ name: "unit", command: "node run.js", files: ["**"] }] }) });
  commit(p.main, { "run.js": "process.exit(0);\n" });
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  commit(p.wt, { "run.js": "process.exitCode = 1;\n" });
  const rows = () => fs.readFileSync(path.join(p.main, ".trickster", "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse);

  const first = run(p.wt, ["check"]);
  assert.equal(first.status, 1, first.text);
  const [cause] = require("../../scripts/lib/causes").readCauses(p.wt);
  assert.equal(cause?.reason, "not approved yet: lane unit", first.text);
  assert.deepEqual(cause.failing, []);
  assert.equal(cause.lanes, undefined, "no lane is named as failed");
  assert.deepEqual([rows().at(-1).status, rows().at(-1).reason], ["red", "unapproved"]);
  assert.deepEqual(stories(p.main).map((one) => one.title), [], "check files no retro problem");
  // ship records through the same writer (scripts/ship/ship.js passes these words)
  const ctx = require("../../scripts/ship/context").context(p.wt);
  require("../../scripts/lib/runs").appendRun(ctx, "ship", { sha: "a".repeat(40), reason: "unapproved", started: Date.now(), red: [{ lane: "ship", text: "Unapproved lanes" }] });
  assert.deepEqual(stories(p.main).map((one) => one.title), [], "ship files no retro problem");

  const approved = run(p.wt, ["approve", "--all"]);
  assert.equal(approved.status, 0, approved.text);
  const red = run(p.wt, ["check"]);
  assert.equal(red.status, 1, red.text);
  const [session] = stories(p.main);
  assert.ok(session, `no retro story for a red lane: ${red.text}`);
  assert.deepEqual(session.log.filter((one) => one.type === "retro").map((one) => one.subject), ["unit"]);
  assert.equal(session.details, "Problems of one session that belong to no story; the retro closes them.");
});

test("update prints no story notice in a clone without stories, and still prints one when the stories changed", T, (t) => {
  const source = sourceRepo(t);
  const STORY_NOTICE = /notice: (stories sorted|stories typed|open trackless|the plan is the open batch)/;
  const updated = (stored) => {
    const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
    if (stored) put(p.main, ".trickster/stories.json", JSON.stringify(stored));
    const done = run(p.wt, ["update", "--source", source.dir]);
    assert.equal(done.status, 0, done.text);
    return done.stdout;
  };
  assert.doesNotMatch(updated(), STORY_NOTICE);
  const changed = updated({ version: 2, items: [{ id: 1, title: "Area", steps: [{ text: "do it", done: false }] }] });
  assert.match(changed, /notice: stories typed/);
  assert.doesNotMatch(changed, /the plan is the open batch/, "step 19 has no notice any more");
});

test("audit takes no pull request or issue template for a plan file; TODO.md still is one", T, (t) => {
  const p = project(t);
  const boxes = "- [ ] tests pass\n";
  const templates = ["pull_request_template.md", "PULL_REQUEST_TEMPLATE/feature.md", "issue_template.md", "ISSUE_TEMPLATE/bug.md"]
    .flatMap((name) => ["", "docs/", ".github/"].map((folder) => folder + name));
  commit(p.main, Object.fromEntries([...templates, "TODO.md"].map((file) => [file, boxes])));
  const plans = require("../../scripts/takeover/survey").survey(p.main).parts.filter((part) => part.kind === "plan").map((part) => part.file);
  assert.deepEqual(plans, ["TODO.md"]);
});

test("first-push sets the base's upstream, so git pull works", T, (t) => {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" } }) });
  const remote = path.join(p.dir, "origin.git");
  gitIn(p.dir, "init", "--bare", "-q", "-b", "main", remote);
  p.git("remote", "add", "origin", remote);
  const sent = run(p.main, ["first-push"], { env: { TRICKSTER_TEST_ORIGIN: "1" } });
  assert.equal(sent.status, 0, sent.text);
  const pulled = tryGit(p.main, "pull");
  assert.equal(pulled.status, 0, pulled.stderr);
  assert.equal(p.git("rev-parse", "--abbrev-ref", "main@{upstream}").trim(), "origin/main");
});

test("settings on a branch without a config says so in one line", T, (t) => {
  const p = project(t, { config: null });
  p.git("config", "init.defaultBranch", "main");
  const done = run(p.wt, ["settings"]);
  assert.equal(done.text.trim(), "no trickster.config.json on this branch: switch to main, or run /trickster:setup");
});

test("the base is origin's default branch before git's init.defaultBranch", T, (t) => {
  const p = project(t, { config: null });
  p.git("config", "init.defaultBranch", "master");
  bareRemote(p);
  p.git("push", "-q", "origin", "main:release/2");
  p.git("remote", "set-head", "origin", "release/2");
  assert.equal(require("../../scripts/install/repo-state").defaultBase(p.main), "release/2");
});

test("setup's tool list finds a plugin recorded under CLAUDE_CONFIG_DIR", T, (t) => {
  const p = project(t);
  const { analyse } = require("../../scripts/install/analyse");
  const found = analyse(p.main, { env: { CLAUDE_CONFIG_DIR: claudeFolder(t), PATH: "" }, home: temp(t), suggested: ["myplugin"] });
  assert.deepEqual(found.tools.installed, ["myplugin"]);
});

test("the tools report finds a plugin recorded under CLAUDE_CONFIG_DIR", T, (t) => {
  const p = project(t);
  put(p.main, ".claude/settings.json", JSON.stringify({ enabledPlugins: { "myplugin@market": true } }));
  withEnv(t, { CLAUDE_CONFIG_DIR: claudeFolder(t) });
  const lines = require("../../scripts/claude-tools").run({ root: p.main, log: () => {} });
  assert.ok(lines.includes("✅ plugin myplugin@market"), lines.join("\n"));
});

test("doctor --setup reads the user's settings under CLAUDE_CONFIG_DIR", T, (t) => {
  const p = project(t);
  saveCopy(p.main);
  const dir = temp(t);
  put(dir, "settings.json", JSON.stringify({ enabledPlugins: { "trickster@trickster": true } }));
  const checks = require("../../scripts/checks/setup").setupChecks(p.main, { env: { ...process.env, CLAUDE_CONFIG_DIR: dir } });
  const lines = checks.map((one) => one.text).join("\n");
  assert.match(lines, /enabled at user scope only/);
});

test("update from chat reads the install records and the plugin cache under CLAUDE_CONFIG_DIR", T, (t) => {
  const p = project(t);
  const home = temp(t);
  const dir = claudeFolder(t, [{ scope: "project", projectPath: p.main, version: "0.0.1" }], "trickster@trickster");
  put(home, "state.json", JSON.stringify({ version: "0.0.1", target: PIN, moves: true }));
  put(home, "calls.jsonl", "");
  withEnv(t, { CLAUDE_CONFIG_DIR: dir, TRICKSTER_SOURCE: tagRepo(t, [`v${PIN}`]), FAKE_CLAUDE_LOG: path.join(home, "calls.jsonl"),
    FAKE_CLAUDE_STATE: path.join(home, "state.json"), FAKE_CLAUDE_RECORDS: path.join(dir, "plugins", "installed_plugins.json"), FAKE_CLAUDE_SETTINGS: path.join(p.main, ".claude", "settings.json") });
  const said = [];
  // no runUpdate: the new plugin is looked for in the cache, which is empty, so the line names the folder that was read
  require("../../scripts/install/plugin-update").updateFromChat(p.main, { version: PIN, home, out: (line) => said.push(line),
    claude: [process.execPath, path.join(__dirname, "..", "helpers", "fake-claude.js")] });
  const output = said.join("\n");
  assert.ok(output.includes(`the plugin v${PIN} is not in ${path.join(dir, "plugins", "cache", "trickster", "trickster")}`), output);
});

test("audit --stories passes for the main conversation while an agent works, and is refused for an agent", T, (t) => {
  const p = project(t);
  commit(p.main, { "TODO.md": "- [ ] refunds\n" });
  p.git("switch", "-q", "-c", "chore/trickster-takeover");
  put(p.main, ".trickster-baselines/takeover.json", JSON.stringify({ base: p.git("rev-parse", "HEAD").trim(), items: [{ file: "TODO.md", lines: "1-1", title: "refunds" }], parts: [], broken: [] }));
  // what Claude Code does before each shell call: the hook logs it with its caller
  const called = (command, agent) => {
    const input = JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, cwd: p.main, ...(agent ? { agent_id: "a1", agent_type: agent } : {}) });
    const hooked = run(p.main, ["hook", "fact-guard"], { input, env: { CLAUDE_PROJECT_DIR: p.main } });
    assert.equal(hooked.status, 0, hooked.text);
  };
  called("trickster audit --stories");
  called("npm test", "builder");
  const mine = run(p.main, ["audit", "--stories"]);
  assert.equal(mine.status, 0, mine.text);
  assert.deepEqual(stories(p.main).map((one) => one.title), ["refunds"]);

  called("trickster audit --stories", "builder");
  const theirs = run(p.main, ["audit", "--stories"]);
  assert.equal(theirs.status, 1, theirs.text);
  assert.match(theirs.text, /refused for a subagent/);
});
