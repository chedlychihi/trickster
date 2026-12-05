// Helpers of the dashboard part 4 tests (docs/specs/dashboard-part4.md and dashboard-part4-routes.md, "Test plan"): the
// part 4 fixture on top of helpers/board3.js (its 26 stories and a stage extension `Sign-off` after Waiting merge), the
// story panel of a page, and small readers. Servers start on port 0 and are stopped by their tests.
const fs = require("node:fs");
const path = require("node:path");
const b3 = require("./board3");

const { board3, stamp, HOUR, DAY, lib } = b3;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("a tiny test picture")]);
const SIGN_OFF = [{ kind: "fact", name: "signed-off" }, { kind: "stage", name: "Sign-off", after: "merge", endsWith: "signed-off" }];
const PANEL = 27;
const CODEX = 28;
const BARE = 29; // To do, no Done when
const BRANCH = "feature/a-27-panel";
const STAGE_AT = { todo: 6 * DAY, spec: 5 * DAY, tests: 4 * DAY, building: 3 * DAY, checks: 2 * DAY, again: DAY };

/**
 * board3 plus: #27 Panel story (Build, needs text, 3 Done when lines, 5 steps: 2 done, 1 wont-do, 1 parked, 1 open;
 * details with a URL and a javascript: one, 6 stage log entries (the last by you, back to Build), 7 log entries of each
 * kind over Tests, Checks and Build (one at Tests' own `at`), a builder card with a DONE hand-off, a running check record
 * with PR 41, 2 pictures (the second with a label), a note, PR 41 decided by a fact, changed by you, agent tester);
 * #28 Codex story (Build, a Codex card, a running job, no Done when); #29 Bare idea (To do, no Done when). On hold: #15;
 * Done: #16 (PR 33).
 */
