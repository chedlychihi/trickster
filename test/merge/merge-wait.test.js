// #739 (docs/specs/merge-wait.md): `merge <pr>` waits for pending required checks on the fallback route too, and
// `--no-wait` stops at once. The normal route already waits (test/ci-route-merge.test.js). Fake gh, wait clock faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { NAMES, run, both } = require("../helpers/ci-clock");
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { secured } = require("../helpers/secured");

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
