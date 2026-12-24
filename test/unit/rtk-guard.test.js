// #921 (docs/specs/only-rtk.md, Spec value 7; Test plan journey rtk-guard, lines 1 and 2): the shell gates read through `rtk`, so a command
// they refuse stays refused behind it, in Bash and PowerShell. The gates are called in one process as shell-gates calls them (git-flags,
// no-python, shell-traps, pr-format); trust-guard through fact-guard's refusal(). The real rtk, gh and codex never run.
// Choices of these tests (the spec leaves them): "the same reason" is the same refusal, never the same words (a whole rtk call is
// refused "as for xargs", which has its own text); `rtk grep "gh pr merge" docs` passes (a search runs nothing; card #921, 13-12);
// reading B holds (a plain `rtk git commit -m x` passes; see the section below); a push to main is a settings deny rule, not a gate (git push origin main passes
// the gates today with or without rtk), so it has no row here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { runGates, GATES } = require("../../scripts/hooks/shell-gates");
const { refusal: trustRefusal } = require("../../scripts/hooks/fact-guard");
const { clock } = require("../../scripts/hooks/git-flags-parse");

const TOOLS = ["Bash", "PowerShell"];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é rtk guard "));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ } });
fs.writeFileSync(path.join(dir, "trickster.config.json"), JSON.stringify({ version: 1 }));
fs.mkdirSync(path.join(dir, ".github"));
fs.writeFileSync(path.join(dir, ".github", "pull_request_template.md"), "## What changed\n- what changed, in one line each\n\n## How it was tested\n- the commands and their counts\n");

/** The exit code the four shell gates give a command */
const judge = (tool_name, command, extra = {}, io = { err() {}, out() {} }) => {
  clock.start = performance.now(); // each real hook is a new process: git-flags counts its time budget from then
  return runGates({ hook_event_name: "PreToolUse", tool_name, cwd: dir, tool_input: { command }, ...extra }, GATES, io);
};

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
  test(`refuses ${name} behind rtk in every form, in Bash and PowerShell`, { timeout: 120000 }, () => {
    const wrong = [];
    for (const tool of TOOLS) {
      assert.equal(judge(tool, command), 2, `${tool}: the table's own command is refused without rtk: ${command}`);
      for (const [front, put] of Object.entries(FRONTS)) {
        // left out: a row whose plain form behind env or timeout the gates do not judge today (python -c, sleep, gh pr create): no gate's rule changes here
        if (/^behind (env|timeout)$/.test(front) && judge(tool, put(command).replace(" rtk", "")) !== 2) continue;
        if (judge(tool, put(command)) !== 2) wrong.push(`${tool} ${front}: ${put(command)}`);
      }
    }
    assert.deepEqual(wrong, [], "each of these should be refused as without rtk");
  });
}

test("refuses `trickster setup` from an agent behind rtk in every form, and still allows the main conversation's own", { timeout: 120000 }, () => {
  const agent = { agent_id: "builder" };
  const wrong = [];
  for (const tool of TOOLS) {
    assert.equal(judge(tool, "trickster setup", agent), 2, `${tool}: refused without rtk`);
    for (const [front, put] of Object.entries(FRONTS)) if (judge(tool, put("trickster setup"), agent) !== 2) wrong.push(`${tool} ${front}`);
    assert.equal(judge(tool, "trickster setup --answers a.json"), 0, `${tool}: the main conversation may run setup`);
  }
  assert.deepEqual(wrong, []);
});

test("trust-guard: a write to switches.json behind rtk is refused in every form, as without it", { timeout: 120000 }, () => {
  const command = "echo x > switches.json";
  assert.ok(trustRefusal(command), "refused without rtk");
  const wrong = Object.entries(FRONTS).filter(([, put]) => !trustRefusal(put(command))).map(([front]) => front);
  assert.deepEqual(wrong, []);
});

// --- line 2: what stays allowed ----------------------------------------------------------------------------------------
test("allows rtk alone, its own words and the plain commands it shortens, in Bash and PowerShell", { timeout: 120000 }, () => {
  const commands = ["rtk", "rtk --version", "rtk gain", "rtk ls", "rtk git status", "rtk git log", "rtk git diff", "rtk gh pr view 1",
    "rtk bypass git status", "rtk npm test", "rtk node --test x.test.js", "rtk python -m pytest", "rtk.exe git status", "C:/tools/rtk.exe git status",
    "env X=1 rtk git status", "true && rtk git status"];
  const wrong = TOOLS.flatMap((tool) => commands.filter((command) => judge(tool, command) !== 0).map((command) => `${tool}: ${command}`));
  assert.deepEqual(wrong, []);
});

