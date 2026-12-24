// Shared by the #438 workflow-simplification tests (docs/specs/workflow-simplify.md, workflow-simplify-part2.md): the
// story CLI in a temp project (spaces, non-ASCII letters), a list seeded in the new model, facts written through the
// store, and `<state>/view.json`. Choices of these tests (the specs name the file, not its shape): view.json is
//   { at: <iso>, prs: { "<n>": { state: "OPEN"|"MERGED"|"CLOSED", branch } }, branches: { "<branch>": { head, ahead } } }
// (`ahead` = commits ahead of the base); a stored story keeps no `stage`. Change the shape here, in one place.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { storyProject, CLI } = require("./story-mgmt");
const { openStore } = require("../../scripts/story/store");

const AT = new Date().toISOString(); // today: an older open story has points due (#689)
/** A story as the new model stores it: no `stage`, no `stageLog`; a step is { id, type, text, serves?, done, at, addedAt } */
const story = (id, fields = {}) => ({ id, title: `Story ${id} é`, details: "", kind: "feature", level: "story", needs: null, agent: null, link: null, steps: [], nextStep: 1,
  order: id, by: "you", addedAt: AT, updatedAt: AT, touchedAt: AT, doneAt: null, doneWhen: ["it works"], log: [], ...fields });
const main = (id, fields = {}) => story(id, { level: "main", mainState: "active", title: `Main ${id} ü`, ...fields });

/** A story project; p.seed(items) writes the list (after one add, so the state folder and the clone letter exist); p.view(view) writes view.json */
function simplify(t, config = {}) {
  const p = storyProject(t, config, {});
  // gh is the fake node script (an empty PR list unless a test writes p.ghFile): the real gh is never run
  p.ghFile = path.join(p.dir, "gh prs.json");
  fs.writeFileSync(p.ghFile, "[]");
  Object.assign(p.env, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: p.ghFile });
  p.ok("add", "Seed é");
  p.listFile = path.join(p.state, "stories.json");
  p.seed = (items, extra = {}) => {
    fs.writeFileSync(p.listFile, JSON.stringify({ version: 3, next: Math.max(0, ...items.map((one) => one.id)) + 1, foreign: [], items, ...extra }, null, 2));
  };
  /** a story's fields changed in the file itself (a past date: time travel, the CLI has no clock) */
  p.patch = (id, fields) => {
    const list = JSON.parse(fs.readFileSync(p.listFile, "utf8"));
    fs.writeFileSync(p.listFile, JSON.stringify({ ...list, items: list.items.map((one) => (one.id === Number(id) ? { ...one, ...fields } : one)) }, null, 2));
  };
  p.view = ({ prs = {}, branches = {}, at = new Date().toISOString() } = {}) => fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at, prs, branches }));
  p.viewFile = path.join(p.state, "view.json");
  p.as = (agent, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: agent } });
  /** a fact through the store, as a tool wrote it (never `story fact`: a core kind is not typed by hand) */
  p.record = (id, kind, data = {}, by = "ship") => openStore(p.main).record({ story: String(id), kind, by, via: "tool", data });
  p.show = (id) => p.ok("show", String(id));
  p.refuses = (args, ...patterns) => {
    const before = fs.readFileSync(p.listFile, "utf8");
    const done = p.run(...args);
    if (done.status !== 1) throw new Error(`expected a refusal (exit 1), got ${done.status}: ${done.stdout}${done.stderr}`);
    for (const pattern of patterns) if (!pattern.test(done.stderr)) throw new Error(`stderr ${JSON.stringify(done.stderr)} does not match ${pattern}`);
    if (fs.readFileSync(p.listFile, "utf8") !== before) throw new Error("a refusal wrote the list");
    return done.stderr;
  };
  return p;
}

/**
 * A project whose state holds `items` (old model) and `facts`; p.migrate() runs the config format 8 step's `state(dir)`
 * once (gh is the fake node script, a PR list from `prs`) and returns what it printed; p.list() / p.raw() read the list.
 */
function migrating(t, items, { facts = [], prs = [], extra = {} } = {}) {
  const p = simplify(t);
  p.seed(items, extra);
  fs.writeFileSync(path.join(p.state, "facts.jsonl"), facts.map((one) => `${JSON.stringify(one)}\n`).join(""));
  const ghFile = p.ghFile;
  fs.writeFileSync(ghFile, JSON.stringify(prs));
  p.raw = () => fs.readFileSync(p.listFile, "utf8");
  p.baks = () => fs.readdirSync(p.state).filter((name) => name.endsWith(".bak"));
  p.migrate = ({ ghDown = false } = {}) => {
    const { MIGRATIONS } = require("../../scripts/lib/migrations");
    const step = MIGRATIONS.find((one) => one.to === 8 && typeof one.state === "function");
    if (!step) throw new Error("MIGRATIONS has no step `to: 8` that migrates the state");
    const printed = [];
    const log = console.log;
    const saved = { gh: process.env.TRICKSTER_GH, file: process.env.FAKE_GH_FILE, down: process.env.FAKE_GH_DOWN };
    process.env.TRICKSTER_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
    process.env.FAKE_GH_FILE = ghFile;
    if (ghDown) process.env.FAKE_GH_DOWN = "1";
    console.log = (...args) => printed.push(args.join(" "));
    try { const said = step.state(p.state); if (said) printed.push(String(said)); } finally {
      console.log = log;
      for (const [key, value] of [["TRICKSTER_GH", saved.gh], ["FAKE_GH_FILE", saved.file], ["FAKE_GH_DOWN", saved.down]]) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    }
    return printed.join("\n");
  };
  return p;
}

/** The plan's change list of one type (docs/specs/plan-three-features.md): batch.changes = [{ type: "joined"|"removed", id, why, at }] */
const changesOf = (batch, type) => (batch?.changes || []).filter((one) => one.type === type);

module.exports = { simplify, migrating, story, main, changesOf, AT, ROOT, CLI };
