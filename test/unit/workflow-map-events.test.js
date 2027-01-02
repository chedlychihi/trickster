// #1256, the rows table (spec next-step-starts-data): facts in, call out. One walk over the table.
// Choice (the spec leaves the shape open; the builder follows it): scripts/story/workflow-map-events.js exports
// `rowsOf(story)` → [{ row, who, waits? }], pure. `who`: "trickster", "main", "owner" or an agent role. `story` is one
// story's snapshot with the keys below and nothing else; what a key leaves out is absent. `openSteps` builds it from the
// facts, the run log and the saved GitHub answer.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const FILE = path.join(__dirname, "..", "..", "scripts", "story", "workflow-map-events.js");
const H = "a".repeat(40), N = "b".repeat(40);
const base = { ci: "github", route: "normal", builders: 2, autoMerge: true, unattended: false, head: H };
const spec = { critiqued: true, findings: 8, answered: 8, buildItems: 2, agreed: false, aboveLine: true, side: false, working: false };
const agreed = { ...spec, agreed: true };
const built = { head: H, concerns: false, openPart: false };
const ship = (status = "green") => ({ head: H, status });
const run = (state) => ({ state });
const shipped = { built, ship: ship(), pr: 34 };

// [row, who, opens, closes (no such row any more), silent cases]
const ROWS = [
  ["spec-committed", "spec-reviewer", { spec: { ...spec, critiqued: false } }, { spec }, [{ spec: { ...spec, critiqued: false, working: true } }, { spec: { ...spec, critiqued: false, side: true } }, { spec: { ...spec, critiqued: false, aboveLine: false } }]],
  ["spec-critiqued", "main", { spec: { ...spec, answered: 7 } }, { spec }, [{ spec: { ...spec, findings: 0, answered: 0 } }]],
  ["spec-answered", "owner", { spec }, { spec: agreed }, []],
  ["spec-ready", "test-writer", { route: "risky", spec: agreed }, { route: "risky", spec: agreed, testsWritten: true }, []],
  ["spec-ready", "main", { spec: agreed }, { spec: agreed, card: true }, []],
  ["tests-written", "main", { spec: agreed, testsWritten: true }, { spec: agreed, testsWritten: true, card: true }, [{ route: "tiny", testsWritten: true }]],
  ["card-saved", "builder", { card: true }, { card: true, agents: [{ role: "builder", head: H }] }, []],
  ["built", "trickster", { built }, { built, ship: ship() }, []],
  ["built", "trickster", { built: { ...built, head: N }, head: N, ship: ship(), pr: 34 }, { built, ship: ship(), pr: 34 }, []],
  ["built-open", "main", { built: { ...built, concerns: true } }, { built: { ...built, head: N }, head: N }, []],
  ["ship-stopped", "pr-shipper", { built, ship: ship("red") }, { built, ship: ship() }, []],
  ["shipped", "card-reviewer", { ...shipped, run: run("open"), mergeTurn: true }, { ...shipped, run: run("open"), mergeTurn: true, agents: [{ role: "card-reviewer", head: H }] }, [{ ...shipped, run: run("open"), mergeTurn: false }]],
  ["round-due", "builder", { ...shipped, run: run("red"), review: "CHANGES" }, { ...shipped, built: { ...built, head: N }, head: N, review: "CHANGES" }, [{ ...shipped, run: run("red"), review: "running" }, { ...shipped, run: run("open"), review: "CHANGES" }]],
  ["run-red", "ci-fixer", { ...shipped, run: run("red"), review: "APPROVED" }, { ...shipped, run: run("red"), review: "APPROVED", agents: [{ role: "ci-fixer", head: H }] }, [{ ...shipped, run: run("red"), review: "CHANGES" }]],
  ["round-cap", "owner", { ...shipped, review: "CHANGES", roundCap: true }, { ...shipped, review: "APPROVED" }, []],
  ["run-missing", "main", { ...shipped, run: run("none") }, { ...shipped, run: run("open") }, [{ ...shipped, run: run("unread") }]],
  ["approved", "trickster", { ...shipped, run: run("green"), review: "APPROVED" }, { ...shipped, run: run("green"), review: "APPROVED", merged: { recap: true } }, [{ ...shipped, run: run("green"), review: "APPROVED", refusal: "conflict" }]],
  ["merge-refused", "pr-shipper", { ...shipped, run: run("green"), review: "APPROVED", refusal: "conflict" }, { ...shipped, run: run("green"), review: "APPROVED" }, []],
  ["merged", "main", { merged: { recap: false } }, { merged: { recap: true } }, [{ merged: { recap: false, retro: true } }]],
  // #1493: merged with the look step off and an After: picture; `pictures`: they are still to send (choice of this test)
  ["pictures", "main", { merged: { recap: true, pictures: true } }, { merged: { recap: true, pictures: false } }, [{ merged: { recap: true } }]],
  ["base-red", "main", { merged: { recap: true }, baseRun: { required: true, state: "red" } }, { merged: { recap: true }, baseRun: { required: true, state: "green" } }, [{ merged: { recap: true }, baseRun: { required: true, state: "red", superseded: true } }]],
  ["base-red-optional", "ci-fixer", { merged: { recap: true }, baseRun: { required: false, state: "red" } }, { merged: { recap: true }, baseRun: { required: false, state: "red", answered: true } }, []],
];

