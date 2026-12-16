// #904 (docs/specs/builder-end-check.md, Test plan 4, 5, 6): trickster records a builder's `built` only when the last
// `trickster check --no-post --story <id>` row of that story is green at the fact's commit on a clean tree. The hook is run as
// Claude Code runs it (stdin), in story #1 on feature/x (test/helpers/review-gate.js). Choices of these tests (the spec leaves
// them open): the row is { kind: "check", story: "1", sha, status, dirty? } in the state folder's runs.jsonl; the finding is a
// `finding` log entry of the story; the hand-back is the PreToolUse event of tool SubagentHandback with the report in
// tool_input.message, handled by agents-status.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating } = require("../helpers/review-gate");

const T = { timeout: 180000 };
const wording = (p) => `built: no green "trickster check --no-post --story 1" at ${p.sha9()}`;
const REPORTS = {
  fact: (p) => `DONE: built é\nProcesses left: none\nfact: built branch=feature/x commit=${p.head()}`,
  done: () => "DONE: built é\nProcesses left: none",
};
/** one builder start and stop with `form`'s report → the stop's run */
const build = (p, form) => { assert.equal(p.start("builder").status, 0); return p.stop("builder", REPORTS[form](p)); };
const said = (p) => p.findings().filter((one) => one.text.includes(wording(p))).length;
/** the builder's hand-back (PreToolUse of SubagentHandback) after its start */
const handBack = (p, message, id = "builder-hb") => p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:builder", agent_id: id, tool_input: { message } });
const LINE = (p) => `Run trickster check --no-post --story 1 at ${p.sha9()}, then report again; if it stays red, report DONE_WITH_CONCERNS or BLOCKED without the fact line`;
const refused = (p, form) => { // the hand-back is refused with the command; a stop that left no fact says so in one more finding
  const before = said(p);
  assert.equal(p.start("builder").status, 0);
  const hand = handBack(p, REPORTS[form](p));
  assert.equal(hand.status, 2, `${form}: hand-back refused: ${hand.stdout}${hand.stderr}`);
  assert.ok(hand.stderr.includes(LINE(p)), hand.stderr);
  const stop = p.stop("builder", REPORTS[form](p));
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.factsOf("built").length, 0, `${form}: no built fact`);
  assert.equal(said(p), before + 1, `${form}: the finding ${wording(p)} in ${JSON.stringify(p.findings().map((one) => one.text))}`);
};

for (const form of ["fact", "done"]) {
  test(`a green end check at the commit records built (${form} report)`, T, (t) => {
    const p = gating(t);
    p.addRuns([p.checkRow()]);
    const stop = build(p, form);
    assert.equal(stop.status, 0, stop.stderr);
    assert.equal(p.factsOf("built").length, 1);
  });
}

test("no check row for the story: no built fact and one finding, for the fact line and the plain DONE", T, (t) => {
  const p = gating(t);
  p.addRuns([p.checkRow({ story: "2" })]); // another story's green counts for nothing
  for (const form of ["fact", "done"]) refused(p, form);
});

test("a red row: no built fact and the finding", T, (t) => {
  const p = gating(t);
  p.addRuns([p.checkRow({ status: "red" })]);
  for (const form of ["fact", "done"]) refused(p, form);
});

test("a green row of another commit: no built fact and the finding", T, (t) => {
  const p = gating(t);
  p.addRuns([p.checkRow()]);
  p.commit("A/input.txt", "later é");
  for (const form of ["fact", "done"]) refused(p, form);
});

test("a green row of another branch: no built fact and the finding", T, (t) => {
  const p = gating(t);
  p.addRuns([p.checkRow({ branch: "feature/other" })]);
  for (const form of ["fact", "done"]) refused(p, form);
});

test("a green row of a dirty tree: no built fact and the finding", T, (t) => {
  const p = gating(t);
  p.addRuns([p.checkRow({ dirty: true })]);
  for (const form of ["fact", "done"]) refused(p, form);
});

test("a newer red row after the green one: no built fact and the finding", T, (t) => {
  const p = gating(t);
  p.addRuns([p.checkRow(), p.checkRow({ status: "red" })]);
  for (const form of ["fact", "done"]) refused(p, form);
});

test("a hand-back with no green check is refused (exit 2) with the line, by fact line and by a first line DONE; DONE_WITH_CONCERNS passes", T, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0);
  for (const form of ["fact", "done"]) {
    const stopped = handBack(p, REPORTS[form](p));
    assert.equal(stopped.status, 2, `${form}: ${stopped.stdout}${stopped.stderr}`);
    assert.ok(stopped.stderr.includes(LINE(p)), stopped.stderr);
  }
  const plain = handBack(p, "DONE_WITH_CONCERNS: the check stays red é\nProcesses left: none");
  assert.equal(plain.status, 0, plain.stderr);
});

test("a hand-back with a built fact line passes once the green check is at the commit", T, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0);
  p.addRuns([p.checkRow()]);
  const run = handBack(p, REPORTS.fact(p));
  assert.equal(run.status, 0, run.stderr);
});

