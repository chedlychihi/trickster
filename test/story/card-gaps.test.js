// Journey card-gaps (docs/specs/job-cards-good-enough-for-agents.md, #895): the orchestrator writes a card, `card save`
// accepts it or names its gaps, the builder and Codex get it; a card saved in the old shape is asked to be saved again.
// Real CLI in a temp project with spaces and non-ASCII letters; the fake Codex only (test/helpers/codex.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, projectTemplate, minimalConfig } = require("../helpers/project");
const { commitSpec } = require("../helpers/probe-spec");
const { fixture } = require("../helpers/codex");
const { BRIEF, STEPS, KNOW, RISK, cardText, cardFor, knowWith, oldCard } = require("../helpers/card");

const T = { timeout: 120000 };
const CLI = path.join(ROOT, "bin", "trickster.js");
const template = projectTemplate({ config: minimalConfig({ runtime: { protected: ["src/core/"] }, planner: { overlap: "warn" } }) });
test.after(() => template.dispose());

/** a project with one story of `kind` (#1); `save` writes the text to a file and saves it */
function setup(t, { kind = "chore", profile } = {}) {
  const p = template.copy(t);
  p.cli = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.main, env: { ...process.env, TRICKSTER_AGENT: "" }, encoding: "utf8", windowsHide: true, timeout: 90000 });
  if (profile) p.git("config", "--local", "trickster.work", profile);
  const added = p.cli("add", "Cart é total", "--kind", kind);
  assert.equal(added.status, 0, added.stderr);
  p.file = (text) => { const file = path.join(p.dir, "card é.md"); fs.writeFileSync(file, text); return file; };
  p.save = (text, ...args) => p.cli("card", "save", "1", p.file(text), ...args);
  p.saved = () => fs.existsSync(path.join(p.main, ".trickster", "cards", "1.json"));
  p.store = () => require("../../scripts/story/store").openStore(p.main);
  return p;
}

for (const profile of ["normal", "light"]) {
  test(`card-gaps: the full card saves, shows and is briefed on profile ${profile}`, T, (t) => {
    const p = setup(t, { profile });
    const saved = p.save(cardText(), "--for", "builder");
    assert.equal(saved.status, 0, saved.stderr);
    assert.equal(p.cli("card", "show", "1").stdout.trim(), cardText().trim());
    const brief = p.cli("card", "brief", "1");
    assert.equal(brief.status, 0, brief.stderr);
    assert.match(brief.stdout, /^Job card on story #1, branch \S+\. Read it with: trickster story card show 1$/m);
  });
}

const brief = (name, text) => BRIEF.map(([one, was]) => [one, one === name ? text : was]).filter((one) => one[1] !== null);
const step = (file, check) => [["`total()` rounds once", file, check], STEPS[1]];
const GAPS = [
  ["no Goal line", { brief: brief("Goal", null) }, /Goal/],
  ["an empty Why now line", { brief: brief("Why now", "") }, /Why now/],
  ["no Done when line", { brief: brief("Done when", null) }, /Done when/],
  ["a step with no File", { steps: step("", "`test/cart.test.js`") }, /File/],
  ["a step with no Test", { steps: step("`src/cart.js`", "") }, /Test/],
  ["a Test cell of `none` with no reason", { steps: step("`src/cart.js`", "none") }, /Test/],
  ["no Work in row", { know: knowWith("Work in", null) }, /Work in/],
  ["an unknown Know this row", { know: knowWith("Notes", "x") }, /Notes/],
];

test("card-gaps: save names each gap and writes nothing; the fixed card saves (profile light)", T, (t) => {
  const p = setup(t, { profile: "light" });
  const full = p.cli("card", "check", p.file(cardText()));
  assert.equal(full.status, 0, `${full.stdout}${full.stderr}`);
  for (const [name, parts, named] of GAPS) {
    const done = p.save(cardText(parts), "--for", "builder");
    assert.equal(done.status, 1, `${name}: saved`);
    assert.match(done.stderr, /Card is missing: /, name);
    assert.match(done.stderr.slice(done.stderr.indexOf("Card is missing: ")), named, name);
    assert.equal(p.saved(), false, `${name}: written`);
  }
  assert.equal(p.save(cardText(), "--for", "builder").status, 0);
});

test("card-gaps: Work in is needed for a builder or either card, not for a Codex one", T, (t) => {
  const p = setup(t);
  const file = p.file(cardText({ know: knowWith("Work in", null) }));
  const codex = p.cli("card", "check", file, "--for", "codex");
  assert.equal(codex.status, 0, `${codex.stdout}${codex.stderr}`);
  for (const who of ["builder", "either"]) {
    const done = p.cli("card", "check", file, "--for", who);
    assert.equal(done.status, 1, who);
    assert.match(done.stdout + done.stderr, /Work in/, who);
  }
});

test("card-gaps: a protected file without its five risk rows is refused", T, (t) => {
  const p = setup(t);
  const done = p.save(cardFor(["src/core/store.js"], { risk: RISK.slice(5) }), "--for", "builder");
  assert.equal(done.status, 1, done.stdout);
  for (const [mode] of RISK.slice(0, 5)) assert.match(done.stderr, new RegExp(mode));
  assert.equal(p.saved(), false);
  const fixed = p.save(cardFor(["src/core/store.js"]), "--for", "builder");
  assert.equal(fixed.status, 0, fixed.stderr);
  assert.match(fixed.stdout, /route risky/);
});

test("card-gaps: a risky card without First real run is refused", T, (t) => {
  const p = setup(t);
  const done = p.save(cardFor(["scripts/checks/cart.js"], { risk: [] }), "--for", "builder");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /First real run/);
  assert.equal(p.saved(), false);
  const fixed = p.save(cardFor(["scripts/checks/cart.js"], { risk: RISK.slice(5) }), "--for", "builder");
  assert.equal(fixed.status, 0, fixed.stderr);
});