// --- reading B (decided by the coordinator): rtk is read through like env; a whole call is refused only for a guarded command in it,
// so a plain commit behind rtk passes (rtk's own hook rewrites every `git …` to `rtk git …`) -------------------------------
// [with rtk, the same command without it]: the plain form is asserted to give the same verdict today
const ALLOWED_B = [
  ['rtk git commit -m "x"', 'git commit -m "x"'],
  ['rtk proxy git commit -m "x"', 'git commit -m "x"'],
  ["rtk git push origin feature/x", "git push origin feature/x"],
  ['rtk git commit -m "docs: the --no-verify rule"', 'git commit -m "docs: the --no-verify rule"'],
];
test("allows a plain commit and a push of a feature branch behind rtk, and a commit message that only names --no-verify", { timeout: 120000 }, () => {
  const wrong = [];
  for (const tool of TOOLS) for (const [withRtk, plain] of ALLOWED_B) {
    assert.equal(judge(tool, plain), 0, `${tool}: allowed without rtk: ${plain}`);
    if (judge(tool, withRtk) !== 0) wrong.push(`${tool}: ${withRtk}`);
  }
  assert.deepEqual(wrong, []);
});

const REFUSED_B = [
  ['rtk git commit -m "x" --no-verify', 'git commit -m "x" --no-verify'],
  ['rtk -v proxy git commit -n -m "x"', 'git commit -n -m "x"'],
  ["rtk rtk gh pr merge 1", "gh pr merge 1"],
  ["rtk env X=1 gh pr merge 1", "env X=1 gh pr merge 1"],
  ['rtk bash -c "gh pr merge 1"', 'bash -c "gh pr merge 1"'],
  ['rtk proxy bash -c "git commit --no-verify"', 'bash -c "git commit --no-verify"'],
  ["sudo rtk gh pr merge 1", "sudo gh pr merge 1"],
  ["echo 1 | rtk xargs gh pr merge", "echo 1 | xargs gh pr merge"],
  ["echo $(rtk gh pr merge 1)", "echo $(gh pr merge 1)"],
];
test("refuses a guarded command behind rtk through rtk's own options, nesting, a wrapper, a pipe and a substitution", { timeout: 120000 }, () => {
  const wrong = [];
  for (const tool of TOOLS) for (const [withRtk, plain] of REFUSED_B) {
    assert.equal(judge(tool, plain), 2, `${tool}: refused without rtk: ${plain}`);
    if (judge(tool, withRtk) !== 2) wrong.push(`${tool}: ${withRtk}`);
  }
  assert.deepEqual(wrong, []);
});

test("trust-guard: `rtk test cp a.json .trickster/switches.json` is refused: rtk test runs its command, test is no reader here", { timeout: 120000 }, () => {
  // the plain `test cp …` is a reader call and passes today, so the baseline is the cp itself
  assert.ok(trustRefusal("cp a.json .trickster/switches.json"), "refused without rtk");
  assert.ok(trustRefusal("rtk test cp a.json .trickster/switches.json"));
});

test("`echo rtk gh pr merge` is judged as `echo gh pr merge` is: the text of an echo", { timeout: 120000 }, () => {
  for (const tool of TOOLS) assert.equal(judge(tool, "echo rtk gh pr merge"), judge(tool, "echo gh pr merge"), tool);
});

