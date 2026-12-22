// Shared by test/merge/version-only-checks*.test.js (#445 part 2a, split by #708): a train with a fake gh whose checks answers
// are scripted, and a direct call of the dev release's publish.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { train, ROOT } = require("./merge-train");
const { gitIn } = require("./project");
const { put, read } = require("./ship");

const REQUIRED = ["ci/test"];
const ci = (name, bucket) => ({ name, state: bucket.toUpperCase(), bucket });
const green = [ci(REQUIRED[0], "pass")], pending = [ci(REQUIRED[0], "pending")];
const say = (run) => `${run.stdout}\n${run.stderr}`;
const checksCalls = (p, number = 1) => p.calls().filter((args) => args[0] === "pr" && args[1] === "checks" && args[2] === String(number));
const versionParent = (...args) => require("../../scripts/ship/merge-gate").versionParent(...args);

// Delegate to the existing fake gh, replacing only the checks response on successive reads of each PR.
// A read past a scenario's last response is unread, so an accidental CI loop ends deterministically.
function route(p, responses) {
  const script = path.join(p.dir, "checks router.js");
  fs.writeFileSync(script, `const fs = require('node:fs');
const args = process.argv.slice(2), file = process.env.FAKE_GH_FILE;
if (args[0] === 'pr' && args[1] === 'checks') {
  const calls = fs.existsSync(file + '.calls') ? fs.readFileSync(file + '.calls', 'utf8').trim().split('\\n').filter(Boolean).map(JSON.parse) : [];
  const seen = calls.filter((one) => one[0] === 'pr' && one[1] === 'checks' && one[2] === args[2]).length;
  const response = (${JSON.stringify(responses)})[args[2]]?.[seen];
  fs.writeFileSync(file + '.checks', response ? JSON.stringify({ [args[2]]: response }) : 'unread checks');
}
require(${JSON.stringify(path.join(ROOT, "test/helpers/fake-gh.js"))});
`);
  p.env.TRICKSTER_GH = script;
  // Only the CI polling delay is accelerated. The file records whether publish waited at all.
  const preload = path.join(p.dir, "fast checks.js");
  fs.writeFileSync(preload, `const fs = require('node:fs'), timer = global.setTimeout;
global.setTimeout = (done, ms, ...args) => {
  if (ms === 15000) { fs.appendFileSync(process.env.FAKE_GH_FILE + '.waits', 'wait\\n'); ms = 0; }
  return timer(done, ms, ...args);
};
`);
  p.env.NODE_OPTIONS = `${p.env.NODE_OPTIONS || ""} --require ${JSON.stringify(preload)}`.trim();
}

const fixture = (t, prs = [{}], extra = {}) => train(t, prs, { dev: true, prGate: { requiredChecks: REQUIRED }, ...extra });
const waits = (p) => fs.existsSync(`${p.file}.waits`) ? fs.readFileSync(`${p.file}.waits`, "utf8").trim().split("\n").length : 0;
function commit(p, files, parent = p.heads[0]) {
  gitIn(p.wt, "checkout", "-q", "--detach", parent);
  for (const [file, text] of Object.entries(files)) put(p.wt, file, typeof text === "string" ? text : `${JSON.stringify(text)}\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Version with test changes");
  return gitIn(p.wt, "rev-parse", "HEAD").trim();
}


// Direct publish exercises guards that ready() normally rejects before the version commit is built.
async function publish(t, p, head, before) {
  const previous = Object.fromEntries(Object.keys(p.env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, p.env);
  t.after(() => { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const timer = global.setTimeout;
  let slept = 0;
  t.mock.method(global, "setTimeout", (done, ms, ...args) => {
    if (ms === 15000) { slept += 1; ms = 0; }
    return timer(done, ms, ...args);
  });
  const { context, baseGate } = require("../../scripts/ship/context");
  const ctx = context(p.wt), gate = baseGate(p.wt, "main");
  const result = await require("../../scripts/ship/dev-release").publish(ctx, gate, p.repo, read(p.file)[0], { head, version: "0.1.3-dev.1", before });
  assert.equal(result, head);
  return slept;
}

module.exports = { REQUIRED, ci, green, pending, say, checksCalls, versionParent, route, fixture, waits, commit, publish };
