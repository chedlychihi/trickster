// One rule while away (#1491, docs/specs/one-away.md, values 5, 8, 9; journey "time up"): with auto merge on a reviewed,
// green risky PR merges by itself, away or at the PC; past Away's end running work is finished and nothing new starts.
// A night run is Away. Fixtures: test/helpers/merge-train.js (fake gh, bare remote, story #n per PR) and
// test/helpers/red-main.js; away.json is seeded (the phrases: test/unit/away-phrases.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { train, say } = require("../helpers/merge-train");
const { templateSet, ROOT } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { logCall, storyText } = require("../../scripts/story/call-log");
const { seedState, entry, seedAway, HOUR } = require("../helpers/switch");
const H = require("../helpers/red-main");
const { trustDir } = require("../../scripts/lib/main-checkout");

const T = { timeout: 300000 };
const RISKY = { "scripts/hooks/guard.js": "// changed\n" };
const CONFIG = { "trickster.config.json": "{}\n" };
const SUBAGENT = { TRICKSTER_AGENT: "builder" };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); H.tpls.check(); H.tpls.dispose(); } });

const auto = (p, n, env = {}) => {
  if (!("TRICKSTER_AGENT" in env)) p.asked(`${n} --auto`);
  return p.run("merge", [String(n), "--auto"], { env: { ...p.env, ...env } });
};
const secure = (p, n) => p.fact(n, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[n - 1] });
const holds = (p, n, run, pattern) => { assert.equal(run.status, 1, say(run)); assert.match(say(run), pattern); assert.equal(p.states()[n], "OPEN", `PR ${n} stays open`); };
const merges = (p, n, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[n], "MERGED", `PR ${n} merged`); };
const autoMerge = (p) => seedState(trustDir(p.main), { autoMerge: entry("on") });
const away = (p) => seedAway(p.main);
const pastEnd = (p) => seedAway(p.main, { since: Date.now() - 3 * HOUR, until: Date.now() - HOUR });
/** an agent start as Claude Code asks hook agents-status */
const start = (p, role, id) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
  env: { ...p.env, CLAUDE_PROJECT_DIR: p.main },
  input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Agent", cwd: p.main, tool_input: { subagent_type: role, description: `story #${id}`, prompt: `Story #${id}: do the next step` } }) });
const TIME_UP = /Away's time is up/;

test("merges a risky PR by --auto with auto merge alone, at the PC and while away", T, (t) => {
  const p = train(t, [{ files: RISKY }, { files: { "scripts/hooks/other.js": "// changed\n" } }], { template: tpls });
  secure(p, 1); secure(p, 2);
  autoMerge(p);
  merges(p, 1, auto(p, 1));
  away(p);
  merges(p, 2, auto(p, 2));
});

test("past the end: a running story's risky PR still merges, a config change waits", T, (t) => {
  const p = train(t, [{ files: RISKY }, { files: CONFIG }], { template: tpls });
  secure(p, 1); secure(p, 2);
  autoMerge(p);
  pastEnd(p);
  merges(p, 1, auto(p, 1));
  holds(p, 2, auto(p, 2), /config or workflow change/);
});

test("past the end: a builder of a running story starts, also for its next part; a story not started is refused", T, (t) => {
  const p = train(t, [{}], { template: tpls });
  const add = (...args) => { const run = p.run("story", ["add", ...args]); assert.equal(run.status, 0, say(run)); };
  add("Not started", "--kind", "other");
  pastEnd(p);
  for (const part of ["1", "1, part B"]) assert.doesNotMatch(start(p, "builder", part).stderr, TIME_UP, `story #${part} is running work`);
  for (const role of ["builder", "test-writer"]) {
    const fresh = start(p, role, 2);
    assert.equal(fresh.status, 2, `${role}: ${fresh.stderr}`);
    assert.match(fresh.stderr, TIME_UP);
  }
});

