// #438 Fix 9c (docs/specs/workflow-simplify-part3.md, "Fix 9c: night-sized stories", Test plan 9c): `story card save` counts the
// card's ## Build items; over 4 it prints `too big for a night` and a split proposal of `story add --parent <id>` lines and
// marks the story; `story orchestrate` prints `#<id> left out: too big for a night` for it and the Away line omits it.
// Real CLI children in a temp project (fake gh); each ends before the test does. Choice of these tests (not fixed by the
// spec): the split proposal for 5 items is two child lines, each `story add "<title>" --parent <id>`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy } = require("../helpers/project");
const { SECTIONS } = require("../../scripts/story/cards");

const CLI = path.join(ROOT, "bin", "trickster.js");
const card = (items) => SECTIONS.map((name) => `## ${name}\n${name === "Build" ? Array.from({ length: items }, (_, at) => `- build item ${at + 1}`).join("\n") : name === "Files" ? "- `src/night.js`" : `Job ${name}`}`).join("\n\n");

/** a project with chore stories #1 (the card's) and #2 (specced, never carded): both are in the Away plan before any card */
function setup(t) {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
  saveCopy(p.main);
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  const env = { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") };
  delete env.TRICKSTER_AGENT;
  p.cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, env, encoding: "utf8", windowsHide: true, timeout: 60000 });
  for (const title of ["Chore one", "Chore two"]) assert.equal(p.cli("story", "add", title, "--kind", "chore", "--size", "S").status, 0);
  p.save = (items) => {
    const file = path.join(p.dir, `card-${items}.md`);
    fs.writeFileSync(file, card(items));
    return p.cli("story", "card", "save", "1", file);
  };
  p.say = (run) => `${run.stdout}\n${run.stderr}`;
  return p;
}

test("saving a card with 5 Build items prints too big for a night and a split into two child stories of the parent", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const run = p.save(5);
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /too big for a night/);
  const adds = run.stdout.split(/\r?\n/).filter((line) => /story add\b.*--parent 1\b/.test(line));
  assert.equal(adds.length, 2, run.stdout);
});

test("saving a card with 4 Build items is not marked and proposes no split", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const run = p.save(4);
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(p.say(run), /too big for a night|--parent/);
  assert.doesNotMatch(p.cli("story", "orchestrate").stdout, /left out: too big for a night/);
});

test("orchestrate prints the left-out line for a marked story and the Away line omits it", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const before = p.cli("story", "orchestrate").stdout.split(/\r?\n/).find((line) => /Then Away for up to/.test(line)) || "";
  assert.match(before, /#1\b/, "without the mark #1 is planned");
  assert.equal(p.save(5).status, 0);
  const out = p.cli("story", "orchestrate");
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /^[^\n]*\(#1\) left out: too big for a night$/m);
  const away = out.stdout.split(/\r?\n/).find((line) => /Then Away for up to/.test(line)) || "";
  assert.match(away, /#2\b/);
  assert.doesNotMatch(away, /#1\b/);
});
