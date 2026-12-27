// Journey fast-hooks-count (#825, docs/specs/fast-hooks.md, values 1-4 and 9): through the real stub, each event is one
// command, starts the programs of value 1 and hashes the pinned copy once; the answers of its hooks arrive as one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, dashboardStartOff } = require("../helpers/project");
const { entry, fire, said, setHooks, withCopy } = require("../helpers/fast-hooks");

const MARK = "full-hash-marker.txt"; // a file of the copy no hook reads: one read of it is one full hash
// Logs "hash" for each read of the marker in any process, and each program the entry's own process (the stub) starts
const COUNTER = `const fs = require("node:fs"), cp = require("node:child_process"), path = require("node:path");
const LOG = process.env.FAST_LOG;
if (LOG) {
  const append = fs.appendFileSync, read = fs.readFileSync;
  fs.readFileSync = function (file) { if (String(file).endsWith(${JSON.stringify(MARK)})) append(LOG, "hash\\n"); return read.apply(this, arguments); };
  if (path.basename(process.argv[1] || "") === "pinned.js") {
    let inside = false;
    for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"]) {
      const real = cp[name];
      cp[name] = function (file, args) {
        if (!inside) append(LOG, "start " + (Array.isArray(args) && args[0] === process.env.TRICKSTER_GH ? "gh" : path.basename(name.startsWith("exec") && !name.startsWith("execFile") ? String(file).split(" ")[0] : String(file)).replace(/\\.exe$/i, "").toLowerCase()) + "\\n");
        const was = inside; inside = true;
        try { return real.apply(this, arguments); } finally { inside = was; }
      };
      Object.defineProperties(cp[name], Object.getOwnPropertyDescriptors(real));
    }
  }
}
`;

/** The budget test's project: one open story, Away off, a fake gh, one known agent */
function fixture(t) {
  const p = withCopy(project(t, { config: JSON.stringify({ version: 1, trickster: PIN, project: { name: "sample", owner: "sample" }, branches: { base: "main" } }) }),
    { change: (copy) => fs.writeFileSync(path.join(copy, "scripts", MARK), "x") });
  dashboardStartOff(p.main);
  const gh = path.join(p.dir, "gh.js"), counter = path.join(p.dir, "counter.js");
  fs.writeFileSync(gh, 'process.stdout.write("[]");\n');
  fs.writeFileSync(counter, COUNTER);
  p.env = { TRICKSTER_GH: gh, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${counter.replace(/\\/g, "/")}"`, FAST_LOG: path.join(p.dir, "log.txt") };
  const added = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "add", "A sample story", "--kind", "fix", "--details", "For the count."], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(added.status, 0, added.stderr);
  fs.writeFileSync(path.join(p.main, ".trickster", "agents-active.json"), JSON.stringify([{ role: "explore-cheap", job: "#1", since: new Date().toISOString(), agentId: "agent-1", session_id: "s1" }]));
  return p;
}

