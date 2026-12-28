// #870 (spec profile-proof, Test plan 6, 7, 8, 8b, 11; value 2): the merge reads exactly one proof. Fake gh and git
// (the fixtures of test/merge/ci-route-merge.test.js and test/merge/merge-train-journey.test.js), the wait's clock faked in the CLI.
// The choice is the owner's own `trickster profile --proof` (the Allow tap is the proof); the config names no generated
// check in requiredChecks, so a local or train proof is accepted (value 3: any named check, even a custom one, keeps ci, O1).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, templateSet } = require("../helpers/project");
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { train, say } = require("../helpers/merge-train");
const { both, run, NAMES } = require("../helpers/ci-clock");
const { secured } = require("../helpers/secured");
const tpls = templateSet(); // the git fixture built once per file, copied per test (#711)
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const [LINUX, WINDOWS] = NAMES;
const MOVE = path.join(ROOT, "test", "helpers", "move-base-lane.js");
const lane = (name, dir, files) => ({ name, command: `"${process.execPath}" "${MOVE}" ${name} ${dir}`, files });
const LANES = [lane("docs", "docs", ["docs/**", "*.md"]), lane("A", "A", ["A/**"]), lane("B", "B", ["B/**"])];
const ALL = ["A", "B", "docs"];
const GATE = { ci: "github", requiredChecks: [], ciWaitMinutes: 3 };
const config = { lanes: LANES, fallbackLane: "B" };

test("the GitHub route with an empty requiredChecks list is refused naming requiredChecks: no lane, no wait, no merge (#870)", { timeout: 240000 }, (t) => {
  const p = hosted(t, { prGate: GATE, checks: [run(LINUX, "pending")], config });
  refused(p, p.merge(), /requiredChecks/);
  assert.deepEqual(p.ran(), [], "no lane ran");
});
