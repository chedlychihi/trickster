// #1072 (docs/specs/night-run.md, Test plan; feedback issue 533): a night started by the owner with auto merge on merges a green
// approved PR, a risky one too, from the main conversation only; a config or workflow PR waits; the end of the night removes the
// start's answer; answered no, the owner's typed "auto merge on" passes in Away and stays; plain Away keeps risky waiting;
// `work.awayMerge` none and train apply to a night. Fixture: test/helpers/merge-train.js (fake gh, bare remote, story #n per PR);
// the start is the real `trickster work night --auto-merge on|off --cap <pct>`, the typed phrase the real switch-chat hook.
// Rules of the start itself: test/lib/night-run-rules.test.js.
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
const startNight = (p, answer = "on") => owner(p, "work", "night", "--auto-merge", answer, "--cap", "85");
const endAway = (p) => owner(p, "work", "--away", "off");
/** the owner's whole message through the real hook, as Claude Code runs it */
const type = (p, prompt) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "switch-chat.js")], { cwd: p.wt, input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: p.wt, prompt }), encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDECODE: "1", CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_AGENT: "" } });
const auto = (p, n, env = {}) => p.run("merge", [String(n), "--auto"], { env: { ...p.env, ...env } });
const secure = (p, n) => p.fact(n, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[n - 1] });
const holds = (p, n, run, pattern) => { assert.equal(run.status, 1, say(run)); assert.match(say(run), pattern); assert.equal(p.states()[n], "OPEN", `PR ${n} stays open`); };
const merges = (p, n, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[n], "MERGED", `PR ${n} merged`); };

test("issue 533: the owner's night with auto merge on merges green approved PRs, a risky one too, from the main conversation only; config waits; the end removes the answer", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }, {}, { files: CONFIG }, {}], { template: tpls });
  secure(p, 1); secure(p, 3);
  startNight(p);
  holds(p, 1, auto(p, 1, SUBAGENT), /main conversation|subagent/i); // a risky merge is the main conversation's
  holds(p, 3, auto(p, 3), /config or workflow change/);
  merges(p, 2, auto(p, 2));
  merges(p, 1, auto(p, 1));
  endAway(p);
  holds(p, 4, auto(p, 4), /autoMerge/); // the answer lapsed with its night
});

test("a night answered no merges nothing; the owner's typed auto merge on passes in Away, merges, and stays after the night", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, {}], { template: tpls });
  startNight(p, "off");
  holds(p, 1, auto(p, 1), /autoMerge/);
  const typed = type(p, "auto merge on");
  assert.equal(typed.status, 0, typed.stderr);
  assert.match(JSON.parse(typed.stdout).hookSpecificOutput.additionalContext, /auto merge: on/);
  merges(p, 1, auto(p, 1));
  endAway(p);
  merges(p, 2, auto(p, 2)); // typed: no end, no lapse (C6 stays for what the owner typed)
});

test("a night's nightRun entry lapses with the night: after it, a risky PR waits again", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  secure(p, 1);
  owner(p, "switch", "autoMerge", "on");
  startNight(p);
  endAway(p);
  holds(p, 1, auto(p, 1), /risky/i);
});

test("plain Away, not a night: with autoMerge typed on a risky PR waits and a normal one merges (today's rule stays)", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY }, {}], { template: tpls });
  secure(p, 1);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  seedState(trustDir(p.main), { autoMerge: entry("on") });
  holds(p, 1, auto(p, 1), /risky/i);
  merges(p, 2, auto(p, 2));
});

test("work.awayMerge none: a night's --auto and the train wait; train: --auto of one PR waits, the train merges", { timeout: 300000 }, (t) => {
  const none = train(t, [{}, {}], { work: { awayMerge: "none" }, template: tpls });
  startNight(none);
  holds(none, 1, auto(none, 1), /Away/);
  none.train();
  assert.deepEqual(none.states(), { 1: "OPEN", 2: "OPEN" });
  const only = train(t, [{}, {}], { work: { awayMerge: "train" }, template: tpls });
  startNight(only);
  holds(only, 1, auto(only, 1), /Away/);
  const run = only.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(only.states(), { 1: "MERGED", 2: "MERGED" });
});

test("a night never weakens a gate: red, unapproved and unreviewed risky PRs are not merged by --auto", { timeout: 300000 }, (t) => {
  const p = train(t, [{ status: false }, { story: { approved: false } }, { files: RISKY }], { template: tpls });
  startNight(p);
  for (const n of [1, 2, 3]) { assert.notEqual(auto(p, n).status, 0, `PR ${n}`); assert.equal(p.states()[n], "OPEN", `PR ${n}`); }
});
