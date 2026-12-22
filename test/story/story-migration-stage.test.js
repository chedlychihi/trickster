// #438 Fix 7, the state migration (docs/specs/workflow-simplify-part2.md "Migration (`to: 8`)", config format 8 `state(dir)`):
// `inbox` and `hold` become flags, `done` a resolution when none exists, every other stage is dropped; `stageLog` goes to
// <state>/stage-log.jsonl; `stage`, `factsDecided`, `closedBy`, `merge`, `readyAt` and `agentAt` leave the stories; no other
// field is lost (forced facts included); a backup is kept; a second run changes no byte; the step writes the first
// view.json (from gh, or each story's old stage as its row when gh is down) so no story reads `todo?` after an update.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { migrating, story, AT } = require("../helpers/simplify");

const T = { timeout: 120000 };
const DROPPED = ["stage", "stageLog", "factsDecided", "closedBy", "merge", "readyAt", "agentAt"];
const RECENT = new Date(Date.now() - 86400000).toISOString(); // inside the 30-day keep window, whatever today is
const LOG = [{ stage: "todo", at: RECENT, by: "you" }, { stage: "building", at: RECENT, by: "hook", why: "agent-started" }];
const old = (id, stage, fields = {}) => story(id, { stage, stageLog: LOG, doneWhen: ["it works"], ...fields });
const STAGES = ["inbox", "hold", "todo", "spec", "tests", "building", "checks", "look", "merge", "done"];
const LIST = () => [...STAGES.map((stage, at) => old(at + 1, stage, stage === "merge" ? { link: { pr: 5, branch: "feature/a" } } : {})),
  old(11, "done", { resolution: { kind: "wont-do", by: "you", at: AT, reason: "not needed" }, closedBy: { by: "you" }, doneAt: AT }),
  old(12, "building", { link: { pr: 7, branch: "feature/b" }, factsDecided: { stage: { value: "building", fact: "forced" }, pr: { value: 7, fact: "forced" } }, readyAt: AT, agentAt: AT, merge: { pr: 7 } })];
const FORCED = [{ ts: AT, story: "12", kind: "forced", by: "claude", via: "forced", data: { fields: { stage: "building" }, reason: "a" } },
  { ts: AT, story: "12", kind: "forced", by: "claude", via: "forced", data: { fields: { pr: 7 }, reason: "b" } }];
const item = (list, id) => list.items.find((one) => one.id === id);
const stageLog = (p) => fs.readFileSync(path.join(p.state, "stage-log.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse);

test("each old stage maps: inbox and hold become flags, done a resolution, the rest are dropped", T, (t) => {
  const p = migrating(t, LIST(), { facts: FORCED });
  p.migrate();
  const list = p.list();
  assert.equal(item(list, 1).inbox, true);
  assert.ok(String(item(list, 2).hold?.reason || "").length > 0, "a held story keeps a one-line reason");
  assert.equal(item(list, 10).resolution?.kind, "done", "a done story with no resolution gets one");
  assert.equal(item(list, 11).resolution.kind, "wont-do", "an existing resolution is kept");
  for (const one of list.items) for (const key of DROPPED) assert.equal(key in one, false, `#${one.id} has no ${key}`);
});

test("a story with two forced facts loses no other field", T, (t) => {
  const p = migrating(t, LIST(), { facts: FORCED });
  p.migrate();
  const { stage, stageLog: _, factsDecided, readyAt, agentAt, merge, ...kept } = LIST().find((one) => one.id === 12);
  const after = item(p.list(), 12);
  for (const [key, value] of Object.entries(kept)) assert.deepEqual(after[key], value, `#12 ${key}`);
});

test("the stage log moves to <state>/stage-log.jsonl, one line per entry with its story", T, (t) => {
  const p = migrating(t, LIST(), { facts: FORCED });
  p.migrate();
  const lines = stageLog(p);
  assert.equal(lines.length, LIST().length * LOG.length);
  assert.ok(lines.every((line) => Number.isInteger(Number(line.story)) && line.stage && line.at));
});

test("keeps stories.json.before-state.bak, the list after parts 1-3 (backups chain, one per part)", T, (t) => {
  const p = migrating(t, LIST());
  p.migrate();
  const bak = JSON.parse(fs.readFileSync(path.join(p.state, "stories.json.before-state.bak"), "utf8"));
  assert.equal(bak.items.length, LIST().length);
  assert.ok(bak.items.every((one) => one.stage && one.stageLog), "the state part had not run: stages still stored");
});

test("a second run changes no byte of the list and adds no stage-log line", T, (t) => {
  const p = migrating(t, LIST());
  p.migrate();
  const once = [p.raw(), stageLog(p).length];
  p.migrate();
  assert.deepEqual([p.raw(), stageLog(p).length], once);
});

test("view.json exists after the step with the PR states read through gh", T, (t) => {
  const prs = [{ number: 5, state: "OPEN", title: "A", headRefName: "feature/a", baseRefName: "main", headRefOid: "a".repeat(40) }];
  const p = migrating(t, LIST(), { prs });
  p.migrate();
  const view = JSON.parse(fs.readFileSync(p.viewFile, "utf8"));
  assert.equal(view.prs["5"].state, "OPEN");
  assert.ok(Date.parse(view.at) > Date.now() - 600000, "written now");
});

test("with no gh, view.json holds each story's old stage as its row and no story reads `todo?`", T, (t) => {
  const p = migrating(t, LIST());
  p.migrate({ ghDown: true });
  assert.equal(fs.existsSync(p.viewFile), true);
  const listed = p.ok("list");
  assert.doesNotMatch(listed, /to do\?/i);
  assert.match(p.show(6), /· Doing\b/i, "a building story reads doing, from its old stage");
  assert.match(p.show(9), /· Waiting merge\b/, "a story in merge reads merge");
});
