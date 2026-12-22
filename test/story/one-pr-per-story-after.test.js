// One branch and one PR per main story (docs/specs/one-pr-per-story.md, story #1164), journey one-pr-per-story, what a story with part steps does
// after the agreeing run: the merge ticks its part steps (R6), its row reads `parts n/m done` and the plan, track and next-list counts see one
// story (R5), a night run never holds it as too big by its total items (R5, Spec value 6), the texts name one PR (R10).
// Steps and split: one-pr-per-story.test.js; reopen and links: one-pr-per-story-reopen.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { inbox, line, story } = require("../helpers/inbox-work");
const { simplify } = require("../helpers/simplify");
const { ROOT, project, minimalConfig, saveCopy } = require("../helpers/project");
const { makeStep, stepCount } = require("../../scripts/story/steps");
const { openStore } = require("../../scripts/story/store");
const { SECTIONS } = require("../../scripts/story/cards");

const NOW = Date.parse("2026-12-01T09:00:00Z");
const part = (id, letter, concern, done = false) => makeStep(id, `Part ${letter}: ${concern}`, { now: NOW, serves: 1, done });
const PARTS = [part(1, "A", "Reopen", true), part(2, "B", "Children made"), part(3, "C", "Parent stage")];

test("one-pr-per-story: the merge ticks the part steps left open and asks nothing about them", { timeout: 300000 }, (t) => {
  const p = inbox(t, [story(1, { kind: "feature", title: "Cart totals", link: { pr: 101, branch: "feature/x" }, steps: PARTS, nextStep: 4 })],
    { facts: [line("1", "pr", { pr: 101 })], view: { prs: { 101: { state: "MERGED", branch: "feature/x" } } } });
  assert.equal(p.store().record({ story: "1", kind: "merged", by: "trickster", data: { pr: 101 } }).status, 200);
  const done = p.item(1);
  assert.equal(p.stage(1), "done");
  assert.deepEqual(done.steps.map((step) => step.done), [true, true, true], "parts B and C are closed done by the merge");
  assert.equal(done.log.filter((entry) => entry.type === "proposal").length, 0, "no question for part steps");
});

test("one-pr-per-story: the merge asks only about the open steps that are no part step", { timeout: 300000 }, (t) => {
  const other = makeStep(4, "Try a cache for totals", { now: NOW, serves: 1 });
  const p = inbox(t, [story(1, { kind: "feature", title: "Cart totals", link: { pr: 101, branch: "feature/x" }, steps: [...PARTS, other], nextStep: 5 })],
    { facts: [line("1", "pr", { pr: 101 })], view: { prs: { 101: { state: "MERGED", branch: "feature/x" } } } });
  assert.equal(p.store().record({ story: "1", kind: "merged", by: "trickster", data: { pr: 101 } }).status, 200);
  const done = p.item(1);
  assert.deepEqual(done.steps.map((step) => step.done), [true, true, true, false], "only the part steps are ticked");
  const asks = done.log.filter((entry) => entry.type === "proposal");
  assert.equal(asks.length, 1);
  assert.match(asks[0].text, /Try a cache for totals/);
  assert.doesNotMatch(asks[0].text, /Part [BC]:/);
});

/** a project whose track `alpha` holds story #1 (3 part steps, A done) and #2 (plain), as plan.json */
function tracked(t) {
  const p = simplify(t);
  p.seed([story(1, { title: "Cart totals", link: { branch: "feature/x" }, steps: PARTS, nextStep: 4 }), story(2, { title: "Other work" })]);
  p.view({ branches: { "feature/x": { ahead: 1 } } });
  fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, needs: [], tracks: [{ id: "alpha", name: "alpha", direction: "Why alpha", stories: [1, 2], retiredAt: null }] }, null, 2));
  return p;
}

test("one-pr-per-story: a story with part steps is one row reading `parts 1/3 done`, in its track and in the plan's steps", { timeout: 300000 }, (t) => {
  const p = tracked(t);
  const model = require("../../scripts/story/cli-status").build(openStore(p.main), { modelOnly: true }).model;
  const rows = model.tracks[0].rows;
  assert.deepEqual(rows.map((row) => row.id), [1, 2], "one row per story");
  assert.equal(rows.find((row) => row.id === 1).parts, "parts 1/3 done");
  assert.ok(!rows.find((row) => row.id === 2).parts, "a plain story has none");
  assert.match(model.goal.steps.find((step) => step.story === 1).text, /parts 1\/3 done/);
  assert.deepEqual(stepCount(p.item(1).steps), { done: 1, total: 3 }, "the step count still counts every step");
});

test("one-pr-per-story: the next list counts a story with part steps once", { timeout: 300000 }, (t) => {
  const p = tracked(t);
  p.patch(1, { link: null });
  const lines = p.ok("next-list").split("\n").filter(Boolean);
  assert.equal(lines.filter((one) => /#1\b/.test(one)).length, 1, lines.join("\n"));
  const text = p.ok("status", "--no-file");
  assert.match(text, /\(#1\)[^\n]*parts 1\/3 done/);
  assert.doesNotMatch(text, /parts \d\/\d merged/, "no child, no merged count");
});

/** a project with chore stories #1 (3 part steps) and #2; the night-sized setup of test/story/night-sized.test.js */
function night(t) {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
  saveCopy(p.main);
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  const env = { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") };
  delete env.TRICKSTER_AGENT;
  p.cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, env, encoding: "utf8", windowsHide: true, timeout: 60000 });
  for (const title of ["Chore one", "Chore two"]) assert.equal(p.cli("story", "add", title, "--kind", "chore", "--size", "S").status, 0);
  const file = path.join(p.main, ".trickster", "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  Object.assign(list.items.find((one) => one.id === 1), { doneWhen: ["it works"], steps: PARTS, nextStep: 4 });
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  p.save = (items) => {
    const card = path.join(p.dir, `card-${items}.md`);
    fs.writeFileSync(card, SECTIONS.map((name) => `## ${name}\n${name === "Build" ? Array.from({ length: items }, (_, at) => `- build item ${at + 1}`).join("\n") : name === "Files" ? "- `src/night.js`" : `Job ${name}`}`).join("\n\n"));
    return p.cli("story", "card", "save", "1", card);
  };
  return p;
}

test("one-pr-per-story: a card with 6 Build items on a story with part steps is not too big for a night", { timeout: 300000 }, (t) => {
  const p = night(t);
  const saved = p.save(6);
  assert.equal(saved.status, 0, `${saved.stdout}${saved.stderr}`);
  assert.doesNotMatch(saved.stdout, /too big for a night/);
  assert.doesNotMatch(p.cli("story", "orchestrate").stdout, /left out: too big for a night/);
});

test("one-pr-per-story: the texts name one PR for a story with parts, the split only as the owner's yes", { timeout: 300000 }, () => {
  const read = (...names) => fs.readFileSync(path.join(ROOT, ...names), "utf8");
  assert.doesNotMatch(read("skills", "orchestrate", "plan.md"), /one branch and PR per part/);
  const [spec, skill] = [read("rules", "feature-spec.md"), read("skills", "feature-build", "SKILL.md")];
  assert.ok(spec.includes("--split") || skill.includes("--split"), "the owner's yes to a split is named");
  assert.ok(Buffer.byteLength(spec) <= 15757 + 400 && Buffer.byteLength(skill) <= 7067 + 400, "net-zero size: at most 400 bytes more (doc-growth)");
  assert.ok(fs.existsSync(path.join(ROOT, "docs", "changes", "1164-one-pr-per-story.md")), "the changes note");
});
