// Switch part D, values 3 and 5 (#378; docs/specs/switch-part-d.md): Away stops at its end time (nothing new builds, the
// owner's next prompt says the summary waited) and Away ends only when the user is really back.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const hookFile = (name) => path.join(ROOT, "scripts", "hooks", `${name}.js`);
const owned = (t) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
const run = (name, p, input) => spawnSync(process.execPath, [hookFile(name)], { cwd: p.main, input: JSON.stringify({ cwd: p.main, ...input }), encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main }, timeout: 30000 });
const get = (p, key) => { const r = spawnSync("git", ["config", "--local", "--get", key], { cwd: p.main, encoding: "utf8", windowsHide: true }); return r.status === 0 ? r.stdout.trim() : null; };
const set = (p, key, value) => p.git("config", "--local", key, value);
const goAway = (p, until) => { set(p, "trickster.mode", "away"); set(p, "trickster.awayUntil", until.toISOString()); };
const start = (p, role) => run("agents-status", p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, description: "x", prompt: "do x" } });
const prompt = (p, text) => run("guided-collab", p, { hook_event_name: "UserPromptSubmit", prompt: text });
const ctx = (r) => (r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : "");
const hoursAgo = (n) => new Date(Date.now() - n * 3600e3).toISOString();

test("past awayUntil: awayEndedAt is recorded once, Away ends, a builder, test-writer and codex start are refused", (t) => {
  const p = owned(t);
  const until = new Date(Date.now() - 1000);
  goAway(p, until);
  const { loadConfig } = require(path.join(ROOT, "scripts", "lib", "config"));
  const mode = require(path.join(ROOT, "scripts", "lib", "workflow-mode"));
  assert.equal(mode.currentMode(p.main, loadConfig(p.main)), "Normal");
  const first = get(p, "trickster.awayEndedAt");
  assert.equal(first, until.toISOString(), "the recorded end time is awayUntil, not the time it was noticed");
  mode.currentMode(p.main, loadConfig(p.main));
  assert.equal(get(p, "trickster.awayEndedAt"), first, "kept, not rewritten");
  for (const role of ["builder", "test-writer", "codex"]) {
    const r = start(p, role);
    assert.equal(r.status, 2, role);
    assert.match(r.stderr, /Away's time is up: nothing new starts until the owner is back/);
  }
  assert.equal(start(p, "card-reviewer").status, 0, "a reviewer still starts");
});

test("a running agent's stop still works while awayEndedAt is set (it finishes its step and commits)", (t) => {
  const p = owned(t);
  set(p, "trickster.awayEndedAt", hoursAgo(0.1));
  assert.equal(run("agents-status", p, { hook_event_name: "SubagentStop", agent_type: "builder", agent_id: "a1", last_assistant_message: "DONE: built" }).status, 0);
});

test("awayEndedAt that is garbage or in the future blocks nothing; one 48 h old still blocks (no lapse, #448 value 4)", (t) => {
  const p = owned(t);
  for (const value of ["x", "9999-12-31T00:00:00Z"]) { set(p, "trickster.awayEndedAt", value); assert.equal(start(p, "test-writer").status, 0, value); }
  set(p, "trickster.awayEndedAt", hoursAgo(48));
  assert.equal(start(p, "test-writer").status, 2, "48 h old: held until the owner's next prompt");
});

test("the user's next prompt (even a quick answer) clears awayEndedAt and says the summary waited; a not-the-user frame does not", (t) => {
  const p = owned(t);
  set(p, "trickster.awayEndedAt", hoursAgo(0.5));
  assert.match(ctx(prompt(p, "Another Claude session sent a message: hi")), /^News for the user\?[^\n]*$/, "a frame adds only the news line (#339)");
  assert.ok(get(p, "trickster.awayEndedAt"), "a frame leaves it");
  assert.match(ctx(prompt(p, "ok")), /Away ended at .*the summary waited for you/);
  assert.equal(get(p, "trickster.awayEndedAt"), null);
});

test("setMode clears awayEndedAt", (t) => {
  const p = owned(t);
  set(p, "trickster.awayEndedAt", hoursAgo(0.5));
  require(path.join(ROOT, "scripts", "lib", "workflow-mode")).setMode(p.main, "Normal");
  assert.equal(get(p, "trickster.awayEndedAt"), null);
});

test("Away expired with nothing reading the mode: the owner's first prompt clears it, says so, and builders start again", (t) => {
  for (const text of ["ok", "please build the dark mode now"]) {
    const p = owned(t);
    const until = new Date(Date.now() - 2 * 3600e3);
    goAway(p, until);
    assert.match(ctx(prompt(p, text)), /Away ended at .*the summary waited for you/, text);
    assert.equal(get(p, "trickster.awayEndedAt"), null, `${text}: cleared by the owner's prompt`);
    assert.equal(get(p, "trickster.mode"), null, `${text}: Away is over`);
    const r = start(p, "test-writer");
    assert.equal(r.status, 0, `${text}: ${r.stderr}`);
  }
});

test("codex run is refused past Away's end, as a builder start is", (t) => {
  const { fixture } = require("../helpers/codex");
  const p = fixture(t, true, "patches");
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() - 60000).toISOString());
  const r = p.run(["run", "1"]);
  assert.notEqual(r.status, 0);
  assert.match(`${r.stdout}${r.stderr}`, /Away's time is up: nothing new starts until the owner is back/);
});

