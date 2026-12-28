// #1178 (docs/specs/speedometer.md, value 3; Test plan "Rules" and journey "missing"): which minute counts as what,
// read from the merge line that afterMerge prints, so no shape of the counting function is assumed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig } = require("../helpers/project");
const C = require("../helpers/cost");

/** One story with PR 77; every time is in minutes before now */
function scene(t) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" } }) });
  C.claudeHome(t);
  const state = C.stories(p.main, 1);
  const file = path.join(state, "stories.json"), list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items[0].link = { pr: 77, branch: "feature/a-1-x" };
  fs.writeFileSync(file, JSON.stringify(list));
  const now = Date.now(), at = (min) => new Date(now - min * C.MIN).toISOString();
  const ran = (from, to, kind = "agent") => C.addRows(state, { kind, role: kind === "codex" ? "codex" : "builder", story: 1, agentId: `${kind}-${from}`,
    startedAt: at(from), at: at(to), seconds: Math.round((from - to) * 60), tokens: null, outcome: "DONE" });
  const fact = (kind, min) => require("../../scripts/story/facts").appendFact(path.join(state, "facts.jsonl"),
    { story: "1", kind, by: "hook", via: "hook", data: kind === "shipped" || kind === "merged" ? { pr: 77 } : {} }, now - min * C.MIN);
  const line = () => {
    const said = [], mock = t.mock.method(console, "log", (text) => said.push(String(text)));
    const store = require("../../scripts/story/store").openStore(p.main);
    require("../../scripts/lib/cost").afterMerge({ root: p.main, state: store.dir, config: store.config }, [{ number: 77 }]);
    mock.mock.restore();
    return said.join("\n").replace(/\u00a0/g, " ");
  };
  return { state, at, ran, fact, line };
}

test("an agent wins over a wait and the spec wait over the merge wait, side by side counts once, the longer wait stands first", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(100, 80);
  s.ran(100, 85);
  s.ran(60, 55, "codex");
  fs.writeFileSync(path.join(s.state, "agents-active.json"), JSON.stringify([{ role: "pr-shipper", job: "#1 x", story: 1, since: s.at(10), agentId: "ship" }]));
  s.fact("critiqued", 90);
  s.fact("shipped", 70);
  s.fact("spec-agreed", 50);
  s.fact("merged", 0);
  // worked 100-80, 60-55 and the running 10-0; spec 80-60 and 55-50; merge 50-10
  assert.equal(s.line(), "#1: merged, 1 h 40 min after the start: worked 35 min, waited 1 h 5 min: 40 min for its merge, 25 min for a yes on its spec");
});

test("a spec read with no yes counts nothing in a merged story", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(50, 40);
  s.fact("critiqued", 40);
  s.fact("merged", 0);
  assert.equal(s.line(), "#1: merged, 50 min after the start: worked 10 min; 40 min no agent at work");
});

test("two spec reads before one yes are one wait, from the first read", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(100, 90);
  s.fact("critiqued", 90);
  s.fact("critiqued", 70);
  s.fact("spec-agreed", 60);
  s.fact("merged", 0);
  assert.equal(s.line(), "#1: merged, 1 h 40 min after the start: worked 10 min, waited 30 min for a yes on its spec; 1 h no agent at work");
});

test("a ship with no merged fact waits for its merge until now", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(60, 50);
  s.fact("shipped", 50);
  assert.equal(s.line(), "#1: merged, 1 h after the start: worked 10 min, waited 50 min for its merge");
});

test("a wait under 1 minute counts as no agent at work", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(20, 10);
  s.fact("shipped", 0.5);
  s.fact("merged", 0);
  assert.equal(s.line(), "#1: merged, 20 min after the start: worked 10 min; 10 min no agent at work");
});

test("the parts add up to the total when each has a rest of seconds", { timeout: 120000 }, (t) => {
  const s = scene(t), third = 31 / 3;
  s.ran(31, 2 * third);
  s.fact("shipped", third);
  s.fact("merged", 0);
  const line = s.line(), parts = line.split("after the start: ")[1] ?? "";
  assert.match(parts, /^worked \d+ min, waited \d+ min for its merge; \d+ min no agent at work$/, line);
  assert.equal([...parts.matchAll(/(\d+) min/g)].reduce((sum, one) => sum + Number(one[1]), 0), 31, line);
});

test("a broken line in the facts leaves the merge line shown", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(60, 50);
  s.fact("shipped", 50);
  fs.appendFileSync(path.join(s.state, "facts.jsonl"), "{not json\n");
  assert.match(s.line(), /^#1: merged, 1 h after the start: worked 10 min/);
});