// --- card #921, second round: the two readings of the whole line. [with rtk, the plain form, tool or both, want]: the plain form is asserted first ---
fs.writeFileSync(path.join(dir, "body.md"), "## What changed\n- the cart total rounds up\n\n## How it was tested\n- node --test cart.test.js: 3/3\n");
const CTX = "gh pr merge 1";
const ROWS = [
  ["GIT_CONFIG_COUNT=1 rtk git commit -m x", "GIT_CONFIG_COUNT=1 git commit -m x", 2, "Bash"],
  ["export GIT_CONFIG_COUNT=1; rtk git commit -m x", "export GIT_CONFIG_COUNT=1; git commit -m x", 2, "Bash"],
  ["$env:GIT_CONFIG_PARAMETERS='a'; rtk git commit -m x", "$env:GIT_CONFIG_PARAMETERS='a'; git commit -m x", 2, "PowerShell"],
  ['"C:/Program Files/rtk/rtk.exe" gh pr merge 1', CTX, 2, "Bash"],
  ["& 'C:\\Program Files\\rtk\\rtk.exe' gh pr merge 1", CTX, 2, "PowerShell"],
  ["RTK.EXE gh pr merge 1", CTX, 2], ["X=1 rtk gh pr merge 1", "X=1 gh pr merge 1", 2], ["nohup rtk gh pr merge 1 &", "nohup gh pr merge 1 &", 2, "Bash"],
  ["time rtk gh pr merge 1", "time gh pr merge 1", 2, "Bash"],
  ["1..3 | ForEach-Object { rtk gh pr merge $_ }", "1..3 | ForEach-Object { gh pr merge $_ }", 2, "PowerShell"],
  ["if true; then rtk gh pr merge 1; fi", "if true; then gh pr merge 1; fi", 2, "Bash"],
  ["rtk gh pr \\\nmerge 1", "gh pr \\\nmerge 1", 2, "Bash"],
  ['rtk bash -c "echo \\"x\\" && gh pr merge 1"', 'bash -c "echo \\"x\\" && gh pr merge 1"', 2, "Bash"],
  ['rtk proxy rtk run "gh pr merge 1"', CTX, 2], ['rtk run "sleep 30"', "sleep 30", 2], ["rtk run \"python -c 'print(1)'\"", "python -c 'print(1)'", 2],
  ['MSYS_NO_PATHCONV=1 rtk gh pr create --title "/x" --body-file body.md', 'MSYS_NO_PATHCONV=1 gh pr create --title "/x" --body-file body.md', 0, "Bash"],
  ['rtk grep -rn "sleep" scripts', 'grep -rn "sleep" scripts', 0], ["rtk grep sleep src", "grep sleep src", 0], ["git log | rtk grep python", "git log | grep python", 0],
  ['rtk grep "gh pr create" docs', 'grep "gh pr create" docs', 0], ['rtk grep "gh pr merge" docs', 'grep "gh pr merge" docs', 0],
  ["rtk git log --grep sleep", "git log --grep sleep", 0], ['rtk git commit -m "Sleep less in the retry test"', 'git commit -m "Sleep less in the retry test"', 0],
  ['rtk git commit -m "Fix\n\nSleep 30 first"', 'git commit -m "Fix\n\nSleep 30 first"', 0, "Bash"],
  ["rtk git commit -m \"$(cat <<'EOF'\nFix: x\n\nsleep 30 removed\nEOF\n)\"", "git commit -m \"$(cat <<'EOF'\nFix: x\n\nsleep 30 removed\nEOF\n)\"", 0, "Bash"],
];
test("the two readings: each refused line stays refused and each allowed line stays allowed behind rtk, as without it", { timeout: 120000 }, () => {
  const wrong = [];
  for (const [withRtk, plain, want, only] of ROWS) for (const tool of only ? [only] : TOOLS) {
    assert.equal(judge(tool, plain), want, `${tool}: the plain form is judged ${want} today: ${plain}`);
    if (judge(tool, withRtk) !== want) wrong.push(`${tool}: want ${want}: ${withRtk}`);
  }
  assert.deepEqual(wrong, []);
});

test("a refusal behind rtk keeps its message and adds one line: Read behind rtk; if this is only text, run it without rtk.", { timeout: 120000 }, () => {
  const run = (command) => { let err = ""; judge("Bash", command, {}, { err: (text) => { err += text; }, out() {} }); return err; };
  const plain = run("gh pr merge 1"), behind = run("rtk proxy gh pr merge 1");
  assert.ok(plain.length && behind.includes(plain.trim()), "the plain message is kept");
  assert.match(behind, /Read behind rtk; if this is only text, run it without rtk\./);
  assert.doesNotMatch(plain, /behind rtk/);
});

test("trust-guard from an agent: a commit message or a read naming switches.json passes behind rtk as without it; rtk test is no reader", { timeout: 120000 }, () => {
  for (const command of ['git commit -m "Fix: switches.json is read once"', "git diff -- approvals.json", "cat switches.json"]) {
    assert.equal(trustRefusal(command), null, `plain: ${command}`);
    assert.equal(trustRefusal(`rtk ${command}`), null, `behind rtk: ${command}`);
  }
  assert.equal(trustRefusal("test cp a.json .trickster/switches.json"), null, "a plain `test` is a reader call");
  assert.ok(trustRefusal("rtk test cp a.json .trickster/switches.json"));
});

test("time and crash: a long rtk line then a sleep is refused within the hook's limit; a reading that throws on a commit is refused", { timeout: 120000 }, () => {
  const { spawnSync } = require("node:child_process");
  const line = `rtk echo ${"word ".repeat(4000)}; rtk sleep 30`;
  const start = Date.now();
  const run = spawnSync(process.execPath, [path.join(__dirname, "..", "..", "scripts", "hooks", "shell-gates.js")], { input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", cwd: dir, tool_input: { command: line } }), encoding: "utf8", timeout: 60000 });
  assert.equal(run.status, 2, run.stderr);
  assert.ok(Date.now() - start < 30000, "inside the hook's limit");
  const behind = require("../../scripts/hooks/behind-rtk"), real = behind.readings;
  behind.readings = () => { throw new Error("boom"); };
  try { assert.equal(judge("Bash", 'rtk git commit -m "x"'), 2); } finally { behind.readings = real; }
});
