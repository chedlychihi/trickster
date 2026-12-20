// Journey update, config format 5 (split from update.test.js to stay under the file size limit; same helpers, same fixtures).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, PIN, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const run = (pkg, cwd, args, env = {}) => spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], {
  cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...env },
});
const update = (pkg, p, src) => run(pkg, p.wt, ["update", "--source", src.dir]);

// #300 work router, Part 1 (docs/specs/work-router-parts.md "Migration: config format 5"; work-router.md Test plan
// Route journeys 8-9): MIGRATIONS `to: 5` drops prGate.lightPath (false: nothing is tiny) and moves a light card's
// path to its story's route; a second update changes nothing.
/** A format 4 project with prGate.lightPath set, story #1 and its saved card with path "light" (the light path's card file) */
function lightProject(t, lightPath) {
  const p = project(t, { config: minimalConfig({ version: 4, channel: "dev", branches: { base: "main" }, prGate: { lightPath } }) });
  p.state = path.join(p.main, ".trickster");
  const added = run(ROOT, p.wt, ["story", "add", "Light fix é", "--kind", "fix"]);
  assert.equal(added.status, 0, added.stderr);
  fs.mkdirSync(path.join(p.state, "cards"), { recursive: true });
  const text = "## Files\n- `docs/guide.md`\n";
  fs.writeFileSync(path.join(p.state, "cards", "1.json"), JSON.stringify({ id: 1, for: "builder", path: "light", text, at: "2026-11-27T10:00:00.000Z" }));
  fs.writeFileSync(path.join(p.state, "format.json"), JSON.stringify({ format: 4, version: PIN }));
  return p;
}
const routeOf = (p) => read(path.join(p.state, "stories.json")).items.find((item) => item.id === 1).route;

test("journey update: format 5 drops prGate.lightPath naming its value, moves a light card to the tiny route; a second update changes nothing", (t) => {
  const p = lightProject(t, { maxLines: 150 });
  const src = sourceRepo(t); // one source for both updates: a second source tags another commit (refused as a moved tag)
  const done = update(ROOT, p, src);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const config = read(path.join(p.wt, "trickster.config.json"));
  assert.deepEqual([config.version, Object.hasOwn(config.prGate || {}, "lightPath")], [require("../../scripts/lib/config").FORMAT, false]);
  assert.ok(done.stdout.includes('notice: prGate.lightPath {"maxLines":150} replaced by the tiny route: at most 20 changed lines (prGate.router.tinyMaxLines)'), done.stdout);
  assert.deepEqual(routeOf(p), { path: "tiny", by: "auto", why: "light path" });
  assert.equal(Object.hasOwn(read(path.join(p.state, "cards", "1.json")), "path"), false, "the card lost its path");
  assert.match(run(ROOT, p.wt, ["story", "show", "1"]).stdout, /\btiny\b/);
  const files = [path.join(p.wt, "trickster.config.json"), path.join(p.state, "stories.json"), path.join(p.state, "cards", "1.json")];
  const before = files.map((file) => fs.readFileSync(file, "utf8"));
  const again = update(ROOT, p, src);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.deepEqual(files.map((file) => fs.readFileSync(file, "utf8")), before, "the second update changes nothing");
  assert.doesNotMatch(again.stdout, /prGate\.lightPath/);
});

test("journey update: format 5 turns prGate.lightPath false into nothing tiny: a docs card routes normal", (t) => {
  const p = lightProject(t, false);
  const done = update(ROOT, p, sourceRepo(t));
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const config = read(path.join(p.wt, "trickster.config.json"));
  assert.deepEqual([config.version, config.prGate.lightPath, config.prGate.router], [require("../../scripts/lib/config").FORMAT, undefined, { tinyMaxLines: 0, tinyPaths: [] }]);
  assert.ok(done.stdout.includes("notice: prGate.lightPath false: nothing is tiny (prGate.router.tinyMaxLines 0, tinyPaths [])"), done.stdout);
  assert.equal(run(ROOT, p.wt, ["story", "add", "Docs chore ü", "--kind", "chore", "--track", "general"]).status, 0);
  const card = path.join(p.dir, "docs card.md");
  fs.writeFileSync(card, ["Files", "Build", "Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"]
    .map((name) => `## ${name}\n- ${name === "Files" ? "`docs/guide.md`" : "the text"}\n`).join("\n"));
  const saved = run(ROOT, p.wt, ["story", "card", "save", "2", card]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /[^\n]*\(#2\) route normal\b/);
});