const AGENT = { agent_id: "agent-1", agent_type: "trickster:explore-cheap" };
const shell = (command) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
const BEFORE = ["fact-guard", "shell-gates"], EDIT = ["fact-guard", "references-write"], AFTER = ["agents-status", "story-state"];
const PROMPT = ["look-ok-chat", "lane-ok-chat", "switch-chat", "guided-collab"];
// [label, hooks, limit, node, git, gh, event]
const ROWS = [
  ["ls before", BEFORE, 60, 1, 0, 0, shell("ls")],
  ["git commit before", BEFORE, 60, 2, 1, 0, shell("git commit -m x")],
  ["git push before", BEFORE, 60, 2, 1, 0, shell("git push")],
  ["PR merge before", BEFORE, 60, 2, 1, 0, shell("gh pr merge 5")],
  ["Monitor before", ["fact-guard"], 60, 1, 0, 0, { hook_event_name: "PreToolUse", tool_name: "Monitor", tool_input: { command: "ls" } }],
  ...["Edit", "Write"].map((tool) => [`${tool} before`, EDIT, 60, 1, 0, 0, { hook_event_name: "PreToolUse", tool_name: tool, tool_input: { file_path: "a.txt" } }]),
  ["env Read before", ["secret-read"], 60, 1, 0, 0, { hook_event_name: "PreToolUse", tool_name: "Read", tool_input: { file_path: ".env.example" } }], // #1274
  ["question before", ["chat-titles"], 60, 1, 0, 0, { hook_event_name: "PreToolUse", tool_name: "AskUserQuestion", tool_input: { questions: [{ question: "Ship #1?", options: [] }] } }],
  ["Agent before", ["agents-status"], 60, 1, 0, 0, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "docs-checker", prompt: "Look around.", description: "look" } }],
  ["hand-back before", ["agents-status"], 60, 1, 0, 0, { hook_event_name: "PreToolUse", tool_name: "SubagentHandback", tool_input: { message: "DONE" }, ...AGENT }],
  ["ls after", AFTER, 15, 1, 0, 0, { hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: "ls" } }],
  ["an agent's Read after", AFTER, 15, 1, 0, 0, { hook_event_name: "PostToolUse", tool_name: "Read", tool_input: { file_path: "a.txt" }, ...AGENT }],
  ["shell failed", ["known-errors", "agents-status"], 15, 1, 0, 0, { hook_event_name: "PostToolUseFailure", tool_name: "Bash", tool_input: { command: "ls" }, error: "exit 1", ...AGENT }],
  ["SubagentStart", ["agents-status"], 15, 1, 0, 0, { hook_event_name: "SubagentStart", ...AGENT }],
  ["SubagentStop", ["agents-status"], 60, 1, 0, 0, { hook_event_name: "SubagentStop", last_assistant_message: "DONE", ...AGENT }],
  ["Stop", ["chat-titles", "watch-ask"], 60, 1, 0, 0, { hook_event_name: "Stop", last_assistant_message: "#1 is done." }],
  ["PreCompact", ["checkpoint"], 15, 1, 1, 0, { hook_event_name: "PreCompact", trigger: "manual" }],
  ["user prompt", PROMPT, 15, 1, 1, 0, { hook_event_name: "UserPromptSubmit", prompt: "hello" }],
  ["SessionStart", ["welcome"], 15, 3, 5, 1, { hook_event_name: "SessionStart", source: "startup" }],
];

/** Fires each row in `dir`; returns "label: got ... want ..." for every row that differs */
function wrong(p, dir, rows) {
  const found = [];
  for (const [label, names, limit, node, git, gh, input] of rows) {
    const one = entry(input.hook_event_name, input.tool_name);
    assert.deepEqual([one.names, one.timeout], [names, limit], label);
    fs.rmSync(p.env.FAST_LOG, { force: true });
    const run = fire(dir, one.names, input, { env: p.env });
    const log = fs.existsSync(p.env.FAST_LOG) ? fs.readFileSync(p.env.FAST_LOG, "utf8").split("\n").filter(Boolean) : [];
    const count = (line) => log.filter((each) => each === line).length;
    const got = `status ${run.status}, node ${1 + count("start node")}, git ${count("start git")}, gh ${count("start gh")}, hashes ${count("hash")}`;
    // gh's own merge is refused by git-flags, as it always was: its programs are counted all the same
    const want = `status ${label.startsWith("PR merge") ? 2 : 0}, node ${node}, git ${git}, gh ${gh}, hashes 1`;
    if (got !== want) found.push(`${label}: got ${got}; want ${want}`);
  }
  return found;
}

test("each event runs one command, its programs and one full hash, in the main folder", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  assert.deepEqual(wrong(p, p.main, ROWS), []);
});

test("a worktree counts the same on a plain call, a commit, a result and a prompt", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  assert.deepEqual(wrong(p, p.wt, ROWS.filter(([label]) => ["ls before", "git commit before", "ls after", "user prompt"].includes(label))), []);
});

