// #438 Fix 7 (docs/specs/workflow-simplify-part2.md "Every stage reader moves to `stageOf`"): the in-flight caps keep working
// on derived stages: `inFlightPerMain` 2 and `inFlight` 4 count the stories whose derived stage is doing or merge, a done
// story counts for neither, and a stale view never lets a hook act on a done story (a local `merged` fact decides). The
// agents-status hook is run as Claude Code runs it, in a temp project (spaces, non-ASCII letters); stories are chores so
// the tests-first gate stays out of the way; the view is written by test/helpers/simplify.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { simplify, story, main, AT } = require("../helpers/simplify");
const { ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const SHA = "a".repeat(40);
const { viaCommand } = require("../helpers/verdict-command");
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const chore = (id, fields) => story(id, { kind: "chore", parent: 1, ...fields });
const doing = (id, name) => chore(id, { link: { pr: null, branch: name } });
const ahead = (...names) => Object.fromEntries(names.map((name) => [name, { head: SHA, ahead: 2 }]));
const send = (p, raw) => { const input = viaCommand(p, raw); return spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main } }); };
const start = (p, id, role = "builder") => send(p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, prompt: `Job card on story #${id}, branch feature/x. Read it with: trickster story card show ${id}` } });

test("two stories doing under a main hold a third builder start, naming inFlightPerMain and the two", T, (t) => {
  const p = simplify(t);
  p.seed([main(1), doing(2, "feature/a"), doing(3, "feature/b"), chore(4, { link: null })]);
  p.view({ branches: ahead("feature/a", "feature/b") });
  const done = start(p, 4);
  assert.equal(done.status, 2, done.stdout + done.stderr);
  assert.match(done.stderr, /inFlightPerMain.*#2.*#3|#2.*#3.*inFlightPerMain/s);
});

test("a story with an open PR counts as in flight", T, (t) => {
  const p = simplify(t);
  p.seed([main(1), doing(2, "feature/a"), chore(3, { link: { pr: 5, branch: "feature/b" } }), chore(4, { link: null })]);
  p.view({ prs: { 5: { state: "OPEN", branch: "feature/b" } }, branches: ahead("feature/a", "feature/b") });
  const done = start(p, 4);
  assert.equal(done.status, 2, done.stdout + done.stderr);
  assert.match(done.stderr, /inFlightPerMain/);
});

test("a done story counts for neither cap: one doing and one merged leave room for a third", T, (t) => {
  const p = simplify(t);
  p.seed([main(1), doing(2, "feature/a"), chore(3, { link: { pr: 5, branch: "feature/b" }, resolution: { kind: "done", by: "trickster", at: AT } }), chore(4, { link: null })]);
  p.view({ prs: { 5: { state: "MERGED", branch: "feature/b" } }, branches: ahead("feature/a") });
  const done = start(p, 4);
  assert.equal(done.status, 0, done.stdout + done.stderr);
});

test("a stale view with a local `merged` fact: a reviewer's approval on the done story records no `approved`", T, (t) => {
  const p = simplify(t);
  p.seed([chore(1, { parent: undefined, link: { pr: 5, branch: "feature/x" } })]);
  p.view({ at: new Date(Date.now() - 25 * 60000).toISOString(), prs: { 5: { state: "OPEN", branch: "feature/x" } }, branches: ahead("feature/x") });
  p.record(1, "merged", { pr: 5, base: "main", sha: SHA });
  start(p, 1, "card-reviewer");
  const stop = send(p, { hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "r1", last_assistant_message: `APPROVED: fine\nProcesses left: none\nverdict: APPROVED sha=${SHA}` });
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.facts().filter((fact) => fact.kind === "approved").length, 0);
});

test("a stale view with a local `merged` fact: the lookup of a builder's stop skips the done story (no built fact)", T, (t) => {
  const p = simplify(t);
  p.seed([chore(1, { parent: undefined, link: { pr: 5, branch: "feature/x" } })]);
  p.view({ at: new Date(Date.now() - 25 * 60000).toISOString(), prs: { 5: { state: "OPEN", branch: "feature/x" } }, branches: ahead("feature/x") });
  p.record(1, "merged", { pr: 5, base: "main", sha: SHA });
  const stop = send(p, { hook_event_name: "SubagentStop", agent_type: "trickster:builder", agent_id: "b1", last_assistant_message: "DONE: built it\nProcesses left: none\nfact: built branch=feature/x commit=" + SHA.slice(0, 12) });
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.facts().filter((fact) => fact.kind === "built").length, 0);
});
