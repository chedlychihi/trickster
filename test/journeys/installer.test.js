// Journey installer (docs/specs/trickster.md, Test plan; Flow 1-3): `trickster init` asks its rounds in the user's own
// terminal (scripted here through `ask`), shows every command, probes only the approved ones, writes the config last,
// gitignores the state once, saves the pinned copy and sets core.hooksPath only after the typed OK. The pinned tag comes
// from a local fixture repository (helpers/source.js): no network.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, PIN, ROOT, gitIn } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

let src;
test.before(() => { src = sourceRepo(null); });
test.after(() => src.cleanup());

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const cli = (cwd, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000 });
const hooksPath = (cwd) => spawnSync("git", ["config", "--get", "core.hooksPath"], { cwd, encoding: "utf8" }).stdout.trim();
const ok = 'node -e "process.exit(0)"';

/** A node project with no trickster config: package.json scripts, src/ and test/, a .gitignore without .trickster/ */
function nodeApp(t, { scripts = { test: ok }, extra = {} } = {}) {
  const p = project(t, { config: null });
  fs.writeFileSync(path.join(p.main, "package.json"), JSON.stringify({ name: "shop-web", scripts, ...extra }, null, 2));
  for (const dir of ["src", "test"]) { fs.mkdirSync(path.join(p.main, dir)); fs.writeFileSync(path.join(p.main, dir, "a.js"), ""); }
  fs.writeFileSync(path.join(p.main, ".gitignore"), "node_modules/\n");
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-q", "-m", "app");
  p.config = path.join(p.main, "trickster.config.json");
  p.home = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-home é "));
  p.bin = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-bin é "));
  t.after(() => { fs.rmSync(p.home, { recursive: true, force: true }); fs.rmSync(p.bin, { recursive: true, force: true }); });
  return p;
}

/** A scripted terminal: the first [regex, answer] that matches a question answers it ("" takes the default) */
function terminal(answers = []) {
  const asked = [];
  const lines = [];
  const ask = async (question) => {
    asked.push(question);
    for (const [pattern, answer] of answers) if (pattern.test(question)) return typeof answer === "function" ? answer(question) : answer;
    return "";
  };
  return { ask, asked, lines, out: (line) => lines.push(String(line)), err: (line) => lines.push(String(line)), text: () => lines.join("\n") };
}
const YES = [[/Type yes to approve/, "yes"], [/Type yes to write/, "yes"], [/Type yes to install/, "yes"]];

const init = (p, term, extra = {}) => require("../../scripts/install/init").runInit(p.main, {
  isTTY: true, ask: term.ask, out: term.out, err: term.err, source: src.dir, env: { PATH: p.bin }, home: p.home, ...extra,
});

test("journey installer 1: rounds in order, every command shown, the config written after approval, hooksPath after the OK", async (t) => {
  const p = nodeApp(t, { scripts: { test: ok, "test:e2e": ok } });
  let atHooks = null;
  let configAtSummary = null;
  const term = terminal([[/Type yes to install/, () => { atHooks = hooksPath(p.main); return "yes"; }],
    [/Type yes to write/, () => { configAtSummary = fs.existsSync(p.config); return "yes"; }], ...YES]);
  assert.equal(await init(p, term), 0, term.text());
  const text = term.text();
  const at = (pattern) => term.asked.findIndex((question) => pattern.test(question));
  assert.ok(at(/project name/i) >= 0 && at(/project name/i) < at(/base branch/i), term.asked.join("\n"));
  assert.ok(at(/base branch/i) < at(/lane unit/i) && at(/lane unit/i) < at(/UI/), term.asked.join("\n"));
  const rounds = ["Round 1", "Round 2", "Round 3", "Round 4"].map((round) => text.indexOf(round));
  assert.ok(rounds.every((index, n) => index >= 0 && (n === 0 || index > rounds[n - 1])), text);
  const summary = text.slice(text.indexOf("Commands"));
  for (const command of ["npm test", "npm run test:e2e"]) assert.ok(summary.includes(command), `${command} in the summary`);
  assert.equal(configAtSummary, false, "nothing written before the approval");
  const config = read(p.config);
  assert.equal(config.trickster, PIN);
  assert.deepEqual(config.lanes.map((lane) => [lane.name, lane.command]), [["unit", "npm test"], ["e2e", "npm run test:e2e"]]);
  assert.deepEqual(config.lanes[0].files, ["src/**", "test/**"]);
  assert.equal(config.branches.base, "main");
  assert.deepEqual(require("../../scripts/lib/config").validateConfig(config), []);
  assert.equal(JSON.stringify(config).includes("cloneId"), false, "the clone id stays in .trickster/");
  assert.equal(read(path.join(p.main, ".trickster", "clone.json")).cloneId, "a");
  assert.equal(spawnSync("git", ["check-ignore", "-q", ".trickster/"], { cwd: p.main }).status, 0, ".trickster/ gitignored");
  assert.equal(atHooks, "", "core.hooksPath unset until the OK");
  assert.match(hooksPath(p.main), /githooks$/);
  assert.ok(fs.existsSync(path.join(p.main, ".trickster", "pkg", `v${PIN}.json`)), "the pinned copy saved");
  assert.match(text, /Daily loop/i);
  assert.match(text, /Light.+Normal.+Turbo.+Night/);
  assert.match(text, /\/where/);
  const setup = cli(p.main, ["doctor", "--setup"]);
  assert.equal(setup.status, 0, setup.stdout + setup.stderr);
  assert.match(setup.stdout, /pinned copy/i);
  assert.match(setup.stdout, /hooksPath/);
});

