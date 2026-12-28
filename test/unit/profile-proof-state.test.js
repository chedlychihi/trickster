// #870 (spec profile-proof, Test plan 4, 5, 9a to 9e; values 4 and 5): `trickster profile --ci-parallel` and
// `--ci-parallel` (knob overrides of the clone or one story, kept in the trust folder's profile.json), the owner-only rule
// for an agent, and the rule that forced strict raises `proof` only, never `parallel`. Real CLI in a story project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { profileProject } = require("../helpers/profile");

const GATE = {};

test("overrides: --ci-parallel on or off is kept the same way and --clear --ci-parallel removes it", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  assert.equal(p.run(["--ci-parallel", "off"]).status, 0);
  assert.equal(p.saved().knobs.parallel, false);
  assert.match(p.run([]).stdout, /^parallel: off/m);
  assert.equal(p.run(["--ci-parallel", "on"]).status, 0);
  assert.equal(p.saved().knobs.parallel, true);
  assert.equal(p.run(["--clear", "--ci-parallel"]).status, 0);
  assert.equal(p.saved().knobs?.parallel, undefined);
});

test("a later name keeps the overrides and says so; --clear alone removes the name and the overrides", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  assert.equal(p.run(["--ci-parallel", "off"]).status, 0);
  const named = p.run(["quick"]);
  assert.equal(named.status, 0, named.stderr);
  assert.equal(p.saved().clone, "quick");
  assert.equal(p.saved().knobs.parallel, false);
  assert.match(named.stdout, /override[^\n]*(kept|keeps|stay)|(kept|keeps|keeping|stay)[^\n]*override/i);
  assert.equal(p.run(["--clear"]).status, 0);
  assert.equal(p.saved().clone, undefined);
  assert.equal(p.saved().knobs?.parallel, undefined);
});

test("--ci-parallel alone, with no name, works and writes the profile-set fact with the knobs; the same choice again writes none", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  const done = p.run(["--ci-parallel", "off"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.setFacts().length, 1);
  assert.equal(p.setFacts()[0].data.knobs.parallel, false);
  assert.equal(p.run(["--ci-parallel", "off"]).status, 0);
  assert.equal(p.setFacts().length, 1, "no change, no fact");
});

test("a story's overrides end with its merged fact", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  p.ok("add", "Fix login");
  const id = String(p.id("Fix login"));
  assert.equal(p.run(["--ci-parallel", "off", "--story", id]).status, 0);
  assert.match(p.run(["--story", id]).stdout, /^parallel: off \(override\)/m);
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: id, kind: "merged", by: "watcher", data: { pr: 1 } })}\n`);
  assert.match(p.run(["--story", id]).stdout, /^parallel: \w+ \(profile\)/m);
});

test("an unknown value is refused; a hand-edited one counts as unset and is reported; a saved proof choice is silently ignored", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  assert.equal(p.run(["--ci-parallel", "off"]).status, 0, "a known value first");
  const done = p.run(["--ci-parallel", "maybe"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /ci-parallel/);
  assert.equal(p.saved().knobs.parallel, false, "a refusal leaves the saved choice");
  fs.writeFileSync(p.file, JSON.stringify({ ...p.saved(), knobs: { parallel: "banana" } }));
  assert.match(p.run([]).stderr, /banana/);
  fs.writeFileSync(p.file, JSON.stringify({ ...p.saved(), knobs: { proof: "local" } }));
  const read = p.run([]);
  assert.equal(read.status, 0, read.stderr);
  assert.doesNotMatch(read.stderr, /proof/);
});

test("an agent's --ci-parallel is refused for any value, before anything is saved; the owner's is kept", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  const agent = { TRICKSTER_AGENT: "builder" };
  for (const args of [["--ci-parallel", "on"], ["--ci-parallel", "off"], ["strict", "--ci-parallel", "on"]]) {
    const done = p.run(args, agent);
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, /agent/i, args.join(" "));
  }
  assert.equal(p.saved(), null, "nothing saved");
  assert.deepEqual(p.setFacts(), []);
  assert.equal(p.run(["--ci-parallel", "off"]).status, 0, "the owner's");
  assert.equal(p.saved().knobs.parallel, false);
});

// --- forced strict never raises parallel (value 4, D3, O6): the line a gate prints is built from profileAt ------------------
const { profileAt } = require("../../scripts/lib/profile");
const { lineOf } = require("../../scripts/ship/profile-gate");
const { withDefaults, FORMAT } = require("../../scripts/lib/config");

/** a clone that chose quick and, as an override, parallel off */
function forced(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "profile é ü "));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const ctx = { root, state: path.join(root, "state"), trust: path.join(root, "trust") };
  for (const dir of [ctx.state, ctx.trust]) fs.mkdirSync(dir);
  fs.writeFileSync(path.join(ctx.trust, "profile.json"), JSON.stringify({ clone: "quick", knobs: { parallel: false }, stories: {} }));
  const config = withDefaults({ version: FORMAT, trickster: "1.0.0", prGate: { ci: "github", requiredChecks: [] } });
  return lineOf(profileAt(ctx, { config, story: null, files }));
}

for (const [row, file] of [["9a", "scripts/hooks/x.js"], ["9b", "scripts/ship/merge-gate.js"], ["9c", ".github/workflows/trickster-ci.yml"], ["9d", "trickster.config.json"]]) {
  test(`${row}: a PR touching ${file} is strict, and parallel stays the user's off`, { timeout: 30000 }, (t) => {
    const line = forced(t, ["docs/a.md", file]);
    assert.match(line, new RegExp(`^profile: strict \\(forced: ${file.replace(/[./]/g, "\\$&")}\\)`));
    assert.match(line, /· parallel off$/);
  });
}

test("9e: an unforced path raises nothing: the clone's quick keeps its overridden parallel", { timeout: 30000 }, (t) => {
  const line = forced(t, ["docs/a.md"]);
  assert.match(line, /^profile: quick \(clone\)/);
  assert.match(line, /· parallel off$/);
});
