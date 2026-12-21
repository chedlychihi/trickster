// #438 Fix 1 (docs/specs/workflow-simplify.md "Fix 1: one story, one branch, one PR"): the story CLI, the fact sync and
// ship in a temp project (spaces, non-ASCII letters), gh a fake node script. A story keeps one PR: a second `--pr` or
// `--branch` is refused with the text, a second `pr` fact keeps the link and logs a note, a PR closed unmerged may be
// replaced (read from view.json; no view: refused), ship refuses a merged story's branch, a child's merge leaves its
// main alone and `story done <main>` waits for every Done-when line to have a Done child. 
// The state migration: test/story/story-migration-parts.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story, main, AT } = require("../helpers/simplify");
const { approving } = require("../helpers/review-hook");

const T = { timeout: 180000 };
const ONE_PR = (id, pr) => new RegExp(`\\(#${id}\\) is linked to .* \\(PR ${pr}\\): one story, one PR\\. Put the rest in a step of the same story, or a split with the owner's yes \\(.?--split.?\\)`);
const closed = (pr) => ({ [pr]: { state: "CLOSED", branch: "feature/a" } });

/** story #1 linked to PR #5 (open on GitHub) on feature/a, set by hand */
function linked(t, view = { prs: { 5: { state: "OPEN", branch: "feature/a" } } }) {
  const p = simplify(t);
  p.ok("set", "1", "--pr", "5", "--branch", "feature/a");
  if (view) p.view(view);
  return p;
}

test("refuses a second --pr on a story linked to another PR, with the one-story-one-PR text, and writes nothing", T, (t) => {
  const p = linked(t);
  p.refuses(["set", "1", "--pr", "6"], ONE_PR(1, 5));
  assert.equal(p.item(1).link.pr, 5);
});

test("refuses a second --branch on a story linked to a PR, with the same text", T, (t) => {
  const p = linked(t);
  p.refuses(["set", "1", "--branch", "feature/b"], ONE_PR(1, 5));
  assert.equal(p.item(1).link.branch, "feature/a");
});

test("refuses a second --pr when the linked PR is merged", T, (t) => {
  const p = linked(t, { prs: { 5: { state: "MERGED", branch: "feature/a" } } });
  p.refuses(["set", "1", "--pr", "6"], ONE_PR(1, 5));
});

test("replaces the link when the linked PR was closed without a merge", T, (t) => {
  const p = linked(t, { prs: closed(5) });
  p.ok("set", "1", "--pr", "6");
  assert.equal(p.item(1).link.pr, 6);
});

test("refuses a relink when no view.json exists yet (offline), even for a closed PR", T, (t) => {
  const p = linked(t, null);
  assert.equal(fs.existsSync(p.viewFile), false);
  p.refuses(["set", "1", "--pr", "6"], ONE_PR(1, 5));
});

test("a second `pr` fact keeps the link and adds a note line, never a relink", T, (t) => {
  const p = linked(t);
  p.record(1, "pr", { pr: 6, branch: "feature/a" });
  assert.equal(p.item(1).link.pr, 5, "the link stays on PR #5");
  const note = p.item(1).log.find((entry) => entry.type === "note" && /PR #6 ignored: #1 is linked to PR #5/.test(entry.text));
  assert.ok(note, JSON.stringify(p.item(1).log.map((entry) => [entry.type, entry.text])));
});

test("a `shipped` fact for a second PR keeps the link as well", T, (t) => {
  const p = linked(t);
  p.record(1, "shipped", { pr: 7, branch: "feature/a" });
  assert.equal(p.item(1).link.pr, 5);
});

test("a child's merge leaves its main story alone, even with every child Done", T, (t) => {
  const p = simplify(t);
  p.seed([main(1, { stage: "todo", doneWhen: ["login works", "export resumes"] }),
    story(2, { parent: 1, moves: 1, stage: "merge", link: { pr: 5, branch: "feature/a" }, doneWhen: [] }),
    story(3, { parent: 1, moves: 2, stage: "done", resolution: { kind: "done", by: "you", at: AT }, doneAt: AT, doneWhen: [] })]);
  p.record(2, "merged", { pr: 5, base: "main", sha: "a".repeat(40) });
  assert.equal(p.item(2).resolution?.kind, "done", "the child is Done");
  assert.equal(p.item(1).resolution ?? null, null, "the main has no resolution");
  assert.notEqual(p.item(1).stage, "done");
});

test("`story done <main>` refuses while a Done-when line has no Done child, naming the open line", T, (t) => {
  const p = simplify(t);
  p.seed([main(1, { stage: "todo", doneWhen: ["login works", "export resumes"] }),
    story(2, { parent: 1, moves: 1, stage: "done", resolution: { kind: "done", by: "you", at: AT }, doneAt: AT, doneWhen: [] })]);
  const said = p.refuses(["done", "1"], /export resumes/);
  assert.doesNotMatch(said, /login works/, "only the open line is named");
});

test("`story done <main>` closes the main once every line has a Done child", T, (t) => {
  const p = simplify(t);
  p.seed([main(1, { stage: "todo", doneWhen: ["login works"] }),
    story(2, { parent: 1, moves: 1, stage: "done", resolution: { kind: "done", by: "you", at: AT }, doneAt: AT, doneWhen: [] })]);
  p.ok("done", "1");
  assert.equal(p.item(1).resolution?.kind, "done");
});

test("inbox accept --moves links the new child to the main's Done-when line", T, (t) => {
  const p = simplify(t);
  p.seed([main(1, { stage: "todo", doneWhen: ["login works", "export resumes"] }), story(2, { stage: "inbox", title: "Resume the export ü" })]);
  p.ok("triage", "2", "accept", "--main", "1", "--moves", "2");
  assert.equal(p.item(2).parent, 1);
  assert.equal(p.item(2).moves, 2);
});

test("ship refuses to open a PR for a branch whose story already has a merged PR, with the same text, and opens none", T, (t) => {
  const p = approving(t, { handoff: false });
  p.story(["set", "1", "--pr", "3", "--branch", "feature/x"]);
  p.record = (kind, data) => require("../../scripts/story/store").openStore(p.main).record({ story: "1", kind, by: "ship", via: "tool", data });
  p.record("merged", { pr: 3, base: "main", sha: "b".repeat(40) });
  fs.writeFileSync(p.file, JSON.stringify([{ number: 3, state: "MERGED", title: "A change", headRefName: "feature/x", baseRefName: "main", headRefOid: "b".repeat(40), mergedAt: AT, closedAt: AT }]));
  p.commit("A/input.txt", "three é");
  const done = p.run("ship", [...p.args, "--story", "1"]);
  assert.notEqual(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout + done.stderr, /#1 is linked to PR #3: one story, one PR\. Put the rest in a step of the same story, or a split with the owner's yes \(.?--split.?\)/);
  assert.equal(p.calls().some((args) => args[0] === "pr" && args[1] === "create"), false, "no PR was created");
  assert.equal(fs.existsSync(path.join(p.remote, "refs", "heads", "feature", "x")), false, "nothing pushed");
});
