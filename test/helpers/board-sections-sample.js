// The projects and page tools of the sections-and-kanban tests (docs/specs/board-sections.md, #965). Over project.js, dashboard-live.js
// and new-page.js. A folder with spaces and non-ASCII letters; GitHub is a small fake gh of its own.
//   THE HOOKS the page tests read (the spec names none: the builder gives the page these):
//   sections  <details data-section="needs|checks|agents|plan|reports"> with a <summary>
//   plan      [data-list="needs|drift|now|done|detours|next|loose|later|hold|tracks"]; a story line is [data-line="<id>"] ([data-line=""]: no story)
//   foot      [data-list-foot], inside its list or column
//   agents    [data-agent="<id>"] a card, [data-agent-step] one commit; checks: [data-check="<id>"] a row, its title link first
//   columns   [data-columns] [data-column="inbox|todo|..."], [data-column-head], [data-group="next|loose|later|hold"], an idea [data-idea="<id>"]; the stage line nav[aria-label="Stages"] button[aria-label="Checks, 3 stories, 1 red"]
//   card      [data-card="<id>"] with data-tone="work|red|quiet" (none: no attribute), its title link a[href="/story/<id>"];
//             [data-card-parts] is the Parts row (a control), [data-part-row="<id>"] an opened part
//   quick     [data-look] role="dialog"; keys are keydown on the focused element or the document
//   opening   the column the row opens on is brought into view with scrollIntoView
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { project, minimalConfig } = require("./project");
const { drawLine, lib, serve, ask, json, sleep, EVIL } = require("./dashboard-live");
const { openPage } = require("./new-page");
const { legacyMove } = require("./stage-moves");
const { put } = require("./status-band");
require("./fake-dom").Element.prototype.focus = function focus() { this.ownerDocument.activeElement = this; }; // the focus is asked about (Quick look)

const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
const words = (el) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** An empty project and the writes a test needs; `server()` starts its dashboard */
function world(t, { config = {} } = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" }, ...config }) });
  const { openStore } = lib("story", "store.js"), { addStory } = lib("story", "stories.js");
  const store = openStore(where.main);
  const w = { ...where, store, dir: store.dir };
  const change = (apply) => {
    const done = store.change((list) => ({ status: 200, list: apply(list) }), { why: "fixture", placement: { agent: false } });
    assert.equal(done.status, 200, `fixture: ${done.error}`);
  };
  w.add = (title, fields = {}) => store.change((list) => addStory(list, { title, kind: "feature", details: "Why and what", doneWhen: ["x"], ...fields }, { by: "you" }), { placement: { agent: false } }).item.id;
  w.patch = (id, fields) => change((list) => ({ ...list, items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) }));
  /** `ids` above the line, in this order */
  w.line = (ids, more = {}) => drawLine(store, ids, { name: "Night", goal: "Ship it", at: ago(120), ...more });
  w.move = (id, stage, fields) => legacyMove(store, id, stage, fields);
  w.finish = (id, minutes = 5, pr = 100 + id) => w.patch(id, { doneAt: ago(minutes), resolution: { kind: "done", merged: true, pr, by: "merge", at: ago(minutes) } });
  w.fact = (id, kind, data = {}, minutes = 1) => {
    const { appendFact, stamp } = lib("story", "facts.js"), { refOf } = lib("story", "clone.js");
    appendFact(store.factsFile, stamp({ story: refOf(id, store.clone()), kind, by: "hook", via: "hook", ts: ago(minutes), data }), Date.now() - minutes * 60000);
  };
  w.view = (more) => lib("story", "view.js").writeView(w.dir, { at: ago(0), prs: {}, branches: {}, ...more });
  w.write = (name, value) => { const file = path.join(w.dir, ...name.split("/")); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value)); };
  w.agents = (list) => w.write("agents-active.json", list);
  w.check = (name, record) => w.write(`checks/${name}.json`, { at: ago(2), lanes: [{ name: "unit", status: "green", seconds: 3 }], ...record });
  /** A branch with one empty commit a message, ahead of main → its head sha */
  w.branch = (name, messages = ["work"]) => {
    where.git("checkout", "-q", "-b", name);
    for (const message of messages) where.git("commit", "-q", "--allow-empty", "-m", message);
    const sha = String(where.git("rev-parse", "HEAD")).trim();
    where.git("checkout", "-q", "main");
    return sha;
  };
  w.track = (name, ...ids) => {
    const tracks = lib("story", "tracks.js");
    const done = tracks.write(store, (plan, list) => tracks.VERBS.add({ words: [name, ...ids], direction: "go", now: Date.now() }, plan, list));
    assert.ok(!done.error && !done.stateError, `fixture: track ${name}: ${done.error}`);
  };
  w.doc = (rel, minutes = 10) => put(w.main, rel, `# ${path.basename(rel, ".md")}\n\nText.\n`, minutes);
  w.server = (options) => serve(t, w.main, options);
  return w;
}