test("journey installer 2: a failing probe is named and asked again, an unapproved command never runs", async (t) => {
  const marker = path.join("..", "ran.txt");
  const p = nodeApp(t, { scripts: { test: ok, "test:e2e": 'node -e "process.exit(3)"', "test:smoke": `node -e "require('fs').writeFileSync('${marker.replace(/\\/g, "/")}', 'x')"` } });
  const configAtRetry = [];
  const term = terminal([
    [/Type yes to approve/, (question) => (question.includes("test:smoke") ? "no" : "yes")],
    [/Lane e2e: the probe failed/, () => { configAtRetry.push(fs.existsSync(p.config)); return ok; }],
    [/Lane smoke: not approved/, "-"],
    ...YES,
  ]);
  assert.equal(await init(p, term), 0, term.text());
  assert.match(term.text(), /npm run test:e2e/);
  assert.deepEqual(configAtRetry, [false], "asked again once, before any config");
  assert.deepEqual(read(p.config).lanes.map((lane) => [lane.name, lane.command]), [["unit", "npm test"], ["e2e", ok]]);
  assert.equal(fs.existsSync(path.join(p.dir, "ran.txt")), false, "the unapproved command never ran");
});

test("journey installer 3: Ctrl-C before the config write leaves no config; the re-run resumes from the saved answers", async (t) => {
  const p = nodeApp(t);
  const gitignore = fs.readFileSync(path.join(p.main, ".gitignore"), "utf8");
  const stopped = terminal([[/project name/i, "my-shop"], [/lane unit/i, () => { throw new Error("Ctrl-C"); }]]);
  await assert.rejects(init(p, stopped), /Ctrl-C/);
  assert.equal(fs.existsSync(p.config), false);
  assert.equal(fs.readFileSync(path.join(p.main, ".gitignore"), "utf8"), gitignore, ".gitignore unchanged");
  const late = terminal([[/Type yes to write/, () => { throw new Error("Ctrl-C"); }], ...YES]);
  await assert.rejects(init(p, late), /Ctrl-C/);
  assert.equal(fs.existsSync(p.config), false, "no config after a stop at the last question either");
  const resumed = terminal(YES);
  assert.equal(await init(p, resumed), 0, resumed.text());
  assert.match(resumed.text(), /saved answers/i);
  assert.equal(resumed.asked.some((question) => /project name|base branch|lane unit/i.test(question)), false, resumed.asked.join("\n"));
  assert.equal(read(p.config).project.name, "my-shop");
  assert.equal(fs.readFileSync(path.join(p.main, ".gitignore"), "utf8").split(/\r?\n/).filter((line) => line.trim() === ".trickster/").length, 1);
});

test("journey installer 4: Codex off when absent and on when found; tools suggested, never required; a UI project offered the browser", async (t) => {
  const p = nodeApp(t, { scripts: { dev: "vite" }, extra: { dependencies: { react: "18.0.0" } } });
  fs.mkdirSync(path.join(p.home, ".claude", "skills", "caveman"), { recursive: true });
  const term = terminal([[/no skill covers/i, "writing a research paper"], [/add a story/i, "yes"], ...YES]);
  assert.equal(await init(p, term), 0, term.text());
  const config = read(p.config);
  assert.equal(config.codex.enabled, false);
  assert.doesNotMatch(term.text(), /Codex inbox: on/);
  const suggested = term.lines.find((line) => /suggested/i.test(line) && /rtk/.test(line));
  assert.ok(suggested, term.text());
  assert.doesNotMatch(suggested, /caveman/, "an installed tool is not suggested");
  assert.equal(config.ui.screenshotLane.command, "npm run dev");
  assert.match(term.text(), /npx playwright install chromium/);
  assert.match(cli(p.main, ["story", "list"]).stdout, /research paper/);

  const q = nodeApp(t);
  fs.writeFileSync(path.join(q.bin, process.platform === "win32" ? "codex.cmd" : "codex"), "", { mode: 0o755 });
  const found = terminal(YES);
  assert.equal(await init(q, found, { env: { PATH: q.bin, PATHEXT: ".COM;.EXE;.BAT;.CMD" } }), 0, found.text());
  assert.equal(read(q.config).codex.enabled, true);
  assert.match(found.text(), /Codex inbox: on/);
  assert.doesNotMatch(found.text(), /playwright/i, "no browser offer without a UI");
});

