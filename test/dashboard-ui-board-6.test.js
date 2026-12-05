// #406 part 6 adoption on the Board (docs/specs/dashboard-components.md, Parts 6; targets 1, 2, 10, 14): the In flight frame and fold, the
// AGENTS and RUNNING CHECKS sections, the peek's Details section and its Estimate / Technical folds, the needs popover, the header's
// Display / Hand-off / Plan menus and the popover's calm empty line are ui components. New file: no test reads these sites' ui markup.
// Read by data-ui and data-<param>; the old hooks (data-inflight, data-agents, data-needs-pop, ...) sit on the component (its `data`).
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, byAttr, oneByAttr, attr, text, startTag } = require("./helpers/board3");
const { project, minimalConfig } = require("./helpers/project");
const { panel4, panelOf, storyPage, PANEL } = require("./helpers/panel4");

const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const sections = (html, look) => byAttr(html, "data-ui", "section").filter((one) => attr(one, "data-look") === look);

test("In flight: the band is a ui fold, open, titled In flight, framed by a box section", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const fold = oneByAttr(page, "data-inflight");
  assert.equal(attr(fold, "data-ui"), "fold");
  assert.match(startTag(fold, "^<[^>]*>"), /^<details\b[^>]*\sopen(?=[\s>=])/, "open by default");
  assert.match(text(/<summary\b[\s\S]*?<\/summary>/.exec(fold)?.[0] || ""), /\bIn flight\b/);
  const frames = sections(page, "box").filter((box) => box.includes(fold) || fold.includes(box));
  assert.ok(frames.length, "a box section frames (or fills) the fold");
});

test("In flight: AGENTS is a rule section with its count, keeping its agent rows", async (t) => {
  const agents = oneByAttr(await get(await serve(t, board3(t).main)), "data-agents");
  assert.deepEqual([attr(agents, "data-ui"), attr(agents, "data-look")], ["section", "rule"]);
  assert.match(text(agents), /^Agents[^\w]*2\b/i);
  assert.equal(byAttr(agents, "data-agent-row").length, 2);
});

test("In flight: RUNNING CHECKS is a rule section holding the running check rows, with their count", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const rows = byAttr(page, "data-check-running");
  assert.ok(rows.length, "the fixture has a running check");
  const own = sections(page, "rule").filter((one) => /^Running checks\b/i.test(text(one)));
  assert.equal(own.length, 1, "one Running checks section");
  assert.equal(byAttr(own[0], "data-check-running").length, rows.length, "it holds every running check row");
  assert.match(text(own[0]), new RegExp(String.raw`^Running checks[^\w]*${rows.length}\b`, "i"));
});

test("the needs popover is a pop menu holding the needs pill and its rows", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const menus = byAttr(page, "data-ui", "menu").filter((one) => attr(one, "data-look") === "pop");
  assert.equal(menus.length, 1, "one pop menu on the page");
  assert.ok(menus[0].includes("data-needs-pill") && menus[0].includes("data-needs-pop"), "the pill and the popover are in it");
  assert.ok(byAttr(menus[0], "data-need").length >= 3, "its need rows");
});

test("the header's Display, Hand-off and Plan are menu-look ui menus keeping their hooks", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  for (const hook of ["data-display", "data-session", "data-plan"]) {
    const one = oneByAttr(page, hook);
    assert.deepEqual([attr(one, "data-ui"), attr(one, "data-look")], ["menu", "menu"], hook);
  }
  assert.ok(oneByAttr(page, "data-display").includes('name="group"'), "Display keeps its radios");
});

test("the needs popover with nothing to answer draws its calm empty line inside a section", async (t) => {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
  const popover = await get(await serve(t, where.main), "/api/part/top-needs");
  assert.equal(byAttr(popover, "data-need").length, 0, "no need rows");
  assert.ok(byAttr(popover, "data-ui", "section").some((one) => /Nothing waits on you/.test(text(one))), "the empty line is a section's");
});

test("the peek: Details is a rule section keeping its text; Estimate and Technical details are shut ui folds", async (t) => {
  const where = panel4(t);
  const dashboard = await serve(t, where.main);
  const panel = panelOf(await storyPage(dashboard, PANEL), PANEL);
  const details = oneByAttr(panel, "data-details");
  assert.deepEqual([attr(details, "data-ui"), attr(details, "data-look")], ["section", "rule"]);
  assert.match(text(details), /^Details\b[\s\S]*Spec at https:\/\/example\.com\/spec/);
  for (const hook of ["data-estimate", "data-technical"]) {
    const fold = oneByAttr(panel, hook);
    assert.equal(attr(fold, "data-ui"), "fold", hook);
    assert.doesNotMatch(startTag(fold, "^<[^>]*>"), /\sopen(?=[\s>=])/, `${hook} is folded`);
  }
});
