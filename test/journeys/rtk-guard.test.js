// #921 (docs/specs/only-rtk.md, Spec value 7; Test plan journey rtk-guard, lines 1 and 2): the shell gates read through `rtk`, so a command
// they refuse stays refused behind it, in Bash and PowerShell. The gates are called in one process as shell-gates calls them (git-flags,
// no-python, shell-traps, pr-format); trust-guard through fact-guard's refusal(). The real rtk, gh and codex never run.
// Choices of these tests (the spec leaves them): "the same reason" is the same refusal, never the same words (a whole rtk call is
// refused "as for xargs", which has its own text); `rtk grep "gh pr merge" docs` is refused as `xargs grep "gh pr merge" docs` is today;
// `rtk git commit -m x` is left out (see the hand-off); a push to main is a settings deny rule, not a gate (git push origin main passes
// the gates today with or without rtk), so it has no row here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { runGates, GATES } = require("../../scripts/hooks/shell-gates");
const { refusal: trustRefusal } = require("../../scripts/hooks/fact-guard");

const T = { timeout: 120000 };
const TOOLS = ["Bash", "PowerShell"];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é rtk guard "));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ } });
fs.writeFileSync(path.join(dir, "trickster.config.json"), JSON.stringify({ version: 1 }));
fs.mkdirSync(path.join(dir, ".github"));
fs.writeFileSync(path.join(dir, ".github", "pull_request_template.md"), "## What changed\n- what changed, in one line each\n\n## How it was tested\n- the commands and their counts\n");

/** The exit code the four shell gates give a command */
const judge = (tool_name, command, extra = {}) => runGates({ hook_event_name: "PreToolUse", tool_name, cwd: dir, tool_input: { command }, ...extra }, GATES, { err() {}, out() {} });

// each way to put rtk in front of a command text (a quoted text: its inner double quotes are single quotes in the table)
const FRONTS = {
  "rtk": (c) => `rtk ${c}`,
  "rtk.exe": (c) => `rtk.exe ${c}`,
  "a path, forward slashes": (c) => `/usr/local/bin/rtk ${c}`,
  "a path, backslashes": (c) => `C:\\tools\\rtk.exe ${c}`,
  "a path, drive and forward slashes": (c) => `C:/tools/rtk.exe ${c}`,
  "-v": (c) => `rtk -v ${c}`,
  "--ultra-compact": (c) => `rtk --ultra-compact ${c}`,
  "proxy": (c) => `rtk proxy ${c}`,
  "bypass": (c) => `rtk bypass ${c}`,
  "run": (c) => `rtk run ${c}`,
  "err": (c) => `rtk err ${c}`,
  "test": (c) => `rtk test ${c}`,
  "summary": (c) => `rtk summary ${c}`,
  "a word rtk has not today": (c) => `rtk frobnicate-9 ${c}`,
  "after &&": (c) => `true && rtk ${c}`,
  "behind env": (c) => `env X=1 rtk ${c}`,
  "behind timeout": (c) => `timeout 5 rtk ${c}`,
  "one quoted text": (c) => `rtk run "${c}"`,
};

// the gate that refuses each command today (asserted first, so a bad row cannot pass as an rtk gap)
const REFUSED = {
  "gh pr merge": "gh pr merge 1",
  "git commit --no-verify": "git commit --no-verify -m x",
  "python -c": "python -c 'print(1)'",
  "a foreground sleep": "sleep 30",
  "a foreground Start-Sleep": "Start-Sleep 30",
  "gh pr create with a body that breaks the template": "gh pr create --title 'Cart' --body 'nothing'",
};

for (const [name, command] of Object.entries(REFUSED)) {
  test(`refuses ${name} behind rtk in every form, in Bash and PowerShell`, T, () => {
    const wrong = [];
    for (const tool of TOOLS) {
      assert.equal(judge(tool, command), 2, `${tool}: the table's own command is refused without rtk: ${command}`);
      for (const [front, put] of Object.entries(FRONTS)) if (judge(tool, put(command)) !== 2) wrong.push(`${tool} ${front}: ${put(command)}`);
    }
    assert.deepEqual(wrong, [], "each of these should be refused as without rtk");
  });
}

test("refuses `trickster setup` from an agent behind rtk in every form, and still allows the main conversation's own", T, () => {
  const agent = { agent_id: "builder" };
  const wrong = [];
  for (const tool of TOOLS) {
    assert.equal(judge(tool, "trickster setup", agent), 2, `${tool}: refused without rtk`);
    for (const [front, put] of Object.entries(FRONTS)) if (judge(tool, put("trickster setup"), agent) !== 2) wrong.push(`${tool} ${front}`);
    assert.equal(judge(tool, "trickster setup --answers a.json"), 0, `${tool}: the main conversation may run setup`);
  }
  assert.deepEqual(wrong, []);
});

test("trust-guard: a write to switches.json behind rtk is refused in every form, as without it", T, () => {
  const command = "echo x > switches.json";
  assert.ok(trustRefusal(command), "refused without rtk");
  const wrong = Object.entries(FRONTS).filter(([, put]) => !trustRefusal(put(command))).map(([front]) => front);
  assert.deepEqual(wrong, []);
});

// --- line 2: what stays allowed ----------------------------------------------------------------------------------------
test("allows rtk alone, its own words and the plain commands it shortens, in Bash and PowerShell", T, () => {
  const commands = ["rtk", "rtk --version", "rtk gain", "rtk ls", "rtk git status", "rtk git log", "rtk git diff", "rtk gh pr view 1",
    "rtk bypass git status", "rtk npm test", "rtk node --test x.test.js", "rtk python -m pytest", "rtk.exe git status", "C:/tools/rtk.exe git status",
    "env X=1 rtk git status", "true && rtk git status"];
  const wrong = TOOLS.flatMap((tool) => commands.filter((command) => judge(tool, command) !== 0).map((command) => `${tool}: ${command}`));
  assert.deepEqual(wrong, []);
});

test("refuses a whole rtk call that holds a guarded command in its text, as xargs does: rtk grep \"gh pr merge\" docs", T, () => {
  for (const tool of TOOLS) {
    assert.equal(judge(tool, 'xargs grep "gh pr merge" docs'), 2, `${tool}: xargs refuses this text today`);
    assert.equal(judge(tool, 'rtk grep "gh pr merge" docs'), 2, `${tool}: rtk should refuse it the same way`);
  }
});

test("`echo rtk gh pr merge` is judged as `echo gh pr merge` is: the text of an echo", T, () => {
  for (const tool of TOOLS) assert.equal(judge(tool, "echo rtk gh pr merge"), judge(tool, "echo gh pr merge"), tool);
});
