// Journey lessons-close (#689, docs/specs/stories-stay-true.md value 7): only an open lesson (a `correction`) keeps a story
// out of the archive; a lesson is numbered and closes with its home or a reason; a ship that changes a playbook names the
// open ones. Throwaway projects, a fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { intake } = require("../helpers/retro-intake");
const { shipping } = require("../helpers/ship");
const { ago, aged, seed, refusedSaying } = require("../helpers/points");
const { ROOT } = require("../helpers/project");

const T = { timeout: 240000 };
const entry = (signal, subject) => ({ type: "retro", kind: "retro", by: "claude", at: ago(30), signal, subject, text: `cause of ${subject}`, evidence: "é", count: 1, lastAt: ago(30) });
const automatic = Array.from({ length: 50 }, (_, at) => entry("red-check", `lane ${at}`));
const lessons = (p, id) => p.item(id).log.filter((one) => one.type === "retro" && one.signal === "correction");

test("a story with automatic entries is archived; an open lesson holds it until it is closed with its home", T, (t) => {
  const done = { doneAt: ago(20), resolution: { kind: "done", by: "claude", at: ago(20) } };
  const p = seed(intake(t), [aged(1, [], 25, { ...done, log: automatic }), aged(2, [], 25, { ...done, log: [...automatic, entry("correction", "ask first")] })]);
  fs.writeFileSync(path.join(p.main, "playbook é.md"), "- ask first\n");
  p.git("add", "playbook é.md");
  p.git("commit", "-q", "-m", "playbook");
  const cleanup = () => {
    const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "cleanup"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env } });
    assert.equal(run.status, 0, run.stdout + run.stderr);
  };
  cleanup();
  assert.ok(p.item(1).archived, "50 automatic entries do not hold a story");
  assert.ok(!p.item(2).archived, "its open lesson holds it");

  const before = fs.readFileSync(p.pointsFile, "utf8");
  refusedSaying(p.run("retro", "close", "2.r9", "--home", "playbook é.md"), /2\.r9/);
  refusedSaying(p.run("retro", "close", "2.r1"), /--home/);
  refusedSaying(p.run("retro", "close", "2.r1", "--home", "no such file.md"), /no such file\.md/);
  refusedSaying(p.run("retro", "close", "2.r1", "--home", "#77"), /77/);
  assert.equal(fs.readFileSync(p.pointsFile, "utf8"), before, "a refusal changes nothing");

  p.ok("retro", "close", "2.r1", "--home", "playbook é.md");
  assert.ok(lessons(p, 2)[0].closed, JSON.stringify(lessons(p, 2)));
  assert.match(JSON.stringify(lessons(p, 2)[0].closed), /playbook é\.md/);
  cleanup();
  assert.ok(p.item(2).archived, "closed: archived");
});

test("a recorded lesson prints its number, keeps it after a reload and closes with a reason", T, (t) => {
  const p = intake(t);
  assert.match(p.problem(1, "correction", "ask first").stdout, /1\.r1(?!\d)/);
  assert.match(p.problem(1, "correction", "say less").stdout, /1\.r2(?!\d)/);
  p.ok("retro", "close", "1.r2", "--reason", "said once é");
  assert.deepEqual(p.entries().map((one) => [one.subject, Boolean(one.closed)]), [["ask first", false], ["say less", true]]);
});

test("a session story with automatic entries only ends, and the retro gathers no lesson from it", T, (t) => {
  const p = intake(t, { story: false });
  p.problem(null, "red-check", "docs");
  const report = p.report("2026-12-01");
  const gathered = p.gathered();
  assert.deepEqual(gathered.problems, [], "automatic entries are no open problems");
  const counted = JSON.stringify(gathered.automatic);
  assert.ok(counted?.includes("red-check") && counted.includes("docs"), `counted per signal and subject: ${counted}`);
  p.problem(null, "red-check", "docs"); // repeated after the gather: it still holds nothing
  p.ok("retro", "close", "--report", report);
  assert.equal(p.byTitle(p.sessionStories()[0].title).stage, "done");
});

test("a ship that changes a playbook prints the story's open lessons with the closing command", T, (t) => {
  const p = shipping(t, { rules: { churn: false } });
  const { openStore } = require("../../scripts/story/store");
  const { addStory } = require("../../scripts/story/stories");
  const store = openStore(p.wt);
  store.change((list) => addStory(list, { title: "Cart é", kind: "docs", branch: "feature/x" }));
  store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => ({ ...one, log: [entry("correction", "ask first"), entry("red-check", "docs")] })) } }));
  p.commit("docs/rules/team-playbook.md", "- ask first\n");
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /trickster story retro close 1\.r1 --home/);
  assert.match(run.stdout, /ask first/);
});
