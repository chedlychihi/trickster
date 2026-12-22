// #934 (docs/specs/night-run-stays-normal-not-away.md; issue 533 from #1072): a night run with auto merge on, both typed by the
// owner, merges a green approved PR, a risky one too, in Normal mode; a config or workflow PR waits; "night run off" brings the
// risky wait back; Away's merge policy does not apply to it; plain Away keeps risky waiting.
// Fixture: test/helpers/merge-train.js (fake gh, bare remote, story #n per PR); the phrases go through the real chat hook.
// Rules of the switch itself: test/lib/night-run-rules.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { train, say } = require("../helpers/merge-train");
const { templateSet, ROOT } = require("../helpers/project");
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
const auto = (p, n, env = {}) => p.run("merge", [String(n), "--auto"], { env: { ...p.env, ...env } });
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
