// Story #38, docs/specs/workflow-self-fixes.md: role names as trickster:<name>, the agent's story, the main-story
// guard, one parity file, ship by `trickster ship`, and the ship / merge tasks ticking from the shipped / merged facts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const story = (cwd, args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd, encoding: "utf8", windowsHide: true });
const hook = (cwd, tool_input) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], { input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Agent", cwd, tool_input }), cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd } });
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
const flat = (text) => text.replace(/\s+/g, " ");
const mdFiles = (dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).filter((file) => file.endsWith(".md")).map((file) => path.join(dir, file));
const ROLES = fs.readdirSync(path.join(ROOT, "agents")).filter((file) => file.endsWith(".md")).map((file) => file.slice(0, -3));
const agentsOf = (main) => JSON.parse(fs.readFileSync(path.join(main, ".trickster", "agents-active.json"), "utf8"));
const factsOf = (main) => fs.readFileSync(path.join(main, ".trickster", "facts.jsonl"), "utf8");

test("fix 1: every role named as an agent type is trickster:<name>, and the name is a file in agents/", () => {
  const bare = [];
  const unknown = [];
  for (const file of [...mdFiles("skills"), ...mdFiles("rules")]) {
    const text = read(file);
    for (const one of text.matchAll(/`(trickster:)?([a-z][a-z-]*)`/g)) {
      const before = text.slice(Math.max(0, one.index - 8), one.index);
      const skillOrRule = /(skill|rule|skills|rules) $/.test(before);
      if (!one[1] && ROLES.includes(one[2]) && !skillOrRule) bare.push(`${file}: \`${one[2]}\``);
      if (one[1] && !ROLES.includes(one[2])) unknown.push(`${file}: trickster:${one[2]}`);
    }
  }
  assert.deepEqual(unknown, [], "trickster:<name> names no agents/ file");
  assert.deepEqual([...new Set(bare)], [], "a role written bare: the Agent tool needs trickster:<name>");
});

test("fix 2: a brief naming several stories gets none; 'card on story #N' or a single id gets its story", (t) => {
  const { main } = project(t);
  for (const name of ["one", "two", "three"]) assert.equal(story(main, ["add", `Story ${name}`, "--kind", "chore"]).status, 0);
  const start = (prompt) => assert.equal(hook(main, { subagent_type: "explore-cheap", description: "look around", prompt }).status, 0);
  start("Compare #1 and #2 and report");
  assert.deepEqual(agentsOf(main).map((one) => one.job), ["look around"], "two ids and no 'card on story': no story");
  assert.doesNotMatch(factsOf(main), /agent-started/);
  start("Job card on story #2, branch fix/x. Compare with #1");
  start("Read the notes of #3");
  const jobs = agentsOf(main).map((one) => one.job.slice(0, 2));
  assert.deepEqual(jobs, ["lo", "#2", "#3"]);
});

test("fix 3: a main story takes no job card and no agent; its sub-story does", (t) => {
  const { main } = project(t);
  assert.equal(story(main, ["add", "The main one", "--kind", "chore"]).status, 0);
  assert.equal(story(main, ["add", "The sub one", "--kind", "chore", "--parent", "1"]).status, 0);
  const card = path.join(main, "card.md");
  const text = ["Problem", "Files", "Build", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"].map((name) => `## ${name}\n${name === "Files" ? "`src/sub.js`" : "something"}\n`).join("\n"); // #742: a card names its files
  fs.writeFileSync(card, text);
  const refused = story(main, ["card", "save", "1", card]);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /main story|sub-stor/i);
  assert.equal(story(main, ["card", "save", "2", card]).status, 0);
  assert.equal(hook(main, { subagent_type: "explore-cheap", description: "go", prompt: "Job card on story #1, branch b" }).status, 0);
  assert.doesNotMatch(factsOf(main), /"story":"?1"?[^\n]*agent-started|agent-started[^\n]*"story":"?1"?/);
  assert.ok(!agentsOf(main).some((one) => one.job.startsWith("#1")), "no agent entry on the main story");
});

test("fix 4: rules or skills name docs/parity.md as the one parity checklist", () => {
  const named = [...mdFiles("skills"), ...mdFiles("rules")].filter((file) => read(file).includes("docs/parity.md"));
  assert.ok(named.length > 0, "no rule or skill names docs/parity.md");
  assert.ok(named.some((file) => /one\b[^.]*parity|parity[^.]*\bone\b/i.test(flat(read(file)))), "none says it is the one parity checklist");
});

test("fix 5: ship-a-branch names trickster ship, not by hand; the notice says pr-shipper ships outside Light", () => {
  const ship = flat(read("skills", "ship-a-branch", "SKILL.md"));
  assert.doesNotMatch(ship, /by hand|phase 5/i);
  assert.match(ship, /trickster ship/);
  assert.match(flat(read("skills", "orchestrate", "notice.md")), /pr-shipper[^.]*outside Light/i);
});

test("fix 6: a shipped fact ticks the story's ship task, a merged fact its merge task, and the story reaches Done", (t) => {
  const { main } = project(t);
  assert.equal(story(main, ["add", "Ship me", "--kind", "chore", "--done-when", "it ships"]).status, 0);
  for (const text of ["Write the code", "Ship the branch", "Merge the PR"]) assert.equal(story(main, ["step", "add", "1", "task", text, "--serves", "1"]).status, 0);
  assert.equal(story(main, ["tick", "1", "1"]).status, 0);
  assert.equal(story(main, ["fact", "1", "shipped", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ pr: 7, branch: "chore/x" })]).status, 0);
  let shown = story(main, ["show", "1"]).stdout;
  assert.match(shown, /\[x\] 2\. Ship the branch/i, "the ship task");
  assert.doesNotMatch(shown, /\[x\] 3\. Merge/i);
  assert.equal(story(main, ["fact", "1", "merged", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ pr: 7, base: "main", sha: "abc1234" })]).status, 0);
  shown = story(main, ["show", "1"]).stdout;
  assert.match(shown, /\[x\] 3\. Merge the PR/i, "the merge task");
  assert.match(shown, /· Done/);
});

