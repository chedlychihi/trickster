// docs/specs/plan-upkeep.md part C (#1007, parent #1005), Behaviour 5 and the story's parity note (owner 17-12): `story status` prints one
// line per gap of this clone's own stories, each naming its one fix command; zero lines is the normal case; the dashboard's Needs-you strip
// reads the SAME source, so an id in one and not the other is itself a drift.
// Choices of these tests (the spec leaves them open, named in the report): the line wording is the spec's own words (/no track/, /in General/,
// /outside the batch/, /merged.*not done/); the dashboard strip is `needsList(state)` rows of kind "drift" with `id` and `command` (the fix).
// The fixture writes the list, the plan, the batch and view.json directly (no gh: status never reads it), in a path with spaces and an accent.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { openStore } = require("../../scripts/story/store");
const T = require("../../scripts/story/tracks");
const { readState } = require("../../scripts/dashboard/data");
const { needsList } = require("../../scripts/dashboard/needs");

const AT = "2026-11-20T10:00:00.000Z";
const item = (id, title, fields = {}) => ({ id, title, details: "Why and what", kind: "feature", stage: "todo", needs: null, agent: null, link: null, steps: [], nextStep: 1,
  order: id, by: "you", addedAt: AT, updatedAt: AT, touchedAt: AT, doneAt: null, closedBy: null, level: "story", stageLog: [{ stage: fields.stage || "todo", at: AT, by: "you" }], log: [], ...fields });
const KINDS = { "no track": /no track/i, "in General": /in General/, "outside the batch": /outside the batch/i, "merged, not done": /merged.*not done|not done.*merged/i };
const driftOf = (text) => text.split("\n").filter((line) => Object.values(KINDS).some((rule) => rule.test(line)));
const lineOf = (lines, id) => lines.filter((line) => new RegExp(`#${id}\\b`).test(line));

/** a project: `items` in stories.json, `tracks` [[name, ...ids]] as real tracks, `batch` ids (or none), `prs` merged PR numbers in view.json */
function world(t, items, { tracks = [], batch = null, prs = {}, foreign = [] } = {}) {
  const p = storyProject(t);
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "stories.json"), JSON.stringify({ version: 3, next: items.length + 1, items, foreign, ...(batch ? { batch: { name: "Night é", goal: "Ship it", ids: batch, at: AT } } : {}) }, null, 2));
  const store = openStore(p.main);
  for (const words of tracks) {
    const done = T.write(store, (plan, list) => T.VERBS.add({ words, direction: "go", now: Date.now() }, plan, list));
    assert.ok(!done.error && !done.stateError, `fixture: track ${words[0]}: ${done.error}`);
  }
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs, branches: {} })); // after the tracks: a merged PR makes its story closed to them
  p.text = () => { const run = p.run("status", "--no-file"); assert.equal(run.status, 0, run.stderr); return run.stdout; };
  return p;
}
/** the four gaps and one clean story: #1 no track, #2 in General, #3 building outside the open batch, #5 merged and not done, #4 clean (track, in the batch) */
function gaps(t) {
  return world(t, [item(1, "Loose idea é"), item(2, "General story"), item(3, "Built outside", { stage: "building", link: { branch: "feature/a-3-x" } }), item(4, "Clean story"),
    item(5, "Merged by hand", { stage: "merge", link: { pr: 101, branch: "feature/a-5-x" } })],
  { tracks: [["General", 2], ["Speed", 4, 5]], batch: [4], prs: { 101: { state: "MERGED", branch: "feature/a-5-x" }, 202: { state: "MERGED", branch: "feature/b-7-x" } },
    foreign: [{ ref: "b-7", title: "Other clone's story", pr: 202, branch: "feature/b-7-x" }] }); // a foreign entry (merged) is never judged: only store.read().items
}

