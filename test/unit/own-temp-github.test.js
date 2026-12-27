// #1276: on GitHub the runs' temp folders lie in the job's own temp folder (docs/specs/own-cleanup.md value 7).
const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const own = require("../../scripts/lib/own-temp");

test("in a GitHub job the root is in the job's own temp folder; one of the two variables, or a relative folder, changes nothing (#1276)", { timeout: 120000 }, (t) => {
  const names = ["GITHUB_ACTIONS", "RUNNER_TEMP"], before = names.map((name) => process.env[name]);
  const set = (values) => names.forEach((name, at) => { if (values[at] === undefined) delete process.env[name]; else process.env[name] = values[at]; });
  t.after(() => set(before));
  const job = path.join(os.tmpdir(), "runner temp é"), home = path.join(os.userInfo().homedir, ".trickster", "tmp");
  set(["true", job]);
  assert.equal(own.rootOf(), path.join(job, "trickster"));
  for (const values of [[undefined, job], ["false", job], ["true", undefined], ["true", ""], ["true", "relative"]]) {
    set(values);
    assert.equal(own.rootOf(), home, values.join(" "));
  }
});
