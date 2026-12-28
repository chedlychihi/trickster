// Playbooks exist and are seen (#647; docs/features/how-trickster-learns.md): setup and update create a missing playbook from its
// template and never touch an existing one or CLAUDE.md; a bad path writes nothing; session start and doctor name a missing one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

const TEAM = "docs/rules/team-playbook.md";
const OWNER = "docs/rules/owner-playbook.md";
const node = (cwd, script, args, extra = {}) => spawnSync(process.execPath, [path.join(ROOT, script), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000, ...extra });
const cli = (cwd, ...args) => node(cwd, "bin/trickster.js", args);
const welcome = (cwd) => node(cwd, "scripts/hooks/welcome.js", [], { input: "{}", env: { ...process.env, CLAUDE_PROJECT_DIR: cwd } });
const read = (root, file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (root, file) => fs.existsSync(path.join(root, file));
function write(root, file, text) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}
// working rules under an existing Workflow section: nothing for the code to add, move or rewrite
const CLAUDE = "\uFEFF# Shop\r\n\r\n## Workflow\r\n\r\n- Never ask twice.\r\n- Owner: short replies, café";
const outline = (text) => text.split(/\r?\n/).filter((line) => /^##? /.test(line));
function assertFromTemplate(root, file, template) {
  assert.ok(exists(root, file), `${file} created`);
  const text = read(root, file);
  assert.deepEqual(outline(text), outline(read(ROOT, template)), "the template's title and ## headings");
  assert.doesNotMatch(text, /The template of a project/, "the project's own file, not a copy of the template's intro");
  assert.ok(text.split(/\r?\n/).some((line) => line.trim() && !line.startsWith("#")), "says what goes there");
}

function runSetup(p) {
  const file = path.join(p.dir, "answers é.json");
  fs.writeFileSync(file, JSON.stringify({ project: { name: "x", owner: "t", clone: "a" }, branches: { base: "main", live: "main" }, lanes: [], extras: { ui: false, codex: false } }));
  return cli(p.main, "setup", "--answers", file);
}
const updateConfig = (extra = {}) => minimalConfig({ ...DEV_CHANNEL, trickster: "0.0.0", branches: { base: "main" }, project: { name: "x", owner: "t" }, ...extra });

test("setup creates both playbooks from the templates in a fresh repo", (t) => {
  const p = project(t, { config: null });
  write(p.main, "CLAUDE.md", CLAUDE);
  const run = runSetup(p);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(read(p.main, "CLAUDE.md"), CLAUDE);
  assertFromTemplate(p.main, TEAM, "rules/team-playbook.md");
  assertFromTemplate(p.main, OWNER, "rules/owner-playbook.md");
});

test("a second setup changes neither playbook, edited or not", (t) => {
  const p = project(t, { config: null });
  assert.equal(runSetup(p).status, 0);
  assert.ok(exists(p.main, TEAM) && exists(p.main, OWNER), "both created by the first run");
  write(p.main, TEAM, "\uFEFF# Ours\r\ncafé");
  const before = [TEAM, OWNER].map((file) => fs.readFileSync(path.join(p.main, file)));
  const again = runSetup(p);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.deepEqual([TEAM, OWNER].map((file) => fs.readFileSync(path.join(p.main, file))), before);
});

test("update creates a missing playbook and leaves an edited one byte for byte", (t) => {
  const p = project(t, { config: updateConfig() });
  write(p.wt, OWNER, "\uFEFF# Ours\r\ncafé");
  write(p.wt, "CLAUDE.md", CLAUDE);
  const before = fs.readFileSync(path.join(p.wt, OWNER));
  const run = cli(p.wt, "update", "--source", sourceRepo(t).dir);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(read(p.wt, "CLAUDE.md"), CLAUDE);
  assertFromTemplate(p.wt, TEAM, "rules/team-playbook.md");
  assert.deepEqual(fs.readFileSync(path.join(p.wt, OWNER)), before);
});

// [name, the refused configured path, prepares the checkout, where a write would land]
const BAD = [
  ["a path outside the project", "../outside é/owner.md", () => {}, (p) => path.join(p.dir, "outside é", "owner.md")],
  ["a path through a junction", "docs/linked/owner.md", (p, top) => {
    fs.mkdirSync(path.join(p.dir, "elsewhere é"));
    fs.mkdirSync(path.join(top, "docs"), { recursive: true });
    fs.symlinkSync(path.join(p.dir, "elsewhere é"), path.join(top, "docs", "linked"), "junction");
  }, (p) => path.join(p.dir, "elsewhere é", "owner.md")],
];
for (const [name, bad, prepare, landing] of BAD) {
  const playbook = { team: TEAM, owner: bad };
  test(`setup refuses ${name} and writes nothing`, (t) => {
    const config = minimalConfig({ playbook });
    const p = project(t, { config });
    prepare(p, p.main);
    const run = runSetup(p);
    assert.notEqual(run.status, 0, run.stdout + run.stderr);
    assert.ok((run.stdout + run.stderr).includes(JSON.stringify(bad)), `names ${bad}: ${run.stderr}`);
    assert.equal(fs.existsSync(landing(p)), false);
    assert.equal(exists(p.main, TEAM), false);
    assert.equal(exists(p.main, ".claude/settings.json"), false);
    assert.equal(read(p.main, "trickster.config.json"), config);
  });

  test(`update resets ${name} to the default and says so in one line`, (t) => {
    const p = project(t, { config: updateConfig({ playbook }) });
    prepare(p, p.wt);
    const run = cli(p.wt, "update", "--source", sourceRepo(t).dir);
    assert.equal(run.status, 0, run.stdout + run.stderr);
    const said = run.stdout.split("\n").filter((line) => line.includes(JSON.stringify(bad)));
    assert.equal(said.length, 1, run.stdout);
    assert.match(said[0], /^notice: playbook\.owner .*reset to the default/);
    assert.equal(fs.existsSync(landing(p)), false);
    assert.equal(JSON.parse(read(p.wt, "trickster.config.json")).playbook.owner, undefined);
    assert.ok(exists(p.wt, OWNER), "the default playbook is created");
  });
}

const CUSTOM = { team: "notes é/team.md", owner: "notes é/mine.md" };
const missing = (file) => `Playbook missing: ${file}: run trickster update`;
const SEEN = [
  ["session start", (p) => {
    const run = welcome(p.main);
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
  }],
  ["doctor", (p) => cli(p.main, "doctor").stdout],
];
for (const [name, output] of SEEN) {
  test(`${name} names each missing configured playbook once on the owner's clone, and none once both exist`, (t) => {
    const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, playbook: CUSTOM }) });
    const none = output(p);
    for (const file of Object.values(CUSTOM)) assert.equal(none.split(missing(file)).length - 1, 1, `${file} in:\n${none}`);
    for (const file of Object.values(CUSTOM)) write(p.main, file, "# Playbook\n");
    assert.doesNotMatch(output(p), /Playbook missing/);
  });

  test(`${name} never tells a non-owner clone of the owner playbook`, (t) => {
    const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "nobody-é-647" } }) });
    const text = output(p);
    assert.ok(text.includes(missing(TEAM)), text);
    assert.ok(!text.includes(OWNER), text);
  });
}