const FAKE = `const fs = require("node:fs"), path = require("node:path"), args = process.argv.slice(2), here = (name) => path.join(__dirname, name);
fs.appendFileSync(here("calls"), JSON.stringify(args) + "\\n");
const one = () => JSON.parse(fs.readFileSync(here("prs.json"))).find((pr) => String(pr.number) === args[2]);
if (args[0] === "pr" && (args[1] === "view" || args[1] === "diff")) {
  const found = one(); // a PR without \`files\`: they cannot be read
  if (!found || !found.files || fs.existsSync(here("down"))) process.exitCode = 1;
  else process.stdout.write(args[1] === "diff" ? found.files.map((file) => file.path).join("\\n") : JSON.stringify(found));
}
else if (args[0] === "pr" && args[1] === "list") { if (fs.existsSync(here("down"))) process.exitCode = 1; else process.stdout.write(fs.readFileSync(here("prs.json"))); }
else if (args[0] === "run" && args[1] === "view") process.stdout.write(fs.readFileSync(here("log.txt")));
`;
/** GitHub for `w`: origin names github.com, `prs` is what `pr list` answers → { set(prs), down(), calls() } */
function github(t, w, prs, log = "") {
  const dir = path.join(w.dir, "fake gh");
  fs.mkdirSync(dir, { recursive: true });
  const file = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  file("gh.js", FAKE); if (log !== null) file("log.txt", log);file("prs.json", JSON.stringify(prs));
  w.git("config", "remote.origin.url", "https://github.com/o/shop.git");
  const before = process.env.TRICKSTER_GH;
  process.env.TRICKSTER_GH = path.join(dir, "gh.js");
  t.after(() => { if (before === undefined) delete process.env.TRICKSTER_GH; else process.env.TRICKSTER_GH = before; });
  return { set: (next) => file("prs.json", JSON.stringify(next)), down: () => file("down", "1"),
    calls: () => (fs.existsSync(path.join(dir, "calls")) ? fs.readFileSync(path.join(dir, "calls"), "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []) };
}
/** One PR as `gh pr list` gives it; checks: [[name, "SUCCESS" | "FAILURE" | "" (running)]]; `files`: its changed paths (none: not read) */
const pr = (number, branch, checks, files) => ({ ...(files ? { files: files.map((path) => ({ path, additions: 1, deletions: 0 })) } : {}), number, headRefName: branch, isDraft: false, statusCheckRollup: checks.map(([name, conclusion], at) => ({ __typename: "CheckRun", name, workflowName: "ci",
  status: conclusion ? "COMPLETED" : "IN_PROGRESS", conclusion, startedAt: ago(5), completedAt: conclusion ? ago(1) : null, detailsUrl: `https://github.com/o/shop/actions/runs/${number}/job/${number}${at}` })) });

/** Polls until `get()` is truthy → that value */
async function poll(get, what, ms = 8000) {
  for (let waited = 0; waited <= ms; waited += 50) { const got = await get(); if (got) return got; await sleep(50); }
  assert.fail(`gave up waiting for ${what}`);
}
const stateOf = async (dashboard) => json(await ask(dashboard, "/api/state"));
const planOf = async (dashboard) => json(await ask(dashboard, "/api/plan"));
/** The one record a story of /api/state */
async function views(dashboard) {
  const state = await stateOf(dashboard);
  assert.ok(state.views, "/api/state has no `views`: the one record a story is not built");
  return state.views;
}

/** The Board, opened and drawn */
async function open(t, dashboard, { storage = new Map(), address = "/new" } = {}) {
  const page = await openPage(t, dashboard, address, { storage });
  await page.until(() => page.$("[data-columns]"), 6000, "the Board");
  return page;
}
const need = (page, sel) => { const el = page.$(sel); assert.ok(el, `${sel} is not on the page`); return el; };
/** Opens a section the way a click on its head does, and waits for `inside` */
async function section(page, name, inside) {
  const el = need(page, `[data-section="${name}"]`);
  if (!el.hasAttribute("open")) el.querySelector("summary").click();
  if (inside) await page.until(() => page.$(`[data-section="${name}"] ${inside}`), 6000, `${inside} in the ${name} section`);
  return page.$(`[data-section="${name}"]`);
}
/** A key pressed with `el` focused: the element, the document's own listeners, then the window's */
function press(page, el, key) {
  const event = Object.assign(new page.doc.defaultView.Event("keydown", { bubbles: true, cancelable: true }), { key, code: key === " " ? "Space" : key, shiftKey: false });
  el.dispatchEvent(event);
  if (!event.stopped) page.doc.defaultView.dispatchEvent(event);
  return event;
}
const point = (page, el) => { for (const type of ["pointerover", "pointerenter", "mouseenter"]) el.dispatchEvent(new page.doc.defaultView.Event(type, { bubbles: type === "pointerover" })); };
const lines = (page, list) => page.$$(`[data-list="${list}"] [data-line]`).map((el) => Number(el.getAttribute("data-line")));
const cards = (page, column) => page.$$(`[data-column="${column}"] [data-card]`).map((el) => Number(el.getAttribute("data-card")));

module.exports = { world, github, pr, poll, ago, words, stateOf, planOf, views, open, need, section, press, point, lines, cards, lib, ask, json, EVIL };
