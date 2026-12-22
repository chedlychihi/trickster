// #410 (docs/specs/hook-timeouts.md): under load the four Bash|PowerShell shell-gates hooks (pr-format, no-python, shell-traps,
// git-flags) were four node starts per command, each with a 15 s limit; a timed-out hook lets the action through
// unchecked. One combined hook `shell-gates` runs the four checks in one start, with 60 s limits. The combined hook refuses
// exactly what each of the four refuses (the inputs of their own tests).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");
const HOOKS = path.join(ROOT, "scripts", "hooks");
const FOUR = ["pr-format", "no-python", "shell-traps", "git-flags"];
const stubName = (hook) => /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/pinned\.js" ([\w-]+)$/.exec(hook.command)?.[1];

test("hooks.json: one combined `shell-gates` hook for Bash|PowerShell replaces the four, and every hook of that group has a 60 s timeout", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const group = hooks.PreToolUse.filter((entry) => entry.matcher === "Bash|PowerShell").flatMap((entry) => entry.hooks);
  const names = group.map(stubName);
  assert.equal(names.filter((name) => name === "shell-gates").length, 1, `one shell-gates hook: ${names}`);
  for (const old of FOUR) assert.ok(!names.includes(old), `${old} runs inside shell-gates, no longer on its own`);
  for (const entry of hooks.PreToolUse) for (const hook of entry.hooks) assert.equal(hook.timeout, 60, `${stubName(hook)} timeout (a safety hook)`);
  const post = [...hooks.PostToolUse, ...hooks.PostToolUseFailure].flatMap((entry) => entry.hooks).filter((hook) => ["story-state", "known-errors"].includes(stubName(hook)));
  assert.equal(post.length, 2);
  for (const hook of post) assert.equal(hook.timeout, 10, `${stubName(hook)} is not a gate: stays 10 s`);
  assert.ok(fs.existsSync(path.join(HOOKS, "shell-gates.js")), "scripts/hooks/shell-gates.js");
});

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é shell-gates "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ } });
  return dir;
};
const run = (hook, cwd, input) => spawnSync(process.execPath, [path.join(HOOKS, `${hook}.js`)], {
  input: JSON.stringify({ hook_event_name: "PreToolUse", cwd, ...input }), cwd, encoding: "utf8", windowsHide: true, timeout: 60000,
});

// one input each, from the four hooks' own tests: phase4-tests-first (pr-format), phase1-hooks (no-python, shell-traps), setup-install (git-flags)
const REFUSED = [
  ["pr-format", 'gh pr create --title "/cart page" --body-file body.md'],
  ["no-python", "python -c 1"],
  ["shell-traps", "sleep 5"],
  ["shell-traps", "node -e \"a\nb\""],
  ["git-flags", "git commit -n -m x"],
  ["git-flags", "git commit --no-verify -m x"],
  ["git-flags", "gh pr merge 5"],
];
const ALLOWED = ["ls", "git status", 'echo "gh pr create --body x"', "git commit -m x", "gh alias set co 'pr checkout'"];

for (const tool of ["Bash", "PowerShell"]) {
  test(`shell-gates (${tool}): refuses exactly what pr-format, no-python, shell-traps and git-flags each refuse, with their message`, (t) => {
    const cwd = folder(t);
    for (const [owner, command] of REFUSED) {
      if (tool === "PowerShell" && owner === "pr-format") continue; // its Git Bash title check is Bash only
      const input = { tool_name: tool, tool_input: { command } };
      const own = run(owner, cwd, input);
      assert.equal(own.status, 2, `${owner} itself refuses ${command}`);
      const combined = run("shell-gates", cwd, input);
      assert.equal(combined.status, 2, `shell-gates should refuse ${command} (${combined.stderr})`);
      assert.ok(combined.stderr.includes(own.stderr.trim()), `shell-gates says what ${owner} says for ${command}: ${combined.stderr}`);
    }
    for (const command of ALLOWED) {
      const combined = run("shell-gates", cwd, { tool_name: tool, tool_input: { command } });
      assert.equal(combined.status, 0, `shell-gates should allow ${command} (${combined.stderr})`);
    }
  });
}

test("shell-gates: a subagent's call, an empty command and unreadable input naming nothing guarded pass like the four", (t) => {
  const cwd = folder(t);
  assert.equal(run("shell-gates", cwd, { tool_name: "Bash", agent_id: "a1", tool_input: { command: "ls" } }).status, 0);
  assert.equal(run("shell-gates", cwd, { tool_name: "Bash", tool_input: {} }).status, 0);
  const bad = spawnSync(process.execPath, [path.join(HOOKS, "shell-gates.js")], { input: "not json", encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(bad.status, 0, bad.stderr);
  // #824: unreadable input that names a guarded command is refused (exit 2); one that names nothing guarded still passes
  const garbled = spawnSync(process.execPath, [path.join(HOOKS, "shell-gates.js")], { input: 'gh pr merge 5 {"not json', encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(garbled.status, 2, garbled.stderr);
  assert.match(garbled.stderr, /^Blocked:/);
});

test("hooks.json: the SubagentStop agents-status hook (the late verdict's gh call) has a 60 s timeout", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  for (const hook of hooks.SubagentStop.flatMap((entry) => entry.hooks)) assert.equal(hook.timeout, 60, stubName(hook));
});

test("hooks.json: agents-status also runs on a failed shell call (#983) with the 15 s limit of its PostToolUse run, and the known-errors hook keeps 10 s", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const failure = hooks.PostToolUseFailure.flatMap((entry) => entry.hooks.map((hook) => ({ name: stubName(hook), timeout: hook.timeout })));
  assert.deepEqual(failure.find((hook) => hook.name === "agents-status"), { name: "agents-status", timeout: 15 });
  assert.equal(failure.find((hook) => hook.name === "known-errors")?.timeout, 10);
});
