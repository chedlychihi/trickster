// Switch part D (#378; docs/specs/switch-part-d.md) as #1491 leaves it (docs/specs/one-away.md, values 5 and 7): past
// Away's end nothing new starts and Away stays on; and a subagent never touches the git config that holds the user's keys.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { seedAway, HOUR, cli } = require("../helpers/switch");

const hookFile = (name) => path.join(ROOT, "scripts", "hooks", `${name}.js`);
const owned = (t) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
const run = (name, p, input) => spawnSync(process.execPath, [hookFile(name)], { cwd: p.main, input: JSON.stringify({ cwd: p.main, ...input }), encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main }, timeout: 30000 });
const start = (p, role) => run("agents-status", p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, description: "x", prompt: "Job card on story #1, branch feature/x: do x" } });
const pastEnd = (p, hours = 1) => seedAway(p.main, { since: Date.now() - (hours + 2) * HOUR, until: Date.now() - hours * HOUR });
const T = { timeout: 120000 };

test("past the end a builder, test-writer and codex start for no running story are refused, a reviewer starts", T, (t) => {
  const p = owned(t);
  assert.equal(cli(["story", "add", "Cart é", "--kind", "docs"], p.main, { TRICKSTER_AGENT: "" }).status, 0); // not started
  for (const hours of [1, 48]) {
    pastEnd(p, hours);
    for (const role of ["builder", "test-writer", "codex"]) {
      const r = start(p, role);
      assert.equal(r.status, 2, `${role}, ${hours} h: ${r.stderr}`);
      assert.match(r.stderr, /Away's time is up/);
    }
  }
  assert.equal(start(p, "card-reviewer").status, 0, "a reviewer still starts");
});

test("past the end a running agent's stop still works, and the user's next message keeps the hold", T, (t) => {
  const p = owned(t);
  pastEnd(p);
  assert.equal(run("agents-status", p, { hook_event_name: "SubagentStop", agent_type: "builder", agent_id: "a1", last_assistant_message: "DONE: built" }).status, 0);
  assert.equal(run("guided-collab", p, { hook_event_name: "UserPromptSubmit", prompt: "ok" }).status, 0);
  assert.equal(start(p, "builder").status, 2, "only an end phrase ends Away");
});

test("past the end a codex job of a running story still runs", { timeout: 300000 }, (t) => {
  const { fixture } = require("../helpers/codex");
  const p = fixture(t, true, "patches"); // story #1 has its tests-first fact
  pastEnd(p);
  const r = p.run(["run", "1"]);
  assert.doesNotMatch(`${r.stdout}${r.stderr}`, /Away's time is up/);
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
});

const guard = (p, command, agent = true) => run("fact-guard", p, { hook_event_name: "PreToolUse", tool_name: "Bash", ...(agent ? { agent_id: "a1", agent_type: "builder" } : {}), tool_input: { command } });

test("fact-guard refuses a subagent touching Away's end marker, or its mode keys, also quoted or split", (t) => {
  const p = owned(t);
  for (const command of ["git config --local --unset trickster.awayEndedAt", 'git config --unset "trickster.away""EndedAt"', "git config --remove-section trickster",
    "git config trickster.mode away", "git config --local trickster.awayUntil 2099-01-01T00:00:00Z", "cat .git/config"]) {
    const r = guard(p, command);
    assert.equal(r.status, 2, command);
    assert.match(r.stderr, /owner's/, command);
  }
  for (const command of ["git config user.name", "git log --oneline -3"]) assert.equal(guard(p, command).status, 0, command);
  assert.equal(guard(p, "git config --remove-section trickster", false).status, 0, "the main conversation may");
});

test("value 4 (#448): fact-guard refuses a subagent's git config of awayStarted, quoted, split and in PowerShell", (t) => {
  const p = owned(t);
  for (const command of ["git config --local trickster.awayStarted 2099-01-01T00:00:00Z", 'git config --unset "trickster.awayStarted"', 'git config "trickster.away""Started" x',
    "git config trickster.away\\Started x", "& git config --local trickster.awayStarted ([DateTime]::Now)"]) {
    const r = guard(p, command);
    assert.equal(r.status, 2, command);
    assert.match(r.stderr, /owner's/, command);
  }
  assert.equal(guard(p, "git config trickster.awayStarted x", false).status, 0, "the main conversation is not covered (Known limits)");
});

const write = (p, tool, file, agent = true) => run("fact-guard", p, { hook_event_name: "PreToolUse", tool_name: tool, ...(agent ? { agent_id: "a1", agent_type: "builder" } : {}), tool_input: { file_path: file, content: "[trickster]\n\tmode = away\n", old_string: "a", new_string: "b" } });

test("value 4 (#448): the Write|Edit matcher sends fact-guard a subagent's .git/config and .git\\config, and allows another file", (t) => {
  const p = owned(t);
  const hooks = JSON.parse(require("node:fs").readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8")).hooks.PreToolUse;
  assert.ok(hooks.some((entry) => entry.matcher === "Write|Edit" && entry.hooks.some((one) => /pinned\.js" fact-guard/.test(one.command))), "fact-guard on Write|Edit");
  for (const tool of ["Write", "Edit"]) {
    for (const file of [path.join(p.main, ".git", "config"), `${p.main}/.git/config`, `${p.main}\\.git\\config`]) {
      const r = write(p, tool, file);
      assert.equal(r.status, 2, `${tool} ${file}`);
      assert.match(r.stderr, /owner's/, file);
    }
    assert.equal(write(p, tool, path.join(p.main, "src", "app.js")).status, 0, `${tool}: another file`);
    assert.equal(write(p, tool, path.join(p.main, "notes.md")).status, 0, `${tool}: content naming the keys is not the path`);
    assert.equal(write(p, tool, path.join(p.main, ".git", "config"), false).status, 0, `${tool}: the main conversation is not covered`);
  }
});

test("value 4 (#448): Write|Edit of .git/config through `..` or an 8.3 short name is refused; .git/config.bak and a sibling stay allowed", (t) => {
  const p = owned(t);
  const git = path.join(p.main, ".git");
  const short = process.platform === "win32" ? spawnSync("cmd", ["/c", "for", "%I", "in", `("${git}")`, "do", "@echo", "%~sI"], { encoding: "utf8", windowsHide: true }).stdout.trim() : "";
  // the platform separator: a backslash is no separator on Linux (a literal file name there), so the backslash form runs only on win32
  const sneaky = [[git, "hooks", "..", "config"].join(path.sep),`${git}/worktrees/x/../../config`, `${git}/hooks/../config`, ...(short && short !== git ? [path.join(short, "config")] : [])];
  for (const tool of ["Write", "Edit"]) {
    for (const file of sneaky) {
      const r = write(p, tool, file);
      assert.equal(r.status, 2, `${tool} ${file}`);
      assert.match(r.stderr, /owner's/, file);
    }
    for (const file of [path.join(git, "config.bak"), path.join(git, "configs", "x"), path.join(git, "hooks", "..", "info", "exclude")]) assert.equal(write(p, tool, file).status, 0, `${tool} ${file}`);
  }
});
