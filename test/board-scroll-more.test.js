// #363 more owner screenshots (29-11): the In flight console has one caret; a run without history shows no "usual" and no bar;
// a story whose PR the merge train holds does not need the owner (rail box, rail counts, topbar pill, popover, card);
// an agent with no story leaves no empty chip cell; an agent's last command is its first words or its file name.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, byAttr, oneByAttr, attr, text, stamp, lib } = require("./helpers/board3");
const { truth } = require("./helpers/board-truth");
const fs = require("node:fs");
const path = require("node:path");

const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };

test("6. the console summary draws one caret: the css one, no .chev span", async (t) => {
  const where = board3(t);
  const consoleHtml = oneByAttr(await get(await serve(t, where.main)), "data-console");
  const summary = consoleHtml.slice(0, consoleHtml.indexOf("</summary>"));
  assert.doesNotMatch(summary, /class="chev"/);
});

test("7. a run with no usual time shows only its elapsed time: no 'usual', no bar", async (t) => {
  const where = board3(t, { withRuns: false });
  where.record("4000-new", { at: stamp(3 * 60000), pid: process.pid, branch: "feature/a-9-new", lanes: [{ name: "unit", status: "running", startedAt: stamp(3 * 60000) }] });
  [0, 0].forEach((seconds, i) => where.record(`41${i}-zero`, { at: stamp((60 + i) * 60000), pid: 1, branch: "feature/a-9-zero", lanes: [{ name: "unit", status: "green", seconds }] }));
  where.record("4200-zero-now", { at: stamp(2 * 60000), pid: process.pid, branch: "feature/a-9-zero", lanes: [{ name: "unit", status: "running", startedAt: stamp(2 * 60000) }] });
  const page = await get(await serve(t, where.main));
  for (const id of ["4000-new", "4200-zero-now"]) {
    const elap = oneByAttr(oneByAttr(page, "data-check-running", id), "class", "elap muted");
    assert.doesNotMatch(text(elap), /usual/, id);
    assert.doesNotMatch(elap, /<i>|<i\b/, `${id}: no bar`);
  }
});

test("8. a story whose PR the merge train holds is not 'needs you' anywhere and shows as with an agent", async (t) => {
  const run = await truth(t);
  const train = (prs) => fs.writeFileSync(path.join(run.where.dir, "checks", "5000-train.json"), JSON.stringify({ at: stamp(60000), pid: process.pid, kind: "train", branch: "train · 1 PR", prs,
    steps: [{ name: "merge", status: "running", startedAt: stamp(60000) }], lanes: [{ name: "merge gate", status: "running" }] }));
  train([159]); // part 4 (PR 159)
  const page = await run.get("/", run.withPrs);
  assert.equal(byAttr(oneByAttr(page, "data-needs-pop"), "data-need", String(run.P.p4)).length, 0, "not in the popover");
  assert.doesNotMatch(text(oneByAttr(page, "data-needs-pill")), /6 need you/);
  assert.equal(byAttr(oneByAttr(page, "data-rail-main", String(run.P.main)), "data-needs-marker").length, 0, "no rail marker");
  assert.match(text(oneByAttr(oneByAttr(page, "data-rail-main", String(run.P.main)), "data-rail-part", String(run.P.p4))), /merging/);
  assert.match(text(oneByAttr(page, "data-story", String(run.P.p4))), /train/, "the card shows the train as its agent");
});

// 8, negative: a train that does not hold the PR right now leaves the story waiting on the owner
const NOT_HELD = {
  "its process is dead": { pid: 4194307, prs: [159] },
  "its lanes and steps finished green": { prs: [159], done: "green" },
  "its lanes and steps finished red": { prs: [159], done: "red" },
  "it holds a different PR": { prs: [160] },
};
for (const [name, how] of Object.entries(NOT_HELD)) {
  test(`8. a train whose ${name} does not hold part 4: it still needs you`, async (t) => {
    const run = await truth(t);
    const status = how.done || "running";
    fs.writeFileSync(path.join(run.where.dir, "checks", "5000-train.json"), JSON.stringify({ at: stamp(60000), pid: how.pid || process.pid, kind: "train", branch: "train · 1 PR", prs: how.prs,
      steps: [{ name: "merge", status, startedAt: stamp(60000) }], lanes: [{ name: "merge gate", status }] }));
    const page = await run.get("/", run.withPrs);
    assert.equal(byAttr(oneByAttr(page, "data-needs-pop"), "data-need", String(run.P.p4)).length, 1, "in the popover");
    assert.equal(text(oneByAttr(oneByAttr(page, "data-rail-main", String(run.P.main)), "data-needs-marker")), "1 needs you");
    assert.match(text(oneByAttr(oneByAttr(page, "data-rail-main", String(run.P.main)), "data-rail-part", String(run.P.p4))), /waiting merge/);
  });
}

test("9. an agent without a story has no empty cell; its last command is its first words or its file name", async (t) => {
  const where = board3(t);
  fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify([
    { role: "ux-reviewer", job: "drafts", since: stamp(60000), doing: "Bash: cd C:/Users/x/AppData/Local/Temp/claude/x && git log --oneline -5" },
    { role: "builder", job: "#6 Search box", since: stamp(60000), doing: "Edit: C:/Users/x/shop/scripts/search.js" }]));
  const page = await get(await serve(t, where.main));
  const row = oneByAttr(page, "data-agent-row", "ux-reviewer");
  assert.doesNotMatch(row, /<span><\/span>/, "no empty chip cell");
  assert.equal(text(oneByAttr(row, "class", "file ellipsis")), "git log --oneline…");
  assert.equal(text(oneByAttr(oneByAttr(page, "data-agent-row", "builder"), "class", "file ellipsis")), "Edit search.js");
  const { briefOf } = lib("dashboard", "html.js");
  assert.equal(briefOf("Bash: cd C:/Users/x/shop && node --test test/board-scroll.test.js"), "node --test board-scroll.test.js");
  assert.equal(briefOf("Bash: cd C:/Users/x/AppData/Local/Temp"), "");
  assert.equal(briefOf("Bash: git status"), "git status");
  assert.equal(briefOf(String.raw`Read: C:\Users\x\shop\src\cart.js`), "Read cart.js");
});
