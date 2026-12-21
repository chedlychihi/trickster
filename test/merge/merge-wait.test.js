// #739 (docs/specs/merge-wait.md): `merge <pr>` waits for pending required checks on the fallback route too, and
// `--no-wait` stops at once. The normal route already waits (test/merge/ci-route-merge.test.js). Fake gh, wait clock faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { NAMES, run, both, fastClock } = require("../helpers/ci-clock");
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { secured } = require("../helpers/secured");
const { devMerge } = require("../helpers/dev-pin");
const { put, read } = require("../helpers/ship");
const { savedPin, publicEnv, flowFiles } = require("../helpers/ci-flow");
const { FORMAT } = require("../../scripts/lib/config");

// a PR touching a workflow takes the fallback route; it is a risky path, so it also needs the security APPROVED
const files = { ".github/workflows/x.yml": "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n" };
function fallback(t, on) {
  const p = hosted(t, { files, checks: both("pending"), on });
  secured(p);
  return p;
}

test("fallback merge: waits for pending required checks, the merge lock held, then merges", { timeout: 240000 }, (t) => {
  const p = fallback(t, (n, tools) => { tools.lock(); if (n === 2) tools.green(); });
  merged(p, p.merge());
  assert.equal(p.waits(), 2);
  assert.equal(fs.readFileSync(`${p.file}.locked`, "utf8"), "true true ");
});

test("fallback merge: refuses a required check that turns red during the wait", { timeout: 240000 }, (t) => {
  // the hook is source text run in the CLI process, closed over nothing here
  const red = JSON.stringify([run(NAMES[0], "fail"), run(NAMES[1])]);
  const p = fallback(t, new Function("n", "tools", `tools.checks(${red})`));
  refused(p, p.merge(), /PR checks red: check \(ubuntu-latest\) fail/);
  assert.equal(p.waits(), 1);
});

test("fallback merge: refuses when the checks are still pending at the base's wait limit", { timeout: 240000 }, (t) => {
  const p = fallback(t);
  refused(p, p.merge(), /CI still running after 3 min/);
});

test("fallback merge: refuses a PR head that moves during the wait", { timeout: 240000 }, (t) => {
  const p = fallback(t, (n, tools) => tools.moveHead());
  refused(p, p.merge(), /PR head moved during the wait; run merge again/);
});

test("fallback merge: refuses a missing security approval without waiting", { timeout: 240000 }, (t) => {
  const p = hosted(t, { files, checks: both("pending") });
  refused(p, p.merge(), /security.review/);
  assert.equal(p.waits(), 0);
});

test("merge --no-wait: refuses pending required checks at once", { timeout: 240000 }, (t) => {
  const p = hosted(t, { checks: both("pending") });
  refused(p, p.run("merge", ["1", "--no-wait"]), /PR checks not done: check \(ubuntu-latest\) pending[\s\S]*merge again when they are done/);
  assert.equal(p.waits(), 0);
});

// the dev channel's publish does not wait on the fallback route, so the merge waits on the Version commit it pushed
test("fallback merge, dev channel: waits for the pushed Version commit's pending checks, then merges that commit", { timeout: 240000 }, (t) => {
  const gate = { version: FORMAT, trickster: "dev", prGate: { ci: "github", requiredChecks: NAMES, ciWaitMinutes: 3 } };
  const p = devMerge(t, {}, { gate, base: flowFiles() });
  savedPin(p.main);
  Object.assign(p.env, publicEnv());
  p.commit(".github/workflows/x.yml", files[".github/workflows/x.yml"]);
  p.sha = p.publish();
  put(p.dir, "github.json.statuses", "{}");
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both("pending") }));
  fastClock(p, (n, tools) => { if (n === 2) tools.green(); });
  secured(p);
  merged(p, p.merge());
  assert.equal(p.waits(), 2);
  assert.notEqual(read(p.file)[0].mergeCommit.oid, p.sha, "the Version commit merged");
});

test("fallback merge: refuses a base that moves during the wait", { timeout: 240000 }, (t) => {
  const p = fallback(t, (n, tools) => { tools.moveBase(); tools.green(); });
  refused(p, p.merge(), /base moved during the wait: run merge again/);
});