test("card-gaps: a Probe row answers the design probe's note; without it the note stays", T, (t) => {
  const p = setup(t, { kind: "feature" });
  commitSpec(p, 1);
  const without = p.save(cardText(), "--for", "builder");
  assert.equal(without.status, 0, without.stderr);
  assert.match(without.stderr, /Probe/);
  const withRow = p.save(cardText({ know: [...KNOW, ["Probe", "nothing new"]] }), "--for", "builder");
  assert.equal(withRow.status, 0, withRow.stderr);
  assert.doesNotMatch(withRow.stderr, /Probe/);
});

test("card-gaps: an old card still shows; brief and review ask to save it again", T, (t) => {
  const p = setup(t);
  const { saveCard } = require("../../scripts/story/cards");
  saveCard(p.store().dir, 1, oldCard(), { for: "builder" });
  assert.match(p.cli("card", "show", "1").stdout, /## Problem\nThe cart total is wrong\./);
  const briefed = p.cli("card", "brief", "1");
  assert.equal(briefed.status, 1, briefed.stdout);
  assert.match(briefed.stderr, /save[^\n]*again/i);
  const stat = path.join(p.dir, "stat.txt");
  fs.writeFileSync(stat, " src/cart.js | 1 +\n test/cart.test.js | 1 +\n");
  const reviewed = p.cli("card", "review", p.file(oldCard()), stat);
  assert.equal(reviewed.status, 1, reviewed.stdout);
  assert.match(reviewed.stdout + reviewed.stderr, /save[^\n]*again/i);
});

/** the fake-Codex project with story 1's saved card replaced */
function codexWith(t, text) {
  const p = fixture(t);
  require("../../scripts/story/cards").saveCard(p.store.dir, 1, text, { for: "codex" });
  p.capture = () => {
    const job = JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex", "1.json"), "utf8"));
    return JSON.parse(fs.readFileSync(path.join(job.worktree, ".trickster", "capture.json"), "utf8"));
  };
  return p;
}

test("card-gaps: codex run asks to save an old card again", T, (t) => {
  const p = codexWith(t, oldCard({ files: ["value.js"] }));
  const done = p.run(["run", "1"]);
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /save[^\n]*again/i);
});

test("card-gaps: the Codex job input drops the Work in row and keeps Also run", T, (t) => {
  const p = codexWith(t, cardFor(["value.js"], { risk: [] }));
  const done = p.run(["run", "1"]);
  assert.equal(done.status, 0, done.stderr);
  const { input } = p.capture();
  assert.doesNotMatch(input, /^\| *Work in *\|/m);
  assert.match(input, /^\| *Also run *\| *`test\/invoice\.test\.js`/m);
  assert.match(input, /^Goal +The cart shows/m);
});
