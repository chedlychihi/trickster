// Helpers of the Board part 2 tests (docs/specs/board-redesign-part2.md "Test plan"): board3 plus a parts project and a
// goal, a github origin with a fake gh answering the open PRs, and a Board read that waits (with a deadline) for the PR read.
//   main #27 Self-maintaining stories (its own main: #28 Workflow parity) with the parts
//     30 part 1 Done · 31 part 2 Done · 32 part 3 Build, PR 161, agent builder (fix round) · 33 part 4 Merge, PR 159, no agent
//     34 part 5 Build, a running Codex job · 35 part 6 To do · 36 part 7 To do
//   main #29 Work router: 37 part 3 To do · 38 Loose work (no main, To do)
//   goal batch ids: 32 33 34 35 37 4. Open PRs of the fake gh: 161, 159, 31 (#6's), 808 (#8's: Your look is an open PR since #438 Fix 7); #7's PR 12 and #9's PR 40 are not open.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, stamp, lib, first, ROOT } = require("./board3");

const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const P = { main: 27, parent: 28, router: 29, p1: 30, p2: 31, p3: 32, p4: 33, p5: 34, p6: 35, p7: 36, r3: 37, loose: 38 };

/** process.env gets `vars` for this test only (the server's gh helper reads process.env) */
function withEnv(t, vars) {
  const before = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]));
  Object.assign(process.env, vars);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
}

/** → { where, dashboard, P, get(route, ready) }; github: false leaves the PR read unknown (no github origin) */
async function truth(t, { github = true } = {}) {
  const where = board3(t);
  const { store, patch, add } = where;
  const mainOf = (title) => store.change((list) => lib("story", "mains.js").mainStory(list, "add", [title], { config: store.config, by: "you" })).item.id;
  assert.equal(mainOf("Self-maintaining stories"), P.main);
  assert.equal(mainOf("Workflow parity"), P.parent);
  assert.equal(mainOf("Work router"), P.router);
  patch(P.main, { parent: P.parent });
  const part = (id, title, parent, fields = {}) => {
    assert.equal(add({ title, kind: "feature" }), id);
    patch(id, { parent, ...fields });
  };
  const at = (ms) => ({ doneAt: stamp(ms), updatedAt: stamp(ms), resolution: { kind: "done", by: "you", at: stamp(ms) } });
  const S = "Self-maintaining stories part";
  part(P.p1, `${S} 1: invariants`, P.main, { ...at(9 * 3600000) }); // Done by its resolution (#438 Fix 7)
  part(P.p2, `${S} 2: typed steps`, P.main, { ...at(8 * 3600000) });
  part(P.p3, `${S} 3: facts by tools`, P.main);
  part(P.p4, `${S} 4: whole step text`, P.main);
  part(P.p5, `${S} 5: merge path and caps`, P.main);
  where.move(P.p3, "building", { pr: 161, branch: "feature/a-313-p3" });
  where.move(P.p4, "merge", { pr: 159, branch: "feature/a-345-whole-text" });
  where.move(P.p5, "building", { branch: "feature/a-346-merge-caps" });
  part(P.p6, `${S} 6: board cleanup sweep`, P.main);
  part(P.p7, `${S} 7: last bits`, P.main);
  part(P.r3, "Work router part 3: reviewers by route", P.router);
  part(P.loose, "Loose work", null);
  store.change((list) => ({ status: 200, list: { ...list, batch: { name: "first-user", goal: "First new user: parts of #27 and the work router", ids: [P.p3, P.p4, P.p5, P.p6, P.r3, 4], at: new Date().toISOString() } } }));
  fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify([
    { role: "builder", job: `#${P.p3} Part 3`, since: stamp(12 * 60000), doing: "Edit facts.test.js" },
    { role: "reviewer", job: "#7 Filters", since: stamp(4 * 60000), doing: "Read board.js" }]));
  fs.writeFileSync(path.join(where.dir, "codex", "2.json"), JSON.stringify({ id: 2, branch: "feature/a-346-merge-caps", worktree: "wt", state: "running" }));
  if (github) {
    where.git("remote", "add", "origin", "https://github.com/alice/shop.git");
    const open = (number) => ({ number, state: "OPEN", headRefName: `branch-${number}`, baseRefName: "main", statusCheckRollup: [] });
    const file = path.join(where.dir, "fake gh prs.json");
    fs.writeFileSync(file, JSON.stringify([open(161), open(159), open(31), open(808)]));
    withEnv(t, { TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: file, FAKE_GH_DOWN: "" });
  }
  const dashboard = await serve(t, where.main);
  /** The page once `ready(page)` holds (`withPrs`: the gh read landed, #7's PR 12 is not open; it lands after the first draw), else the last one after the deadline */
  const get = async (route = "/old", ready = () => true, ms = 90000) => { // the deadline only bounds a read that never lands: it ends when `ready` holds (the fake gh is slow on a CPU-capped machine)
    for (const end = Date.now() + ms; ;) {
      const answer = await ask(dashboard, route);
      if (answer.status !== 200) throw new Error(`${route}: ${answer.status}`);
      if (ready(answer.body) || Date.now() > end) return answer.body;
      await sleep(100);
    }
  };
  return { where, dashboard, P, get, withPrs: (page) => !/pr-pill/.test(first(page, String.raw`<a\b[^>]*\bdata-story="7"`, "a")) };
}
module.exports = { truth, P, withEnv };
