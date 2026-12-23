// #805: work on an Inbox story takes it out of the Inbox (its stage is then derived as for any story); anything that is
// not builder, test-writer or codex work, a built, a PR link or a merge leaves it there. The live rule, through facts.
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox, idea, WORKED } = require("../helpers/inbox-work");
const { stageOf } = require("../../scripts/story/stages");

const T = { timeout: 180000 };
const SHA = "a".repeat(40);
const ROOMY = { stories: { caps: { inFlight: 99, inFlightPerMain: 99 } } };
const INBOX_FIELDS = ["inbox", "expiresAt", "snoozeUntil", "snoozeOn", "snoozeSeen", "exit", "filedInBatch"];
const snoozed = { snoozeUntil: "2999-01-01", snoozeOn: 999, snoozeSeen: 0, exit: "snooze", filedInBatch: true };
const left = (p, id, name) => assert.deepEqual(INBOX_FIELDS.filter((key) => p.item(id)[key] !== undefined), [], `${name}: still carries Inbox fields`);
const kept = (p, id, name) => assert.equal(p.item(id).inbox, true, `${name}: left the Inbox`);

const WORK = [
  ["builder start", "agent-started", { role: "builder" }],
  ["test-writer start", "agent-started", { role: "test-writer" }],
  ["builder resume", "agent-resumed", { role: "builder" }],
  ["test-writer resume", "agent-resumed", { role: "test-writer" }],
  ["codex start", "codex-started", {}],
  ["built", "built", {}],
  ["tests written", "tests-written", { branch: "chore/t", commit: SHA, failing: 2 }],
  ["PR", "pr", { pr: 21 }],
  ["shipped with a PR", "shipped", { pr: 22 }],
  ["merge", "merged", { pr: 23 }],
];

test("each kind of work takes an idea out of the Inbox and drops its expiry and snooze", T, (t) => {
  const p = inbox(t, WORK.map((one, at) => idea(at + 1, snoozed)), { config: ROOMY });
  WORK.forEach(([, kind, data], at) => p.record(at + 1, kind, data));
  WORK.forEach(([name], at) => { left(p, at + 1, name); assert.notEqual(p.stage(at + 1), "inbox", name); });
});

test("a worked idea's stage is derived: doing with its branch ahead, merge with an open PR, done with a merge", T, (t) => {
  const p = inbox(t, [idea(1, { link: { pr: null, branch: "chore/a" } }), idea(2), idea(3)],
    { view: { prs: { 5: { state: "OPEN" } }, branches: { "chore/a": { head: SHA, ahead: 1 } } } });
  p.record(1, "built");
  p.record(2, "pr", { pr: 5 });
  p.record(3, "merged", { pr: 6, at: WORKED });
  const view = p.store().read().view;
  assert.deepEqual([stageOf(p.item(1), view), stageOf(p.item(2), view), p.stage(3)], ["doing", "merge", "done"]);
  assert.equal(p.item(3).resolution.kind, "done");
  assert.equal(p.item(3).resolution.pr, 6);
});

const NOT_WORK = [
  ["capped", "capped", { cap: "inFlight", role: "builder" }],
  ...["card-reviewer", "security-reviewer", "spec-reviewer", "researcher", "general-purpose", "constructor"].map((role) => [`${role} start`, "agent-started", { role }]),
  ["start with no role", "agent-started", {}],
  ["card-reviewer resume", "agent-resumed", { role: "card-reviewer" }],
  ["agent stop", "agent-stopped", { role: "builder" }],
  ["verdict", "verdict", { role: "card-reviewer", verdict: "APPROVED", sha: SHA }],
  ["approved", "approved", {}],
  ["look ok", "look-ok", {}],
  ["first use", "first-use", { value: "waiting" }],
  ["forced PR none", "forced", { fields: { pr: "none" }, reason: "r" }],
  ["forced PR number", "forced", { fields: { pr: 9 }, reason: "r" }],
  ["a project's own fact", "deploy-note", { pr: 9, role: "builder" }],
  ["PR that is no integer", "pr", { pr: "9" }],
  ["shipped with no PR", "shipped", {}],
];

test("a fact that is no work keeps the idea in the Inbox; its first built then takes it out", T, (t) => {
  const p = inbox(t, NOT_WORK.map((one, at) => idea(at + 1)), { config: { ...ROOMY, extensions: [{ kind: "fact", name: "deploy-note", requires: [] }] } });
  NOT_WORK.forEach(([, kind, data], at) => p.record(at + 1, kind, data));
  NOT_WORK.forEach(([name], at) => kept(p, at + 1, name));
  NOT_WORK.forEach((one, at) => p.record(at + 1, "built"));
  NOT_WORK.forEach(([name], at) => left(p, at + 1, name));
});

