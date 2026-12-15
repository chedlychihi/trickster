// The dashboard top hotfix (docs/specs/dashboard-top-hotfix.md, story #890, Test plan 1, 2, 4, 5, 7, 8, 9, 10): what the
// server draws for the Board header, the Status band, In flight, the sidebar and the filter row. Read by data-* and
// visible text only; the style rules are in top-hotfix-css.test.js, the "+N more" click in top-hotfix-client.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { statusProject, serve, ask, byAttr, oneByAttr, attr, text, stamp, lib } = require("../helpers/status-band");

const T = { timeout: 120000 };
const get = async (dashboard, route = "/old") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const page = async (t, where) => get(await serve(t, where.main));
const summaryOf = (element) => /<summary\b[\s\S]*?<\/summary>/.exec(element)?.[0] || "";
const agents = (where, list) => fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify(list));
const number = (words) => Number(/(\d+)/.exec(words)?.[1]);

test("the header bell and the Status band say the same count: the status file's Needs-you list", T, async (t) => {
  const where = statusProject(t);
  const html = await page(t, where);
  const want = number(text(oneByAttr(html, "data-status-box")).match(/(\d+) need you/)?.[0]); // the model's rows plus the Board's open-PR merge rows (spec value 13); the model is the floor
  assert.ok(want >= lib("story", "cli-status.js").build(where.store).model.needs.length, "every model row stays");
  const bell = number(text(oneByAttr(html, "data-needs-pill")));
  const band = number(text(oneByAttr(html, "data-status-box")).match(/(\d+) need you/)?.[0]);

  assert.ok(want > 0, "fixture: something needs the owner");
  assert.equal(bell, want, "bell");
  assert.equal(band, want, "Status band");
});

