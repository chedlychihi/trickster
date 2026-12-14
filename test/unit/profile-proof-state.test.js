// #870 (docs/specs/profile-proof.md, Test plan 4, 5, 9a to 9e; values 4 and 5): `trickster profile --proof` and
// `--ci-parallel` (knob overrides of the clone or one story, kept in the trust folder's profile.json), the owner-only rule
// for an agent, and the rule that forced strict raises `proof` only, never `parallel`. Real CLI in a story project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { profileProject } = require("../helpers/profile");

// a GitHub route whose protection names no generated check, every profile proving locally: a valid config for every proof
const GATE = { prGate: { ci: "github", requiredChecks: [], profiles: ["quick", "standard", "strict"].reduce((all, name) => ({ ...all, [name]: { proof: "local" } }), {}) } };
const proofLine = (run) => /^proof: (\w+) \((\w[\w ]*)\)$/m.exec(run.stdout)?.slice(1).join(" ");

test("overrides: a clone's --proof beats the table, a story's beats the clone's, and --clear --proof removes exactly one", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  p.ok("add", "Fix login");
  const id = String(p.id("Fix login"));
  assert.equal(proofLine(p.run([])), "local profile");
  assert.equal(proofLine(p.run(["--proof", "train"])), "train override");
  assert.equal(p.saved().knobs.proof, "train");
  assert.equal(proofLine(p.run(["--proof", "ci", "--story", id])), "ci override");
  assert.equal(p.saved().stories[id].knobs.proof, "ci");
  assert.equal(proofLine(p.run(["--story", id])), "ci override", "the story's own");
  assert.equal(proofLine(p.run([])), "train override", "the clone's, unchanged");
  assert.equal(p.run(["--clear", "--proof", "--story", id]).status, 0);
  assert.equal(proofLine(p.run(["--story", id])), "train override", "back to the clone's");
  assert.equal(p.run(["--clear", "--proof"]).status, 0);
  assert.equal(proofLine(p.run([])), "local profile");
});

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
  assert.equal(p.run(["--proof", "train"]).status, 0);
  const named = p.run(["quick"]);
  assert.equal(named.status, 0, named.stderr);
  assert.equal(p.saved().clone, "quick");
  assert.equal(p.saved().knobs.proof, "train");
  assert.match(named.stdout, /override[^\n]*(kept|keeps|stay)|(kept|keeps|keeping|stay)[^\n]*override/i);
  assert.equal(p.run(["--clear"]).status, 0);
  assert.equal(p.saved().clone, undefined);
  assert.equal(p.saved().knobs?.proof, undefined);
});

test("--proof alone, with no name, works and writes the profile-set fact with the knobs; the same choice again writes none", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  const done = p.run(["--proof", "train"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.setFacts().length, 1);
  assert.equal(p.setFacts()[0].data.knobs.proof, "train");
  assert.equal(p.run(["--proof", "train"]).status, 0);
  assert.equal(p.setFacts().length, 1, "no change, no fact");
});

test("a story's overrides end with its merged fact", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  p.ok("add", "Fix login");
  const id = String(p.id("Fix login"));
  assert.equal(p.run(["--proof", "train", "--story", id]).status, 0);
  assert.equal(proofLine(p.run(["--story", id])), "train override");
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: id, kind: "merged", by: "watcher", data: { pr: 1 } })}\n`);
  assert.equal(proofLine(p.run(["--story", id])), "local profile");
});

test("an unknown mode or option value is refused; a hand-edited unknown value counts as unset and is reported", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  assert.equal(p.run(["--proof", "train"]).status, 0, "a known mode first");
  for (const args of [["--proof", "banana"], ["--ci-parallel", "maybe"]]) {
    const done = p.run(args);
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, /proof|ci-parallel/);
  }
  assert.equal(p.saved().knobs.proof, "train", "a refusal leaves the saved choice");
  fs.writeFileSync(p.file, JSON.stringify({ ...p.saved(), knobs: { proof: "banana" } }));
  const read = p.run([]);
  assert.equal(proofLine(read), "local profile");
  assert.match(read.stderr, /banana/);
});

test("an agent's --proof and --ci-parallel are refused for any value, before anything is saved; the owner's are kept", { timeout: 180000 }, (t) => {
  const p = profileProject(t, GATE);
  const agent = { TRICKSTER_AGENT: "builder" };
  for (const args of [["--proof", "local"], ["--proof", "ci"], ["--proof", "train"], ["--proof", "banana"], ["--ci-parallel", "on"], ["--ci-parallel", "off"], ["strict", "--proof", "ci"]]) {
    const done = p.run(args, agent);
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, /agent/i, args.join(" "));
  }
  assert.equal(p.saved(), null, "nothing saved");
  assert.deepEqual(p.setFacts(), []);
  assert.equal(p.run(["--proof", "train"]).status, 0, "the owner's");
  assert.equal(p.saved().knobs.proof, "train");
});

// --- forced strict raises proof only (value 4, D3, O6): the line a gate prints is built from profileAt ------------------
const { profileAt } = require("../../scripts/lib/profile");
const { lineOf } = require("../../scripts/ship/profile-gate");
const { withDefaults, FORMAT } = require("../../scripts/lib/config");

/** a clone that chose quick and, as overrides, proof local and parallel off; a GitHub route whose protection names no check (any named check keeps proof ci, O1) */
function forced(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "profile é ü "));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const ctx = { root, state: path.join(root, "state"), trust: path.join(root, "trust") };
  for (const dir of [ctx.state, ctx.trust]) fs.mkdirSync(dir);
  fs.writeFileSync(path.join(ctx.trust, "profile.json"), JSON.stringify({ clone: "quick", knobs: { proof: "local", parallel: false }, stories: {} }));
  const config = withDefaults({ version: FORMAT, trickster: "1.0.0", prGate: { ci: "github", requiredChecks: [] } });
  return lineOf(profileAt(ctx, { config, story: null, files }));
}

for (const [row, file] of [["9a", "scripts/hooks/x.js"], ["9b", "scripts/ship/merge-gate.js"], ["9c", ".github/workflows/trickster-ci.yml"], ["9d", "trickster.config.json"]]) {
  test(`${row}: a PR touching ${file} is strict with proof ci (strict's), and parallel stays the user's off`, { timeout: 30000 }, (t) => {
    const line = forced(t, ["docs/a.md", file]);
    assert.match(line, new RegExp(`^profile: strict \\(forced: ${file.replace(/[./]/g, "\\$&")}\\)`));
    assert.match(line, /· proof ci · parallel off$/);
  });
}

test("9e: an unforced path raises nothing: the clone's quick keeps its overridden proof and parallel", { timeout: 30000 }, (t) => {
  const line = forced(t, ["docs/a.md"]);
  assert.match(line, /^profile: quick \(clone\)/);
  assert.match(line, /· proof local · parallel off$/);
});