test("past the end: a red main's repair is built and merged", T, (t) => {
  const p = H.repairing(t);
  p.owner("autoMerge", "on");
  pastEnd(p);
  assert.doesNotMatch(start(p, "builder", 2).stderr, TIME_UP);
  H.approve(p, 2, H.repairPr(p));
  const run = p.merge(2);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(H.stateOfPr(p, 2), "MERGED");
});

test("while away with auto merge off nothing merges, by --auto or by a plain merge", T, (t) => {
  const p = train(t, [{}], { template: tpls });
  away(p);
  holds(p, 1, auto(p, 1), /autoMerge/);
  p.asked("1");
  holds(p, 1, p.run("merge", ["1"]), /Say "back"/);
});

test("never weakens a gate: red, unapproved and unreviewed risky PRs are not merged while away", T, (t) => {
  const p = train(t, [{ status: false }, { story: { approved: false } }, { files: RISKY }], { template: tpls });
  autoMerge(p);
  away(p);
  for (const n of [1, 2, 3]) { assert.notEqual(auto(p, n).status, 0, `PR ${n}`); assert.equal(p.states()[n], "OPEN", `PR ${n}`); }
});

// --- who merges ----------------------------------------------------------------------------------------------------

/** a call as hook fact-guard logs it, `seconds` ago */
const called = (p, agent, command, seconds = 0) => logCall(p.state, { agent, cwd: p.main, cmd: storyText(command), now: Date.now() - seconds * 1000 });
/** the fake gh; on its first call starting with `words` every call logged in `age` gets a minute older. → () => it fired */
function aging(p, words, age) {
  const js = path.join(p.dir, "gh then.js"), fired = path.join(p.dir, "gh fired");
  put(p.dir, "gh then.js", `const fs = require("node:fs");
const args = process.argv.slice(2), o = ${JSON.stringify({ words, age, fired })};
if (!fs.existsSync(o.fired) && o.words.every((word, at) => args[at] === word)) {
  fs.writeFileSync(o.fired, "1");
  fs.writeFileSync(o.age, fs.readFileSync(o.age, "utf8").replace(/"at":"[^"]*"/g, '"at":"' + new Date(Date.now() - 60000).toISOString() + '"'));
}
require(${JSON.stringify(p.env.TRICKSTER_GH)});
`);
  p.env.TRICKSTER_GH = js;
  return () => fs.existsSync(fired);
}
const AGENT_OFF = { TRICKSTER_AGENT: "" }; // the caller is known by the call log alone

test("a subagent's risky --auto merge is refused while away, also when its logged call is over 30 s old at the merge", T, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  secure(p, 1);
  autoMerge(p);
  away(p);
  holds(p, 1, auto(p, 1, SUBAGENT), /main conversation|subagent/i);
  called(p, "builder", "trickster merge 1 --auto");
  const aged = aging(p, ["pr", "view"], path.join(p.state, "hook-calls.jsonl"));
  const run = auto(p, 1, AGENT_OFF);
  assert.ok(aged(), "the call log was aged during the merge");
  holds(p, 1, run, /main conversation|subagent/i);
});

test("the main conversation's risky --auto merge while away is not refused for a builder's call 5 s before it", T, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  secure(p, 1);
  autoMerge(p);
  away(p);
  called(p, "builder", "npm test", 5);
  called(p, null, "trickster merge 1 --auto");
  merges(p, 1, auto(p, 1, AGENT_OFF));
});

test("a ship-blocker's fix waits for the user while away and merges by --auto once they are back", T, (t) => {
  const p = train(t, [{}], { template: tpls });
  assert.equal(p.run("story", ["set", "1", "--tag", "ship-blocker"]).status, 0);
  assert.equal(p.run("story", ["set", "1", "--pr", "1"]).status, 0); // as ship links it
  put(p.state, "view.json", JSON.stringify({ at: new Date().toISOString(), prs: { 1: { state: "OPEN", branch: "feature/pr1" } }, branches: {} }));
  autoMerge(p);
  const file = away(p);
  holds(p, 1, auto(p, 1), /ship-blocker/i);
  fs.rmSync(file);
  merges(p, 1, auto(p, 1));
});
