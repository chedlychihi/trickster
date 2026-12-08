// #754 setup sweep and goals Q&A (docs/specs/setup-sweep.md, Test plan).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, gitIn } = require("../helpers/project");
const { nodeApp } = require("../helpers/node-app");
const { FORMAT, validateConfig, withDefaults } = require("../../scripts/lib/config");
const { MIGRATIONS } = require("../../scripts/lib/migrations");
const { FLOW, savedPin, cli } = require("../helpers/ci-flow");

const T = { timeout: 120000 };
const GOALS = "Ship the checkout before spring";
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const put = (root, name, text) => {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const asked = (p, extras) => { const { answers } = p.detect(); return { ...answers, extras: { ...answers.extras, ...extras } }; };

test("detect reports recent commit subjects, TODO files and project plugins, and writes nothing", T, (t) => {
  const p = nodeApp(t);
  put(p.main, "TODO.md", "- add refunds\n");
  put(p.main, ".claude/settings.json", JSON.stringify({ enabledPlugins: { "invoice-helper@team": true } }));
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-q", "-m", "Add the basket page");
  const before = p.snapshot();
  const found = JSON.stringify(p.detect());
  assert.match(found, /Add the basket page/);
  assert.match(found, /TODO\.md/);
  assert.match(found, /invoice-helper/);
  assert.deepEqual(p.snapshot(), before, "nothing written");
  assert.equal(gitIn(p.main, "status", "--porcelain"), "");
});

test("detect names a project MCP server and never a value from its env", T, (t) => {
  const p = nodeApp(t);
  const planted = ["planted", "value", "9f3a7c1e"].join("-");
  put(p.main, ".mcp.json", JSON.stringify({ mcpServers: { "tickets-server": { command: "node", env: { API_TOKEN: planted } } } }));
  const found = JSON.stringify(p.detect());
  assert.match(found, /tickets-server/);
  assert.equal(found.includes(planted), false);
});

test("answers with ci, profile and goals write the three keys and the config check passes", T, (t) => {
  const p = nodeApp(t);
  assert.equal(p.apply(p.detect().answers).code, 0);
  const saved = read(p.config);
  put(p.main, "trickster.config.json", `${JSON.stringify({ ...saved, prGate: { ...saved.prGate, ci: "github" } }, null, 2)}\n`);
  const done = p.apply(asked(p, { ci: "local", profile: "strict", goals: GOALS }));
  assert.equal(done.code, 0, done.text);
  const config = read(p.config);
  assert.equal(config.prGate?.ci, "local");
  assert.equal(config.prGate?.profiles?.default, "strict");
  assert.equal(config.project.goals, GOALS);
  assert.deepEqual(validateConfig(config), []);
});

test("answers asking quick with local checks are refused with the reason and nothing is written", T, (t) => {
  const p = nodeApp(t);
  const before = p.snapshot();
  const done = p.apply(asked(p, { ci: "local", profile: "quick" }));
  assert.equal(done.code, 1, done.text);
  assert.match(done.text, /quick/);
  assert.match(done.text, /local/);
  assert.deepEqual(p.snapshot(), before);
});

test("a re-run with the same answers keeps an extra protected branch, changes no file and adds no story", T, (t) => {
  const p = nodeApp(t);
  const need = "release notes";
  assert.equal(p.apply(asked(p, { need })).code, 0);
  const saved = read(p.config);
  saved.branches.protected.push("release/stable");
  put(p.main, "trickster.config.json", `${JSON.stringify(saved, null, 2)}\n`);
  const files = ["trickster.config.json", ".gitignore", ".claude/settings.json", "CLAUDE.md", ".trickster/stories.json", ".trickster/clone.json"];
  const bytes = () => files.map((name) => [name, fs.readFileSync(path.join(p.main, name), "utf8")]);
  const before = bytes();
  const done = p.apply(asked(p, { need }));
  assert.equal(done.code, 0, done.text);
  assert.deepEqual(bytes(), before);
});

test("the migration step moves a config of the previous format and the result takes project.goals", () => {
  assert.ok(FORMAT > 9, `project.goals needs a new config format, still ${FORMAT}`);
  const step = MIGRATIONS.find((one) => one.to === FORMAT);
  assert.ok(step, `MIGRATIONS has no step to: ${FORMAT}`);
  const old = { version: FORMAT - 1, trickster: PIN, project: { name: "shop", brief: "A shop." } };
  const moved = { ...(step.config ? step.config(structuredClone(old)) : old), version: FORMAT };
  assert.equal(moved.project.brief, "A shop.");
  assert.deepEqual(validateConfig(moved), []);
  assert.deepEqual(validateConfig({ ...moved, project: { ...moved.project, goals: GOALS } }), []);
});

test("a job card carries the project's brief and goals, for a builder and for Codex", () => {
  const { rules } = require("../../scripts/story/cards");
  const config = withDefaults({ version: FORMAT, trickster: PIN, project: { name: "shop", brief: "A shop for bikes.", goals: GOALS } });
  for (const who of ["builder", "codex"]) {
    const text = rules(who, { root: ROOT, config });
    assert.ok(text.includes("A shop for bikes."), `${who}: brief`);
    assert.ok(text.includes(GOALS), `${who}: goals`);
  }
});

test("the session start shows the project's goals", T, (t) => {
  const p = nodeApp(t);
  put(p.main, "trickster.config.json", JSON.stringify({ version: FORMAT, trickster: PIN, project: { name: "shop", goals: GOALS } }));
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], {
    cwd: p.main, input: JSON.stringify({ cwd: p.main, source: "startup" }), encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, GH_CONFIG_DIR: p.home, GH_TOKEN: "", GITHUB_TOKEN: "" },
  });
  assert.equal(run.status, 0, run.stderr);
  const context = JSON.parse(run.stdout || "{}").hookSpecificOutput?.additionalContext || "";
  assert.ok(context.includes(GOALS), "goals in the session context");
});