test("a hold fact keeps the idea in the Inbox, and a merge never closes a held one", T, (t) => {
  const p = inbox(t, [idea(1), idea(2)]);
  p.record(1, "hold", { reason: "waiting" });
  kept(p, 1, "hold");
  p.record(1, "merged", { pr: 4 });
  p.record(2, "merged", { pr: 5 });
  assert.equal(p.item(1).hold.reason, "waiting");
  assert.equal(p.item(1).resolution, undefined);
  assert.equal(p.stage(2), "done", "the control idea closes");
});

test("another PR's facts, another clone's fact and a merge on a main story leave the idea alone", T, (t) => {
  const link = { pr: 7, branch: "chore/mine" };
  const p = inbox(t, [idea(1, { link }), idea(2, { link }), idea(3), idea(4, { level: "main" })]);
  p.record(1, "pr", { pr: 8 });
  p.record(2, "merged", { pr: 8 });
  p.record("b-3", "merged", { pr: 9 }, { foreign: true });
  p.record(4, "merged", { pr: 10 });
  for (const [id, name] of [[1, "ignored pr"], [2, "ignored merge"], [3, "b-3's merge"], [4, "main story"]]) kept(p, id, name);
  p.record(2, "merged", { pr: 7 });
  assert.equal(p.stage(2), "done", "its own PR's merge closes it");
});

test("a typed PR or branch link, by a subagent or not, never moves or closes an idea", T, (t) => {
  const p = inbox(t, [idea(1), idea(2), idea(3)], { view: { prs: { 9: { state: "MERGED" }, 10: { state: "MERGED" } } } });
  const { typedSet } = require("../../scripts/story/typed-set");
  assert.equal(typedSet(p.store(), 1, { pr: "9" }, { agent: true }).error, undefined);
  assert.equal(typedSet(p.store(), 2, { pr: "10" }, { agent: false }).error, undefined);
  assert.equal(typedSet(p.store(), 3, { branch: "chore/typed" }, { agent: true }).error, undefined);
  p.store().reconcile();
  for (const id of [1, 2, 3]) { kept(p, id, `#${id}`); assert.equal(p.stage(id), "inbox"); assert.equal(p.item(id).resolution, undefined); }
  p.record(3, "built");
  left(p, 3, "then built");
});

test("saving a card or a log entry keeps the idea in the Inbox; a built then takes it out", T, (t) => {
  const p = inbox(t, [idea(1)]);
  const fs = require("node:fs");
  const card = require("node:path").join(p.dir, "card é.md");
  fs.writeFileSync(card, require("../helpers/card").smallCard({ files: ["a.txt"] }));
  const saved = p.cli(["card", "save", "1", card]);
  assert.equal(saved.status, 0, saved.stderr);
  const logged = p.cli(["log", "1", "--kind", "note", "a note é"]);
  assert.equal(logged.status, 0, logged.stderr);
  kept(p, 1, "card and log");
  p.record(1, "built");
  left(p, 1, "built");
});

test("a declined, duplicate or moved story keeps its decision through later work", T, (t) => {
  const decided = (id, kind, more) => idea(id, { inbox: undefined, expiresAt: undefined, doneAt: WORKED, resolution: { kind, by: "you", at: WORKED, ...more } });
  const p = inbox(t, [decided(1, "wont-do", { reason: "no" }), decided(2, "duplicate", { to: 5 }), decided(3, "moved", { to: 5 }), decided(4, "wont-do", { reason: "untouched for 14 days" }), idea(5)]);
  const before = [1, 2, 3, 4].map((id) => p.item(id).resolution);
  for (const id of [1, 2, 3, 4]) { p.record(id, "built"); p.record(id, "merged", { pr: 30 + id }); }
  assert.deepEqual([1, 2, 3, 4].map((id) => p.item(id).resolution), before);
  p.record(5, "built");
  left(p, 5, "the open control idea");
});

test("an idea moved back to the Inbox after work stays there until new work", T, (t) => {
  const p = inbox(t, [idea(1), idea(2)]);
  p.record(1, "built");
  p.record(2, "built");
  left(p, 1, "built");
  const { typedSet } = require("../../scripts/story/typed-set");
  assert.equal(typedSet(p.store(), 1, { stage: "inbox" }, { agent: false }).error, undefined);
  p.record(2, "resolved", { kind: "parked", until: "2026-01-01", reason: "later" });
  kept(p, 2, "parked date reached");
  p.store().reconcile();
  assert.equal(p.tick().status, 200);
  p.store().reconcile();
  kept(p, 1, "typed move");
  kept(p, 2, "parked wake");
  p.record(1, "built");
  left(p, 1, "new work after the return");
});