test("session start keeps the welcome and names a refused playbook path once", (t) => {
  const bad = "../outside é/team.md";
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, playbook: { team: bad, owner: OWNER } }) });
  write(p.main, OWNER, "# Playbook\n");
  const run = welcome(p.main);
  assert.equal(run.status, 0, run.stderr);
  assert.ok(run.stdout, "the welcome is not lost");
  const text = JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
  assert.equal(text.split(bad).length - 1, 1, text);
  assert.match(text, /Playbook path refused/);
  assert.ok(text.includes(`also read ${OWNER}`), text);
});

test("doctor names each refused playbook path as a problem, keeps its later notes and exits 1", (t) => {
  const playbook = { team: "../outside é/team.md", owner: ".git/owner.md" };
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, playbook }) });
  p.git("tag", "main");
  const run = cli(p.main, "doctor");
  assert.equal(run.status, 1, run.stdout + run.stderr);
  for (const file of Object.values(playbook)) {
    assert.equal(run.stdout.split("\n").filter((line) => line.startsWith("problem: Playbook path refused") && line.includes(JSON.stringify(file))).length, 1, run.stdout);
  }
  assert.match(run.stdout, /warning: tag main:/);
});

test("REPAIRS: a refused playbook path is dropped for the default, noticed once; a good one stays", () => {
  const { REPAIRS } = require("../../scripts/lib/migrations");
  const apply = (raw) => REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(raw));
  const notices = (raw) => REPAIRS.map((step) => step.notice?.(raw)).filter(Boolean).join("\n");
  const raw = { playbook: { team: "notes é/team.md", owner: ".GIT/owner.md" } };
  assert.match(notices(raw), /playbook\.owner "\.GIT\/owner\.md" refused.*reset to the default/);
  assert.doesNotMatch(notices(raw), /playbook\.team/);
  const fixed = apply(raw);
  assert.deepEqual(fixed, { playbook: { team: "notes é/team.md" } });
  assert.deepEqual(apply(fixed), fixed, "a second run changes nothing");
  assert.equal(notices(fixed), "");
});

for (const skill of ["setup", "update"]) {
  test(`the ${skill} skill sorts CLAUDE.md working rules by rule playbook-homes, only on the owner's yes, with no table of its own`, () => {
    const text = read(ROOT, `skills/${skill}/SKILL.md`);
    for (const said of [/CLAUDE\.md/, /playbook-homes/, /\byes\b/i]) assert.match(text, said);
    assert.doesNotMatch(text, /^\|\s*(stays|team|owner)\s*\|/m);
  });
}

test("rule playbook-loop opens by pointing at rule playbook-homes", () => {
  assert.match(read(ROOT, "rules/playbook-loop.md").split("## The loop")[0], /playbook-homes/);
});
