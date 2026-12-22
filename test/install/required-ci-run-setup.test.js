// #673 Part A (docs/specs/required-ci-run.md), A2 and A8: the lines setup prints about the one required run, and the
// line for a name outside the generated two. (A-2's list rules are in test/install/ci-route-setup.test.js.) Choice of these
// tests: several names in the A8 line are joined with ", ". The update print is not run here (no fake source needed).
const test = require("node:test");
const assert = require("node:assert/strict");
const { NAMES } = require("../helpers/ci-clock");
const { setup, configured } = require("../helpers/ci-flow");

const [LINUX, WINDOWS] = NAMES;
const slow = { timeout: 240000 };
const one = (name) => `Required CI run: ${name}; the other never blocks (prGate.requiredChecks)`;
const BOTH = "Required CI runs: both block; remove one name from prGate.requiredChecks to make it non-blocking";
const removal = (names) => `Remove ${names} from prGate.requiredChecks in this PR and keep their workflow file; delete the file in the next PR`;

test("setup prints which run is required: the Ubuntu one it added, the Windows one left alone, or both block", slow, (t) => {
  const cases = [[[], one(LINUX)], [["lint"], one(LINUX)], [[WINDOWS, "lint"], one(WINDOWS)], [[LINUX], one(LINUX)], [NAMES, BOTH]];
  for (const [requiredChecks, line] of cases) {
    const done = setup(configured(t, { ci: "github", requiredChecks }));
    assert.equal(done.status, 0, done.text);
    assert.ok(done.text.includes(line), `${JSON.stringify(requiredChecks)}: ${done.text}`);
    assert.ok(!done.text.includes(BOTH) || line === BOTH, "never both lines");
  }
});

test("setup names a required check outside the generated two, to remove in this PR and keep its workflow file (A8)", slow, (t) => {
  const done = setup(configured(t, { ci: "github", requiredChecks: ["test", LINUX] }));
  assert.equal(done.status, 0, done.text);
  assert.ok(done.text.includes(removal("test")), done.text);
  const clean = setup(configured(t, { ci: "github", requiredChecks: NAMES }));
  assert.ok(!/Remove .* from prGate\.requiredChecks/.test(clean.text), "generated names only: no removal line (guard)");
  const local = setup(configured(t, { ci: "local", requiredChecks: ["test"] }));
  assert.ok(!local.text.includes("Required CI run"), "local: no line");
});