/** What the hook says when started alone, as today: the oracle for the joined answer */
const alone = (p, name, input) => spawnSync(process.execPath, [path.join(p.main, ".trickster", "pkg", `v${PIN}`, "scripts", "hooks", `${name}.js`)], {
  cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, input: JSON.stringify({ session_id: "s1", cwd: p.main, ...input }), env: { ...process.env, CLAUDE_PROJECT_DIR: p.main },
});
const causes = (main) => {
  const dir = path.join(main, ".git", "trickster", "causes");
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".json")).map((name) => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")).command) : [];
};

test("two refusals arrive together, each recorded under its own hook", { timeout: 120000 }, (t) => {
  const p = withCopy(project(t));
  const input = shell('python -c "print(1)" ; echo switch-chat');
  const [first, second] = ["fact-guard", "shell-gates"].map((name) => alone(p, name, input));
  assert.deepEqual([first.status, second.status], [2, 2], "both refuse on their own");
  fs.rmSync(path.join(p.main, ".git", "trickster", "causes"), { recursive: true, force: true });
  const run = fire(p.main, entry("PreToolUse", "Bash").names, input);
  assert.equal(run.status, 2, run.stderr);
  const at = [first, second].map((one) => run.stderr.indexOf(one.stderr.trim()));
  assert.ok(at[0] >= 0 && at[1] > at[0], `both texts, in order: ${run.stderr}`);
  const recorded = causes(p.main);
  assert.ok(recorded.includes("fact-guard") && recorded.some((one) => one.startsWith("shell-gates")), recorded.join(", "));
});

test("a refusal keeps the other hook's context, all on stderr", { timeout: 120000 }, (t) => {
  const p = withCopy(project(t));
  const input = shell("git reset --hard origin/main # switch-chat");
  const refusal = alone(p, "fact-guard", input), context = said(alone(p, "shell-gates", input)).context;
  assert.ok(refusal.status === 2 && context, "one refuses, one adds context");
  const run = fire(p.main, entry("PreToolUse", "Bash").names, input);
  assert.equal(run.status, 2, run.stderr);
  assert.ok(run.stderr.includes(refusal.stderr.trim()) && run.stderr.includes(context), run.stderr);
});

test("two contexts arrive in one answer, one per line, in the hooks' order", { timeout: 120000 }, (t) => {
  const p = withCopy(project(t));
  const input = { hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: "gh pr create" } };
  const queue = () => fs.writeFileSync(path.join(p.main, ".trickster", "untold-facts-s1.jsonl"), `${JSON.stringify("a queued fact line")}\n`);
  queue();
  const expected = ["agents-status", "story-state"].map((name) => said(alone(p, name, input)).context);
  assert.ok(expected.every(Boolean), "both add context on their own");
  queue();
  const run = fire(p.main, entry("PostToolUse", "Bash").names, input);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(said(run).context, expected.join("\n"));
});

test("a changed, added, missing or linked file of the copy gives one problem line and refuses a commit", { timeout: 120000 }, (t) => {
  const p = withCopy(project(t));
  const copy = setHooks(p.main, {});
  const hook = path.join(copy, "scripts", "hooks", "story-state.js"), extra = path.join(copy, "extra.js"), link = path.join(copy, "linked");
  const original = fs.readFileSync(hook);
  const CASES = {
    changed: [() => fs.appendFileSync(hook, "// x\n"), () => fs.writeFileSync(hook, original)],
    added: [() => fs.writeFileSync(extra, "1\n"), () => fs.rmSync(extra)],
    missing: [() => fs.rmSync(hook), () => fs.writeFileSync(hook, original)],
    linked: [() => fs.symlinkSync(p.wt, link, "junction"), () => fs.unlinkSync(link)],
  };
  const { names } = entry("PreToolUse", "Bash");
  for (const [label, [harm, undo]] of Object.entries(CASES)) {
    harm();
    const commit = fire(p.main, names, shell("git commit -m x")), plain = fire(p.main, names, shell("ls"));
    undo();
    for (const [run, status] of [[commit, 2], [plain, 0]]) {
      assert.equal(run.status, status, `${label}: ${run.stderr}`);
      assert.equal(run.stderr.trim().split(/\r?\n/).length, 1, `${label}, one line for the event: ${run.stderr}`);
      assert.match(run.stderr, /\/trickster:update/, label);
    }
  }
});
