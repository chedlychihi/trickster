// Spec value 2 of docs/specs/new-dashboard-data.md (#947): a Codex row is a finished job WITH changes to collect. Real clone, the Codex
// pages' own diff (codex/tree.js changes); a job whose clone is unchanged gives no row.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project } = require("../helpers/project");
const { gitPrint } = require("../../scripts/codex/tree");
const { needsList } = require("../../scripts/dashboard/needs");

function jobProject(t) {
  const p = project(t);
  fs.writeFileSync(path.join(p.main, "a.txt"), "one\n");
  p.git("add", "-A");
  p.git("commit", "-qm", "base");
  const job = { id: 1, branch: p.git("branch", "--show-current").trim(), base: p.git("rev-parse", "HEAD").trim(), worktree: p.main, gitPrint: gitPrint(p.main), state: "done", startedAt: "2026-12-14T01:00:00.000Z", finishedAt: "2026-12-14T01:05:00.000Z" };
  const state = { list: { items: [{ id: 1, title: "Cart", stage: "todo", level: "story", updatedAt: "2026-12-14T00:00:00.000Z" }] }, jobs: [job], checks: [], agents: [], prs: null, now: Date.now() };
  return { p, state };
}

test("a finished job with no changes gives no Codex row", { timeout: 120000 }, (t) => {
  const { state } = jobProject(t);
  assert.deepEqual(needsList(state).filter((row) => row.kind === "codex"), []);
});

test("a finished job with changes gives one Codex row", { timeout: 120000 }, (t) => {
  const { p, state } = jobProject(t);
  fs.writeFileSync(path.join(p.main, "a.txt"), "two\n");
  assert.deepEqual(needsList(state).filter((row) => row.kind === "codex").map((row) => row.id), [1]);
});
