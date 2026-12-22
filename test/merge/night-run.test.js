// #934 (docs/specs/night-run-stays-normal-not-away.md; issue 533 from #1072): a night run with auto merge on, both typed by the
// owner, merges a green approved PR, a risky one too, in Normal mode; a config or workflow PR waits; "night run off" brings the
// risky wait back; Away's merge policy does not apply to it; plain Away keeps risky waiting.
// Fixture: test/helpers/merge-train.js (fake gh, bare remote, story #n per PR); the phrases go through the real chat hook.
// Part D (R7-R9): who runs a merge is read at its start; a ship-blocker's fix is left to the owner; a night that ends mid-run
// stops its risky merges. Rules of the switch itself: test/lib/night-run-rules.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { train, say } = require("../helpers/merge-train");
const { templateSet, ROOT } = require("../helpers/project");
const { gtrain } = require("../helpers/github-train");
const { put } = require("../helpers/ship");
const { logCall, storyText } = require("../../scripts/story/call-log");
const { cli, seedState, entry } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const RISKY = { "scripts/hooks/guard.js": "// changed\n" };
const CONFIG = { "trickster.config.json": "{}\n" };
const SUBAGENT = { TRICKSTER_AGENT: "builder" };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const owner = (p, ...args) => { const run = cli(args, p.wt, { ...p.env, TRICKSTER_AGENT: "" }); assert.equal(run.status, 0, `${args.join(" ")}: ${say(run)}`); return run; };
/** the owner's whole message through the real hook, as Claude Code runs it */
const type = (p, prompt) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "switch-chat.js")], { cwd: p.wt, input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: p.wt, prompt }), encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDECODE: "1", CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_AGENT: "" } });
const typed = (p, prompt) => { const run = type(p, prompt); assert.equal(run.status, 0, run.stderr); return run; };
const later = () => { const d = new Date(Date.now() + 2 * 36e5); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
/** the night run phrase; the clone stays out of Away */
const nightRun = (p) => {
  typed(p, `night run until ${later()}`);
  assert.match(owner(p, "work").stdout, /^away: off$/m, "a night run is not Away");
};
const startNight = (p) => { nightRun(p); typed(p, "auto merge on"); };
const auto = (p, n, env = {}) => {
  if (!("TRICKSTER_AGENT" in env)) p.asked(`${n} --auto`);
  return p.run("merge", [String(n), "--auto"], { env: { ...p.env, ...env } });
};
const secure = (p, n) => p.fact(n, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[n - 1] });
const holds = (p, n, run, pattern) => { assert.equal(run.status, 1, say(run)); assert.match(say(run), pattern); assert.equal(p.states()[n], "OPEN", `PR ${n} stays open`); };
const merges = (p, n, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[n], "MERGED", `PR ${n} merged`); };

test("issue 533: a night run with auto merge on merges green approved PRs, a risky one too; config waits; \"night run off\" brings the risky wait back", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }, {}, { files: CONFIG }, { files: { "scripts/hooks/other.js": "// changed\n" } }], { template: tpls });
  secure(p, 1); secure(p, 3); secure(p, 4);
  startNight(p);
  holds(p, 3, auto(p, 3), /config or workflow change/);
  merges(p, 2, auto(p, 2));
  merges(p, 1, auto(p, 1));
  typed(p, "night run off");
  holds(p, 4, auto(p, 4), /risky/i);
});

test("a night run without auto merge merges nothing; auto merge typed during it merges, and stays after it", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, {}], { template: tpls });
  nightRun(p);
  holds(p, 1, auto(p, 1), /autoMerge/);
  typed(p, "auto merge on");
  merges(p, 1, auto(p, 1));
  typed(p, "night run off");
  merges(p, 2, auto(p, 2));
});

test("plain Away: with autoMerge on a risky PR waits and a normal one merges; with a night run too, a subagent never merges the risky one", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }, {}], { template: tpls });
  secure(p, 1);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  seedState(trustDir(p.main), { autoMerge: entry("on") });
  holds(p, 1, auto(p, 1), /risky/i);
  merges(p, 2, auto(p, 2));
  typed(p, `night run until ${later()}`);
  holds(p, 1, auto(p, 1, SUBAGENT), /main conversation|subagent/i);
});

// the switch verb starts no night-as-Away even before the build, so this fails on the refusal alone
test("a night run in Normal: a subagent is refused a risky --auto merge, the main conversation merges it", { timeout: 120000 }, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  secure(p, 1);
  owner(p, "switch", "autoMerge", "on");
  owner(p, "switch", "nightRun", later());
  assert.match(owner(p, "work").stdout, /^away: off$/m, "Normal, not Away");
  holds(p, 1, auto(p, 1, SUBAGENT), /main conversation|subagent/i);
  merges(p, 1, auto(p, 1));
});

test("work.awayMerge none or train does not apply to a night run: --auto of one PR merges", { timeout: 300000 }, (t) => {
  for (const awayMerge of ["none", "train"]) {
    const p = train(t, [{}], { work: { awayMerge }, template: tpls });
    startNight(p);
    merges(p, 1, auto(p, 1));
  }
});

test("a night run never weakens a gate: red, unapproved and unreviewed risky PRs are not merged by --auto", { timeout: 300000 }, (t) => {
  const p = train(t, [{ status: false }, { story: { approved: false } }, { files: RISKY }], { template: tpls });
  startNight(p);
  for (const n of [1, 2, 3]) { assert.notEqual(auto(p, n).status, 0, `PR ${n}`); assert.equal(p.states()[n], "OPEN", `PR ${n}`); }
});

// --- part D: who merges during a night run -------------------------------------------------------------------------

