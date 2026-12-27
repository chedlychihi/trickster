// Journey fast-hooks-throw (#825, docs/specs/fast-hooks.md, values 5-7): hooks sharing one process. A safety hook that
// throws refuses a commit, push and merge; a status hook that throws blocks nothing; the hooks beside it still run; a
// hook that exits, hangs or garbles the commit process lets nothing pass; a known answer survives a hanging neighbour.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project } = require("../helpers/project");
const { entry, fire, said, setHooks, fakeHook, withCopy, logged } = require("../helpers/fast-hooks");

const GUARDED = ["git commit -m x", "git push", "gh pr merge 5"];
const CONTEXT = "git reset --hard origin/main"; // passes; shell-gates adds a context
const shell = (command) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
const BEFORE = ["fact-guard", "shell-gates"];
const THROWS = {
  "at load": fakeHook("", { top: 'throw new Error("boom");' }),
  running: fakeHook('  throw new Error("boom");'),
  async: fakeHook('  setImmediate(() => { throw new Error("boom"); });'),
};
const crashLine = (name) => new RegExp(`the ${name} hook crashed, so this call was not checked`);

/** Every way of throwing: a guarded command is refused, `plain` passes with the hook's line; `others(run, command)` proves the neighbour ran */
function safety(t, name, plain, others) {
  const p = withCopy(project(t));
  for (const [how, source] of Object.entries(THROWS)) {
    setHooks(p.main, { [name]: source });
    for (const command of GUARDED) {
      const run = fire(p.main, BEFORE, shell(command));
      assert.equal(run.status, 2, `${how}, ${command}: ${run.stderr}`);
      assert.match(run.stderr, new RegExp(`Blocked[\\s\\S]*${name}|${name}[\\s\\S]*Blocked`), `${how}, ${command}`);
    }
    fs.rmSync(path.join(p.main, ".trickster", "hook-calls.jsonl"), { force: true });
    const run = fire(p.main, BEFORE, shell(plain));
    assert.equal(run.status, 0, `${how}: ${run.stderr}`);
    assert.match(run.stderr + run.stdout, crashLine(name), how);
    others(run, p, how);
  }
  return p;
}

test("a throwing fact-guard refuses commit, push and merge; shell-gates still answers", { timeout: 120000 }, (t) => {
  const p = safety(t, "fact-guard", CONTEXT, (run, _p, how) => assert.match(said(run).context, /git merge origin/, how));
  // the command named only in unreadable input is refused too
  setHooks(p.main, { "fact-guard": THROWS.running });
  assert.equal(fire(p.main, BEFORE, null, { raw: 'git commit {"not json' }).status, 2);
});

test("a throwing shell-gates refuses commit, push and merge; fact-guard still logs the call", { timeout: 120000 }, (t) => {
  safety(t, "shell-gates", "ls -la", (_run, p, how) => assert.match(logged(p.main), /"cwd"/, how)); // the log keeps a plain call, never its text
});

test("a throwing references-write passes an edit with its line and leaves fact-guard's refusal standing", { timeout: 120000 }, (t) => {
  const p = withCopy(project(t));
  const names = ["fact-guard", "references-write"];
  const edit = (file) => ({ hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: path.join(p.main, file) } });
  for (const [how, source] of Object.entries(THROWS)) {
    setHooks(p.main, { "references-write": source });
    const plain = fire(p.main, names, edit("a.txt"));
    assert.equal(plain.status, 0, `${how}: ${plain.stderr}`);
    assert.match(plain.stderr + plain.stdout, crashLine("references-write"), how);
    const refused = fire(p.main, names, edit(".git/trickster/switches.json"));
    assert.equal(refused.status, 2, `${how}: ${refused.stderr}`);
    assert.match(refused.stderr, /trust file[\s\S]*references-write/, how);
  }
});

