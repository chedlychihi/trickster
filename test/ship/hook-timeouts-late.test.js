// #410 attack list C1-C8 and B2 (docs/specs/hook-timeouts.md "Late verdict"): after Waiting merge a reviewer's verdict is judged
// against the PR's head read LIVE from GitHub (`gh pr view <n> --json headRefOid,headRefName,state`, n from the story's `pr`
// fact), never against the report's sha alone. Each attack leaves no approved fact and a finding; each test then shows the true
// PR head still approves (so the refusal is the rule, not a broken fixture). Fake gh (test/helpers/fake-gh.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating: rounding } = require("../helpers/review-gate");
const { routeOf } = require("../helpers/review-hook");
const { put } = require("../helpers/ship");
const { appendFact } = require("../../scripts/story/facts");

const T = { timeout: 240000 };

/** story #1 at Waiting merge on PR #7 (head `p.pr`), the local branch moved on one commit; `p.github(change)` rewrites PR #7 */
function late(t, { linked = true } = {}) {
  const p = rounding(t);
  p.pr = p.head();
  p.github = (change = {}, other = {}) => put(p.dir, "github.json", JSON.stringify([
    { number: 7, state: "OPEN", title: "A change", headRefName: "feature/x", headRefOid: p.pr, baseRefName: "main", ...change },
    { number: 8, state: "OPEN", title: "Other", headRefName: "feature/other", headRefOid: "b".repeat(40), baseRefName: "main", ...other }]));
  p.link = (number = 7) => {
    for (const kind of ["pr", "shipped"]) appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind, by: "ship", via: "tool", data: { pr: number, branch: "feature/x" } });
    fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { [number]: { state: "OPEN", branch: "feature/x" } }, branches: {} })); // the derived stage reads the watcher view (#438)
    require("../../scripts/story/store").openStore(p.main).reconcile();
    // one story one PR (#438 Fix 1): a later pr fact never relinks the story, so the fixture moves the link itself
    const list = path.join(p.state, "stories.json");
    const raw = JSON.parse(fs.readFileSync(list, "utf8"));
    for (const one of raw.items) if (one.id === 1 && one.link) one.link = { ...one.link, pr: number };
    fs.writeFileSync(list, JSON.stringify(raw, null, 2));
  };
  p.stage = () => require("../../scripts/story/store").openStore(p.main).read().items.find((one) => one.id === 1).stage; // derived since #438 Fix 7
  p.github();
  if (linked) { p.link(); assert.equal(p.stage(), "merge"); }
  p.fix();
  assert.notEqual(p.head(), p.pr);
  p.findings = () => p.item().log.filter((one) => one.type === "finding");
  /** the attack ends with no approved fact and a finding */
  p.refused = (label) => { assert.equal(p.factsOf("approved").length, 0, `${label}: no approved fact`); assert.ok(p.findings().length > 0, `${label}: a finding`); };
  /** the control: the true PR head approves */
  p.control = (role = "card-reviewer") => { p.verdict(role, "APPROVED", { sha: p.pr }); assert.equal(p.factsOf("approved").length, 1, "the PR head's own sha approves"); };
  return p;
}

test("C1: a forged sha (neither the local head nor the PR head) approves nothing; the PR head's own sha does", T, (t) => {
  const p = late(t);
  p.verdict("card-reviewer", "APPROVED", { sha: "a".repeat(40) });
  p.refused("forged");
  p.control();
});

test("C2: a stale sha (the PR head moved on GitHub since) approves nothing; the new PR head does", T, (t) => {
  const p = late(t);
  const old = p.pr;
  p.pr = p.head();
  p.fix(); // the local branch is ahead of the new PR head too
  p.github({ headRefOid: p.pr });
  p.verdict("card-reviewer", "APPROVED", { sha: old });
  p.refused("stale");
  p.control();
});

test("C3: the pr fact names a PR of another branch: nothing approves; its own branch's PR does", T, (t) => {
  const p = late(t, { linked: false });
  p.github({}, { headRefOid: p.pr }); // PR #8 has the very sha reported: only its branch name is wrong
  p.link(8); // PR #8 is feature/other
  assert.equal(p.stage(), "merge");
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  p.refused("wrong PR");
  p.link(7);
  p.control();
});

for (const state of ["CLOSED", "MERGED"]) {
  test(`C4: a ${state} PR approves nothing; the same PR open does`, T, (t) => {
    const p = late(t);
    p.github({ state });
    p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
    p.refused(state);
    p.github();
    p.control();
  });
}

test("C5: gh failing: the hook exits 0, no approval, one stderr line (the command's, #884); with gh back the verdict approves", T, (t) => {
  const p = late(t);
  p.env.FAKE_GH_DOWN = "1";
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  assert.equal(p.factsOf("approved").length, 0);
  assert.match(p.verdictRun.stderr, /\bgh\b|GitHub/, p.verdictRun.stderr);
  delete p.env.FAKE_GH_DOWN;
  p.control();
});

test("C6: a short prefix of the PR head on the late path prints the full-sha refusal line and approves nothing", T, (t) => {
  const p = late(t);
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr.slice(0, 7) });
  assert.ok(p.verdictRun.stderr.includes(p.pr.slice(0, 7)) && /full (40-character )?(head )?sha/i.test(p.verdictRun.stderr), p.verdictRun.stderr);
  p.refused("short");
  p.control();
});

