// The world of the red-main journeys (#1288, docs/specs/red-main.md): the next-step world over the github-route fixture,
// story #1 "A change" (PR #1, built and shipped), main's push runs in the fake gh, and the repair's own PR #2.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet } = require("./project");
const { world, until, read, put, gitIn } = require("./next-step");
const { hosted, GITHUB } = require("./ci-hosted");
const { NAMES, both } = require("./ci-clock");
const { rowOf, merges } = require("./own-start");

const [LINUX] = NAMES;
const FAILING = "test/a.test.js";
const OWNER = { TRICKSTER_AGENT: "", CLAUDECODE: "" };
const tpls = templateSet();

/** one push run of main: `red` names the step the linux job failed in; `ended`: minutes ago its jobs ended */
function run(p, { id = 10, attempt = 1, red, status = "completed", conclusion, ended = 5, extra, log = FAILING } = {}) {
  const at = new Date(Date.now() - ended * 60000).toISOString(), done = status === "completed";
  const job = (name, n, failed) => {
    const result = done ? (failed ? "failure" : "success") : "";
    return { databaseId: id * 100 + attempt * 10 + n, name, status, conclusion: result, completedAt: done ? at : "",
      steps: [{ name: failed || "Check every lane serially", status, conclusion: result }],
      ...(failed && { log: `${name}\t${failed}\t2026-12-26T10:00:00.0000000Z Check RED: ${log}\n` }) };
  };
  const jobs = [...NAMES.map((name, n) => job(name, n, name === LINUX && red)), ...(extra ? [job(extra, 5, "Check one lane")] : [])];
  return { databaseId: id, attempt, headSha: p.git("rev-parse", "main").trim(), headBranch: "main", event: "push", status,
    conclusion: conclusion ?? (done ? (red || extra ? "failure" : "success") : ""), workflowName: "trickster-ci", url: `https://github.com/acme/shop/actions/runs/${id}`, createdAt: at, updatedAt: at, jobs };
}
/** GitHub's runs of main from now on, newest first */
const runs = (p, ...list) => put(p.dir, "github.json.runs", JSON.stringify(list.map((one) => run(p, one))));

const sha7 = (p) => p.git("rev-parse", "main").trim().slice(0, 7);
const holdLine = (p) => new RegExp(`main is red at ${sha7(p)}[0-9a-f]* \\([^\\n]*check \\(ubuntu-latest\\)[^\\n]*only its repair merges`);

const approve = (p, id, sha, roles = ["card-reviewer"]) => {
  for (const role of roles) p.fact(id, "verdict", { role, verdict: "APPROVED", sha }, 0, role);
  p.fact(id, "approved", { sha }, 0, "reviewer");
};
/** the facts of a story built and shipped green as PR #<id>, `min` minutes ago */
function shipped(p, id, branch, sha, min = 0) {
  p.fact(id, "built", { branch, commit: sha }, min + 1); // older than the ship row: an equal time is no ship
  p.row({ kind: "ship", story: String(id), branch, sha, status: "green" });
  for (const kind of ["pr", "shipped"]) p.fact(id, kind, { pr: id, branch }, min, "ship");
}
function route(p, id, chosen) {
  const file = path.join(p.state, "stories.json"), list = read(file);
  list.items.find((one) => one.id === id).route = { path: chosen, by: "owner" };
  fs.writeFileSync(file, JSON.stringify(list));
}

/** `on`: fastClock's wait hook; `checks`: PR #1's */
function redWorld(t, { on, checks = both() } = {}) {
  const p = world(t, { base: (tc, { work }) => hosted(tc, { config: { work, template: tpls }, prGate: GITHUB, on, checks }) });
  t.after(() => { try { require("../../scripts/codex/sweep").sweep(p.dir); } catch { /* a later cleanup still runs */ } }); // a detached merge
  p.owner = (name, value) => { const done = p.run("switch", [name, value], { env: { ...p.env, ...OWNER } }); assert.equal(done.status, 0, p.say(done)); };
  p.merge = (id = 1, ...more) => p.run("merge", [String(id), ...more], { cwd: p.main, env: { ...p.env, ...OWNER } });
  p.cli = (...args) => p.run("story", args, { cwd: p.main, env: { ...p.env, ...OWNER } });
  shipped(p, 1, "feature/x", p.sha);
  return p;
}
/** merge <id> stops on the red main: the hold line, nothing merged */
function held(p, id = 1, ...more) {
  const done = p.merge(id, ...more);
  assert.equal(done.status, 1, p.say(done));
  assert.match(p.say(done), holdLine(p));
  assert.equal(merges(p).length, 0, p.say(done));
  return p.say(done);
}
const addRepair = (p, title = "Main is green again") => p.cli("add", title, "--kind", "fix", "--repair");
/** main red and seen, story #2 marked as its repair */
function repairing(t, red = {}) {
  const p = redWorld(t);
  runs(p, { red: "Check every lane serially", ...red });
  held(p);
  const added = addRepair(p);
  assert.equal(added.status, 0, p.say(added));
  return p;
}
/** story #2's fix, a code file and no test, as PR #2 with green checks → its head */
function repairPr(p, { min = 0, committed } = {}) {
  const branch = "fix/main-green";
  gitIn(p.wt, "checkout", "-qb", branch, "origin/main");
  const dates = ["GIT_AUTHOR_DATE", "GIT_COMMITTER_DATE"], keep = dates.map((key) => process.env[key]);
  let sha;
  try {
    if (committed) for (const key of dates) process.env[key] = committed;
    sha = p.commit("A/fix.js", "module.exports = 1;\n", "fix main");
  } finally {
    dates.forEach((key, n) => { if (keep[n] === undefined) delete process.env[key]; else process.env[key] = keep[n]; });
  }
  gitIn(p.wt, "push", "-q", "origin", `HEAD:refs/heads/${branch}`);
  gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/pull/2/head", sha);
  gitIn(p.wt, "checkout", "-q", "feature/x");
  const prs = read(p.file);
  put(p.dir, "github.json", JSON.stringify([...prs, { ...prs[0], number: 2, title: "Main is green again", headRefName: branch, headRefOid: sha, createdAt: new Date().toISOString(), url: "https://example.test/pr/2" }]));
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both(), 2: both() }));
  p.story("set", "2", "--branch", branch);
  shipped(p, 2, branch, sha, min);
  return sha;
}
const stateOfPr = (p, number) => read(p.file).find((one) => one.number === number).state;
/** story #1 approved, autoMerge on, its run read green */
function autoReady(p, roles) {
  p.owner("autoMerge", "on");
  approve(p, 1, p.sha, roles);
  p.doctor();
}
/** the events that let trickster start a merge: another story's agent starts and stops, twice */
function events(p) {
  const second = () => read(path.join(p.state, "stories.json")).items.find((one) => one.title === "Second");
  if (!second()) p.add("Second", "--branch", "feature/y");
  const { id } = second();
  p.idle({ id }); p.idle({ id });
}
const mergedOnce = async (p) => {
  await until(() => merges(p).length > 0 && p.factsOf("merged").length > 0);
  assert.equal(merges(p).length, 1);
};

module.exports = { FAILING, redWorld, repairing, runs, sha7, held, addRepair, repairPr, approve, route, autoReady, events, mergedOnce, stateOfPr, rowOf, merges, tpls };