test("drift: one line per gap, each naming its own story and its fix command; the clean story has none", { timeout: 180000 }, (t) => {
  const lines = driftOf(gaps(t).text());
  assert.equal(lines.length, 4, `one line per gap:\n${lines.join("\n")}`);
  const [none, general, outside, merged] = [1, 2, 3, 5].map((id) => lineOf(lines, id));
  for (const found of [none, general, outside, merged]) assert.equal(found.length, 1, "one line each");
  assert.match(none[0], KINDS["no track"]);
  assert.match(none[0], /trickster story track/, "no track: the track command");
  assert.match(general[0], KINDS["in General"]);
  assert.match(general[0], /triage/, "in General: re-home it in triage");
  assert.match(outside[0], KINDS["outside the batch"]);
  assert.match(outside[0], /trickster story batch add 3 --why/, "outside the batch: the batch add command");
  assert.match(merged[0], KINDS["merged, not done"]);
  assert.match(merged[0], /trickster story watch --once/, "merged, not done: the watcher");
  assert.equal(lineOf(lines, 4).length, 0, "the story in a track and in the batch is not a gap");
  assert.doesNotMatch(merged[0], KINDS["outside the batch"], "#5 is also outside the batch [4]: merged wins, one line");
  assert.equal(lines.filter((line) => /b-7|#7\b|Other clone/.test(line)).length, 0, "a foreign clone's story is not judged");
});

test("drift: zero lines is the normal case", { timeout: 180000 }, (t) => {
  const p = world(t, [item(1, "Placed story"), item(2, "Another placed")], { tracks: [["Speed", 1, 2]], batch: [1, 2] });
  assert.deepEqual(driftOf(p.text()), []);
});

test("drift: with no batch open the work outside it still shows one drift line (the check is off, the line is not)", { timeout: 180000 }, (t) => {
  const p = world(t, [item(1, "Attended work", { stage: "building", link: { branch: "feature/a-1-x" } })], { tracks: [["Speed", 1]] });
  const lines = driftOf(p.text());
  assert.equal(lines.length, 1, lines.join("\n"));
  assert.match(lines[0], /#1\b/);
  assert.match(lines[0], KINDS["outside the batch"]);
  assert.match(lines[0], /trickster story batch set \S.* 1\b/, "no batch open: `batch add` is refused there, so the fix opens one with `batch set <name> <id>`");
  assert.doesNotMatch(lines[0], /batch add/);
});

test("drift: the dashboard's Needs-you strip and the status text read one source: the same ids and the same fix commands", { timeout: 180000 }, (t) => {
  const p = gaps(t), lines = driftOf(p.text());
  const rows = needsList(readState(p.main)).filter((row) => row.kind === "drift");
  assert.deepEqual(rows.map((row) => row.id).sort(), [1, 2, 3, 5], "an id in one and not the other is a drift; the foreign story is on neither");
  assert.equal(needsList(readState(p.main)).filter((row) => row.id === 5).length, 1, "merged, not done is listed once: the drift row replaces needs.js's merge row");
  for (const row of rows) {
    const found = lineOf(lines, row.id);
    assert.equal(found.length, 1);
    assert.ok(row.command && found[0].includes(row.command), `#${row.id}: the strip's fix "${row.command}" is the status line's fix: ${found[0]}`);
  }
});

test("drift: a clean clone has no drift row on the dashboard", { timeout: 180000 }, (t) => {
  const p = world(t, [item(1, "Placed story")], { tracks: [["Speed", 1]], batch: [1] });
  assert.deepEqual(needsList(readState(p.main)).filter((row) => row.kind === "drift"), []);
});

test("drift: ship-blockers, hotfixes and an outside note for this batch are exempt", { timeout: 120000 }, (t) => {
  const p = world(t, [item(1, "Blocker", { stage: "building", tag: "ship-blocker" }), item(2, "Hotfix", { stage: "building", kind: "hotfix" }),
    item(3, "Chosen outside", { stage: "building", outsideBatch: { at: AT, why: "Owner chose it" } }), item(4, "Batch story")],
  { tracks: [["Speed", 1, 2, 3, 4]], batch: [4] });
  assert.deepEqual(driftOf(p.text()), []);
  assert.deepEqual(needsList(readState(p.main)).filter((row) => row.kind === "drift"), []);
});

test("drift: a part whose parent is tracked and in the batch has no gap; main stories are skipped", { timeout: 120000 }, (t) => {
  const p = world(t, [item(1, "Parent", { level: "main" }), item(2, "Building part", { parent: 1, stage: "building" }),
    item(3, "Untracked main", { level: "main" })], { tracks: [["Speed", 1]], batch: [1] });
  assert.deepEqual(driftOf(p.text()), []);
  assert.deepEqual(needsList(readState(p.main)).filter((row) => row.kind === "drift"), []);
});

test("drift: a prior batch's outside note admits nothing and a later read sees manual placement", { timeout: 120000 }, (t) => {
  const p = world(t, [item(1, "Old exception", { stage: "building", outsideBatch: { at: "2026-11-19T10:00:00Z", why: "Old batch" } }), item(2, "Batch story")],
    { tracks: [["Speed", 1, 2]], batch: [2] });
  assert.equal(needsList(readState(p.main)).filter((row) => row.kind === "drift").length, 1);
  const store = openStore(p.main);
  store.change((list) => ({ status: 200, list: { ...list, batch: { ...list.batch, ids: [1, 2] } } }));
  assert.deepEqual(needsList(readState(p.main)).filter((row) => row.kind === "drift"), []);
});

test("drift: orchestrate prints the merged gap once, replacing merged-not-moved, with or without status", { timeout: 120000 }, async (t) => {
  const p = world(t, [item(1, "Merged by hand", { stage: "merge", link: { pr: 101, branch: "feature/a-1-x" } })],
    { tracks: [["Speed", 1]], batch: [1], prs: { 101: { state: "MERGED", branch: "feature/a-1-x" } } });
  const file = path.join(p.dir, "github.json");
  fs.writeFileSync(file, JSON.stringify([{ number: 101, state: "MERGED", headRefName: "feature/a-1-x", baseRefName: "main" }]));
  const env = { ...process.env, TRICKSTER_GH: path.join(__dirname, "../helpers/fake-gh.js"), FAKE_GH_FILE: file };
  for (const rest of [["--no-status"], []]) {
    const lines = [];
    const code = await require("../../scripts/story/orchestrate").main(rest, { store: openStore(p.main), env, cwd: p.wt, out: (line) => lines.push(line) });
    assert.equal(code, 0, lines.join("\n"));
    assert.equal(driftOf(lines.join("\n")).length, 1, "one shared drift line");
    assert.doesNotMatch(lines.join("\n"), /\[merged-not-moved\]/);
  }
});

test("drift: session start shows each gap once and the night report saves the same lines", { timeout: 120000 }, (t) => {
  const p = world(t, [item(1, "Loose story")]);
  const { saveCopy, dashboardStartOff } = require("../helpers/project");
  saveCopy(p.main);
  dashboardStartOff(p.main);
  const file = path.join(p.dir, "github.json");
  fs.writeFileSync(file, "[]");
  const run = require("node:child_process").spawnSync(process.execPath, [path.join(__dirname, "../../scripts/hooks/welcome.js")], {
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, input: JSON.stringify({ cwd: p.main, source: "startup" }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GH: path.join(__dirname, "../helpers/fake-gh.js"), FAKE_GH_FILE: file },
  });
  assert.equal(run.status, 0, run.stderr);
  const context = JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
  assert.equal(lineOf(driftOf(context), 1).length, 1, "the orchestrate probe and status view share the gap");
  assert.equal(p.run("status").status, 0);
  const stored = fs.readFileSync(path.join(p.state, "status.md"), "utf8"); // stored by number, printed title first
  assert.deepEqual(driftOf(require("../../scripts/story/short").renamed(stored, [item(1, "Loose story")])), driftOf(p.text()));
});

test("drift: a story with a gap and another Needs-you row shows both rows", { timeout: 120000 }, (t) => {
  const p = world(t, [item(1, "Loose and asking", { needs: "Which colour?" })]);
  const rows = needsList(readState(p.main)).filter((row) => row.id === 1).map((row) => row.kind).sort();
  assert.deepEqual(rows, ["drift", "question"]);
});
