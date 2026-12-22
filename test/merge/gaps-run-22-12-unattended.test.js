// #1172 value 16 (docs/specs/workflow-gaps-run-22-12.md): the approval of a round cap the orchestrator answered holds at the
// question's sha, or with only the base merged in; while unattended only `merge --auto` takes it. Real merge, fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { train, say } = require("../helpers/merge-train");
const { read, put } = require("../helpers/ship");
const { seedState, entry, HOUR } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const hhmm = (ms) => { const d = new Date(Date.now() + ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const night = (p) => seedState(trustDir(p.main), { autoMerge: entry("on"), nightRun: { value: hhmm(HOUR), at: new Date(Date.now() - HOUR).toISOString(), by: "owner" } });
const day = (p) => seedState(trustDir(p.main), { autoMerge: entry("on") });

/** PR #1 whose story has no approved fact but a card-reviewer CHANGES, answered by the orchestrator's accept at its head */
function accepted(t, extra = {}) {
  const p = train(t, [{ story: { approved: false } }], { template: tpls, ...extra });
  const sha = p.heads[0];
  p.fact(1, "verdict", "card-reviewer", { role: "card-reviewer", verdict: "CHANGES", sha });
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: "1", kind: "approved", by: "orchestrator", via: "forced", data: { sha, reason: "round-cap accept: 1 open findings accepted" } })}\n`);
  return p;
}
const merge = (p, ...flags) => { p.asked(["1", ...flags].join(" ")); return p.run("merge", ["1", ...flags], { env: p.env }); };
const merged = (p, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[1], "MERGED"); };
const open = (p, run, why) => {
  assert.notEqual(run.status, 0, say(run));
  assert.match(say(run), why);
  assert.equal(read(p.file)[0].state, "OPEN");
};
/** a further commit on the PR's branch: the base merged in, or a change of its own */
function push(p, change) {
  gitIn(p.wt, "checkout", "-q", "-B", "feature/pr1", p.heads[0]);
  change();
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.wt, "push", "-q", "origin", "HEAD:refs/heads/feature/pr1");
  p.remoteGit("update-ref", "refs/pull/1/head", sha);
  gitIn(p.wt, "checkout", "-q", "feature/x");
  put(p.dir, "github.json.statuses", JSON.stringify({ [sha]: [{ context: "local checks", state: "success" }] }));
}

test("in a night run merge --auto takes the orchestrator's approval at its head", { timeout: 300000 }, (t) => {
  const p = accepted(t);
  night(p);
  merged(p, merge(p, "--auto"));
});

test("merge --auto takes it with only the base merged in since", { timeout: 300000 }, (t) => {
  const p = accepted(t, { behind: true });
  night(p);
  push(p, () => { gitIn(p.wt, "fetch", "-q", "origin", "main"); gitIn(p.wt, "merge", "-q", "--no-edit", "origin/main"); });
  merged(p, merge(p, "--auto"));
});

test("merge --auto refuses it once the PR has a change of its own since", { timeout: 300000 }, (t) => {
  const p = accepted(t);
  night(p);
  push(p, () => { put(p.wt, "A/more.txt", "more\n"); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "more"); });
  open(p, merge(p, "--auto"), /open CHANGES: card-reviewer/);
});

test("a plain merge of it is refused while unattended, and merges by day", { timeout: 300000 }, (t) => {
  const p = accepted(t);
  night(p);
  open(p, merge(p), /answered by the orchestrator/);
  day(p);
  merged(p, merge(p));
});

test("a train --auto takes it in a night run; a plain train does not", { timeout: 300000 }, (t) => {
  const p = accepted(t);
  night(p);
  const plain = p.train();
  assert.match(say(plain), /answered by the orchestrator/);
  assert.equal(p.states()[1], "OPEN");
  const auto = p.train(["--auto"]);
  merged(p, auto);
});

test("the orchestrator's approval answers no security-reviewer CHANGES", { timeout: 300000 }, (t) => {
  const p = accepted(t);
  const file = path.join(p.state, "facts.jsonl"), lines = fs.readFileSync(file, "utf8").trim().split("\n");
  const approval = lines.pop();
  lines.push(JSON.stringify({ ts: new Date().toISOString(), story: "1", kind: "verdict", by: "security-reviewer", data: { role: "security-reviewer", verdict: "CHANGES", sha: p.heads[0] } }), approval);
  fs.writeFileSync(file, `${lines.join("\n")}\n`);
  night(p);
  open(p, merge(p, "--auto"), /open CHANGES: security-reviewer/);
});

test("by day merge --auto and a train --auto refuse the orchestrator's approval; the owner's plain merge takes it", { timeout: 300000 }, (t) => {
  const p = accepted(t);
  day(p);
  open(p, merge(p, "--auto"), /answered by the orchestrator/);
  assert.match(say(p.train(["--auto"])), /answered by the orchestrator/);
  assert.equal(p.states()[1], "OPEN");
  merged(p, merge(p));
});