// ---------- story #386 (docs/specs/running-agents.md): every running agent is on the list, whatever its role or story
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const send = (cwd, payload) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd, ...payload }), cwd, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd } });
const listed = (main) => { try { return agentsOf(main); } catch { return []; } }; // no file yet: nobody listed
const rows = (main) => listed(main).map((one) => [one.role, one.agentId || null]);
const startAgent = (main, tool_input) => assert.equal(send(main, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input }).status, 0);

test("#386 (a): an agent on no story, resumed by a message after its stop, is listed again under its role and id", (t) => {
  const { main } = project(t);
  const me = { agent_id: "sec-1", agent_type: "trickster:security-reviewer" };
  startAgent(main, { subagent_type: "trickster:security-reviewer", description: "Security re-review", prompt: "Review PR #12 against #1 and #2" });
  send(main, { hook_event_name: "SubagentStart", ...me });
  send(main, { hook_event_name: "SubagentStop", ...me, last_assistant_message: "DONE: reviewed" });
  assert.deepEqual(rows(main), [], "stopped: off the list");
  send(main, { hook_event_name: "PostToolUse", tool_name: "Read", tool_input: { file_path: "a.js" }, ...me }); // the resumed agent's first tool use
  assert.deepEqual(rows(main), [["security-reviewer", "sec-1"]]);
  assert.ok(listed(main)[0].job && listed(main)[0].since, "a job line and a start time to draw");
});

test("#386 (a) guard: an agent on a story, resumed by a message after its stop, is listed again on its story", (t) => {
  const { main } = project(t);
  assert.equal(story(main, ["add", "Story one", "--kind", "chore"]).status, 0);
  const me = { agent_id: "cr-1", agent_type: "trickster:card-reviewer" };
  startAgent(main, { subagent_type: "trickster:card-reviewer", description: "review", prompt: "Review the branch of #1" });
  send(main, { hook_event_name: "SubagentStart", ...me });
  send(main, { hook_event_name: "SubagentStop", ...me, last_assistant_message: "CHANGES: two findings" });
  send(main, { hook_event_name: "PostToolUse", tool_name: "Read", tool_input: { file_path: "a.js" }, ...me });
  assert.deepEqual(listed(main).map((one) => [one.role, one.agentId, one.job.slice(0, 2)]), [["card-reviewer", "cr-1", "#1"]]);
});

test("#386 (b): an agent whose start the hook never saw, on no story, is listed at its SubagentStart", (t) => {
  const { main } = project(t);
  send(main, { hook_event_name: "SubagentStart", agent_id: "gp-1", agent_type: "general-purpose" });
  assert.deepEqual(rows(main), [["general-purpose", "gp-1"]]);
});

test("#386 (b): an Agent started with no subagent_type is listed from its start as general-purpose, one entry once claimed", (t) => {
  const { main } = project(t);
  startAgent(main, { description: "Look around", prompt: "Find where the list is written" });
  assert.deepEqual(rows(main), [["general-purpose", null]], "listed at the start");
  send(main, { hook_event_name: "SubagentStart", agent_id: "gp-2", agent_type: "general-purpose" });
  assert.deepEqual(rows(main), [["general-purpose", "gp-2"]], "claimed, never a second entry");
});

test("#386 (b) guard: reviewer, test-writer, shipper and security-reviewer started on a story are each listed", (t) => {
  const { main } = project(t);
  assert.equal(story(main, ["add", "Story one", "--kind", "chore"]).status, 0);
  const roles = ["card-reviewer", "test-writer", "pr-shipper", "security-reviewer"];
  for (const role of roles) {
    startAgent(main, { subagent_type: `trickster:${role}`, description: role, prompt: "Work on #1" });
    send(main, { hook_event_name: "SubagentStart", agent_id: `${role}-1`, agent_type: `trickster:${role}` });
  }
  assert.deepEqual(rows(main), roles.map((role) => [role, `${role}-1`]));
});

test("#386 (c): a cloud session's entry is never claimed nor taken off by a local agent of the same role", (t) => {
  const { main } = project(t);
  const cloud = { role: "test-writer", job: "#9 Cloud tests", since: new Date().toISOString(), cloud: true };
  fs.mkdirSync(path.join(main, ".trickster"), { recursive: true });
  fs.writeFileSync(path.join(main, ".trickster", "agents-active.json"), JSON.stringify([cloud]));
  const me = { agent_id: "tw-1", agent_type: "trickster:test-writer" };
  startAgent(main, { subagent_type: "trickster:test-writer", description: "Write tests", prompt: "Write the failing tests" });
  send(main, { hook_event_name: "SubagentStart", ...me });
  send(main, { hook_event_name: "SubagentStop", ...me, last_assistant_message: "DONE" });
  assert.deepEqual(listed(main), [cloud], "the cloud session is still running: listed, unclaimed");
});

test("#386 (b) guard: an Agent start with no tool_input exits 0, is listed as general-purpose and records no hook-failed fact", (t) => {
  const { main } = project(t);
  const run = send(main, { hook_event_name: "PreToolUse", tool_name: "Agent" });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(rows(main), [["general-purpose", null]]);
  let facts = ""; try { facts = factsOf(main); } catch { /* no facts file: nothing recorded */ }
  assert.doesNotMatch(facts, /hook-failed/);
});