test("the bell's popover lists the same stories as the Status band's Needs you section", T, async (t) => {
  const where = statusProject(t);
  const html = await page(t, where);
  const pop = byAttr(oneByAttr(html, "data-needs-pop"), "data-need").map((row) => attr(row, "data-need")).sort();
  const band = byAttr(oneByAttr(html, "data-status-needs"), "data-status-need").map((row) => /#?(\d+)/.exec(text(row))?.[1]).sort();

  assert.deepEqual(pop, band);
  assert.ok(pop.length > 0);
});

test("a long branch chip is cut with an ellipsis and keeps its full text in its title", T, async (t) => {
  const where = statusProject(t);
  const branch = "train/a-890-merge-train-with-a-very-long-branch-name";
  where.record("4000-train", { at: stamp(60000), pid: process.pid, branch, sha: "d".repeat(7), lanes: [{ name: "unit", status: "running" }] });
  const chip = byAttr(oneByAttr(await page(t, where), "data-inflight"), "data-run-summary").find((one) => /train/.test(one));

  assert.ok(chip, "the train's chip is drawn");
  assert.ok(text(chip).length <= 40, `one short line: ${text(chip)}`);
  assert.match(text(chip), /…/, "cut with an ellipsis");
  assert.ok(attr(chip, "title").includes(branch), "the full branch on hover");
});

test("an agent chip is one unbroken word group with its full text in its title", T, async (t) => {
  const where = statusProject(t);
  agents(where, [{ role: "security-reviewer", job: "#7 Filters", since: stamp(4 * 60000), doing: "Read board.js" }]);
  const chip = byAttr(oneByAttr(await page(t, where), "data-inflight"), "data-agent-summary")[0];

  assert.equal(text(chip), "security-reviewer #7");
  assert.match(attr(chip, "title"), /^security-reviewer #7/);
});

test("more chips than fit: the first four stay, the rest sit behind a +N more chip", T, async (t) => {
  const where = statusProject(t);
  agents(where, [6, 7, 8, 5, 12, 14].map((id, at) => ({ role: "builder", job: `#${id} Story ${id}`, since: stamp((at + 1) * 60000) })));
  const flight = oneByAttr(await page(t, where), "data-inflight");
  const chips = byAttr(summaryOf(flight), "data-agent-summary").length + byAttr(summaryOf(flight), "data-run-summary").length + byAttr(summaryOf(flight), "data-idle-slot").length;
  const rest = oneByAttr(summaryOf(flight), "data-sum-rest");
  const hidden = byAttr(rest, "data-agent-summary").length + byAttr(rest, "data-run-summary").length + byAttr(rest, "data-idle-slot").length;
  const more = oneByAttr(summaryOf(flight), "data-sum-more");

  assert.ok(chips > 4, `fixture: more than four chips: ${chips}`);
  assert.equal(chips - hidden, 4, "four chips outside the rest");
  assert.equal(text(more), `+${hidden} more`);
  assert.equal(attr(more, "aria-expanded"), "false");
});

test("four chips or fewer draw no +N more chip", T, async (t) => {
  const where = statusProject(t);
  agents(where, []);
  const flight = oneByAttr(await page(t, where), "data-inflight");

  assert.equal(byAttr(summaryOf(flight), "data-sum-more").length, 0);
});

test("an agent of a merged story is not in flight, and the count follows", T, async (t) => {
  const where = statusProject(t);
  agents(where, [{ role: "builder", job: "#6 Search box", since: stamp(10 * 60000) }, { role: "builder", job: "#16 Shipped one", since: stamp(5 * 60000) }]);
  const state = lib("dashboard", "data.js").readState(where.main);
  const flight = oneByAttr(await page(t, where), "data-inflight");

  assert.deepEqual(state.agents.map((agent) => agent.story), [6]);
  assert.equal(text(oneByAttr(summaryOf(flight), "data-count", "agents")), "1 agent");
});

test("an agent with a stopped fact after its start is not in flight; a stop before its start does not hide it", T, async (t) => {
  const where = statusProject(t);
  const clone = where.store.clone();
  const fact = (story, ms, role) => lib("story", "facts.js").appendFact(where.store.factsFile, { story: `${clone}-${story}`, kind: "agent-stopped", by: "claude", data: { role } }, Date.now() - ms);
  fact(7, 60000, "reviewer");
  fact(6, 20 * 60000, "builder");
  agents(where, [{ role: "builder", job: "#6 Search box", since: stamp(10 * 60000) }, { role: "reviewer", job: "#7 Filters", since: stamp(4 * 60000) }]);
  const state = lib("dashboard", "data.js").readState(where.main);

  assert.deepEqual(state.agents.map((agent) => `${agent.role} #${agent.story}`), ["builder #6"]);
});

test("Status and In flight are one component: the same frame, label cell and counts on one line", T, async (t) => {
  const html = await page(t, statusProject(t));
  const status = oneByAttr(html, "data-status-box"), flight = oneByAttr(html, "data-inflight");

  assert.equal(byAttr(html, "data-band-box").length, 2, "both frames carry data-band-box");
  assert.equal(text(oneByAttr(summaryOf(status), "data-band-label")), "Status");
  assert.equal(text(oneByAttr(summaryOf(flight), "data-band-label")), "In flight");
  assert.ok(summaryOf(status).indexOf("data-band-label") < summaryOf(status).indexOf("Plan"), "the label comes first, then the counts");
});

test("the sidebar Checks badge counts the failed check runs and says so on hover", T, async (t) => {
  const where = statusProject(t);
  where.record("3100-red", { at: stamp(120000), pid: 1, branch: "fix/a-14-stalled", sha: "e".repeat(7), story: 14, lanes: [{ name: "unit", status: "red", seconds: 30 }] }); // #947: a red run of #7 is no row, a reviewer works on #7; #14 has no agent
  const badge = oneByAttr(await get(await serve(t, where.main), "/api/part/nav-counts"), "data-count", "checks");

  assert.equal(text(oneByAttr(badge, "data-ui", "pill")), "1");
  assert.match(attr(badge, "title"), /^1 red run$/);
});

test("one failed run: the badge says 1 red run", T, async (t) => {
  const where = statusProject(t);
  where.record("3050-red", { at: stamp(30000), pid: 1, branch: "fix/a-14-stalled", sha: "d".repeat(7), story: 14, lanes: [{ name: "unit", status: "red", seconds: 30 }] }); // #947: the fixture's own red run is of #7, where a reviewer works: no row; this one counts
  const badge = oneByAttr(await get(await serve(t, where.main), "/api/part/nav-counts"), "data-count", "checks");

  assert.equal(text(oneByAttr(badge, "data-ui", "pill")), "1");
  assert.equal(attr(badge, "title"), "1 red run");
});

test("the + Filter button keeps its F hint", T, async (t) => {
  const add = oneByAttr(await page(t, statusProject(t)), "data-add-filter");

  assert.match(text(summaryOf(add)), /^\+ Filter\s+F$/);
});

test("the Checks badge counts only red runs still open: a branch no open story holds, or a fixed branch's red run drops out; main's red run counts", T, async (t) => {
  const where = statusProject(t);
  where.record("3100-merged", { at: stamp(120000), pid: 1, branch: "feature/a-99-merged", sha: "e".repeat(7), lanes: [{ name: "unit", status: "red", seconds: 30 }] });
  where.record("3200-fixed", { at: stamp(240000), pid: 1, branch: "fix/a-14-stalled", sha: "f".repeat(7), lanes: [{ name: "unit", status: "red", seconds: 30 }] });
  where.record("3300-fixed-green", { at: stamp(180000), pid: 1, branch: "fix/a-14-stalled", sha: "a".repeat(7), lanes: [{ name: "unit", status: "green", seconds: 30 }] });
  where.record("3400-main", { at: stamp(90000), pid: 1, branch: "main", sha: "b".repeat(7), lanes: [{ name: "unit", status: "red", seconds: 30 }] });
  where.record("3500-main-old", { at: stamp(900000), pid: 1, branch: "main", sha: "c".repeat(7), lanes: [{ name: "unit", status: "red", seconds: 30 }] });
  const badge = oneByAttr(await get(await serve(t, where.main), "/api/part/nav-counts"), "data-count", "checks");

  assert.equal(text(oneByAttr(badge, "data-ui", "pill")), "1", "main's latest only (#947: fix/a-7-filters has a reviewer at work, so it is no row)");
  assert.equal(attr(badge, "title"), "1 red run");
});
