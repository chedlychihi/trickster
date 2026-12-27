// #1101 (docs/specs/agents-per-profile.md): the shipped model and effort of every agent (value 1) and what the config
// takes under work.profiles.<name>.agents (value 2). The start's rules: test/story/agents-per-profile.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");

const AGENTS = path.join(ROOT, "agents");
const { validateConfig, withDefaults, FORMAT } = require(path.join(ROOT, "scripts", "lib", "config"));
const errors = (agents) => validateConfig({ version: FORMAT, trickster: PIN, work: { profiles: { normal: { agents } } } });

// value 1: kind → [model, effort]
const SHIPPED = Object.fromEntries([
  ["sonnet", "medium", ["builder", "test-writer", "card-reviewer", "ci-fixer", "pr-shipper", "screens-checker", "module-reviewer", "spec-writer"]],
  ["opus", "medium", ["security-reviewer", "spec-reviewer", "ux-reviewer"]],
  ["sonnet", "low", ["docs-checker", "researcher", "retro"]],
  ["haiku", "low", ["explore-cheap", "prompt-reader", "qa-runner", "tracker"]],
].flatMap(([model, effort, kinds]) => kinds.map((kind) => [kind, [model, effort]])));
const LATER = ["spec-reviewer", "ux-reviewer"]; // their move to opus comes with #1181: the model is not checked here

test("every agent file carries the shipped model and effort, none above medium", { timeout: 120000 }, () => {
  const files = fs.readdirSync(AGENTS).filter((file) => file.endsWith(".md"));
  assert.deepEqual(files.map((file) => file.slice(0, -3)).sort(), Object.keys(SHIPPED).sort(), "a new agent needs its row in value 1");
  for (const file of files) {
    const text = fs.readFileSync(path.join(AGENTS, file), "utf8");
    const kind = file.slice(0, -3), [model, effort] = SHIPPED[kind];
    assert.equal(/^effort:\s*(\S+)/m.exec(text)?.[1], effort, `${kind}: effort`);
    if (!LATER.includes(kind)) assert.equal(/^model:\s*(\S+)/m.exec(text)?.[1], model, `${kind}: model`);
  }
});

test("a profile takes a model, effort and number for every kind of agent; the profiles are normal and night", { timeout: 120000 }, () => {
  for (const kind of Object.keys(SHIPPED)) assert.deepEqual(errors({ [kind]: { model: "fable", effort: "low", ...(kind === "builder" ? {} : { most: 2 }) } }), [], kind);
  assert.deepEqual(Object.keys(withDefaults({ version: FORMAT, trickster: PIN }).work.profiles).sort(), ["night", "normal"]);
});

test("an unknown kind, model or effort is refused with the list; builder.most is refused for the builders knob", { timeout: 120000 }, () => {
  const said = (agents) => errors(agents).join("\n");
  assert.match(said({ nobody: { model: "haiku" } }), /nobody[\s\S]*researcher|researcher[\s\S]*nobody/);
  assert.match(said({ researcher: { model: "gpt" } }), /haiku.*sonnet.*opus.*fable/);
  assert.match(said({ researcher: { effort: "high" } }), /low.*medium/);
  assert.match(said({ builder: { most: 3 } }), /builders/);
});

test("three spec writers run at once", { timeout: 120000 }, () => {
  assert.equal(require(path.join(ROOT, "scripts", "hooks", "agent-slots")).SEVERAL["spec-writer"], 3);
});

test("a profile with no builder gets no idle slot, also when Away", { timeout: 120000 }, () => {
  const { idleLines } = require(path.join(ROOT, "scripts", "story", "planner.js"));
  const list = { items: [{ id: 1, title: "A é", kind: "docs", stage: "todo", route: { path: "tiny" } }] };
  const lines = (builders) => idleLines(list, { mode: "Away", builders, hasCard: () => true });
  assert.equal(lines(2).length, 1);
  assert.deepEqual(lines(0), []);
});

test("the workflow map names no Light or Turbo profile", { timeout: 120000 }, () => {
  const text = fs.readFileSync(path.join(ROOT, "scripts", "story", "workflow-map-kinds.js"), "utf8");
  assert.match(text, /name: "night", line: "/);
  assert.doesNotMatch(text, /name: "(?:light|turbo)"/i);
});