const rows = () => { assert.ok(fs.existsSync(FILE), "no rows table yet: scripts/story/workflow-map-events.js"); return require(FILE).rowsOf; };
const found = (rowsOf, state, row) => rowsOf({ ...base, ...state }).find((one) => one.row === row);

test("each row opens on its facts with its who, closes on the step's fact and stays silent where it must", () => {
  const rowsOf = rows();
  const wrong = [];
  for (const [row, who, opens, closes, silent] of ROWS) {
    const open = found(rowsOf, opens, row);
    if (open?.who !== who) wrong.push(`${row} opens: ${open ? `who ${open.who}, not ${who}` : "no call"}`);
    if (found(rowsOf, closes, row)) wrong.push(`${row} does not close`);
    for (const state of silent) if (found(rowsOf, state, row)) wrong.push(`${row} not silent: ${JSON.stringify(state)}`);
  }
  assert.deepEqual(wrong, []);
});

test("on the local route built calls the reviewer, approved ships, and GitHub rows do not exist", () => {
  const rowsOf = rows();
  const local = (state, row) => found(rowsOf, { ci: "local", ...state }, row)?.who;
  assert.equal(local({ built }, "built"), "card-reviewer");
  assert.equal(local({ built, review: "APPROVED" }, "approved"), "trickster");
  assert.equal(local({ built, review: "CHANGES" }, "round-due"), "builder");
  for (const row of ["run-red", "run-missing"]) assert.equal(local({ ...shipped, run: run("red"), review: "APPROVED" }, row), undefined, row);
  assert.equal(local({ merged: { recap: true }, baseRun: { required: true, state: "red" } }, "base-red"), undefined);
});

// #1427: `part` is what partState answers ({ state: build|review|ship|tick, part, step }), left out when no part step is
// open. Choice of this test (the spec leaves the names): the rows "part-build" and "part-tick", both the main conversation's.
const PART = (state) => ({ part: { state, part: "B", step: 2 } });
const approvedRun = { ...shipped, run: run("green"), review: "APPROVED" };
const PARTS = [
  // [what, snapshot, the rows as "row who"]
  ["GitHub, build: the build row only", { ...approvedRun, ...PART("build") }, ["part-build main"]],
  ["GitHub, build with no run yet", { ...shipped, run: run("none"), ...PART("build") }, ["part-build main"]],
  ["local, build", { ci: "local", built, review: "APPROVED", ...PART("build") }, ["part-build main"]],
  ["GitHub, tick in place of approved", { ...approvedRun, mergeTurn: false, ...PART("tick") }, ["part-tick main"]],
  ["local, tick in place of approved", { ci: "local", built, ship: ship(), review: "APPROVED", ...PART("tick") }, ["part-tick main"]],
  ["GitHub, ship: no approved row", { ...approvedRun, ship: { head: N, status: "green" }, ...PART("ship") }, ["built trickster"]],
  ["local, ship: approved still ships", { ci: "local", built, review: "APPROVED", ...PART("ship") }, ["approved trickster"]],
  ["GitHub, review: no approved row", { ...approvedRun, mergeTurn: false, ...PART("review") }, []],
  ["local, review", { ci: "local", built, ...PART("review") }, ["built card-reviewer"]],
  ["a part no longer makes built-open", { built: { ...built, openPart: true } }, ["built trickster"]],
];

