// #1371 (docs/specs/guard-redirects.md, Test plan rows 1 to 12 and the gate table): the shell guards read a command to its
// end, also past a redirect. Both hooks are fed in this process, as hooks.json starts them (shell-gates, then fact-guard,
// which judges a subagent only); no command here is ever run.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn, templateSet, minimalConfig } = require("../helpers/project");
const { copy, tree } = require("../helpers/lost-worktree");
const { runGates, GATES } = require("../../scripts/hooks/shell-gates");
const { refusal } = require("../../scripts/hooks/fact-guard");
const { clock } = require("../../scripts/hooks/git-flags-parse");

const TOOLS = ["Bash", "PowerShell"];
const NOTE = /Read behind rtk/;
const tpls = templateSet();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é guard redirects "));
test.after(() => { try { tpls.dispose(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ } });
fs.writeFileSync(path.join(dir, "trickster.config.json"), JSON.stringify({ version: 1 }));
fs.writeFileSync(path.join(dir, ".env"), "X=1\n");
fs.mkdirSync(path.join(dir, ".github"));
fs.writeFileSync(path.join(dir, ".github", "pull_request_template.md"), "## What changed\n- what changed\n");

/** { by: the gate (or "fact-guard") that refused, null when the line passes; err: the shell gates' text } */
function judge(command, { tool = "Bash", agent = false, cwd = dir } = {}) {
  let by = null, err = "";
  clock.start = performance.now(); // each real hook is a new process: git-flags counts its time budget from then
  const code = runGates({ hook_event_name: "PreToolUse", tool_name: tool, cwd, tool_input: { command }, ...(agent && { agent_id: "a1" }) }, GATES,
    { err: (text) => { err += text; }, out() {}, cause: (name) => { by = name; } });
  if (code === 2) by ||= "shell-gates";
  else if (agent && refusal(command, { cwd, at: cwd, tool })) by = "fact-guard";
  return { by, err };
}

/** The lines of `commands` that do not end as `refused` says, in every tool */
const wrong = (commands, refused, options = {}) => (options.tool ? [options.tool] : TOOLS).flatMap((tool) =>
  commands.filter((command) => Boolean(judge(command, { ...options, tool }).by) !== refused).map((command) => `${tool}: ${JSON.stringify(command)}`));

/** Both lists at once, so one failure names every wrong line */
const check = (refused, passing, options) => assert.deepEqual({ notRefused: wrong(refused, true, options), notPassing: wrong(passing, false, options) }, { notRefused: [], notPassing: [] });

const FORMS = ["2>&1", ">&1", "1>&2", ">&2", ">&-", ">&1-", "<&3", "<&-", "<&$fd", "<&${fd}", "<&\"$fd\"", "*>&1", "3>&1", ">&log", ">& log", "&>log", "&> log", "&>>log", "&>> log", ">|log", ">| log"];

test("1: a skip flag after any redirect form is refused on a commit and a push", { timeout: 120000 }, () => {
  check(FORMS.flatMap((r) => [`git commit -m x ${r} -n`, `git commit ${r} -nm x`, `git commit -m x ${r} --no-verify`, `git push ${r} --no-verify`]),
    ["git push 2>&1 -n"]);
});

test("2: a command separator still ends the command, after a redirect too", { timeout: 120000 }, () => {
  const separators = ["&&", "&", ";", "|", "|&", "\n"];
  check(separators.map((s) => `git status 2>&1 ${s} git commit -n`), separators.map((s) => `git commit -m x 2>&1 ${s} echo -n`));
});

test("3: any reading refuses: what the typed line or the rewritten one shows", { timeout: 120000 }, () => {
  check(["echo a &>x git commit -n", "git commit -m x &>log -n", "echo a >& git commit -n"], []);
});

test("4: the readings stay apart: a variable set after the commit does not refuse it", { timeout: 120000 }, () => {
  check([], ["git commit -m x 2>&1; export GIT_CONFIG_COUNT=1"]);
});

test("5: a redirect to a file is a write to it, one to a descriptor writes no file", { timeout: 120000 }, () => {
  check([">&", "&>", "&>>", ">|"].map((r) => `echo x ${r}.trickster/runs.jsonl`), ["echo x >&out.txt", "echo x >&1", "echo x >&-"], { agent: true });
});

test("6: a redirect and a flag inside a quoted message, a comment or a heredoc body are text", { timeout: 120000 }, () => {
  check([], ['git commit -m "fix 2>&1 -n"', "git commit -m 'a &>log --no-verify'", "git status # git commit -m x 2>&1 -n"]);
  check([], ["cat <<'EOF' > f\ngit commit -m x 2>&1 -n\ngit push >|log --no-verify\nEOF"], { tool: "Bash" });
});

test("7: a comment neither hides a later bypass nor changes the answer of a redirected line", { timeout: 120000 }, () => {
  check(["# don't\ngit commit -m x 2>&1 -n"], []);
  const pairs = [["git commit -m x 2>&1 # -n here", "git commit -m x # -n here"], ["git push 2>&1 # never --no-verify", "git push # never --no-verify"],
    ["git status 2>&1 # all good", "git status # all good"]];
  const differ = TOOLS.flatMap((tool) => pairs.filter(([line, plain]) => Boolean(judge(line, { tool }).by) !== Boolean(judge(plain, { tool }).by)).map(([line]) => `${tool}: ${line}`));
  assert.deepEqual(differ, []);
});

test("8: the note on rtk shows only for a line behind rtk, and a substitution is read past its redirect", { timeout: 120000 }, () => {
  for (const tool of TOOLS) {
    const behind = judge("rtk git push 2>&1 --no-verify", { tool }), inside = judge("echo $(git push 2>&1 --no-verify)", { tool });
    assert.ok(behind.by && inside.by, `${tool}: both refused`);
    assert.match(behind.err, NOTE, tool);
    assert.doesNotMatch(inside.err, NOTE, tool);
  }
});

/** A project whose fetched base runs its checks on GitHub, with a `node --test` script (the wide-run row) */
function wideProject(t) {
  const lanes = [{ name: "a", command: "node --test test/a/one.test.js", files: ["a/**"] }];
  const p = tpls.copy(t, { config: minimalConfig({ branches: { base: "main" }, lanes, fallbackLane: "a", prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"] } }) });
  fs.writeFileSync(path.join(p.main, "package.json"), JSON.stringify({ scripts: { test: "node --test" } }));
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-qm", "package.json");
  gitIn(p.main, "update-ref", "refs/remotes/origin/main", "HEAD");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  return p.wt;
}

test("9: every gate that reads a line judges the words after its redirect", { timeout: 120000 }, (t) => {
  const lost = tree(copy(t), "lost one", { lose: true });
  const rows = [ // [the gate that refuses, the command, options]
    ["git-flags", "git commit -m x 2>&1 -n"],
    ["git-flags", 'bash >|log -c "git commit -n"'],
    ["git-flags", "trickster audit 2>&1 --stories", { agent: true }],
    ["no-python", "python -m 2>&1 pdb"],
    ["shell-traps", "node 2>&1 <<'EOF'\nx\nEOF"],
    ["pr-format", "gh pr 2>&1 create --title x --body y"],
    ["lost-worktree", "git 2>&1 commit -m x", { cwd: lost }],
    ["wide-run", "npm 2>&1 test", { cwd: wideProject(t) }],
    ["secret-read", "cat <&3 .env"],
  ];
  const judged = (line) => rows.map(([, command, options]) => [judge(line(command), options).by, command]), expected = rows.map(([gate, command]) => [gate, command]);
  assert.deepEqual(judged((command) => command.replace(/ (?:2>&1|>\|log|<&3)/, "")), expected, "without the redirect");
  assert.deepEqual(judged((command) => command), expected);
});

test("10: a subagent's forbidden verb is refused past a redirect anywhere in it", { timeout: 120000 }, () => {
  const lines = ["trickster story 2>&1 done 5", "trickster story log 5 x 2>&1 --kind decision", "trickster story 2>/dev/null answer 5 yes",
    "trickster story < in done 5", 'trickster story > "a b" done 5', "gh variable 2>/dev/null set X", "gh variable >|l set X"];
  assert.deepEqual(wrong(lines.map((line) => line.replace(/ (?:2>&1|2>\/dev\/null|< in|> "a b"|>\|l)/, "")), true, { agent: true }), [], "without the redirect");
  check(lines, [], { agent: true });
});

test("11: the everyday lines pass as before, for both tools, the main conversation and a subagent", { timeout: 120000 }, () => {
  const text = fs.readFileSync(path.join(ROOT, "test", "fixtures", "guard-redirects-lines.md"), "utf8");
  const lines = JSON.parse(/```json\r?\n([\s\S]*?)```/.exec(text)[1]);
  const refused = ["python 2>&1 x.py", "node server.js &> out.log & sleep 2", "node 2>&1 <<'EOF'\nx\nEOF", "node - 2>&1 <<'EOF'\nx\nEOF",
    "git commit --amend --no-edit 2>&1 # -n here", "git push 2>&1 # never --no-verify"];
  const passing = lines.filter((line) => !refused.includes(line));
  assert.deepEqual([lines.length, passing.length], [63, 57]);
  for (const agent of [false, true]) check(refused, passing, { agent });
});

test("12: a PowerShell block and a Bash line after an apostrophe in a comment still pass", { timeout: 120000 }, () => {
  check([], ["1..3 | % { Start-Sleep 30 } 2>&1", "if ($a) { python }"], { tool: "PowerShell" });
  check([], ["# don't\nsleep 30 2>&1"], { tool: "Bash" });
});

test("13: an owner command with a variable after a redirect is refused for the main conversation", { timeout: 120000 }, () => {
  const lines = ["trickster switch 2>&1 $name", "trickster switch 2>&1 name", "echo $name 2>&1"];
  const status = (command, tool) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")],
    { cwd: dir, input: JSON.stringify({ tool_name: tool, cwd: dir, tool_input: { command } }), env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, windowsHide: true, timeout: 30000 }).status;
  for (const tool of TOOLS) assert.deepEqual(lines.map((line) => status(line, tool)), [2, 0, 0], tool);
});

test("14: a subagent's verb is refused past a descriptor held in a variable", { timeout: 120000 }, () => {
  check(["$fd", "${fd}", '"$fd"'].map((fd) => `trickster story <&${fd} done 5`), [], { agent: true });
});

test("15: a clock an earlier hook of the process started does not refuse a redirected commit", { timeout: 120000 }, () => {
  for (const tool of TOOLS) {
    clock.start = performance.now() - 60000;
    let err = "";
    const code = runGates({ tool_name: tool, cwd: dir, tool_input: { command: "git commit -m x 2>&1" } }, GATES, { err: (text) => { err += text; }, out() {} });
    assert.deepEqual([code, err], [0, ""], tool);
  }
});

test("16: a redirect before the verb does not hide it", { timeout: 120000 }, () => {
  const lines = ["</dev/null git commit -n", "git </dev/null commit -n", "git 2>/dev/null commit -n"];
  check(lines, lines.map((line) => line.replace(" -n", "")));
});