test("an unreadable runs file passes the hand-back (the hook never blocks on its own failure)", T, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0);
  fs.mkdirSync(path.join(p.state, "runs.jsonl")); // reading it fails with EISDIR
  const run = handBack(p, REPORTS.fact(p));
  assert.equal(run.status, 0, run.stderr);
});

test("a cut-off run log passes the hand-back; the stop records no built, leaves the finding", T, (t) => {
  const p = gating(t);
  const log = path.join(p.state, "runs.jsonl");
  p.addRuns([p.checkRow()]);
  fs.appendFileSync(log, '{"kind":"check","bra');
  const before = fs.readFileSync(log, "utf8");
  assert.equal(p.start("builder").status, 0);
  assert.equal(handBack(p, REPORTS.fact(p)).status, 0);
  assert.equal(fs.readFileSync(log, "utf8"), before, "the hand-back only reads the log");
  assert.equal(p.stop("builder", REPORTS.fact(p)).status, 0);
  assert.equal(p.factsOf("built").length, 0);
  assert.equal(said(p), 1);
});

/** the project's work profile set to `name` in its config (the hook reads the main checkout's) */
function profile(p, name, knobs) {
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), work: { default: name, ...(knobs ? { profiles: { [name]: knobs } } : {}) } }, null, 2));
}
/** #973: normal with `builderCheck`, committed on the base beside `prGate.ci` (`new` and `none` count only on github) */
function onBase(p, builderCheck, ci = "github") {
  const file = path.join(p.main, "trickster.config.json");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, prGate: { ...config.prGate, ci, requiredChecks: ["check (ubuntu-latest)"] }, work: { default: "normal", profiles: { normal: { builderCheck } } } }, null, 2));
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

test("profile light (builderCheck related): no check is required; the hand-back passes and built is recorded", T, (t) => {
  const p = gating(t);
  profile(p, "light", { builderCheck: "related" });
  assert.equal(p.start("builder").status, 0);
  assert.equal(handBack(p, REPORTS.fact(p)).status, 0);
  assert.equal(p.stop("builder", REPORTS.fact(p)).status, 0);
  assert.equal(p.factsOf("built").length, 1);
  assert.equal(p.findings().filter((one) => one.text.includes("built: no green")).length, 0);
});

test("a normal profile requires it, so the light result above is the profile's own (guard)", T, (t) => {
  const p = gating(t);
  profile(p, "normal");
  assert.equal(p.start("builder").status, 0);
  assert.equal(handBack(p, REPORTS.fact(p)).status, 2);
});

test("a codex job's built needs no check row", T, (t) => {
  const p = gating(t);
  assert.equal(p.start("codex").status, 0);
  const hand = p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:codex", agent_id: "codex-hb", tool_input: { message: REPORTS.fact(p) } });
  assert.equal(hand.status, 0, hand.stderr);
  assert.equal(p.stop("codex", REPORTS.fact(p)).status, 0);
  assert.equal(p.factsOf("built").length, 1);
  assert.equal(p.findings().filter((one) => one.text.includes("built: no green")).length, 0);
});

test("a profile switched to light after the card: the hand-back passes and built is recorded with no row", T, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0); // started under the normal profile
  profile(p, "light", { builderCheck: "related" });
  for (const form of ["fact", "done"]) assert.equal(handBack(p, REPORTS[form](p)).status, 0, form);
  assert.equal(p.stop("builder", REPORTS.fact(p)).status, 0);
  assert.equal(p.factsOf("built").length, 1);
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

for (const value of ["new", "none"]) test(`${value}: a screen change asks for no After picture`, T, (t) => {
  const p = gating(t);
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), ui: { files: ["**/*.css"] } }, null, 2));
  onBase(p, value);
  p.commit("A/look.css", "a {}\n");
  p.addRuns([p.checkRow()]);
  assert.equal(p.start("builder").status, 0);
  const hand = handBack(p, REPORTS.fact(p));
  assert.equal(hand.status, 0, hand.stderr);
});

test("new: an unapproved row cannot prove built", T, (t) => {
  const p = gating(t);
  onBase(p, "new");
  p.addRuns([p.checkRow({ unapproved: ["unit"] })]);
  assert.equal(p.start("builder").status, 0);
  assert.equal(handBack(p, REPORTS.fact(p)).status, 2);
});

test("a no row case with an unreadable first line: a report that is not DONE passes the hand-back with no row", T, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0);
  assert.equal(handBack(p, "BLOCKED: no check é\nProcesses left: none").status, 0);
});

test("the built fact carries the unapproved lane names of its row", T, (t) => {
  const p = gating(t);
  p.addRuns([p.checkRow({ unapproved: ["B"] })]);
  assert.equal(build(p, "fact").status, 0);
  assert.deepEqual(p.factsOf("built")[0]?.data.unapproved, ["B"]);
});