// a status hook: [its entry, the event, what shows that a neighbour ran]
const AGENT = { agent_id: "agent-1", agent_type: "trickster:explore-cheap" };
const after = (command, extra = {}) => ({ hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command }, ...extra });
const prompt = (text) => ({ hook_event_name: "UserPromptSubmit", prompt: text });
const PROMPT = ["look-ok-chat", "lane-ok-chat", "switch-chat", "guided-collab"];
const agentFile = (p) => path.join(p.main, ".trickster", "agents-active.json");
const known = (p) => fs.writeFileSync(agentFile(p), JSON.stringify([{ role: "explore-cheap", job: "look", since: new Date().toISOString(), agentId: "agent-1", session_id: "s1" }]));
const doing = (_run, p) => assert.match(fs.readFileSync(agentFile(p), "utf8"), /"doing"/, "agents-status ran");
const switched = (run) => assert.match(said(run).context, /auto ?merge/i, "switch-chat ran");
const STATUS = {
  "agents-status": [["agents-status", "story-state"], after("gh pr create", AGENT), (run) => assert.match(said(run).context, /a PR opened/, "story-state ran")],
  "story-state": [["agents-status", "story-state"], after("git commit -m x", AGENT), doing],
  "known-errors": [["known-errors", "agents-status"], { ...after("git push", AGENT), hook_event_name: "PostToolUseFailure", error: "exit 1" }, doing],
  "look-ok-chat": [PROMPT, prompt("auto merge on"), switched],
  "lane-ok-chat": [PROMPT, prompt("auto merge on"), switched],
  "guided-collab": [PROMPT, prompt("auto merge on"), switched],
  "switch-chat": [PROMPT, prompt("approve lanes"), (run) => assert.match(said(run).context, /Nothing approved/, "lane-ok-chat ran")],
};
for (const [name, [names, input, ran]] of Object.entries(STATUS)) {
  test(`a throwing ${name} blocks nothing and the hooks beside it still run`, { timeout: 120000 }, (t) => {
    const p = withCopy(project(t));
    for (const [how, source] of Object.entries(THROWS)) {
      setHooks(p.main, { [name]: source });
      known(p);
      const run = fire(p.main, names, input);
      assert.equal(run.status, 0, `${how}: ${run.stderr}`);
      assert.match(run.stderr + run.stdout, new RegExp(name), `${how}: one line names it`);
      ran(run, p);
    }
  });
}

// Synchronous and bounded: a killed commit process leaves nothing, and a broken kill still ends by itself
const hang = (mark) => fakeHook(`  require("node:fs").writeFileSync(${JSON.stringify(mark)}, "reached");\n  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);`);

test("a commit is refused when a safety hook exits 0, hangs, or garbles the commit process's answer", { timeout: 120000 }, (t) => {
  const p = withCopy(project(t));
  const mark = path.join(p.dir, "reached");
  const CASES = {
    "exit 0": ["shell-gates", fakeHook("  process.exit(0);")],
    "bad JSON": ["shell-gates", fakeHook('  process.stdout.write("not json {");\n  process.exit(0);')],
    hang: ["shell-gates", hang(mark)],
  };
  for (const [how, [name, source]] of Object.entries(CASES)) {
    setHooks(p.main, { [name]: source });
    const run = fire(p.main, BEFORE, shell("git commit -m x"), { env: how === "hang" ? { TRICKSTER_HOOK_TIMEOUT_MS: "8000" } : {} });
    assert.equal(run.status, 2, `${how}: ${run.stderr}`);
  }
  assert.ok(fs.existsSync(mark), "the hanging hook was started");
});

test("a refusal is delivered though the next hook hangs", { timeout: 120000 }, (t) => {
  const p = withCopy(project(t));
  const mark = path.join(p.dir, "reached");
  setHooks(p.main, { "shell-gates": hang(mark) });
  const run = fire(p.main, BEFORE, shell("echo x | node scripts/hooks/switch-chat.js"), { env: { TRICKSTER_HOOK_TIMEOUT_MS: "8000" } });
  assert.equal(run.status, 2, run.stderr);
  assert.match(run.stderr, /switch-chat is run by Claude Code/);
  assert.ok(fs.existsSync(mark), "the hanging hook was started after the refusal");
});
