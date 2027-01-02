// The own start of `merge --auto` (#1289, docs/specs/risky-by-itself.md, part A), over the next-step world with the merge
// gate's lanes: story #1 ready to merge, a merge started as trickster starts it (the starts row written under its lock
// while the child waits for it), the trigger of a retry, the merge lock and the queue. Every merge is stopped with the test.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT } = require("./project");
const { world, until, put } = require("./next-step");
const { gating } = require("./merge-gate");
const { openPr } = require("./ship");
const { withLock, tryMachineLock } = require("../../scripts/lib/artifacts");

const merges = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "merge");
const OWNER = { TRICKSTER_AGENT: "", CLAUDECODE: "" };

/** `risky`: "route" (the story's) | "files" (a hook file); `also`: more files of the branch; `extra`: more config keys */
function ready(t, { on = true, file = "A/input.txt", risky, also = [], extra = {} } = {}) {
  const p = world(t, { ci: "local", base: gating, extra });
  t.after(() => { try { require("../../scripts/codex/sweep").sweep(p.dir); } catch { /* a later cleanup still runs */ } }); // a detached merge
  p.owner = (name, value) => {
    const done = p.run("switch", [name, value], { env: { ...p.env, ...OWNER } });
    assert.equal(done.status, 0, p.say(done));
  };
  if (on) p.owner("autoMerge", "on");
  if (risky === "files") { // a hook file is code: the chore then counts as a fix, so its test comes first
    file = "scripts/hooks/guard.js";
    p.fact(1, "tests-written", { branch: "feature/x", commit: p.commit("test/guard.test.js", "// guard\n", "Tests first: guard (failing)"), failing: 1 });
  }
  for (const one of [...also, file]) {
    const at = path.join(p.wt, one);
    p.commit(one, one.endsWith(".json") ? `${fs.readFileSync(at, "utf8")}\n` : "two");
  }
  /** the branch's head pushed, checked and shipped green */
  p.shipHead = () => {
    p.publish(); openPr(p);
    p.row({ kind: "check", story: "1", sha: p.head(), status: "green" });
    p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" });
  };
  p.fact(1, "built", { branch: "feature/x", commit: p.head() }); // before the ship row: only a ship newer than the build counts
  p.shipHead();
  for (const kind of ["pr", "shipped"]) p.fact(1, kind, { pr: 1, branch: "feature/x" }, 0, "ship");
  if (risky === "route") {
    const stories = path.join(p.state, "stories.json"), list = JSON.parse(fs.readFileSync(stories, "utf8"));
    list.items[0].route = { path: "risky", by: "owner" };
    fs.writeFileSync(stories, JSON.stringify(list));
  }
  /** the reviewers through the hook: trickster itself then starts the merge */
  p.approveIt = () => {
    if (risky) p.review("security-reviewer", { verdict: "APPROVED", sha: p.head() });
    p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });
  };
  /** the same approvals written as facts: no hook runs, so nothing starts */
  p.approved = (sha = p.head()) => {
    for (const role of ["security-reviewer", "card-reviewer"]) p.fact(1, "verdict", { role, verdict: "APPROVED", sha }, 0, role);
    p.fact(1, "approved", { sha }, 0, "reviewer");
  };
  return p;
}

const stateFile = (p) => path.join(p.state, "merge-state.json");
const rowOf = (p) => { try { return JSON.parse(fs.readFileSync(stateFile(p), "utf8")).starts?.[1]; } catch { return undefined; } };
const logOf = (p) => { try { return fs.readFileSync(path.join(p.state, "auto-merge-1.log"), "utf8"); } catch { return ""; } };

/** `trickster <args>` in the main checkout, started; → { child, done: Promise<{ code, output }> }, stopped with the test */
function launch(t, p, args, env = {}) {
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, windowsHide: true, env: { ...p.env, ...OWNER, ...env } });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const done = new Promise((resolve) => child.on("close", (code) => resolve({ code, output })));
  t.after(() => { if (child.exitCode === null) child.kill(); });
  return { child, done };
}

/** A merge marked `auto-merge`. `row(pid)`: the starts row written for it (null: none; a string: the file's text) */
function startAs(t, p, row, { args = ["merge", "1", "--auto"], agent = "auto-merge" } = {}) {
  return withLock(path.join(p.state, "merge-state.lock"), () => {
    const run = launch(t, p, args, { TRICKSTER_AGENT: agent });
    const made = row(run.child.pid);
    put(p.state, "merge-state.json", typeof made === "string" ? made : JSON.stringify({ since: new Date().toISOString(), starts: made ? { 1: made } : {} }));
    return run;
  });
}
/** trickster's own start of PR #1 at the head: its row carries the PR */
const own = (t, p, extra = {}) => startAs(t, p, (pid) => ({ head: p.head(), pid, pr: 1, ...extra }));

