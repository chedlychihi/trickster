// #1256 Part C, journey before-build (Spec value 10): spec, critic, yes, job card, builder: one call each time, none twice.
// The builder's call asks `can-start` ("Refuse early", #1208, not on main yet): that step also needs it.
// Helpers: test/helpers/next-step.js, test/helpers/spec-ready.js (the spec on the story's branch).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world } = require("../helpers/next-step");
const { commitSpec } = require("../helpers/probe-spec");
const { specText } = require("../helpers/spec-ready");
const { smallCard } = require("../helpers/card");

const T = { timeout: 240000 };

/** story #2 "A feature" on feature/f; p.spec(parts) commits its spec there */
function journey(t) {
  const p = world(t);
  p.add("A feature", "--kind", "feature", "--branch", "feature/f");
  p.spec = (rest) => commitSpec(p, 2, { branch: "feature/f", file: "f.md", text: specText(2, { at: p.git("rev-parse", "main").trim().slice(0, 9), ...rest }), ready: false });
  p.featureCalls = () => p.next().split("\n").filter((line) => /"A feature" \(#2\)/.test(line));
  p.only = (pattern) => { const lines = p.featureCalls(); assert.equal(lines.length, 1, lines.join("\n") || "no call for #2"); assert.match(lines[0], pattern); };
  p.said = (kind, data) => p.fact(2, kind, { branch: "feature/f", commit: p.git("rev-parse", "feature/f").trim(), spec: "docs/specs/f.md", ...data });
  return p;
}

test("spec committed, critic, the findings' lines, the yes, the job card, the builder", T, (t) => {
  const p = journey(t);
  p.spec({ critique: false });
  p.only(/spec-reviewer/);
  p.said("critiqued", { findings: 1 });
  p.spec({ findings: [], count: 1, owner: null });
  p.only(/main conversation/);
  p.spec({ findings: ["a finding → Spec value 1"], owner: null });
  p.only(/owner|your yes/i);
  p.spec({});
  p.said("spec-agreed", { values: "00000000" });
  p.only(/story card save 2/);
  const card = path.join(p.dir, "card-2.md");
  fs.writeFileSync(card, smallCard({ files: ["A/input.txt"] }));
  p.story("card", "save", "2", card);
  p.only(/trickster:builder/);
  assert.equal(p.agent("builder", { id: 2 }).start().status, 0);
  assert.equal(p.featureCalls().length, 0, "the call ends when the builder starts");
});

test("a night run takes the yes by --unattended", T, (t) => {
  const p = journey(t);
  const on = p.run("switch", ["nightRun", "23:59"], { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "", CLAUDECODE: "" } });
  assert.equal(on.status, 0, p.say(on));
  p.spec({ owner: null });
  p.said("critiqued", { findings: 1 });
  p.only(/story spec-ready 2 --unattended/);
});