test("the setup skill names the three questions, where checks run, the teammate and run-again paths and the yes before an install", () => {
  const text = fs.readFileSync(path.join(ROOT, "skills", "setup", "SKILL.md"), "utf8").replace(/\s+/g, " ");
  for (const says of [/solo or (a )?team/i, /real users/i, /speed or safety/i, /extras\.profile/, /extras\.ci/, /extras\.goals/,
    /GitHub CI/, /teammate/i, /trickster profile/, /run(ning)? (it )?again/i, /install[^.]*\b(only )?(on|after) (a|an explicit|the (user|owner)'s) yes/i]) {
    assert.match(text, says);
  }
});

test("a first setup on GitHub CI applies in two writes: without ci and profile, then with both once the pin is saved", T, (t) => {
  const p = nodeApp(t);
  assert.equal(p.apply(asked(p, { goals: GOALS })).code, 0);
  savedPin(p.main);
  const file = path.join(p.home, "answers é.json");
  fs.writeFileSync(file, JSON.stringify(asked(p, { ci: "github", profile: "quick" })));
  const run = cli(p.main, ["setup", "--answers", file]);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(read(p.config).prGate.ci, "github");
  assert.equal(read(p.config).prGate.profiles.default, "quick");
  assert.ok(fs.existsSync(path.join(p.main, FLOW)), "the CI workflow is written");
});

test("the setup skill holds ci and profile back until the pinned copy is saved", () => {
  const text = fs.readFileSync(path.join(ROOT, "skills", "setup", "SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.match(text, /first setup with GitHub CI[^.]*without `extras\.ci` and `extras\.profile`/i);
  assert.match(text, /Pinned copy\.\*\*.*?`trickster update`.*?again with both/);
});

test("detect proposes a pytest lane beside the JavaScript lane of a mixed project", T, (t) => {
  const p = nodeApp(t);
  put(p.main, "pyproject.toml", "[project]\nname = 'shop'\n");
  const { lanes } = p.detect().answers;
  assert.deepEqual(lanes.map((lane) => lane.command), ["npm test", "python -m pytest"]);
  assert.deepEqual(lanes[1].files, ["**/*.py"]);
});
