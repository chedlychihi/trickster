// Board redesign part 1 (docs/specs/board-redesign.md, story #342, Test plan part 1 "Rules", the In flight band): the
// band over the board3 fixture's check records (helpers/board3.js; 2000-running holds this process's pid). Contract:
//  - the band is `[data-inflight]`, drawn only while a run is live; its `<summary>` (the folded line) holds one
//    `[data-run-summary]` per run naming it (nameOf: `PR #31`);
//  - one row per run `[data-check-running="<id>"]` with elapsed and `usual` (run-rows.js usual()), `[data-stop]` and the
//    stop box's `[data-stop-send]` (today's stop action, POST /api/checks/<id>/stop);
//  - the graph's nodes `[data-node="<name>"]` in order, each `data-state` done | running | waiting | failed: a ship is
//    sync, its lanes, PR; a train is sync, merge gate, merge, tag; a record's `steps` are `{ name, status, startedAt,
//    seconds }` with the lanes' statuses (green, running, waiting, red);
//  - the console `[data-console]`: the running (or first red) lane's `tail` (its last lines, as the lane worker writes
//    them), 6 lines `[data-line]` newest last, the last with `data-caret`; "Full log" links `/runs/<id>#<lane>`.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, post, byAttr, oneByAttr, attr, text, stamp, fakeCheck, deadPid, lib } = require("./helpers/board3");

const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const band = (page) => byAttr(page, "data-inflight")[0] || null;
const nodes = (row) => byAttr(row, "data-node").map((one) => [attr(one, "data-node"), attr(one, "data-state")]);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what, ms = 10000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (check()) return;
  throw new Error(`timed out waiting for ${what}`);
}
const gone = (pid) => { try { process.kill(pid, 0); return false; } catch (error) { return error.code !== "EPERM"; } };