test("journey installer 5: re-running init on a configured repo asks before changing anything; stories untouched", async (t) => {
  const p = nodeApp(t);
  assert.equal(await init(p, terminal(YES)), 0);
  assert.equal(cli(p.main, ["story", "add", "Keep me"]).status, 0);
  const stories = fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8");
  const config = fs.readFileSync(p.config, "utf8");
  const no = terminal([[/exists/i, "no"]]);
  assert.equal(await init(p, no), 0);
  assert.match(no.asked[0], /exists/i, "the first question");
  assert.equal(no.asked.length, 1);
  assert.equal(fs.readFileSync(p.config, "utf8"), config);
  const again = terminal([[/exists/i, "yes"], ...YES]);
  assert.equal(await init(p, again), 0, again.text());
  assert.equal(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8"), stories);
  assert.equal(read(p.config).project.name, "shop-web");
  assert.equal(fs.readFileSync(path.join(p.main, ".gitignore"), "utf8").split(/\r?\n/).filter((line) => line.trim() === ".trickster/").length, 1);
});

test("init without an interactive terminal is refused: nothing asked, nothing written", async (t) => {
  const p = nodeApp(t);
  const term = terminal(YES);
  assert.equal(await init(p, term, { isTTY: false }), 1);
  assert.equal(term.asked.length, 0);
  const spawned = cli(p.main, ["init"]);
  assert.equal(spawned.status, 1);
  assert.match(spawned.stderr, /interactive terminal/);
  assert.equal(fs.existsSync(p.config), false);
  assert.equal(fs.existsSync(path.join(p.main, ".claude/settings.json")), false);
});

test("init creates or merges trusted project plugin settings only after the typed OK", async (t) => {
  const plugin = read(path.join(ROOT, ".claude-plugin/plugin.json"));
  const owner = new URL(plugin.repository).pathname.split("/")[1];
  for (const existing of [null, { permissions: { allow: ["Read"] }, enabledPlugins: { "other@team": false },
    extraKnownMarketplaces: { team: { source: { source: "github", repo: "team/plugins" } } } }]) {
    const p = nodeApp(t, { scripts: {} });
    const file = path.join(p.main, ".claude/settings.json");
    if (existing) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(existing)); }
    const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    const refused = terminal([[/Type yes to write/, "no"]]);
    assert.equal(await init(p, refused), 1);
    assert.equal(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null, before);
    const approved = terminal([[/Type yes to write/, (question) => {
      assert.match(question, /\.claude\/settings\.json/);
      assert.equal(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null, before);
      return "yes";
    }], [/Type yes to install/, "no"], ...YES]);
    assert.equal(await init(p, approved), 0, approved.text());
    assert.deepEqual(read(file), { ...existing,
      extraKnownMarketplaces: { ...existing?.extraKnownMarketplaces, trickster: {
        source: { source: "github", repo: `${owner}/trickster`, ref: `v${PIN}` },
      } }, enabledPlugins: { ...existing?.enabledPlugins, "trickster@trickster": true },
    });
    const once = fs.readFileSync(file, "utf8");
    assert.equal(await init(p, terminal([[/exists/i, "yes"], [/Type yes to install/, "no"], ...YES])), 0);
    assert.equal(fs.readFileSync(file, "utf8"), once, "repeat setup keeps settings stable");
  }
});

for (const configured of [false, true]) {
  test(`invalid project settings stop init before any question (configured: ${configured})`, async (t) => {
    const p = nodeApp(t, { scripts: {} });
    if (configured) fs.writeFileSync(p.config, JSON.stringify({ version: 1, trickster: PIN }));
    const file = path.join(p.main, ".claude/settings.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (const invalid of ["{ broken JSON", "[]"]) {
      fs.writeFileSync(file, invalid);
      const term = terminal([[/exists/i, "yes"]]);
      await assert.rejects(init(p, term), /\.claude\/settings\.json/);
      assert.deepEqual(term.asked, [], "settings are checked before even the setup-again question");
      assert.equal(fs.readFileSync(file, "utf8"), invalid);
    }
  });
}
