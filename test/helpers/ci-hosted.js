// A project whose base is on the github route, and the merge verdicts of its tests (test/merge/ci-route-merge.test.js,
// test/merge/required-ci-run-merge.test.js). Moved out of test/merge/ci-route-merge.test.js unchanged.
const assert = require("node:assert/strict");
const { gating } = require("./merge-gate");
const { put, read } = require("./ship");
const { fastClock, NAMES, both } = require("./ci-clock");
const { savedPin, publicEnv, flowFiles } = require("./ci-flow");

const GITHUB = { ci: "github", requiredChecks: NAMES, ciWaitMinutes: 3, ciSystems: { pr: ["linux", "windows"] } };

/** A project whose base is on the github route, with a saved pin and its generated workflow. `base`: more files on the base first (`flow`: false leaves the workflow out); `files`: the PR's; `config`: more config keys; ship posted no status */
function hosted(t, { files = { "A/input.txt": "two" }, base = {}, checks = both(), prGate = GITHUB, on, flow = true, config = {} } = {}) {
  const p = gating(t, { ...config, prGate });
  savedPin(p.main);
  Object.assign(p.env, publicEnv());
  base = { ...(flow ? flowFiles() : {}), ...base };
  for (const [file, text] of Object.entries(base)) p.commit(file, text, `base: ${file}`);
  if (Object.keys(base).length) { p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main"); }
  for (const [file, text] of Object.entries(files)) p.commit(file, text);
  p.checks = (list) => put(p.dir, "github.json.checks", JSON.stringify({ 1: list }));
  p.checks(checks);
  p.open = () => { const sha = p.publish(); put(p.dir, "github.json.statuses", "{}"); return sha; };
  p.sha = p.open();
  fastClock(p, on);
  return p;
}
function refused(p, result, pattern) {
  assert.equal(result.status, 1, p.say(result));
  assert.match(p.say(result), pattern);
  assert.equal(p.merged(), false, "pr merge never called");
  assert.equal(read(p.file)[0].state, "OPEN");
}
function merged(p, result) {
  assert.equal(result.status, 0, p.say(result));
  assert.equal(read(p.file)[0].state, "MERGED");
}

module.exports = { GITHUB, hosted, refused, merged };
