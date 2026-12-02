// #406 part 4 (docs/specs/dashboard-components.md, Test plan "Part 4" and "The PR dot (part 4)"): one rule draws a PR's
// dot on the card and in the story panel: the GitHub read's ci (success, failure, pending) wins, else the local check
// (running amber, red red, passed green), else faint; the dot's title names the source. Real server on port 0 in a
// temp project (folder with spaces and non-ASCII letters), the fake gh of helpers/fake-gh.js. Tests read data-ui and
// data-<param>, never a class.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, byAttr, first, attr, text, sleep, stamp, ROOT } = require("./helpers/board3");

const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const get = async (dashboard, route) => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const cardOf = (page, id) => first(page, `<a\\b[^>]*\\bdata-story="${id}"`, "a");
const panelOf = (page, id) => first(page, `<aside\\b[^>]*\\bdata-story-panel="${id}"`, "aside");
const dotOf = (html) => byAttr(html, "data-ui", "dot").map((dot) => ({ status: attr(dot, "data-status"), title: attr(dot, "title") }));
/** The dot of every PR link in `html` */
const prDots = (html) => byAttr(html, "data-ui", "pr-link").map((link) => dotOf(link)[0]);

/** process.env gets `vars` for this test only (the server's gh helper reads process.env) */
function withEnv(t, vars) {
  const before = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]));
  Object.assign(process.env, vars);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
}
const run = (conclusion, status = "COMPLETED") => ({ __typename: "CheckRun", name: `lane-${conclusion || status}`, status, conclusion });
const open = (number, statusCheckRollup) => ({ number, state: "OPEN", headRefName: `branch-${number}`, baseRefName: "main", statusCheckRollup });

/**
 * board3 with a github.com origin, a fake gh answering four open PRs, and local checks:
 * #6 PR 31 CI failure + a green local check · #7 PR 12 CI success + a red local check ·
 * #9 PR 40 no CI + a running local check · #8 PR 50 no CI + no local check
 */
function prBoard(t) {
  const where = board3(t, { withRuns: false });
  where.git("remote", "add", "origin", "https://github.com/alice/shop.git");
  where.patch(8, { link: { ...where.store.read().items.find((one) => one.id === 8).link, pr: 50 } });
  const lanes = (...statuses) => statuses.map((status, i) => ({ name: ["unit", "docs", "e2e"][i], status, seconds: 20 }));
  where.record("4000-green", { at: stamp(60000), pid: 1, branch: "feature/a-6-search", sha: "a".repeat(7), pr: 31, story: 6, lanes: lanes("green", "green", "skipped") });
  where.record("4100-red", { at: stamp(60000), pid: 1, branch: "fix/a-7-filters", sha: "b".repeat(7), pr: 12, story: 7, lanes: lanes("red", "green") });
  where.record("4200-running", { at: stamp(120000), pid: process.pid, branch: "docs/a-9-notes", sha: "c".repeat(7), pr: 40, story: 9, lanes: lanes("green", "running", "waiting") });
  const file = path.join(where.dir, "fake gh prs.json");
  fs.writeFileSync(file, JSON.stringify([open(31, [run("SUCCESS"), run("FAILURE")]), open(12, [run("SUCCESS")]), open(40, []), open(50, [])]));
  withEnv(t, { TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: file, FAKE_GH_DOWN: "" });
  return where;
}

/** The Board once the GitHub read has landed (card #6 shows its CI failure), or the last page after the deadline */
async function boardWhen(dashboard, ms = 6000) {
  for (const end = Date.now() + ms; ;) {
    const page = await get(dashboard, "/");
    const dots = prDots(cardOf(page, 6));
    if (dots[0]?.status === "red" || Date.now() > end) return page;
    await sleep(100);
  }
}

const EXPECT = [
  [6, "red", "GitHub CI: failure"],
  [7, "green", "GitHub CI: success"],
  [9, "amber", "Local check: running"],
  [8, "faint", "No check yet"],
];

test("the card and the panel draw a PR's dot with the same data-status and title (GitHub CI first, else the local check)", async (t) => {
  const dashboard = await serve(t, prBoard(t).main);
  const board = await boardWhen(dashboard);
  for (const [id, status, title] of EXPECT) {
    const card = prDots(cardOf(board, id));
    assert.equal(card.length, 1, `#${id}: one PR dot on the card`);
    assert.deepEqual(card[0], { status, title }, `#${id} card`);
    const panel = prDots(panelOf(await get(dashboard, `/story/${id}`), id));
    assert.ok(panel.length >= 1, `#${id}: the panel shows its PR`);
    for (const dot of panel) assert.deepEqual(dot, { status, title }, `#${id} panel`);
  }
});

test("the card's check dots are dots (data-ui) with the lane's status and name; its changed marker is a dot too", async (t) => {
  const dashboard = await serve(t, prBoard(t).main);
  const card = cardOf(await boardWhen(dashboard), 6);
  const own = byAttr(card, "data-ui", "pr-link").reduce((html, link) => html.replace(link, ""), card);
  const lanes = dotOf(own).filter((dot) => dot.title !== "Changed since you last looked");
  assert.deepEqual(lanes, [{ status: "green", title: "unit" }, { status: "green", title: "docs" }, { status: "skipped", title: "e2e" }]);
  assert.ok(dotOf(own).some((dot) => dot.title === "Changed since you last looked"), "the changed dot is a dot");
});

test("the card's id and the panel head's id are round id pills of the story's stage", async (t) => {
  const dashboard = await serve(t, prBoard(t).main);
  const board = await boardWhen(dashboard);
  for (const html of [cardOf(board, 6), panelOf(await get(dashboard, "/story/6"), 6)]) {
    const pill = byAttr(html, "data-ui", "id-pill").find((one) => text(one).includes("#6"));
    assert.ok(pill, "an id pill for #6");
    assert.equal(attr(pill, "data-shape"), "round");
    assert.equal(attr(pill, "data-stage"), "building");
  }
});
