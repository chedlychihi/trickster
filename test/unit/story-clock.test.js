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
  const fact = (kind, min, data = kind === "shipped" || kind === "merged" ? { pr: 77 } : {}) => require("../../scripts/story/facts").appendFact(path.join(state, "facts.jsonl"),
    { story: "1", kind, by: "hook", via: "hook", data }, now - min * C.MIN);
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

/** Fixed times let the shared words be checked without a store or the merge caller. */
function words({ kind = "since", minutes = 100, runs = [], running = [], facts = [] } = {}) {
  const at = (min) => new Date(Date.UTC(2026, 11, 1) + min * C.MIN).toISOString();
  return require("../../scripts/lib/story-clock").clockWords({ kind, end: Date.parse(at(minutes)),
    done: runs.map(([from, to, seconds = (to - from) * 60]) => ({ kind: "agent", startedAt: at(from), at: at(to), seconds })),
    running: running.map((from) => ({ kind: "codex", startedAt: at(from) })),
    facts: facts.map(([kind, min]) => ({ kind, ts: at(min) })) });
}

test("clockWords counts overlapping work once and gives spec waits priority over merge waits", { timeout: 120000 }, () => {
  const got = words({ kind: "merged", runs: [[0, 20], [0, 15], [40, 45]], running: [90],
    facts: [["critiqued", 10], ["shipped", 30], ["spec-agreed", 50], ["merged", 100]] });
  assert.equal(got.sentence, "1 h 40 min from start to merge: worked 35 min, waited 1 h 5 min: 40 min for its merge, 25 min for a yes on its spec.");
});

test("clockWords ends an unanswered open spec wait at tests or a build, and ignores it after a merge", { timeout: 120000 }, () => {
  for (const kind of ["tests-written", "built"]) {
    const facts = [["critiqued", 10], [kind, 40]];
    assert.equal(words({ runs: [[0, 10]], facts }).sentence,
      "1 h 40 min since the start: worked 10 min, waited 30 min for a yes on its spec; 1 h no agent at work.");
    assert.equal(words({ kind: "merged", runs: [[0, 10]], facts }).sentence,
      "1 h 40 min from start to merge: worked 10 min; 1 h 30 min no agent at work.");
  }
  assert.equal(words({ runs: [[0, 10]], facts: [["critiqued", 10]] }).sentence,
    "1 h 40 min since the start: worked 10 min, waited 1 h 30 min for a yes on its spec.");
});

test("clockWords counts an unfinished running job to the end and names an unmeasured run", { timeout: 120000 }, () => {
  const got = words({ minutes: 20, runs: [[0, 1, null]], running: [10] });
  assert.equal(got.sentence, "10 min since the start: worked 10 min.");
  assert.equal(got.untimed, 1);
  const missing = words({ runs: [[0, 1, null]] });
  assert.equal(missing.seconds, null);
  assert.equal(missing.untimed, 1);
  assert.equal(missing.sentence, "");
});

test("clockWords moves a remaining wait under a minute to idle and keeps rounded parts equal to the total", { timeout: 120000 }, () => {
  assert.equal(words({ minutes: 20, runs: [[0, 10]], facts: [["shipped", 19.5]] }).sentence,
    "20 min since the start: worked 10 min; 10 min no agent at work.");
  const got = words({ minutes: 31, runs: [[0, 31 / 3]], facts: [["shipped", 62 / 3]] });
  assert.equal([...got.parts.matchAll(/(\d+) min/g)].reduce((sum, one) => sum + Number(one[1]), 0), 31);
});

test("clockWords clips work at the merge and a closed story only says its work", { timeout: 120000 }, () => {
  assert.equal(words({ kind: "merged", minutes: 20, runs: [[0, 10], [15, 25], [30, 40]] }).sentence,
    "20 min from start to merge: worked 15 min; 5 min no agent at work.");
  assert.equal(words({ kind: "closed", runs: [[0, 41], [10, 20]], facts: [["shipped", 41]] }).sentence, "worked 41 min.");
});

test("a watcher's merged fact without a PR number ends the current PR's line", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(100, 90);
  s.fact("shipped", 90);
  s.fact("merged", 20, {});
  assert.equal(s.line(), "#1: merged, 1 h 20 min after the start: worked 10 min, waited 1 h 10 min for its merge");
});

test("an earlier unnumbered merge does not end a later PR whose merge fact is still missing", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(200, 180);
  s.fact("shipped", 180, { pr: 70 });
  s.fact("merged", 150, {});
  s.ran(120, 100);
  s.fact("shipped", 100);
  assert.equal(s.line(), "#1: merged, 3 h 20 min after the start: worked 40 min, waited 2 h 10 min for its merge; 30 min no agent at work");
});

test("a legacy merge with no ship or PR fact still ends the linked story's line", { timeout: 120000 }, (t) => {
  const s = scene(t);
  s.ran(100, 90);
  s.fact("merged", 20, {});
  assert.equal(s.line(), "#1: merged, 1 h 20 min after the start: worked 10 min; 1 h 10 min no agent at work");
});
