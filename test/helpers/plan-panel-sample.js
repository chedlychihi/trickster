// The stories and the page's small tools of the Plan panel's columns and tiles tests (docs/specs/plan-panel.md, parts B to D, #1096):
// over fixture() of dashboard-live.js (1 Cart total, 2 a title that is markup and a question, 3 Search page, 4 Release notes).
const fs = require("node:fs");
const path = require("node:path");
const { fixture, board, serve, patch, add, ago, ask, json, words, legacyMove } = require("./new-board-sample");
const { openPlan, writePlan, track } = require("./new-plan-sample");

const DAY = 86400000;

/** The fixture without its Codex job and, unless `check`, its red check */
function bare(t, { check = false } = {}) {
  const where = fixture(t);
  if (!check) fs.rmSync(path.join(where.dir, "checks"), { recursive: true, force: true });
  fs.rmSync(path.join(where.dir, "codex", "1.json"));
  return where;
}
/** An owner filing in no track, with a description (no "no description" gap); `fields` are patched on it */
function make(where, title, fields = {}) {
  const file = path.join(where.dir, "plan.json");
  const stored = () => (fs.existsSync(file) ? planFile(where) : null);
  const into = stored()?.tracks.find((one) => !one.retiredAt)?.id; // with an active track a filing needs one: filed there, then taken out
  const { id } = add(where, { title, kind: "feature" }, into, true);
  const plan = stored();
  if (plan) writePlan(where, { ...plan, tracks: plan.tracks.map((one) => ({ ...one, stories: one.stories.filter((story) => story !== id) })) });
  patch(where, id, { details: "Why and what", ...fields });
  return id;
}
const feature = (where, title, fields = {}) => make(where, title, { level: "main", feature: true, ...fields });
/** A finished story: how it ended, when, and its PR */
function finish(where, id, { kind = "done", pr, at = ago(1000) } = {}) {
  legacyMove(where.store, id, "done");
  patch(where, id, { doneAt: at, resolution: { kind, ...(pr ? { merged: true, pr } : {}), by: "merge", at } });
}
/** An open batch over `ids`, started `age` ms ago */
function openBatch(where, ids, { changes = [], age = 2 * DAY } = {}) {
  const result = where.store.change((list) => ({ status: 200, list: { ...list, batch: { name: "Night", goal: "Ship the panel", ids, at: ago(age), changes } } }), { why: "fixture" });
  if (result.error) throw new Error(`fixture: ${result.error}`);
}
const planFile = (where) => JSON.parse(fs.readFileSync(path.join(where.dir, "plan.json"), "utf8"));

/** The Board with the Plan opened and `wait` drawn */
async function opened(t, where, wait = "[data-plan-goal]") {
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard);
  await page.until(() => page.$('[data-strip="plan"] summary'), 6000, "a Plan row that opens");
  openPlan(page);
  await page.until(() => page.$(wait), 6000, `${wait} in the open Plan`);
  return { dashboard, page };
}
const planOf = async (dashboard) => json(await ask(dashboard, "/api/plan"));
/** The step row that carries the story's number */
const stepOf = (page, id) => [...page.$$("[data-plan-step]")].find((el) => new RegExp(`#${id}(?!\\d)`).test(words(el)));
/** The head of a section, as its words */
const headOf = (page, place) => words(page.$(`${place} [data-head]`));
const titled = (el, text) => Boolean(el) && [el, ...el.querySelectorAll("[title]")].some((one) => one.getAttribute("title") === text);
const TITLE = "A very long technical name for a story that goes on and on and on past sixty characters";
const step = (n, story, text, done = false) => ({ n, text, story, pr: null, state: "", done });
/** Three planned features (sub-stories, part steps, a PR and a long title) and a typed step without a story */
function stepSample(t) {
  const where = bare(t);
  const subs = feature(where, "Feature with sub-stories"), steps = feature(where, "Feature with part steps"), single = feature(where, TITLE);
  finish(where, make(where, "Merged part", { parent: subs }), { pr: 500 });
  make(where, "Open part", { parent: subs });
  const part = (n, done) => ({ id: n, type: "task", text: `Part ${"AB"[n - 1]}: piece ${n}`, done, at: ago(1000), addedAt: ago(1000) });
  patch(where, steps, { steps: [part(1, true), part(2, false)], nextStep: 3 });
  patch(where, single, { short: "Long one", link: { branch: "feature/a-long", pr: 413 } });
  openBatch(where, [subs, steps, single]);
  writePlan(where, { goal: { batch: "Night", next: 2, steps: [step(1, null, "Call the host")] } });
  return { where, subs, steps, single };
}

/** The smallest element under `box` that says `text` and holds a link or button whose words are `control` */
function rowWith(box, text, control) {
  const has = (el) => !control || [...el.querySelectorAll("a, button")].some((one) => words(one) === control);
  return [...(box?.querySelectorAll("*") || [])].filter((el) => text.test(words(el)) && has(el)).sort((a, b) => words(a).length - words(b).length)[0];
}

module.exports = { TITLE, step, stepSample, bare, make, feature, finish, openBatch, planFile, opened, planOf, stepOf, headOf, titled, rowWith, openPlan, writePlan, track, DAY };
