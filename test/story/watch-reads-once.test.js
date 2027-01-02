// #1390: one watch read asks the profile once and a head's "same work" once a watch. Counts git calls, never time.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, shipped, put, gitIn } = require("../helpers/next-step");
const { openStore } = require("../../scripts/story/store");
const { openOf } = require("../../scripts/story/watch-results");

const T = { timeout: 120000 };
const IDS = [1, 2, 3];

/** three built and shipped stories whose run is green, all at one head */
function green(t) {
  const p = world(t);
  shipped(p, "pass");
  for (const id of [2, 3]) {
    p.add(`Story ${id}`);
    p.fact(id, "built", { branch: "feature/x", commit: p.head() });
    p.row({ kind: "ship", story: String(id), branch: "feature/x", sha: p.head(), status: "green" });
    for (const kind of ["pr", "shipped"]) p.fact(id, kind, { pr: id, branch: "feature/x" }, 0, "ship");
  }
  p.seeGreen = () => put(p.state, "runs-seen.json", JSON.stringify({ stories: Object.fromEntries(IDS.map((id) => [id, { head: p.head(), state: "green" }])) }));
  p.seeGreen();
  return p;
}

/** openOf of the clone → { open, ran: how many git calls had `command` among their arguments } */
function read(p) {
  const store = openStore(p.main), trace = path.join(path.dirname(p.main), "trace of one read.txt"), before = process.env.GIT_TRACE2_EVENT;
  fs.rmSync(trace, { force: true });
  process.env.GIT_TRACE2_EVENT = trace.replace(/\\/g, "/");
  let open;
  try { open = openOf(store, null); } finally { if (before === undefined) delete process.env.GIT_TRACE2_EVENT; else process.env.GIT_TRACE2_EVENT = before; }
  const events = fs.existsSync(trace) ? fs.readFileSync(trace, "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.event === "start") : [];
  return { open, ran: (command) => events.filter((one) => one.argv.includes(command)).length };
}

test("one read asks git for no work profile, however many stories have a working agent", T, (t) => {
  const p = green(t), now = new Date().toISOString();
  put(p.state, "agents-active.json", JSON.stringify(IDS.map((id) => ({ role: "builder", job: `#${id} a job`, agentId: `a${id}`, session_id: "s1", since: now }))));
  const { open, ran } = read(p);
  assert.deepEqual(open.map((one) => [one.id, one.kind, one.said, one.worked]), IDS.map((id) => [id, "ran", true, true]));
  assert.equal(ran("config"), 0);
});

test("a head's same work is asked once a watch, and again when the head moves", T, (t) => {
  const p = green(t);
  const first = read(p), second = read(p);
  assert.equal(first.ran("log"), 1);
  assert.equal(second.ran("log"), 0);
  assert.equal(second.ran("config"), 0, "no agent works: the profile is not read");
  assert.deepEqual(second.open, first.open);
  gitIn(p.wt, "commit", "--allow-empty", "-m", "More work");
  p.seeGreen();
  assert.equal(read(p).ran("log"), 1);
});