function panel4(t, { config = {} } = {}) {
  const where = board3(t, { config: { extensions: SIGN_OFF, ...config } });
  const { patch, add, dir } = where;
  add({ title: "Panel story", kind: "feature", parent: 2, milestone: "v1", tag: "ui" });
  add({ title: "Codex story", kind: "chore" });
  add({ title: "Bare idea", kind: "feature", doneWhen: [] });
  const T0 = Date.now(); // one instant: a log entry at a stage's own time is exactly that fact's time
  const at = (key, plus = 0) => new Date(T0 - (STAGE_AT[key] - plus)).toISOString();
  // the old stage log, as the facts that took the story there (Fix 7: the history is derived from facts; Spec is no stage)
  const { appendFact, stamp: stampFact } = lib("story", "facts.js");
  const { refOf } = lib("story", "clone.js");
  const fact = (kind, key, by, data = {}) => appendFact(where.store.factsFile, stampFact({ story: refOf(PANEL, where.store.clone()), kind, by, via: "hook", ts: at(key), data }), Date.parse(at(key)));
  const step = (id, text, extra = {}) => ({ id, text, done: false, at: at("spec"), addedAt: at("spec"), serves: 1, ...extra });
  const resolved = (kind, by, extra = {}) => ({ kind, by, at: at("checks"), ...extra });
  const steps = [
    step(1, "Write the head", { done: true, doneBy: "builder", doneAt: at("building", HOUR), resolution: resolved("done", "builder") }),
    step(2, "Draw the chips", { done: true, doneBy: "you", doneAt: at("checks", HOUR), resolution: resolved("done", "you") }),
    step(3, "Old idea", { done: true, doneBy: "you", doneAt: at("checks"), resolution: resolved("wont-do", "you", { reason: "Not needed" }) }),
    step(4, "Later thing", { resolution: resolved("parked", "you", { until: "2099-02-03" }) }),
    step(5, "Open step", { details: "The longer words of the open step" })];
  const log = [
    { at: at("tests"), by: "claude", kind: "decision", text: "Tests at the stage's own time" },
    { at: at("tests", HOUR), by: "test-writer", kind: "report", text: "Failing tests written\nthe folded rest" },
    { at: at("tests", 2 * HOUR), by: "you", kind: "note", text: "A note in Tests" },
    { at: at("checks", HOUR), by: "reviewer", kind: "later", text: "Later: tidy the CSS" },
    { at: at("checks", 2 * HOUR), by: "claude", kind: "moved-in", text: "Moved in from #5" },
    { at: at("again", HOUR), by: "claude", kind: "decision", text: `See https://example.com/x and PR #41, story #6 on ${BRANCH} and javascript:alert(1)` },
    { at: at("again", 2 * HOUR), by: "builder", kind: "report", text: "Built the panel" }];
  const { savePicture } = lib("story", "pictures.js");
  const pictures = [savePicture(dir, { type: "image/png", data: PNG }).path, savePicture(dir, { type: "image/png", data: PNG }).path];
  patch(PANEL, {
    steps, nextStep: 6, log, size: "M", needs: "Which colour for the pill?\nThe second line",
    doneWhen: ["The panel draws every section", "Each action has its toast", "Nothing typed is lost"],
    details: "Spec at https://example.com/spec\nrun javascript:alert(1) never", link: { branch: BRANCH, pr: 41 },
    changedByYou: true, note: { text: "Check the colours", at: stamp(3 * HOUR) },
    pictures: [{ path: pictures[0], by: "you" }, { path: pictures[1], by: "claude", label: "Mockup" }], touchedAt: stamp(HOUR) });
  patch(CODEX, { doneWhen: [], link: { branch: "chore/a-28-codex" } });
  fact("tests-written", "tests", "test-writer");
  fact("agent-started", "building", "builder", { role: "builder" });
  fact("built", "checks", "claude");
  fact("fixes", "again", "you");
  where.move(PANEL, "building", { branch: BRANCH }); // PR 41 stays in its link: no open PR row in the view, so it is no Waiting merge
  where.move(CODEX, "building", { branch: "chore/a-28-codex" });
  const cards = lib("story", "cards.js");
  cards.saveCard(dir, PANEL, "## Problem\nThe panel card text", { for: "builder" });
  cards.saveCard(dir, CODEX, "## Problem\nThe Codex card text", { for: "codex" });
  fs.mkdirSync(path.join(dir, "handoffs"), { recursive: true });
  fs.writeFileSync(path.join(dir, "handoffs", `${PANEL}.json`), JSON.stringify({ id: PANEL, status: "DONE", branch: BRANCH, worktree: dir, prBody: dir, tests: "163/163", at: stamp(5 * HOUR) }));
  fs.writeFileSync(path.join(dir, "codex", `${CODEX}.json`), JSON.stringify({ id: CODEX, branch: "chore/a-28-codex", worktree: "wt", state: "running" }));
  where.record("5000-panel", { at: stamp(4 * 60000), pid: process.pid, branch: BRANCH, sha: "d".repeat(7), pr: 41, story: PANEL,
    lanes: [{ name: "unit", status: "green", seconds: 60 }, { name: "docs", status: "running", startedAt: stamp(60000) }] });
  const agents = JSON.parse(fs.readFileSync(path.join(dir, "agents-active.json"), "utf8"));
  fs.writeFileSync(path.join(dir, "agents-active.json"), JSON.stringify([...agents, { role: "tester", job: `#${PANEL} Panel story`, since: stamp(60000), doing: "Read panel.js" }]));
  return { ...where, pictures, item: (id) => where.store.read().items.find((one) => one.id === id) };
}

/** The story page's panel part (`panel-<id>`) */
const panelOf = (page, id) => b3.part(page, `panel-${id}`);
/** The story page of #id → its whole HTML (200 asserted by the caller through the status) */
const storyPage = async (dashboard, id) => (await b3.ask(dashboard, `/story/${id}`)).body;
/** The section of a panel opened by `open` (a RegExp source), any tag */
const section = (panel, open, tag = "section") => b3.first(panel, open, tag);
/** The head's chips in order (#406 part 5): ui chips before the stepper, a PR link standing alone counts as one, the kind chip is left out */
function chipTexts(panel) {
  const head = panel.slice(0, Math.max(0, panel.indexOf("data-stepper")));
  const found = [];
  for (const family of ["chip", "pr-link"]) for (const one of b3.byAttr(head, "data-ui", family)) if (!/^kind-/.test(b3.attr(one, "data-tone") || "")) found.push([head.indexOf(one), one]);
  found.sort((a, b) => a[0] - b[0]);
  return found.filter(([at], i) => !found.slice(0, i).some(([from, one]) => at >= from && at < from + one.length)).map(([, one]) => one);
}

module.exports = { ...b3, panel4, panelOf, storyPage, section, chipTexts, PNG, PANEL, CODEX, BARE, BRANCH, STAGE_AT, SIGN_OFF, HOUR, DAY };