test("work on an idea leaves the line where it was, and a sub-story under a Done main stays editable", T, (t) => {
  const main = idea(3, { level: "main", inbox: undefined, expiresAt: undefined, doneAt: WORKED, resolution: { kind: "done", by: "you", at: WORKED } });
  const p = inbox(t, [idea(1, { filedInBatch: true, expiresAt: undefined }), idea(2, { inbox: undefined }), main, idea(4, { parent: 3 })],
    {});
  assert.equal(p.cli(["line", "after", "2", "--goal", "night"]).status, 0);
  const drawn = p.saved().line;
  p.record(1, "agent-started", { role: "builder" });
  p.record(4, "built");
  left(p, 1, "batch idea");
  left(p, 4, "sub-story");
  const now = p.saved(), above = now.items.filter((one) => one.order < now.line.order).map((one) => one.id);
  assert.deepEqual([now.line.goal, now.line.at], [drawn.goal, drawn.at]);
  assert.ok(above.includes(2), "the planned story stays above the line");
  assert.equal(require("../../scripts/story/typed-set").typedSet(p.store(), 4, { title: "Renamed ü" }).error, undefined);
});

test("a refused start or a typed fact keeps the idea in the Inbox; an allowed start from a worktree takes it out", T, (t) => {
  const busy = idea(2, { inbox: undefined, expiresAt: undefined, agent: "builder" });
  const p = inbox(t, [idea(1, { kind: "feature", route: { path: "risky" } }), busy, idea(3), idea(4, { level: "main" }), idea(5, { parent: 4 }), idea(6, { parent: 4, inbox: undefined, expiresAt: undefined })], { config: { stories: { caps: { inFlight: 1 } } } });
  const made = require("../helpers/spec-ready").readySpec(p, 1, { branch: "feature/a-1-ready" }); // #857: the spec is ready, so the tests-first gate (not the spec gate) refuses the builder
  p.record(1, "critiqued", { branch: made.branch, commit: made.sha, spec: made.file, pass: "builder" }); // #1189: and it was read as its builder
  const start = (role, prompt, root) => p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, prompt } }, root);
  const card = (id) => `Job card on story #${id}, branch chore/x. Read it with: trickster story card show ${id}`;
  for (const [name, prompt, id] of [["tests-first gate", card(1), 1], ["in-flight cap", card(3), 3], ["main story", card(4), 4], ["two ids", "Build #3 and #1", 3]]) {
    const done = start("builder", prompt);
    assert.equal(done.status, 2, `${name}: ${done.stderr}`);
    kept(p, id, name);
  }
  const before = p.facts();
  assert.equal(p.cli(["fact", "3", "built"]).status, 1);
  assert.equal(p.cli(["fact", "3", "built", "--force", "why"], { TRICKSTER_AGENT: "builder" }).status, 1);
  assert.equal(p.facts(), before, "a refused fact writes no line");
  kept(p, 3, "typed fact");
  p.record(2, "agent-stopped", { role: "builder" });
  const allowed = start("test-writer", card(1), p.wt);
  assert.equal(allowed.status, 0, allowed.stderr);
  left(p, 1, "allowed test-writer start");
  assert.equal(require("node:fs").existsSync(require("node:path").join(p.wt, ".trickster")), false, "the state lives in the main checkout only");
});

const mergedPr = (number, title, headRefName) => ({ number, state: "MERGED", title, headRefName, baseRefName: "main", mergedAt: WORKED, closedAt: WORKED, mergeCommit: { oid: SHA } });

test("a watcher tick leaves an idea with a typed link to a merged PR in the Inbox", T, (t) => {
  const p = inbox(t, [idea(1), idea(2), idea(3)]);
  require("node:fs").writeFileSync(p.ghFile, JSON.stringify([mergedPr(9, "Bump deps", "chore/deps"), mergedPr(10, "Next release", "release/next"), mergedPr(11, "b-44: theirs", "chore/b-44")]));
  const { typedSet } = require("../../scripts/story/typed-set");
  for (const [id, fields] of [[1, { pr: "9" }], [2, { branch: "release/next" }], [3, { pr: "11" }]]) assert.equal(typedSet(p.store(), id, fields, { agent: true }).error, undefined);
  assert.equal(p.tick().status, 200);
  for (const id of [1, 2, 3]) { kept(p, id, `#${id}`); assert.equal(p.item(id).resolution, undefined); }
});

test("the first tick closes a stuck idea with work by its linked PR", T, (t) => {
  const p = inbox(t, [idea(1, { link: { pr: 9, branch: "chore/mine" }, factsSeen: 1 })]);
  require("node:fs").writeFileSync(p.factsFile, `${JSON.stringify({ ts: WORKED, story: "1", kind: "built", by: "hook", data: {} })}\n`);
  require("node:fs").writeFileSync(p.ghFile, JSON.stringify([mergedPr(9, "Mine", "chore/mine")]));
  assert.equal(p.tick().status, 200);
  assert.equal(p.stage(1), "done");
});