test("each part state has its own rows, on the local and the GitHub route", { timeout: 120000 }, () => {
  const rowsOf = rows();
  const got = PARTS.map(([what, state]) => [what, rowsOf({ ...base, ...state }).map((one) => `${one.row} ${one.who}`)]);
  assert.deepEqual(got, PARTS.map(([what, , want]) => [what, want]));
});

test("with builders 0 every agent call and the ship go to the main conversation", () => {
  const rowsOf = rows();
  const none = (state, row) => found(rowsOf, { builders: 0, ...state }, row)?.who;
  assert.equal(none({ card: true }, "card-saved"), "main");
  assert.equal(none({ built }, "built"), "main");
  assert.equal(none({ built, ship: ship("red") }, "ship-stopped"), "main");
  assert.equal(none({ ...shipped, run: run("red"), review: "APPROVED" }, "run-red"), "main");
});

test("an approved row names what waits on the user; autoMerge off and an unattended yes go to the main conversation", () => {
  const rowsOf = rows();
  const approved = { ...shipped, run: run("green"), review: "APPROVED" };
  assert.match(String(found(rowsOf, { ...approved, waitingOnUser: "a due Look OK" }, "approved")?.waits), /Look OK/);
  assert.equal(found(rowsOf, { ...approved, autoMerge: false }, "approved")?.who, "main");
  assert.equal(found(rowsOf, { spec, unattended: true }, "spec-answered")?.who, "main");
});

test("a closed story has no snapshot, and only a ship row of this story after its built counts", () => {
  const { snapshotOf } = require("../../scripts/story/open-steps");
  const now = Date.parse("2026-01-10T00:00:00Z");
  const fact = (kind, data, ts = "2026-01-09T00:00:00Z") => ({ kind, data, ts });
  const made = fact("built", { branch: "feature/x", commit: H });
  const row = (extra) => ({ kind: "ship", sha: H, status: "green", at: "2026-01-09T01:00:00Z", branch: "feature/x", ...extra });
  const of = (item, facts, runs = []) => snapshotOf({ id: 1, stage: "building", ...item }, facts, runs, { now, retentionDays: 30, contains: (head, sha) => head === sha });
  for (const item of [{ stage: "done" }, { stage: "hold" }, { inbox: true }, { resolution: { kind: "dropped" } }]) assert.equal(of(item, [made]), null, JSON.stringify(item));
  assert.equal(of({}, [made, fact("merged", { pr: 3 })]), null, "merged after built");
  assert.ok(of({}, [fact("merged", { pr: 3 }), made]).built, "built after a merge");
  assert.equal(of({}, [fact("built", { commit: H }, "2025-11-01T00:00:00Z")]), null, "older than the run log");
  assert.deepEqual(of({}, [made], [row({ story: "1" })]).ship, { head: H, status: "green" });
  assert.deepEqual(of({}, [made], [row()]).ship, { head: H, status: "green" }, "an older row counts by its branch");
  for (const other of [{ story: "2" }, { at: "2026-01-08T00:00:00Z" }]) assert.equal(of({}, [made], [row(other)]).ship, undefined, JSON.stringify(other));
  assert.equal(of({}, [made], [row({ story: "1", sha: N })]).ship.head, N, "a ship of another head leaves built open");
});

// #1492: the next step's row counts only the lines under the head of the newest recorded read
test("a second read's findings without their own lines put the story back to spec-critiqued, never at your yes", { timeout: 240000 }, (t) => {
  const { storyProject } = require("../helpers/story-mgmt");
  const { readySpec, critic } = require("../helpers/spec-ready");
  const p = storyProject(t);
  p.ok("add", "Cart é", "--kind", "feature");
  p.ok("log", "1", "--kind", "decision", "--first-round", "--source", "their words é", "what they want é");
  p.ok("line", "after", "1");
  const draft = readySpec(p, 1, { critique: false });
  assert.equal(critic(p, draft, { findings: 2 }).status, 0);
  const row = () => require("../../scripts/story/steps-plan").stepsOf(require("../../scripts/story/store").openStore(p.main)).steps.find((one) => one.item.id === 1)?.row;
  const fixed = readySpec(p, 1, { at: draft.sha.slice(0, 9), findings: ["one → Spec value 1", "two → Spec value 2"], owner: null });
  assert.equal(row(), "spec-answered");
  assert.equal(critic(p, fixed, { findings: 1 }).status, 0);
  assert.equal(row(), "spec-critiqued");
});