const guard = (p, command, agent = true) => run("fact-guard", p, { hook_event_name: "PreToolUse", tool_name: "Bash", ...(agent ? { agent_id: "a1", agent_type: "builder" } : {}), tool_input: { command } });

test("fact-guard refuses a subagent touching Away's end marker, its mode keys or the traps flush, also quoted or split", (t) => {
  const p = owned(t);
  for (const command of ["git config --local --unset trickster.awayEndedAt", 'git config --unset "trickster.away""EndedAt"', "git config --remove-section trickster",
    "git config trickster.mode away", "git config --local trickster.awayUntil 2099-01-01T00:00:00Z", 'trickster traps "flush"', "trickster traps fl''ush --batch",
    "T=flush; trickster traps $T", "cat .git/config"]) {
    const r = guard(p, command);
    assert.equal(r.status, 2, command);
    assert.match(r.stderr, /owner's/, command);
  }
  for (const command of ["git config user.name", "trickster traps add \"A trap line that is long enough\"", "git log --oneline -3"]) assert.equal(guard(p, command).status, 0, command);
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

// --- value 5: only a real return ends Away --------------------------------------------------------------------

const BRIEF = ("Brief: build the thing.\n" + "A line of the brief with detail.\n").repeat(20).slice(0, 600);
const KEEP = ["yes", "ok", "1", "the second one", "go ahead", "what is left?", "how long will it take?", "which story is next", "no",
  "and where is the dashboard work supposed to be in night run =?", "please fix the README", "I'm back from dinner", "back to the plan: what is left", "back, what's next?",
  "please add a dark mode", "fix the login bug", "kindly add a search box?", "what is it?\nAlso fix the cart", "what? " + "word ".repeat(100), "see https://example.com",
  "```js\nx\n```", "x ".repeat(30), "Update the readme and push it", "back\nplease fix the cart", "go back", "back to normal mode please", BRIEF];
const END = ["back", "Back.", "BACK", "  back  ", "back!", "stop away", "Stop away.", "STOP AWAY", "normal mode", "Normal mode."];

test("stillAway: only a whole-message back, stop away or normal mode ends Away; a question, a request or a long brief keeps it (#415)", { timeout: 30000 }, () => {
  const { stillAway } = require(path.join(ROOT, "scripts", "lib", "away-back"));
  for (const text of KEEP) assert.equal(stillAway(text, { workRequest: false }), true, text);
  for (const text of END) assert.equal(stillAway(text, { workRequest: false }), false, JSON.stringify(text.slice(0, 40)));
  assert.equal(stillAway("please fix the README", { workRequest: true }), true, "the hook's work-request reading no longer ends Away");
  assert.equal(stillAway({ not: "a string" }, {}), true, "no throw; a non-string keeps Away (#448 value 5)");
  assert.equal(stillAway("a".repeat(10e6), {}), true, "a 10 MB prompt is not a 'back' (bounded by the test's timeout)");
});

test("the hook: questions, requests and 'I'm back from dinner' keep Away and awayUntil; 'back', 'stop away' and 'normal mode' end it (#415)", (t) => {
  const p = owned(t);
  const until = new Date(Date.now() + 3600e3);
  goAway(p, until);
  assert.doesNotMatch(ctx(prompt(p, "yes")), /Away ended/);
  assert.doesNotMatch(ctx(prompt(p, "what is left?")), /Away ended/);
  assert.equal(get(p, "trickster.mode"), "away");
  assert.equal(get(p, "trickster.awayUntil"), until.toISOString());
  for (const text of ["please add a search feature to the cart", "and where is the dashboard work supposed to be in night run =?", "I'm back from dinner"]) {
    assert.doesNotMatch(ctx(prompt(p, text)), /Away ended/, text);
    assert.equal(get(p, "trickster.mode"), "away", text);
    assert.equal(get(p, "trickster.awayUntil"), until.toISOString(), text);
  }
  for (const text of ["back", "Back.", "stop away", "normal mode"]) {
    goAway(p, until);
    assert.match(ctx(prompt(p, text)), /Away ended/, text);
    assert.equal(get(p, "trickster.mode"), null, text);
    assert.equal(get(p, "trickster.awayUntil"), null, text);
  }
  goAway(p, until);
  assert.match(ctx(prompt(p, "Another Claude session sent a message: hi")), /^News for the user\?[^\n]*$/, "a frame adds only the news line (#339)");
  assert.equal(get(p, "trickster.mode"), "away");
});