const hhmm = (ms) => { const d = new Date(Date.now() + ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
/** the night run on by the switch verb, with auto merge: Normal, not Away */
const switchedOn = (p) => { owner(p, "switch", "autoMerge", "on"); owner(p, "switch", "nightRun", later()); };
/** a call as hook fact-guard logs it, `seconds` ago */
const called = (p, agent, command, seconds = 0) => logCall(p.state, { agent, cwd: p.main, cmd: storyText(command), now: Date.now() - seconds * 1000 });
/**
 * The fake gh with one side effect, once, on the first call that starts with `words` (and, with `gated`, only after a lane ran):
 * `write` = { file, text } replaces a file, `age` makes every call logged there a minute older. → () => the gh call it fired on, or ""
 */
function onGh(p, { words = [], gated = false, write = null, age = null }) {
  const js = path.join(p.dir, "gh then.js"), fired = path.join(p.dir, "gh fired");
  put(p.dir, "gh then.js", `const fs = require("node:fs");
const args = process.argv.slice(2), o = ${JSON.stringify({ words, write, age, fired, lanes: gated ? path.join(p.main, ".git", "lane-runs.log") : null })};
if (!fs.existsSync(o.fired) && o.words.every((word, at) => args[at] === word) && (!o.lanes || fs.existsSync(o.lanes))) {
  fs.writeFileSync(o.fired, args.join(" "));
  if (o.write) fs.writeFileSync(o.write.file, o.write.text);
  if (o.age) fs.writeFileSync(o.age, fs.readFileSync(o.age, "utf8").replace(/"at":"[^"]*"/g, '"at":"' + new Date(Date.now() - 60000).toISOString() + '"'));
}
require(${JSON.stringify(p.env.TRICKSTER_GH)});
`);
  p.env.TRICKSTER_GH = js;
  return () => (fs.existsSync(fired) ? fs.readFileSync(fired, "utf8") : "");
}
/** the night ends (set 10 h ago, over for 5 h) at that gh call */
const nightEnds = (p, when) => onGh(p, { ...when, write: { file: path.join(trustDir(p.main), "switches.json"), text: JSON.stringify({ autoMerge: entry("on"), nightRun: entry(hhmm(-5 * 36e5), 10) }) } });
const landed = (p) => p.facts("merged").map((one) => one.data.pr);
const AGENT_OFF = { TRICKSTER_AGENT: "" }; // the caller is known by the call log alone

test("a subagent's risky --auto merge is refused though its logged call is over 30 s old when the merge is decided", { timeout: 120000 }, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  secure(p, 1);
  switchedOn(p);
  called(p, "builder", "trickster merge 1 --auto");
  const aged = onGh(p, { words: ["pr", "view"], age: path.join(p.state, "hook-calls.jsonl") });
  const run = auto(p, 1, AGENT_OFF);
  assert.ok(aged(), "the call log was aged during the merge");
  holds(p, 1, run, /main conversation|subagent/i);
});

test("the main conversation's risky --auto merge is not refused for a builder's call 5 s before it", { timeout: 120000 }, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  secure(p, 1);
  switchedOn(p);
  called(p, "builder", "npm test", 5);
  called(p, null, "trickster merge 1 --auto");
  merges(p, 1, auto(p, 1, AGENT_OFF));
});

test("a ship-blocker's fix is left for the owner while a night run is on, and merges by --auto once it is off", { timeout: 120000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  assert.equal(p.run("story", ["set", "1", "--tag", "ship-blocker"]).status, 0);
  assert.equal(p.run("story", ["set", "1", "--pr", "1"]).status, 0); // as ship links it
  put(p.state, "view.json", JSON.stringify({ at: new Date().toISOString(), prs: { 1: { state: "OPEN", branch: "feature/pr1" } }, branches: {} }));
  switchedOn(p);
  holds(p, 1, auto(p, 1), /ship-blocker/i);
  owner(p, "switch", "nightRun", "off");
  merges(p, 1, auto(p, 1));
});

// the risky member also touches lane A, so the gate runs: the night ends after it, before the merge
const PAIR = [{ files: { ...RISKY, "A/risky.txt": "risky\n" } }, {}];

test("the night ends between a single merge's start and its merge: the risky PR waits", { timeout: 120000 }, (t) => {
  const p = train(t, [PAIR[0]], { template: tpls });
  secure(p, 1);
  switchedOn(p);
  const ended = nightEnds(p, { gated: true });
  const run = auto(p, 1);
  assert.match(ended(), /^(?!pr merge)./, "the night ended before the merge");
  holds(p, 1, run, /night run: off \(lapsed/);
});

test("the night ends between pick and merge: the local train leaves the risky member and merges the rest", { timeout: 120000 }, (t) => {
  const p = train(t, PAIR, { template: tpls });
  secure(p, 1);
  switchedOn(p);
  const ended = nightEnds(p, { gated: true });
  const run = p.train(["--auto"]);
  assert.match(ended(), /^(?!pr merge)./, `the night ended before the merge: ${say(run)}`);
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "MERGED" }, say(run));
  assert.match(say(run), /night run: off \(lapsed/);
});

test("the night ends between pick and merge: the GitHub train leaves the risky member and merges the rest", { timeout: 120000 }, (t) => {
  const p = gtrain(t, PAIR, { template: tpls });
  secure(p, 1);
  switchedOn(p);
  const ended = nightEnds(p, { words: ["pr", "create"] });
  const run = p.train(["--auto"]);
  assert.match(ended(), /^(?!pr merge)./, `the night ended before the merge: ${say(run)}`);
  assert.deepEqual([p.states()[1], landed(p)], ["OPEN", [2]], say(run));
  assert.match(say(run), /night run: off \(lapsed/);
});
