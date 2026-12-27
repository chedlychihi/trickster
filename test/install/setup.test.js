// Journey setup (#42; docs/specs/trickster.md Flow 1-3): /trickster:setup is a plugin skill. Claude runs
// `trickster setup --detect` (writes nothing), shows the owner one summary through the question tool, then runs
// `trickster setup --answers <file>`: the config, the .gitignore line, the plugin pin with the `ask` rule for
// `trickster approve`, and the clone letter, in one step. No lane command runs at setup. `trickster init` is gone.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { PIN, ROOT, gitIn } = require("../helpers/project");
const { nodeApp, ok } = require("../helpers/node-app");
const { isRelease } = require("../../scripts/lib/dev-version");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const cli = (cwd, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000 });
const ASK = ["Bash(trickster approve:*)", "Bash(trickster.cmd approve:*)", "PowerShell(trickster approve:*)", "PowerShell(trickster.cmd approve:*)"];

test("setup --detect proposes everything and writes nothing; a test:<x> lane covers test/<x>/** when that folder exists", (t) => {
  const p = nodeApp(t, { scripts: { test: ok, "test:e2e": ok, "test:smoke": ok } });
  const before = p.snapshot();
  const found = p.detect();
  assert.deepEqual(p.snapshot(), before, "nothing written");
  assert.equal(fs.existsSync(path.join(p.main, ".git", "trickster", "init-answers.json")), false);
  const { answers } = found;
  assert.equal(answers.project.name, "shop-web");
  assert.equal(answers.project.clone, "a");
  assert.equal(answers.branches.base, "main");
  assert.deepEqual(answers.lanes.map((lane) => [lane.name, lane.command, lane.files]), [
    ["unit", "npm test", ["src/**", "test/**"]], ["e2e", "npm run test:e2e", ["test/e2e/**"]], ["smoke", "npm run test:smoke", ["src/**", "test/**"]]]);
  assert.equal(answers.extras.codex, false);
  assert.equal(found.hooks.path, null, "no own git hooks");
  const spawned = cli(p.main, ["setup", "--detect"]);
  assert.equal(spawned.status, 0, spawned.stderr);
  assert.equal(JSON.parse(spawned.stdout).answers.project.name, "shop-web");
  assert.deepEqual(p.snapshot(), before);
});

