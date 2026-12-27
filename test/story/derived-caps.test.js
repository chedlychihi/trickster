// #438 Fix 7 (docs/specs/workflow-simplify-part2.md "Every stage reader moves to `stageOf`"): the in-flight caps keep working
// on derived stages: `inFlight` counts the stories whose derived stage is doing or merge (#1192: no cap per main story), a done
// story counts for neither, and a stale view never lets a hook act on a done story (a local `merged` fact decides). The
// agents-status hook is run as Claude Code runs it, in a temp project (spaces, non-ASCII letters); stories are chores so
// the tests-first gate stays out of the way; the view is written by test/helpers/simplify.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { simplify, story, AT } = require("../helpers/simplify");
const { ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const SHA = "a".repeat(40);
const { viaCommand } = require("../helpers/verdict-command");
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const chore = (id, fields) => story(id, { kind: "chore", ...fields });
const capped = (t) => simplify(t, { stories: { caps: { inFlight: 2 } } });
const HELD = /2\/2 in flight \(#2, #3; profile normal: stories\.caps\.inFlight\)/;
const doing = (id, name) => chore(id, { link: { pr: null, branch: name } });
const ahead = (...names) => Object.fromEntries(names.map((name) => [name, { head: SHA, ahead: 2 }]));
/** Work began on these stories: without such a fact a branch is only prepared (#1415) */
const worked = (p, ...ids) => ids.forEach((id) => assert.equal(p.record(id, "tests-written", { branch: "feature/x", commit: SHA, failing: 1 }).error, undefined));
const send = (p, raw) => { const input = viaCommand(p, raw); return spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main } }); };
const start = (p, id, role = "builder") => send(p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, prompt: `Job card on story #${id}, branch feature/x. Read it with: trickster story card show ${id}` } });

test("two stories doing hold a third builder start, naming the inFlight cap and the two", T, (t) => {
  const p = capped(t);
  p.seed([doing(2, "feature/a"), doing(3, "feature/b"), chore(4, { link: null })]);
  p.view({ branches: ahead("feature/a", "feature/b") });
  worked(p, 2, 3);
  const done = start(p, 4);
  assert.equal(done.status, 2, done.stdout + done.stderr);
  assert.match(done.stderr, HELD);
});

test("a story with an open PR counts as in flight", T, (t) => {
  const p = capped(t);
  p.seed([doing(2, "feature/a"), chore(3, { link: { pr: 5, branch: "feature/b" } }), chore(4, { link: null })]);
  p.view({ prs: { 5: { state: "OPEN", branch: "feature/b" } }, branches: ahead("feature/a", "feature/b") });
  worked(p, 2, 3);
  const done = start(p, 4);
  assert.equal(done.status, 2, done.stdout + done.stderr);
  assert.match(done.stderr, HELD);
});

test("a prepared story takes no place: with one story in work a second builder starts beside it", T, (t) => {
  const p = capped(t);
  p.seed([doing(2, "feature/a"), doing(3, "feature/b"), chore(4, { link: null })]);
  p.view({ branches: ahead("feature/a", "feature/b") });
  worked(p, 3);
  const done = start(p, 4);
  assert.equal(done.status, 0, done.stdout + done.stderr);
});

test("a prepared story is held like any new one when the cap is full", T, (t) => {
  const p = capped(t);
  p.seed([doing(2, "feature/a"), doing(3, "feature/b"), doing(4, "feature/c")]);
  p.view({ branches: ahead("feature/a", "feature/b", "feature/c") });
  worked(p, 3, 4);
  const done = start(p, 2);
  assert.equal(done.status, 2, done.stdout + done.stderr);
  assert.match(done.stderr, /2\/2 in flight \(#3, #4;/);
});

test("a done story counts for no cap: one doing and one merged leave room for a third", T, (t) => {
  const p = capped(t);
  p.seed([doing(2, "feature/a"), chore(3, { link: { pr: 5, branch: "feature/b" }, resolution: { kind: "done", by: "trickster", at: AT } }), chore(4, { link: null })]);
  p.view({ prs: { 5: { state: "MERGED", branch: "feature/b" } }, branches: ahead("feature/a") });
  worked(p, 2);
  const done = start(p, 4);
  assert.equal(done.status, 0, done.stdout + done.stderr);
});

test("a stale view with a local `merged` fact: a reviewer's approval on the done story records no `approved`", T, (t) => {
  const p = simplify(t);
  p.seed([chore(1, { link: { pr: 5, branch: "feature/x" } })]);
  p.view({ at: new Date(Date.now() - 25 * 60000).toISOString(), prs: { 5: { state: "OPEN", branch: "feature/x" } }, branches: ahead("feature/x") });
  p.record(1, "merged", { pr: 5, base: "main", sha: SHA });
  start(p, 1, "card-reviewer");
  const stop = send(p, { hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "r1", last_assistant_message: `APPROVED: fine\nProcesses left: none\nverdict: APPROVED sha=${SHA}` });
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.facts().filter((fact) => fact.kind === "approved").length, 0);
});

test("a stale view with a local `merged` fact: the lookup of a builder's stop skips the done story (no built fact)", T, (t) => {
  const p = simplify(t);
  p.seed([chore(1, { link: { pr: 5, branch: "feature/x" } })]);
  p.view({ at: new Date(Date.now() - 25 * 60000).toISOString(), prs: { 5: { state: "OPEN", branch: "feature/x" } }, branches: ahead("feature/x") });
  p.record(1, "merged", { pr: 5, base: "main", sha: SHA });
  const stop = send(p, { hook_event_name: "SubagentStop", agent_type: "trickster:builder", agent_id: "b1", last_assistant_message: "DONE: built it\nProcesses left: none\nfact: built branch=feature/x commit=" + SHA.slice(0, 12) });
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.facts().filter((fact) => fact.kind === "built").length, 0);
});
