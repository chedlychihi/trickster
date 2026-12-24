// #1274 part B (docs/specs/moving-project.md value 6, Test plan "Journey ship-question"): `trickster setup --ship ask|free`
// writes and takes out its own ask rules for ship and merge, and nothing else.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project } = require("../helpers/project");
const { prepareSettings, SETTINGS } = require("../../scripts/install/plugin-settings");

const MINE = ["Bash(git push:*)", "Bash(trickster ship --dry-run)"];

/** A project with trickster's settings and the user's own ask rules */
function asked(t) {
  const p = project(t);
  const file = path.join(p.main, SETTINGS);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ permissions: { ask: MINE } }));
  prepareSettings(p.main)();
  p.ask = () => JSON.parse(fs.readFileSync(file, "utf8")).permissions.ask;
  p.ship = (value) => {
    const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "setup", "--ship", value], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  };
  return p;
}
/** Is `command` in this shell matched by one of the rules? (`*` any text, a trailing `:*` the same) */
const asks = (rules, shell, command) => rules.some((rule) => {
  const found = /^(\w+)\((.*)\)$/.exec(rule);
  if (!found || found[1] !== shell) return false;
  const pattern = found[2].replace(/:\*$/, " *").split("*").map((one) => one.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*").replace(/ \.\*$/, "(?: .*)?");
  return new RegExp(`^${pattern}$`).test(command);
});

test("--ship ask makes ship and merge ask in both shells; --ship free takes exactly those rules out", { timeout: 120000 }, (t) => {
  const p = asked(t), before = p.ask();
  p.ship("ask");
  const now = p.ask(), added = now.filter((rule) => !before.includes(rule));
  for (const shell of ["Bash", "PowerShell"]) for (const command of ["trickster ship", "trickster merge 5"]) assert.ok(asks(now, shell, command), `${shell} ${command}`);
  for (const other of ["trickster check", "trickster story list", "git merge origin/main"]) assert.ok(!asks(added, "Bash", other), `not ${other}`);
  p.ship("free");
  assert.deepEqual(p.ask(), before, "the user's own rules and trickster's others stay");
});

test("an update leaves the answer as it is: asked stays asked, never answered or free adds none", { timeout: 120000 }, (t) => {
  const p = asked(t), never = p.ask();
  p.ship("ask");
  const yes = p.ask();
  prepareSettings(p.main)();
  assert.deepEqual(p.ask(), yes);
  p.ship("free");
  prepareSettings(p.main)();
  assert.deepEqual(p.ask(), never);
});

test("--ship free names each rule it takes out, and says so when there is none", { timeout: 120000 }, (t) => {
  const p = asked(t), before = p.ask();
  p.ship("ask");
  const added = p.ask().filter((rule) => !before.includes(rule));
  const free = () => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "setup", "--ship", "free"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 }).stdout;
  const out = free();
  for (const rule of added) assert.ok(out.includes(`removed ${rule}`), `${rule}: ${out}`);
  assert.doesNotMatch(free(), /removed /);
});
