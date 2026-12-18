// #611 Part 1 (docs/specs/one-proof-per-tree.md, Test plan, Part 1: J1-J4, R8, R10): the merge gate and the merge train carry
// a reviewer's APPROVED over a clean merge of the base into the PR branch, and refuse it by the first failing rule.
// The fixture is the merge train's (fake gh, a bare remote, real merge commits); the verdicts are the hook's facts written
// directly, the PR branch merges origin/main by hand. The module is scripts/ship/approval-carry.js; nothing here reads it
// directly. Rule tests: test/unit/approval-carry.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/ship");
const { train, say } = require("../helpers/merge-train");
const { routeOf } = require("../helpers/review-hook");
const { appendFact } = require("../../scripts/story/facts");

const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
/** story `id` saved on the risky route; its card declares its own file (two stories may not declare one) */
function riskyRoute(p, id) {
  const card = path.join(p.dir, `card-${id}.md`);
  fs.writeFileSync(card, [`## Files\n- \`A/pr${id}.txt\`\n`, "## Build\n- The change\n", ...SECTIONS.map((name) => `## ${name}\n- text for ${name} é\n`),
    "## First real run\n- a stale-branch test: a branch behind its base\n"].join("\n"));
  const saved = p.run("story", ["card", "save", String(id), card, "--route", "risky"], { cwd: p.main });
  assert.equal(saved.status, 0, say(saved));
}
const CARRIED = /approval carried from [0-9a-f]{9} to [0-9a-f]{9}: clean merge of main [0-9a-f]{7}, \d+ PR files unchanged/;

/**
 * `n` open PRs (feature/pr<i>, story #i) with NO approved fact; `risky` ids are on the risky route; every PR has the
 * reviewers' APPROVED verdicts at its head (card, and security for a risky one) → p.heads[i - 1] is that head H
 */
function carrying(t, { prs = 1, risky = [], files = {}, base = {}, isolation = true } = {}) {
  const p = train(t, Array.from({ length: prs }, (_, at) => ({ files: files[at + 1], story: { approved: false } })), { base });
  p.verdict = (story, role, value, sha = p.heads[story - 1]) => appendFact(path.join(p.state, "facts.jsonl"), { story: String(story), kind: "verdict", by: "hook", via: "hook", data: { role, verdict: value, sha } });
  for (let id = 1; id <= prs; id += 1) {
    if (risky.includes(id)) { riskyRoute(p, id); p.verdict(id, "security-reviewer", "APPROVED"); if (isolation) p.verdict(id, "isolation-reviewer", "APPROVED"); }
    p.verdict(id, "card-reviewer", "APPROVED");
  }
  /** a commit on origin's main (pushed from the main checkout) */
  p.advance = (file, text) => { put(p.main, file, text); p.git("add", "-A"); p.git("commit", "-qm", `base: ${file}`); p.git("push", "-q", "origin", "main"); };
  /** PR `n`'s branch merges origin/main and is pushed; GitHub's PR ref, the PR and its green status follow → the new head */
  p.mergeIn = (n = 1) => {
    gitIn(p.wt, "fetch", "-q", "origin"); gitIn(p.wt, "checkout", "-q", `feature/pr${n}`); gitIn(p.wt, "merge", "-q", "--no-edit", "origin/main");
    const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
    gitIn(p.wt, "push", "-q", "origin", `HEAD:refs/heads/feature/pr${n}`); gitIn(p.wt, "checkout", "-q", "feature/x");
    p.remoteGit("update-ref", `refs/pull/${n}/head`, sha);
    put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => (pr.number === n ? { ...pr, headRefOid: sha } : pr))));
    put(p.dir, "github.json.statuses", JSON.stringify({ ...read(`${p.file}.statuses`), [sha]: [{ context: "local checks", state: "success" }] }));
    return sha;
  };
  p.carried = (n = 1) => p.facts("approved").filter((one) => String(one.story) === String(n) && one.data?.carried);
  return p;
}

test("J1: a clean merge of main into an approved risky PR: the merge carries both approvals, says so, and the approved fact holds sha, from and files", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1] });
  p.advance("B/base.txt", "base moved\n");
  const head = p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.match(run.stdout, CARRIED);
  assert.match(run.stdout, /approval carry: on/);
  assert.equal(p.states()[1], "MERGED");
  const [fact] = p.carried();
  assert.equal(fact.data.sha, head);
  assert.equal(fact.by, "merge");
  assert.equal(fact.data.carried.from, p.heads[0]);
  assert.equal(fact.data.carried.files, 1);
});

test("J2: two merge-ins in a row, the first a docs-only change in main, carry", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1] });
  p.advance("docs/note.md", "a docs only change\n");
  p.mergeIn();
  p.advance("B/base.txt", "base moved\n");
  const head = p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.match(run.stdout, CARRIED);
  assert.equal(p.carried()[0].data.sha, head);
});

test("J3: main changes a file the PR also changes (a clean merge): no carry, the refusal names 2d, nothing merges", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1], base: { "B/shared.txt": lines("line") }, files: { 1: { "B/shared.txt": lines("line").replace("line 1\n", "line 1 by the PR\n") } } });
  p.advance("B/shared.txt", lines("line").replace("line 20\n", "line 20 by main\n"));
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /not carried: 2d: /);
  assert.ok(say(run).includes("risky route needs the security-reviewer's APPROVED at"), say(run));
  assert.equal(p.states()[1], "OPEN");
  assert.deepEqual(p.carried(), []);
});

