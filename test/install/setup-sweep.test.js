// #754 setup sweep and goals Q&A (docs/features/install-and-update.md, Test plan).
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
const { isScreenChange } = require("../../scripts/lib/ui-targets");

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
  const before = p.snapshot(), misplaced = { ...asked(p, {}), project: { ...p.detect().answers.project, goals: GOALS } }; // #1345: both wrong forms name the key that works
  for (const [answers, line] of [[asked(p, { goals: [GOALS] }), "answers: extras.goals must be one text in quotes, not a list or an object"], [misplaced, "answers: project.goals is not read: put the goals in extras.goals"]]) {
    const no = p.apply(answers);
    assert.ok(no.code !== 0 && no.text.includes(line), no.text);
    assert.deepEqual(p.snapshot(), before, "nothing written");
  }
  const done = p.apply(asked(p, { ci: "local", profile: "strict", goals: GOALS }));
  assert.equal(done.code, 0, done.text);
  const config = read(p.config);
  assert.equal(config.prGate?.ci, "local");
  assert.equal(config.prGate?.profiles?.default, "strict");
  assert.equal(config.project.goals, GOALS);
  assert.deepEqual(validateConfig(config), []);
});
test("answers asking quick with local checks are accepted: the refusal fell with #870 (profile-proof value 7)", T, (t) => {
  const p = nodeApp(t);
  const done = p.apply(asked(p, { ci: "local", profile: "quick" }));
  assert.equal(done.code, 0, done.text);
  assert.equal(read(p.config).prGate.profiles.default, "quick");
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
  for (const says of [/solo or (a )?team/i, /real users/i,/extras\.profile/, /extras\.ci/, /extras\.goals/,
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

// #793, #794 setup flow (docs/features/install-and-update.md): a frontend one level down, and the skill's missing steps.
const front = (p, dir, dep, scripts = {}) => put(p.main, `${dir}/package.json`, JSON.stringify({ scripts, devDependencies: { [dep]: "1.0.0" } }));
const lanesOf = (found) => found.answers.lanes.map((lane) => [lane.name, lane.command, lane.files]);
const webLane = (dir) => [`test-${dir}`, `npm --prefix ${dir} test`, [`${dir}/**`]];
const PYTEST = ["unit", "python -m pytest", ["**/*.py"]];
function pyApp(t) {
  const p = nodeApp(t);
  fs.rmSync(path.join(p.main, "package.json"));
  put(p.main, "app.py", "");
  put(p.main, "requirements.txt", "flask\n");
  put(p.main, "tests/test_app.py", "");
  return p;
}

test("detect proposes the ui and a test lane of a web/ frontend beside Python, and the answers write a valid config", T, (t) => {
  const p = pyApp(t);
  front(p, "web", "vite", { dev: "vite", test: "vitest run" });
  const before = p.snapshot();
  const found = p.detect();
  assert.deepEqual(p.snapshot(), before, "nothing written");
  const { ui } = found.answers.extras;
  assert.deepEqual([ui.command, ui.url], ["npm --prefix web run dev", "http://localhost:5173"]);
  assert.deepEqual(lanesOf(found), [PYTEST, webLane("web")]);
  const screen = (file) => isScreenChange([file], { ui });
  for (const type of ["html", "css", "scss", "jsx", "tsx", "vue", "svelte", "astro"]) assert.ok(screen(`web/src/page.${type}`), `a .${type} file under web/ is a screen`);
  assert.ok(screen("web/index.html"), "a screen file directly in web/");
  for (const file of ["web/server.js", "web/vite.config.ts", "web/package.json", "app.py", "docs/page.html"]) assert.equal(screen(file), false, file);
  const done = p.apply(found.answers);
  assert.equal(done.code, 0, done.text);
  const config = read(p.config);
  assert.deepEqual(validateConfig(config), []);
  assert.deepEqual(config.ui.files, ui.files);
  assert.equal(config.ui.screenshotLane.command, "npm --prefix web run dev");
});

test("detect takes the ui from the first UI folder by name, with run start, and adds a test lane for each UI folder", T, (t) => {
  const p = pyApp(t);
  front(p, "web", "vite", { dev: "vite", test: "vitest run" });
  front(p, "admin", "react", { start: "serve", test: "jest" });
  front(p, "api", "express", { test: "jest" });
  gitIn(p.main, "add", "admin");
  gitIn(p.main, "commit", "-q", "-m", "admin");
  const found = p.detect();
  assert.deepEqual([found.answers.extras.ui.command, found.answers.extras.ui.url], ["npm --prefix admin run start", "http://localhost:3000"]);
  assert.deepEqual(lanesOf(found), [PYTEST, webLane("admin"), webLane("web")]);
});

test("detect leaves the ui command empty and adds no lane for a UI folder with no dev, start or test script", T, (t) => {
  const p = pyApp(t);
  front(p, "frontend", "react");
  const found = p.detect();
  assert.equal(found.answers.extras.ui.command, "");
  assert.deepEqual(lanesOf(found), [PYTEST]);
});

test("detect skips an ignored folder, a folder name with a space and a folder two levels down", T, (t) => {
  const p = pyApp(t);
  put(p.main, ".gitignore", "node_modules/\nbuild-copy/\n");
  for (const dir of ["a web", "apps/site", "build-copy", "web"]) front(p, dir, "vite", { dev: "vite", test: "vitest run" });
  const found = p.detect();
  assert.equal(found.answers.extras.ui.command, "npm --prefix web run dev");
  assert.deepEqual(lanesOf(found), [PYTEST, webLane("web")]);
});

test("detect looks into subfolders only while the root has no UI", T, (t) => {
  const p = nodeApp(t);
  front(p, "web", "vite", { dev: "vite", test: "vitest run" });
  assert.equal(p.detect().answers.extras.ui.command, "npm --prefix web run dev");
  put(p.main, "package.json", JSON.stringify({ name: "shop-web", scripts: { dev: "next" }, dependencies: { next: "1.0.0" } }));
  const found = p.detect();
  assert.deepEqual(found.answers.extras.ui, { command: "npm run dev", url: "http://localhost:3000" });
  assert.deepEqual(found.answers.lanes, []);
});

/** The setup skill with wrapped lines joined; every read also holds it to its 90 lines */
function skill() {
  const text = fs.readFileSync(path.join(ROOT, "skills", "setup", "SKILL.md"), "utf8");
  assert.ok(text.trimEnd().split("\n").length <= 90, "skills/setup/SKILL.md stays within 90 lines");
  return text.replace(/[ \t\r]*\n\s*/g, " ");
}
const says = (...wanted) => { const text = skill(); for (const one of wanted) assert.match(text, one); };

// #697: the push of the base is the owner's `trickster first-push`, no longer a hand-typed git push
test("the setup skill offers to create the missing GitHub remote and names the owner's first-push for the base", () => {
  says(/`origin`/, /Private\b.{0,20}\bPublic\b.{0,20}\bNot now/, /gh repo create/, /never `--push`/, /without `gh` setup prints the commands/i,
    /`empty-origin`.{0,120}`trickster first-push`.{0,80}an agent never runs it/i);
});

test("the setup skill ends its offers in one multi-select of tools, skills, references and screen targets", () => {
  says(/multi-select.{0,80}\btools\b.{0,80}\bskills\b.{0,80}\breferences\b.{0,80}\bscreen targets\b/i, /skill `references`/,
    /without a UI/i, /unticked.{0,80}not asked again/i);
  assert.doesNotMatch(skill(), /\*\*Offers\*\*, each a question/);
});

test("the setup skill moves a long architecture text to docs/architecture.md and leaves one line pointing there", () => {
  says(/docs\/architecture\.md/, /one line point/i, /append/i);
  assert.match(fs.readFileSync(path.join(ROOT, "rules", "playbook-homes.md"), "utf8"), /^\|\s*9\s*\|.*docs\/architecture\.md/m);
});

test("the setup skill installs Playwright and its browser at the repository root and ignores node_modules/", () => {
  says(/npm install -D playwright.{0,80}npx playwright install chromium/, /repository root/i, /`node_modules\/`.{0,60}`\.gitignore`/,
    /owner runs/i);
});

test("the setup skill asks the goals questions in two rounds of at most 4", () => {
  says(/at most (4|four) questions/i, /two rounds/i);
});