/** A row of an earlier start whose run is over, its refusal marked as by day */
function marked(p, head = p.head()) {
  put(p.state, "merge-state.json", JSON.stringify({ since: new Date(0).toISOString(), starts: { 1: { head, pid: 0, pr: 1, used: true, held: "risky" } } }));
  put(p.state, "auto-merge-1.log", "trickster: PR #1 is risky: ready, waits for the owner\n");
}

/** What an event does for story #1: startMerge, `times` at once, each in its own process → how many merges it started */
async function again(t, p, times = 1) {
  const script = path.join(p.dir, "start again é.js");
  const from = (file) => JSON.stringify(path.join(ROOT, "scripts", file));
  fs.writeFileSync(script, `const cp = require("node:child_process"), real = cp.spawn;
cp.spawn = (...args) => { if (args[1]?.includes("merge")) process.stdout.write("started\\n"); return real(...args); };
require(${from("ship/auto-next.js")}).startMerge(${JSON.stringify(p.main)}, require(${from("story/store.js")}).openStore(${JSON.stringify(p.main)}), 1);
`);
  const runs = Array.from({ length: times }, () => new Promise((resolve) => {
    const child = spawn(process.execPath, [script], { cwd: p.main, windowsHide: true, env: { ...p.env, ...OWNER } });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    child.on("close", (code) => resolve({ code, output }));
    t.after(() => { if (child.exitCode === null) child.kill(); });
  }));
  const ended = await Promise.all(runs);
  for (const one of ended) assert.equal(one.code, 0, one.output);
  return ended.map((one) => one.output).join("").split("started").length - 1;
}

/** The merge lock held by this test, as a running merge holds it → release */
async function holdLock(t, p) {
  const got = await tryMachineLock(path.join(p.main, ".git", "trickster", "merge"), { prs: "#7" });
  let held = true;
  const release = () => { if (held) got.release(); held = false; };
  t.after(release);
  return release;
}

/** The merge lock held by a process of its own (the running merge) → { release, die }: release frees the lock and leaves the
 * process alive, as merge.js does before it takes the queue */
async function holdByChild(t, p) {
  const script = path.join(p.dir, "holder é.js"), lock = path.join(p.main, ".git", "trickster", "merge");
  fs.writeFileSync(script, `require(${JSON.stringify(path.join(ROOT, "scripts", "lib", "artifacts.js"))}).tryMachineLock(${JSON.stringify(lock)}, { prs: "#7" }).then(() => process.stdout.write("held"));
setInterval(() => {}, 1000);
`);
  const child = spawn(process.execPath, [script], { windowsHide: true });
  const closed = new Promise((resolve) => child.on("close", resolve));
  t.after(() => { if (child.exitCode === null) child.kill(); });
  await new Promise((resolve, reject) => { child.stdout.once("data", resolve); closed.then(() => reject(new Error("the holder ended without the lock"))); });
  return { release: () => fs.unlinkSync(lock), die: () => { child.kill(); return closed; } };
}

/** The queued entries of this clone, oldest first */
function queued(p) {
  const dir = path.join(p.main, ".git", "trickster", "merge-queue");
  return (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((name) => /^\d+-\d+\.json$/.test(name)).sort()
    .map((name) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")));
}

/** A merge of no PR fails and then takes the queue, as every merge does after its own */
const drain = async (t, p) => {
  const done = await launch(t, p, ["merge", "9"]).done;
  assert.equal(queued(p).length, 0, `the queue was not taken: ${done.output}`);
  return done.output;
};

/** The run of `run` refused as an agent's ask: nothing merged */
async function refusedAsAgent(p, run, what) {
  const done = await run.done;
  assert.match(done.output, /asked by auto-merge/, `${what}: ${done.output}`);
  assert.equal(merges(p).length, 0, what);
}

/** trickster's start of PR #1 at the head merges it */
async function ownMerges(t, p) {
  const done = await own(t, p).done;
  assert.equal(done.code, 0, `the own start: ${done.output}`);
  assert.equal(merges(p).length, 1, done.output);
}

/** a time of day two hours from now, for the nightRun switch */
const later = () => { const d = new Date(Date.now() + 2 * 3600000); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/** Away on or off for this clone */
const away = (p, on) => {
  if (!on) { p.git("config", "--local", "--unset", "trickster.mode"); p.git("config", "--local", "--unset", "trickster.awayUntil"); return; }
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600000).toISOString());
};

module.exports = { ready, merges, rowOf, logOf, launch, startAs, own, marked, again, holdLock, holdByChild, queued, drain, refusedAsAgent, ownMerges, later, away, until };
