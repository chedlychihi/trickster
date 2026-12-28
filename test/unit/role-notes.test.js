// #1190 (docs/features/how-trickster-learns.md, journey role-notes; docs/features/how-trickster-learns.md "Value 3"): `trickster doctor`
// names, in one note, the roles of kind step and due with no run in the last 14 days (state.retentionDays when shorter).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy } = require("../helpers/project");

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
const ALL = ["card-reviewer (step)", "docs-checker (due)", "prompt-reader (due)", "retro (due)", "spec-reviewer (step)"];

function fixture(t, config = {}) {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, ...config }) });
  saveCopy(p.main);
  const state = path.join(p.main, ".trickster");
  /** first: days of the first record; merged: days of the one merge (null: none); runs: rows of runs.jsonl, a string as it is */
  p.records = ({ first = 40, merged = 2, runs = [] } = {}) => {
    const facts = [{ ts: ago(first), story: null, kind: "profile-set", by: "claude", data: {} }, ...(merged === null ? [] : [{ ts: ago(merged), story: "1", kind: "merged", by: "ship", data: {} }])];
    fs.writeFileSync(path.join(state, "facts.jsonl"), facts.map((one) => `${JSON.stringify(one)}\n`).join(""));
    fs.writeFileSync(path.join(state, "runs.jsonl"), runs.map((one) => `${typeof one === "string" ? one : JSON.stringify(one)}\n`).join(""));
  };
  /** the sorted names of doctor's role note, [] without one; exit code 0 either way */
  p.named = () => {
    const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000 });
    assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
    const notes = done.stdout.split(/\r?\n/).filter((line) => line.startsWith("note: should run and did not"));
    assert.ok(notes.length <= 1, done.stdout);
    if (!notes.length) return [];
    const found = /^note: should run and did not in the last 14 days: (.*)$/.exec(notes[0]);
    assert.ok(found, notes[0]);
    return found[1].split(", ").sort();
  };
  return p;
}
const run = (role, days = 1) => ({ kind: "agent", role, story: null, at: ago(days), outcome: "DONE" });

test("doctor names every step and due role without a run in one note, never a some or request role", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.records({ runs: ["{ torn", run("unknown"), run("builder"), run("researcher")] });
  assert.deepEqual(p.named(), ALL);
});

test("a role with a run inside the 14 days is left out of the note; an older run does not count", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.records({ runs: [run("docs-checker"), run("spec-reviewer", 13), run("retro", 15)] });
  assert.deepEqual(p.named(), ["card-reviewer (step)", "prompt-reader (due)", "retro (due)"]);
  p.records({ runs: ["card-reviewer", "docs-checker", "prompt-reader", "retro", "spec-reviewer"].map((role) => run(role)) });
  assert.deepEqual(p.named(), []);
});

test("the note leaves out learn when it is off and the retro on another clone", { timeout: 120000 }, (t) => {
  const p = fixture(t, { learn: { enabled: false } });
  p.records();
  assert.deepEqual(p.named(), ALL.filter((name) => !name.startsWith("prompt-reader")));
  p.git("config", "user.name", "someone else");
  assert.deepEqual(p.named(), ["card-reviewer (step)", "docs-checker (due)", "spec-reviewer (step)"]);
});

test("no note in a clone younger than 14 days, or with no merge in those days", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.records({ first: 15 });
  assert.deepEqual(p.named(), ALL);
  p.records({ first: 10 });
  assert.deepEqual(p.named(), [], "young");
  p.records({ merged: null });
  assert.deepEqual(p.named(), [], "no merge");
  p.records({ merged: 15 });
  assert.deepEqual(p.named(), [], "the merge is older than 14 days");
});