test("J4: the merge train carries the card approval for a member whose branch merged main and is behind main again", { timeout: 300000 }, (t) => {
  const p = carrying(t, {});
  p.advance("B/base.txt", "base moved\n");
  const head = p.mergeIn();
  p.advance("B/base2.txt", "base moved again\n");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.match(say(run), CARRIED);
  assert.ok(!say(run).includes("not ready"), say(run));
  assert.equal(p.states()[1], "MERGED");
  assert.equal(p.carried()[0].data.carried.from, p.heads[0]);
  assert.notEqual(p.carried()[0].data.sha, p.heads[0]);
});

test("R8: with the switch approvalCarry off the merge says so, carries nothing and refuses as today", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1] });
  put(p.trust, "switches.json", JSON.stringify({ approvalCarry: { value: "off", at: new Date().toISOString(), by: "owner" } }));
  p.advance("B/base.txt", "base moved\n");
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(run.stdout, /approval carry: off/);
  assert.ok(say(run).includes("risky route needs the security-reviewer's APPROVED at"), say(run));
  assert.doesNotMatch(say(run), /approval carried/);
  assert.equal(p.states()[1], "OPEN");
  assert.deepEqual(p.carried(), []);
});

test("R8: a carried approved fact stands for its own head only, never a third", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1] });
  p.advance("B/base.txt", "base moved\n");
  const head = p.mergeIn();
  assert.equal(p.run("merge", ["1"]).status, 0);
  const { stands } = require("../../scripts/hooks/review-settle");
  const facts = p.facts();
  assert.equal(stands(facts, head), true);
  assert.equal(stands(facts, "c".repeat(40)), false);
});

test("R10: a CHANGES from the security-reviewer at an intermediate merge-in head, then a further merge-in: no carry (2f)", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1] });
  p.advance("B/base.txt", "base moved\n");
  const middle = p.mergeIn();
  p.verdict(1, "security-reviewer", "CHANGES", middle);
  p.advance("B/base2.txt", "base moved again\n");
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /not carried: 2f: /);
  assert.equal(p.states()[1], "OPEN");
  assert.deepEqual(p.carried(), []);
});

/** story 2 of two risky PRs gets `shut(p)`; merge 2 carries nothing, merge 1 (the control) carries */
function closedDoor(t, shut) {
  const p = carrying(t, { prs: 2, risky: [1, 2] });
  p.advance("B/base.txt", "base moved\n");
  p.mergeIn(1); const head2 = p.mergeIn(2);
  shut(p, head2);
  const refused = p.run("merge", ["2"]);
  assert.deepEqual(p.carried(2), [], say(refused));
  assert.equal(p.states()[2], "OPEN", say(refused));
  const control = p.run("merge", ["1"]);
  assert.equal(control.status, 0, say(control));
  assert.match(control.stdout, CARRIED);
}

test("R10: an open round-cap question on the story: no carry for it, the other PR carries", { timeout: 300000 }, (t) => {
  closedDoor(t, (p, sha) => {
    const done = require("../../scripts/story/store").openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === 2
      ? require("../../scripts/story/round-cap").ask(item, { sha, findings: ["src/a.js:1 a problem"], fixRounds: 3, more: 0, now: Date.now() }) : item)) } }));
    assert.ok(!done.error, done.error);
  });
});

test("R10: a Done story: no carry for it, the other PR carries", { timeout: 300000 }, (t) => {
  closedDoor(t, (p) => {
    assert.equal(require("../../scripts/story/store").openStore(p.main).record({ story: "2", kind: "merged", by: "trickster", data: { pr: 102 } }).status, 200);
  });
});

test("R11: a merge commit made with swapped parents (as another Update branch could) is not carried (2b)", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1] });
  p.advance("B/base.txt", "base moved\n");
  gitIn(p.wt, "fetch", "-q", "origin"); gitIn(p.wt, "checkout", "-q", "feature/pr1");
  const tree = gitIn(p.wt, "merge-tree", "--write-tree", "HEAD", "origin/main").split(/\r?\n/)[0].trim();
  const swapped = gitIn(p.wt, "commit-tree", tree, "-p", "origin/main", "-p", "HEAD", "-m", "Merge, parents swapped").trim();
  gitIn(p.wt, "reset", "-q", "--hard", swapped);
  gitIn(p.wt, "push", "-q", "origin", "HEAD:refs/heads/feature/pr1"); gitIn(p.wt, "checkout", "-q", "feature/x");
  p.remoteGit("update-ref", "refs/pull/1/head", swapped);
  put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, headRefOid: swapped }))));
  put(p.dir, "github.json.statuses", JSON.stringify({ ...read(`${p.file}.statuses`), [swapped]: [{ context: "local checks", state: "success" }] }));
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /not carried: 2b: /);
  assert.equal(p.states()[1], "OPEN");
});

test("#878: a clean merge of main into a risky PR carries the card, security and isolation approvals by one rule", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1] });
  p.advance("B/base.txt", "base moved\n");
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.equal(run.stdout.match(new RegExp(CARRIED.source, "g")).length, 3, say(run));
  assert.deepEqual(Object.keys(p.carried()[0].data.carried.roles).sort(), ["card", "isolation", "security"]);
  assert.equal(p.states()[1], "MERGED");
});

test("#878: over a merge of main a risky PR with no isolation approval anywhere is refused naming the isolation-reviewer", { timeout: 300000 }, (t) => {
  const p = carrying(t, { risky: [1], isolation: false });
  p.advance("B/base.txt", "base moved\n");
  p.mergeIn();
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.ok(say(run).includes("risky route needs the isolation-reviewer's APPROVED at"), say(run));
  assert.equal(p.states()[1], "OPEN");
});