test("band: drawn while a run's pid lives, a row per live run with elapsed, usual and Stop; folded, its summary names each run", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const inflight = band(await get(dashboard));
  assert.ok(inflight, "the band is drawn");
  const row = oneByAttr(inflight, "data-check-running", "2000-running");
  assert.match(text(row), /usual 2 min/);
  assert.ok(byAttr(row, "data-stop").length && byAttr(row, "data-stop-send").length, "Stop and its confirm");
  const summary = /<summary\b[\s\S]*?<\/summary>/.exec(inflight)?.[0] || "";
  assert.ok(byAttr(summary, "data-run-summary").some((one) => /PR #31/.test(text(one))), `the folded line names the run: ${text(summary)}`);
  const stopped = await post(dashboard,"/api/checks/2000-running/stop", {});
  assert.equal(stopped.status, 202, "the row's Stop is today's stop action");
});

test("band: hidden when nothing runs and when the only running record's pid is dead", async (t) => {
  const quiet = board3(t, { withRuns: false });
  assert.equal(band(await get(await serve(t, quiet.main))), null, "nothing runs");
  const dead = board3(t, { withRuns: false });
  dead.record("2100-dead", { at: stamp(60000), pid: await deadPid(t), branch: "feature/a-6-search", story: 6, lanes: [{ name: "unit", status: "running", startedAt: stamp(60000) }] });
  assert.equal(band(await get(await serve(t, dead.main))), null, "a dead pid is never in flight");
});

test("band: a run whose process ends after the state was read is not drawn as in flight", async (t) => {
  const where = board3(t, { withRuns: false });
  const child = fakeCheck(t);
  where.record("2200-ending", { at: stamp(60000), pid: child.pid, branch: "feature/a-6-search", story: 6, lanes: [{ name: "unit", status: "running", startedAt: stamp(60000) }] });
  const state = lib("dashboard", "data.js").readState(where.main);
  const registry = lib("dashboard", "registry.js").loadRegistry(where.main, state.config);
  assert.ok(band(lib("dashboard", "board.js").boardPage(state, registry)), "live: drawn");
  child.kill("SIGKILL");
  await until(() => gone(child.pid), "the fake check to end");
  assert.equal(band(lib("dashboard", "board.js").boardPage(state, registry)), null, "ended between the read and the draw");
});

test("band: a ship whose lanes are done but whose PR step is pending is in flight while its pid lives, never with a dead pid", async (t) => {
  const where = board3(t, { withRuns: false });
  const lanes = [{ name: "unit", status: "green", seconds: 60 }];
  const steps = [{ name: "sync", status: "green", seconds: 3 }, { name: "push", status: "green", seconds: 2 }, { name: "PR", status: "running", startedAt: stamp(10000) }];
  where.record("2600-pr", { at: stamp(2 * 60000), pid: process.pid, kind: "ship", branch: "feature/a-6-search", pr: 31, story: 6, lanes, steps });
  where.record("2700-gone", { at: stamp(2 * 60000), pid: await deadPid(t), kind: "ship", branch: "fix/a-7-filters", pr: 12, story: 7, lanes, steps });
  const inflight = band(await get(await serve(t, where.main)));
  assert.ok(inflight, "the band is drawn");
  assert.deepEqual(byAttr(inflight, "data-check-running").map((row) => attr(row, "data-check-running")), ["2600-pr"]);
  assert.deepEqual(nodes(oneByAttr(inflight, "data-check-running", "2600-pr")).at(-1), ["PR", "running"]);
});

test("band: a ship's graph is sync, its lanes, PR; a train's is sync, merge gate, merge, tag; each node's state from its step or lane", async (t) => {
  const where = board3(t, { withRuns: false });
  const live = { pid: process.pid, at: stamp(4 * 60000) };
  where.record("2300-ship", { ...live, kind: "ship", branch: "feature/a-6-search", pr: 31, story: 6,
    steps: [{ name: "sync", status: "green", seconds: 4 }, { name: "PR", status: "waiting" }],
    lanes: [{ name: "docs", status: "green", seconds: 20 }, { name: "unit", status: "running", startedAt: stamp(60000) }, { name: "e2e", status: "waiting" }] });
  where.record("2400-train", { ...live, kind: "train", branch: "train · 2 PRs",
    steps: [{ name: "sync", status: "green", seconds: 3 }, { name: "merge gate", status: "running", startedAt: stamp(60000) }, { name: "merge", status: "waiting" }, { name: "tag", status: "waiting" }],
    lanes: [{ name: "merge gate", status: "running" }] });
  const inflight = band(await get(await serve(t, where.main)));
  assert.ok(inflight, "the band is drawn");
  assert.deepEqual(nodes(oneByAttr(inflight, "data-check-running", "2300-ship")),
    [["sync", "done"], ["docs", "done"], ["unit", "running"], ["e2e", "waiting"], ["PR", "waiting"]]);
  assert.deepEqual(nodes(oneByAttr(inflight, "data-check-running", "2400-train")),
    [["sync", "done"], ["merge gate", "running"], ["merge", "waiting"], ["tag", "waiting"]]);
});

test("band console: a path with spaces and non-ASCII folders shows its file name only, the text around it kept", () => {
  const { consoleLine } = lib("dashboard", "band.js");
  const shown = (raw) => text(consoleLine(raw, false));
  assert.equal(shown("at C:\\Users\\me\\trickster é ü\\my project\\src\\cart.js:12:5"), "at cart.js:12:5");
  assert.equal(shown("    at run (C:\\Users\\me\\My Docs\\app\\test\\a.test.js:3:1)"), "at run (a.test.js:3:1)");
  assert.equal(shown("see /home/me/My Docs/app/lib/tax.js for it"), "see tax.js for it");
  assert.equal(shown("ok 4 - two runners queue"), "ok 4 - two runners queue");
});

test("band console: the running lane's last 6 lines, newest last with the caret; escaped, ANSI mapped, file names only; Full log to /runs/<id>#<lane>", async (t) => {
  const where = board3(t, { withRuns: false });
  const tail = ["line one", "line two", "\u001b[32mok 1 - cart\u001b[0m", "at C:\\Users\\x\\shop\\src\\cart.js:12:5", "<script>alert(1)</script>",
    "see /srv/shop/lib/tax.js", "\u001b[31mnot ok 2 - tax\u001b[0m", "# tests 2"];
  where.record("2500-console", { at: stamp(2 * 60000), pid: process.pid, branch: "feature/a-6-search", pr: 31, story: 6,
    lanes: [{ name: "docs", status: "green", seconds: 20 }, { name: "unit", status: "running", startedAt: stamp(60000), tail }] });
  const row = oneByAttr(band(await get(await serve(t, where.main))) || "", "data-check-running", "2500-console");
  const consoleHtml = oneByAttr(row, "data-console");
  const lines = byAttr(consoleHtml, "data-line");
  assert.equal(lines.length, 6);
  assert.deepEqual(lines.map(text), ["ok 1 - cart", "at cart.js:12:5", "<script>alert(1)</script>", "see tax.js", "not ok 2 - tax", "# tests 2"]);
  assert.ok(byAttr(lines.at(-1), "data-caret").length || /\sdata-caret\b/.test(lines.at(-1).slice(0, lines.at(-1).indexOf(">"))), "the caret on the last line");
  assert.doesNotMatch(consoleHtml, /<script>|\u001b|\[3[12]m|C:\\Users|\/srv\/shop/);
  assert.match(lines[4], /var\(--red\)|\bred\b/, "ANSI red maps to the red token");
  assert.ok(byAttr(row, "href", "/runs/2500-console#unit").length, "Full log →");
});