test("setup --answers writes the config, .gitignore, the plugin pin with the ask rule and the clone letter; no lane command runs", (t) => {
  const marker = path.join("..", "ran.txt").replace(/\\/g, "/");
  const p = nodeApp(t, { scripts: { test: `node -e "require('fs').writeFileSync('${marker}', 'x')"` } });
  const { answers } = p.detect();
  answers.project.brief = "A shop.";
  const file = path.join(p.dir, "answers é.json");
  fs.writeFileSync(file, JSON.stringify(answers));
  const run = cli(p.main, ["setup", "--answers", file]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(fs.existsSync(path.join(p.dir, "ran.txt")), false, "no lane command runs at setup");
  const config = read(p.config);
  assert.deepEqual([config.trickster, config.channel, config.minVersion], [undefined, isRelease(PIN) ? "stable" : "dev", isRelease(PIN) ? PIN : undefined]); // #762: a dev version of the plugin is on the dev channel; #846: a floor, no exact version
  assert.equal(config.project.brief, "A shop.");
  assert.deepEqual(require("../../scripts/lib/config").validateConfig(config), []);
  assert.equal(read(path.join(p.main, ".trickster", "clone.json")).cloneId, "a");
  assert.equal(spawnSync("git", ["check-ignore", "-q", ".trickster/"], { cwd: p.main }).status, 0, ".trickster/ gitignored");
  const settings = read(p.settings);
  assert.equal(settings.enabledPlugins["trickster@trickster"], true);
  assert.equal(settings.extraKnownMarketplaces.trickster.source.ref, isRelease(PIN) ? "stable" : "main");
  for (const rule of ASK) assert.ok(settings.permissions.ask.includes(rule), rule);
  // the other ways an agent could approve its own lane (review of #42): the CLI through node, a direct write
  for (const rule of ["Bash(node *trickster* approve*)", "PowerShell(node *trickster* approve*)"]) assert.ok(settings.permissions.ask.includes(rule), rule);
  assert.ok(settings.permissions.deny.includes("Edit(**/trickster/approvals.json)"));
  for (const rule of ["Bash(*approvals.json*)", "PowerShell(*approvals.json*)"]) assert.ok(!settings.permissions.deny.includes(rule), `text rule gone (hook git-flags): ${rule}`);
  assert.match(run.stdout, /trickster update/, "names the next step: the pinned copy");
});

test("setup --answers merges the ask rule into existing settings, never replacing other permissions; a re-run is stable", (t) => {
  const p = nodeApp(t);
  fs.mkdirSync(path.dirname(p.settings), { recursive: true });
  const existing = { permissions: { allow: ["Read"], ask: ["Bash(rm:*)"], deny: ["Bash(curl:*)"] }, enabledPlugins: { "other@team": false } };
  fs.writeFileSync(p.settings, JSON.stringify(existing));
  const { answers } = p.detect();
  assert.equal(p.apply(answers).code, 0);
  const settings = read(p.settings);
  assert.deepEqual(settings.permissions.allow, ["Read"]);
  const rules = require("../../scripts/install/plugin-settings");
  assert.deepEqual(settings.permissions.deny, ["Bash(curl:*)", ...rules.DENY]);
  assert.deepEqual(settings.permissions.ask, ["Bash(rm:*)", ...rules.ASK]);
  assert.equal(settings.enabledPlugins["other@team"], false);
  const once = fs.readFileSync(p.settings, "utf8");
  assert.equal(p.apply(p.detect().answers).code, 0);
  assert.equal(fs.readFileSync(p.settings, "utf8"), once, "no rule twice");
  assert.equal(fs.readFileSync(path.join(p.main, ".gitignore"), "utf8").split(/\r?\n/).filter((line) => line.trim() === ".trickster/").length, 1);
});

// #294: trickster's own allow list (owner 28-11): its CLI, the tests and the git flow, in both shells, and the read-only
// PowerShell helpers; rtk is a personal tool, never in the core list. Card review 28-11: no `node --test *` (runs inline
// code through `--import data:`) and no `git fetch origin*` (`--upload-pack` runs a local command). #383: git status,
// and fetch and branch only as exact commands (`--no-list -D`, `--upload-p=` and refspecs stay behind a prompt); owner
// 30-11: no `git diff/log/show *` (wrapper and PowerShell-escape bypasses of --output, story #388)
const ALLOW = [
  ...["trickster *", "npm test", "git worktree add *", "git merge origin/*", "git switch *", "git add *", "git commit *",
    "git status *", "git fetch origin", "git fetch origin main", "git branch --list", "git branch --show-current"].flatMap((command) => [`Bash(${command})`, `PowerShell(${command})`]),
  ...["Get-Content *", "Select-String *", "Get-ChildItem *", "Get-CimInstance Win32_Process *", "Get-Process *", "Test-Path *"].map((command) => `PowerShell(${command})`),
];
const withSettings = (t, permissions) => {
  const p = nodeApp(t);
  fs.mkdirSync(path.dirname(p.settings), { recursive: true });
  fs.writeFileSync(p.settings, JSON.stringify({ permissions }));
  return p;
};

test("the offered allow list is trickster's own: no arbitrary-code pattern and no personal tool", () => {
  const offered = require("../../scripts/install/plugin-settings").ALLOW;
  assert.deepEqual([...offered].sort(), [...ALLOW].sort());
  for (const rule of offered) {
    const command = /^(?:Bash|PowerShell)\((.+)\)$/.exec(rule)?.[1];
    assert.ok(command && !command.startsWith("*"), `a command rule, never a bare wildcard: ${rule}`);
    if (/^git (?:fetch|branch)\b/.test(command)) assert.doesNotMatch(command, /\*/, `fetch and branch only as exact commands: ${rule}`);
    assert.doesNotMatch(command, /^(?:node|npx|npm(?! test$)|bash|sh|cmd|pwsh|powershell|python|iex|invoke-expression|start-process|rtk)\b/i, rule);
  }
});

test("setup offers the allow list and writes none of it when the owner says no", (t) => {
  const p = withSettings(t, { allow: ["Read"] });
  const found = p.detect();
  assert.deepEqual(found.allow, ALLOW, "detect names every rule it offers");
  const answers = { ...found.answers, extras: { ...found.answers.extras, allow: false } };
  assert.equal(p.apply(answers).code, 0);
  assert.deepEqual(read(p.settings).permissions.allow, ["Read"]);
});

test("setup on the owner's yes adds the allow list once, keeping existing allow, ask and deny rules", (t) => {
  const p = withSettings(t, { allow: ["Read", "Bash(git add *)"], ask: ["Bash(rm:*)"], deny: ["Bash(curl:*)"] });
  const found = p.detect();
  assert.deepEqual(found.allow, ALLOW.filter((rule) => rule !== "Bash(git add *)"), "a rule already allowed is not offered");
  assert.equal(p.apply({ ...found.answers, extras: { ...found.answers.extras, allow: true } }).code, 0);
  const { permissions } = read(p.settings);
  const rules = require("../../scripts/install/plugin-settings");
  assert.deepEqual(permissions.allow, ["Read", "Bash(git add *)", ...found.allow]);
  assert.deepEqual(permissions.deny, ["Bash(curl:*)", ...rules.DENY], "the deny rules stay");
  assert.deepEqual(permissions.ask, ["Bash(rm:*)", ...rules.ASK]);
  const once = fs.readFileSync(p.settings, "utf8");
  const again = p.detect();
  assert.deepEqual(again.allow, [], "nothing left to offer");
  assert.equal(p.apply({ ...again.answers, extras: { ...again.answers.extras, allow: true } }).code, 0);
  assert.equal(fs.readFileSync(p.settings, "utf8"), once, "no rule twice");
});

test("setup --answers with invalid answers writes nothing", (t) => {
  const p = nodeApp(t);
  const before = p.snapshot();
  for (const bad of [{}, { ...p.detect().answers, lanes: "npm test" }, { ...p.detect().answers, lanes: [{ name: "bad name!", command: ok, files: ["**"] }] }]) {
    const done = p.apply(bad);
    assert.equal(done.code, 1, JSON.stringify(bad));
    assert.deepEqual(p.snapshot(), before, done.text);
  }
});

test("an invalid .claude/settings.json is named before anything: detect and apply refuse, the file unchanged", (t) => {
  const p = nodeApp(t);
  const answers = p.detect().answers;
  fs.mkdirSync(path.dirname(p.settings), { recursive: true });
  for (const invalid of ["{ broken JSON", "[]"]) {
    fs.writeFileSync(p.settings, invalid);
    assert.throws(() => p.detect(), /\.claude\/settings\.json/);
    const done = p.apply(answers);
    assert.equal(done.code, 1);
    assert.match(done.text, /\.claude\/settings\.json/);
    assert.equal(fs.readFileSync(p.settings, "utf8"), invalid);
    assert.equal(fs.existsSync(p.config), false);
  }
});

test("setup on a configured repo: detect proposes the current config; apply keeps its other keys and the stories", (t) => {
  const p = nodeApp(t);
  assert.equal(p.apply(p.detect().answers).code, 0);
  fs.writeFileSync(p.config, JSON.stringify({ ...read(p.config), prGate: { requiredChecks: ["ci/test"] }, project: { name: "my-shop" } }));
  assert.equal(cli(p.main, ["story", "add", "Keep me"]).status, 0);
  const stories = fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8");
  const found = p.detect();
  assert.equal(found.configured, true);
  assert.equal(found.answers.project.name, "my-shop");
  assert.equal(p.apply(found.answers).code, 0);
  assert.deepEqual(read(p.config).prGate.requiredChecks, ["ci/test"]);
  assert.equal(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8"), stories);
});

test("setup with unchanged answers leaves a file at an older number byte for byte (#1253)", (t) => {
  const p = nodeApp(t);
  assert.equal(p.apply(p.detect().answers).code, 0);
  fs.writeFileSync(p.config, JSON.stringify({ ...read(p.config), version: 23 }));
  const before = fs.readFileSync(p.config, "utf8");
  assert.equal(p.apply(p.detect().answers).code, 0);
  assert.equal(fs.readFileSync(p.config, "utf8"), before);
});

test("setup that rewrites an older file converts it before it raises the number (#1253)", (t) => {
  const p = nodeApp(t);
  assert.equal(p.apply(p.detect().answers).code, 0);
  fs.writeFileSync(p.config, JSON.stringify({ ...read(p.config), version: 13, modes: { default: "Turbo" } }));
  assert.equal(p.apply(p.detect().answers).code, 0);
  assert.deepEqual([read(p.config).work?.default, read(p.config).work?.profiles?.normal?.builders, read(p.config).modes], [undefined, 3, undefined]);
});

test("detect names the project's own git hooks: a core.hooksPath with hooks, or hooks in .git/hooks", (t) => {
  const p = nodeApp(t);
  fs.mkdirSync(path.join(p.main, ".githooks"));
  fs.writeFileSync(path.join(p.main, ".githooks", "pre-commit"), "#!/bin/sh\nexit 0\n");
  gitIn(p.main, "config", "core.hooksPath", ".githooks");
  assert.deepEqual(p.detect().hooks, { path: ".githooks", names: ["pre-commit"] });
  const q = nodeApp(t);
  fs.writeFileSync(path.join(q.main, ".git", "hooks", "commit-msg"), "#!/bin/sh\nexit 0\n");
  const own = q.detect().hooks;
  assert.deepEqual(own.names, ["commit-msg"], "a .sample file is not a hook");
  assert.match(own.path.replace(/\\/g, "/"), /\.git\/hooks$/);
});

test("trickster init is gone: it names /trickster:setup; the help, the docs and the skills say /trickster:setup", (t) => {
  const p = nodeApp(t);
  const run = cli(p.main, ["init"]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /\/trickster:setup/);
  assert.equal(fs.existsSync(p.config), false);
  const help = cli(p.main, ["--help"]).stdout;
  assert.match(help, /^\s+setup /m);
  assert.doesNotMatch(help, /^\s+init /m);
  const check = cli(p.main, ["doctor", "--setup"]);
  assert.match(check.stdout + check.stderr, /\/trickster:setup/, "the setup check's fix names /trickster:setup");
  assert.doesNotMatch(check.stdout + check.stderr, /trickster init/);
  for (const doc of ["README.md", path.join("docs", "onboarding.md")]) {
    const text = fs.readFileSync(path.join(ROOT, doc), "utf8");
    assert.match(text, /\/trickster:setup/, doc);
    assert.doesNotMatch(text, /trickster#v[^\s`]*\s+init\b/, `${doc} still says npx … init`);
  }
  for (const [skill, says] of [["setup", /trickster setup --answers/], ["update", /trickster update/]]) {
    const text = fs.readFileSync(path.join(ROOT, "skills", skill, "SKILL.md"), "utf8");
    assert.match(text, /AskUserQuestion|question tool/, skill);
    assert.match(text, says, skill);
  }
});

test("npm init's placeholder test script gives no lane; a real one beside test:x still does (#451)", { timeout: 120000 }, (t) => {
  const placeholder = 'echo "Error: no test specified" && exit 1';
  const lanes = (scripts) => nodeApp(t, { scripts }).detect().answers.lanes.map((lane) => lane.name);
  assert.deepEqual(lanes({ test: placeholder }), []);
  assert.deepEqual(lanes({ test: placeholder, "test:x": ok }), ["x"]);
  assert.deepEqual(lanes({ test: ok, "test:x": ok }), ["unit", "x"]);
});

test("engines and doctor --setup's Node check name 22.5, where path.matchesGlob came in (#451)", { timeout: 120000 }, (t) => {
  const p = nodeApp(t);
  const real = Object.getOwnPropertyDescriptor(process.versions, "node");
  t.after(() => Object.defineProperty(process.versions, "node", real));
  const { setupChecks } = require("../../scripts/checks/setup");
  const check = (value) => {
    Object.defineProperty(process.versions, "node", { ...real, value });
    return setupChecks(p.main, { env: { PATH: p.bin, HOME: p.home } })[0];
  };
  const found = ["21.7.0", "22.4.1", "22.5.0", "23.0.0"].map((version) => [version, check(version)]);
  assert.deepEqual(found.map(([version, { level }]) => [version, level]), [["21.7.0", "fail"], ["22.4.1", "fail"], ["22.5.0", "ok"], ["23.0.0", "ok"]]);
  for (const [version, { text }] of found.slice(0, 2)) assert.match(text, /22\.5/, version);
  assert.equal(read(path.join(ROOT, "package.json")).engines.node, ">=22.5");
});