test("C7: a fix round after Waiting merge (PR linked, a builder at work): the PR head's sha approves nothing; back at Waiting merge it does", T, (t) => {
  const p = late(t, { linked: false });
  p.link(7);
  const facts = path.join(p.state, "facts.jsonl");
  appendFact(facts, { story: "1", kind: "agent-started", by: "hook", via: "hook", data: { role: "builder", branch: "feature/x" } });
  require("../../scripts/story/store").openStore(p.main).reconcile();
  assert.equal(p.stage() === "merge" && Boolean(require("../../scripts/story/store").openStore(p.main).read().items.find((one) => one.id === 1).agent), true, "a builder at work: not Waiting merge");
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  p.refused("not at Waiting merge");
  appendFact(facts, { story: "1", kind: "agent-stopped", by: "hook", via: "hook", data: { role: "builder" } });
  p.link(7);
  assert.equal(p.stage(), "merge");
  p.green(); p.green(p.pr); // #420 review gate: a green at the local head (the start) and at the PR head (the approval hold)
  p.control();
});

test("C8: on the risky route a late card and security APPROVED at the PR head write both verdict facts there and approve once", T, (t) => {
  const p = late(t, { linked: false });
  routeOf(p, 1, "risky");
  p.link(7);
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  p.verdict("security-reviewer", "APPROVED", { sha: p.pr });
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.sha]), [["card-reviewer", "APPROVED", p.pr], ["security-reviewer", "APPROVED", p.pr]]);
  assert.equal(p.factsOf("approved").length, 1);
});

test("B2: the late path's gh call is bounded (30 s, inside the 38 s stop deadline, #858): a gh that never answers ends with no approval and the hook finishing", T, (t) => {
  const p = late(t);
  const hang = path.join(p.dir, "hang-gh.js");
  fs.writeFileSync(hang, `require("node:fs").writeFileSync(${JSON.stringify(path.join(p.dir, "gh-called"))}, "1");\nsetTimeout(() => {}, 70000); // ends by itself\n`);
  p.env.TRICKSTER_GH = hang;
  const started = Date.now();
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  assert.ok(fs.existsSync(path.join(p.dir, "gh-called")), "the late path asked GitHub");
  assert.ok(Date.now() - started < 46000, `the hook finished in ${Date.now() - started} ms, not after gh's 70 s`);
  assert.equal(p.factsOf("approved").length, 0);
});

test("R1: gh failing at Waiting merge: a CHANGES report still writes its fail-closed CHANGES fact; an APPROVED approves nothing", T, (t) => {
  const p = late(t);
  p.env.FAKE_GH_DOWN = "1";
  p.changes(["src/a.js:1 a finding"]);
  assert.deepEqual(p.verdicts().map((one) => one.data.verdict), ["CHANGES"], "the CHANGES round counts although GitHub is down");
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  assert.equal(p.factsOf("approved").length, 0);
});

test("R2: gh down: a CHANGES on the PR head's full sha lands at that sha, so the earlier APPROVED there no longer stands", T, (t) => {
  const p = late(t);
  p.verdict("security-reviewer", "APPROVED", { sha: p.pr });
  p.env.FAKE_GH_DOWN = "1";
  p.verdict("security-reviewer", "CHANGES", { sha: p.pr, findings: ["src/a.js:1 a problem"] });
  assert.deepEqual(p.verdicts().filter((one) => one.data.sha === p.pr).map((one) => one.data.verdict), ["APPROVED", "CHANGES"]); // (the local head gets one too: R3)
  const { verdictAt, readFacts } = require("../../scripts/story/facts");
  assert.notEqual(verdictAt(readFacts(path.join(p.state, "facts.jsonl")).facts, ["1"], "security-reviewer", p.pr), "APPROVED");
});

test("R3: gh down: a CHANGES naming a wrong full sha lands at that sha and at the local head", T, (t) => {
  const p = late(t);
  p.verdict("security-reviewer", "APPROVED", { sha: p.pr });
  p.env.FAKE_GH_DOWN = "1";
  const local = p.head();
  p.verdict("security-reviewer", "CHANGES", { sha: "a".repeat(40), findings: ["src/a.js:1 x"] });
  const shas = p.verdicts().filter((one) => one.data.verdict === "CHANGES").map((one) => one.data.sha).sort();
  assert.deepEqual(shas, ["a".repeat(40), local].sort(), "the reported sha and the local head");
  const { verdictAt, readFacts } = require("../../scripts/story/facts");
  assert.equal(verdictAt(readFacts(path.join(p.state, "facts.jsonl")).facts, ["1"], "security-reviewer", local), "CHANGES");
});

test("C9: a PR number of two digits or more (PR #216) is read live too: a forged sha approves nothing, the PR head does", T, (t) => {
  const p = late(t, { linked: false });
  put(p.dir, "github.json", JSON.stringify([{ number: 216, state: "OPEN", title: "A change", headRefName: "feature/x", headRefOid: p.pr, baseRefName: "main" }]));
  p.link(216);
  assert.equal(p.stage(), "merge");
  p.verdict("card-reviewer", "APPROVED", { sha: "a".repeat(40) });
  p.refused("forged on PR 216");
  p.control();
});
