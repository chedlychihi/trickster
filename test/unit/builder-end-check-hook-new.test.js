// #973 part A (docs/specs/faster-changes.md, value 1): what proves a built fact under `new` and `none`. The hook is run as
// Claude Code runs it (stdin), in story #1 on feature/x (test/helpers/review-gate.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating } = require("../helpers/review-gate");
const { REPORTS, handBack, LINE } = require("../helpers/built-hook");

const T = { timeout: 180000 };

/** #973: normal with `builderCheck`, committed on the base beside `prGate.ci` (`new` and `none` count only on github) */
function onBase(p, builderCheck, ci = "github") {
  const file = path.join(p.main, "trickster.config.json");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, prGate: { ...config.prGate, ci, requiredChecks: ["check (ubuntu-latest)"] }, work: { profiles: { normal: { builderCheck } } } }, null, 2));
  p.git("add", "trickster.config.json"); p.git("commit", "-qm", "profile");
  if (p.git("remote").trim()) p.git("push", "-q", "origin", "HEAD:main");
}

test("builderCheck none on the GitHub route: built needs only the commit, no check row", T, (t) => {
  const p = gating(t);
  onBase(p, "none");
  assert.equal(p.start("builder").status, 0);
  const hand = handBack(p, REPORTS.fact(p));
  assert.equal(hand.status, 0, hand.stderr);
  assert.equal(p.stop("builder", REPORTS.fact(p)).status, 0);
  assert.equal(p.factsOf("built").length, 1);
});

test("builderCheck new on the GitHub route: no built without the green row at the commit, built with it", T, (t) => {
  const p = gating(t);
  onBase(p, "new");
  assert.equal(p.start("builder").status, 0);
  const hand = handBack(p, REPORTS.fact(p));
  assert.equal(hand.status, 2, hand.stderr);
  assert.ok(hand.stderr.includes(LINE(p)), hand.stderr);
  p.addRuns([p.checkRow()]);
  assert.equal(p.stop("builder", REPORTS.fact(p)).status, 0);
  assert.equal(p.factsOf("built").length, 1);
});

test("builderCheck none without CI acts as touched: built needs the green row", T, (t) => {
  const p = gating(t);
  onBase(p, "none", "local");
  assert.equal(p.start("builder").status, 0);
  const hand = handBack(p, REPORTS.fact(p));
  assert.equal(hand.status, 2, hand.stderr);
  assert.ok(hand.stderr.includes(LINE(p)), hand.stderr);
});

for (const value of ["new", "none"]) test(`${value}: a resumed builder cannot claim the previous head's commit`, T, (t) => {
  const p = gating(t);
  onBase(p, value);
  const old = REPORTS.fact(p);
  p.addRuns([p.checkRow()]);
  p.commit("A/input.txt", "later work\n");
  assert.equal(p.start("builder").status, 0);
  assert.equal(handBack(p, old).status, 2);
  assert.equal(p.stop("builder", old).status, 0);
  assert.equal(p.factsOf("built").length, 0);
});

test("a row written under another builderCheck than the gate reads cannot prove built", T, (t) => {
  const p = gating(t);
  onBase(p, "touched");
  p.addRuns([p.checkRow({ builderCheck: "new" })]);
  assert.equal(p.start("builder").status, 0);
  const hand = handBack(p, REPORTS.fact(p));
  assert.equal(hand.status, 2, hand.stderr);
  assert.ok(hand.stderr.includes(LINE(p)), hand.stderr);
});

for (const value of ["new", "none", "related"]) test(`normal with ${value}: a screen change without an After picture cannot claim built`, T, (t) => {
  const p = gating(t);
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), ui: { files: ["**/*.css"] } }, null, 2));
  onBase(p, value);
  p.commit("A/look.css", "a {}\n");
  p.addRuns([p.checkRow()]);
  assert.equal(p.start("builder").status, 0);
  const hand = handBack(p, REPORTS.fact(p));
  assert.equal(hand.status, 2, hand.stderr);
  assert.match(hand.stderr, /no After picture/);
});

test("a clone still on light acts as touched and is asked for its After picture like any other (#1078)", T, (t) => {
  const p = gating(t);
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), ui: { files: ["**/*.css"] }, work: { profiles: { normal: { builders: 1 } } } }, null, 2));
  p.git("config", "trickster.work", "light");
  p.commit("A/look.css", "a {}\n");
  p.addRuns([p.checkRow()]);
  assert.equal(p.start("builder").status, 0);
  const hand = handBack(p, REPORTS.fact(p));
  assert.equal(hand.status, 2, `refused: ${hand.stdout}${hand.stderr}`);
  assert.match(hand.stderr, /After/);
});

test("new: an unapproved row cannot prove built", T, (t) => {
  const p = gating(t);
  onBase(p, "new");
  p.addRuns([p.checkRow({ unapproved: ["unit"] })]);
  assert.equal(p.start("builder").status, 0);
  assert.equal(handBack(p, REPORTS.fact(p)).status, 2);
});
