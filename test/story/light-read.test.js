// Journey light-read (docs/specs/keep-light.md, values 5 to 7, #1175): the dashboard and the spec parts read an archived story
// whole. `trickster cleanup` is the run that archives.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, projectTemplate } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const template = projectTemplate();
test.after(() => { template.check(); template.dispose(); });

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const story = (id, more = {}) => ({
  id, title: `Story ${id}`, kind: "feature", level: "story", details: `DETAILS-${id} first sentence. SECOND-${id}`,
  steps: [{ id: 1, type: "task", text: `STEP-${id}`, done: true }], nextStep: 2, log: [], doneWhen: [], order: id, by: "claude",
  addedAt: ago(22), updatedAt: ago(20), touchedAt: ago(20), doneAt: ago(20), resolution: { kind: "done", by: "claude", at: ago(20) }, ...more,
});

/** A project with `items` archived */
function fixture(t, items) {
  const p = template.copy(t);
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state);
  const file = path.join(state, "stories.json");
  fs.writeFileSync(file, JSON.stringify({ version: 3, next: 100, items, foreign: [] }));
  const ok = (...args) => {
    const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(done.status, 0, `${args.join(" ")}: ${done.stdout}${done.stderr}`);
  };
  ok("cleanup");
  const row = (id) => JSON.parse(fs.readFileSync(file, "utf8")).items.find((one) => one.id === id);
  assert.ok(row(items.at(-1).id).archived, "fixture: archived");
  return { ...p, state, ok, row, store: () => lib("story", "store.js").openStore(p.main) };
}
const served = async (t, p) => {
  const { serve, ask, json } = require("../helpers/dashboard-live");
  const dashboard = await serve(t, p.main);
  return async (url) => json(await ask(dashboard, url));
};

test("an archived story's Edit gives the old details back for Undo, and its row keeps the first sentence and the step count", { timeout: 120000 }, async (t) => {
  const p = fixture(t, [story(1)]);
  const listed = await (await served(t, p))("/api/find?q=1"); // a finished story's row (#1194: the section's rows carry no first sentence)
  assert.match(listed.rows[0].about, /DETAILS-1 first sentence/);
  assert.deepEqual(listed.rows[0].progress, { done: 1, all: 1 });
  const edited = lib("dashboard", "actions-panel.js").panelAction(p.store(), ["api", "stories", "1", "edit"], { fields: { details: "NEW-DETAILS" }, expect: p.row(1).updatedAt }, Date.now());
  assert.match(edited.body.before?.details ?? JSON.stringify(edited.body), /SECOND-1/, "the Undo holds the old text");
});

test("a story window whose archived line is gone says so", { timeout: 120000 }, async (t) => {
  const p = fixture(t, [story(1)]);
  fs.rmSync(path.join(p.state, "archive.jsonl"));
  fs.rmSync(path.join(p.state, "backups", "archive.jsonl"));
  assert.equal((await (await served(t, p))("/api/state/story/1")).textMissing, "archived text not found");
});

test("a spec agreed again on a reopened story does not make its archived done line twice", { timeout: 120000 }, (t) => {
  const key = "docs/specs/x.md";
  const p = fixture(t, [story(1, { doneWhen: ["x"], steps: [{ id: 1, type: "task", text: "Part A: first", done: true, serves: 1 }] })]);
  p.ok("story", "reopen", "1", "one more thing");
  const store = p.store();
  const made = lib("story", "spec-parts.js").steps(store, store.read().items.find((one) => one.id === 1), { text: "# Spec (#1)\n\n## Parts\n\n| Part | One concern | Build items |\n|---|---|---|\n| A | first | 1 |\n| B | the second half | 1 |\n" });
  assert.deepEqual([made.error, made.created], [undefined, ["B"]]);
  assert.deepEqual(store.read().items.find((one) => one.id === 1).steps.map((step) => [step.text, step.done]), [["Part A: first", true], ["Part B: the second half", false]]);
});
