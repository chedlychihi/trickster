// #1198 (docs/specs/own-agents.md, "Rules"): the entry's keys, the risky path of its file and the format step.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { smallCard, FIRST_RUN } = require("../helpers/card");
const { validateConfig, parseConfig, FORMAT } = require("../../scripts/lib/config");
const { MIGRATIONS } = require("../../scripts/lib/migrations");

const problems = (...extensions) => validateConfig({ version: FORMAT, trickster: "1.0.0", extensions });
const entry = { kind: "agent", name: "command-tester" };

test("an entry with only a name is valid, and so is one with files and a result", () => {
  assert.deepEqual(problems(entry), []);
  assert.deepEqual(problems({ ...entry, files: ["src/commands/**"], result: "stop" }), []);
  assert.deepEqual(problems({ ...entry, result: "report" }), []);
});

for (const [what, extensions, key] of [
  ["an unknown key", [{ ...entry, moment: "build" }], /extensions\[0\]\.moment: unknown key/],
  ["no name", [{ kind: "agent" }], /extensions\[0\]\.name/],
  ["a result other than report or stop", [{ ...entry, result: "block" }], /extensions\[0\]\.result/],
  ["files that are no list", [{ ...entry, files: "src/**" }], /extensions\[0\]\.files/],
  ["the same name twice", [entry, entry], /extensions\[1\]\.name: .*command-tester.*twice/],
]) {
  test(`an entry with ${what} is refused, naming the key`, () => {
    const found = problems(...extensions);
    assert.ok(found.some((line) => key.test(line)), found.join("; "));
  });
}

test("the file of an entry is a risky path, in a change that holds code too", { timeout: 120000 }, (t) => {
  const p = project(t, { config: minimalConfig({ extensions: [entry] }) });
  const card = path.join(p.dir, "card.md");
  fs.writeFileSync(card, smallCard({ files: [".claude/agents/command-tester.md", "src/cart.js"], risk: FIRST_RUN }));
  const cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  put(p.main, "src/cart.js", "x");
  for (const args of [["story", "add", "A change", "--kind", "chore"], ["story", "card", "save", "1", card]]) {
    const run = cli(...args);
    assert.equal(run.status, 0, run.stdout + run.stderr);
  }
  const item = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8")).items[0];
  assert.equal(item.route.path, "risky");
});

test("one format step brings a config to the format that knows the kind and changes nothing else", () => {
  assert.ok(FORMAT > 21, `format ${FORMAT}`);
  assert.equal(MIGRATIONS.filter((one) => one.to === FORMAT).length, 1);
  const raw = { version: 21, trickster: "1.0.0", extensions: [] };
  const step = MIGRATIONS.find((one) => one.to === FORMAT);
  assert.deepEqual({ ...(step.config ? step.config(raw, { glob: false }) : raw), version: 21 }, raw);
  assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8")).version, FORMAT, "this repository's config moves with it");
  assert.doesNotThrow(() => parseConfig(JSON.stringify({ version: FORMAT, trickster: "1.0.0", extensions: [entry] })));
});
