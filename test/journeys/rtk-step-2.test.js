// Journey rtk-step, part 2 (#908, docs/specs/only-rtk.md value 6, Test plan "Journey rtk-step" lines 2 to 4): a command rtk turns into more than `rtk` in
// front of the same words, or that reads files under a read or edit rule, runs as typed; in a mode where Claude Code asks by itself, rtk's "allow" is
// passed on only when an allow rule of the user names the command; rtk missing, failing, hanging or printing rubbish, a broken settings file or a broken
// input all end as typed, exit code 0, no refusal; the step has no way in for another program. The fixtures: the comment block of test/helpers/rtk-step.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/rtk-setup");
const { SKIP } = H;
const { stepWorld, typed, shortened, SOURCE } = require("../helpers/rtk-step");


test("rtk's version of `cat .env` is `rtk read .env`, more than `rtk` in front: as typed, with no rule at all", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  typed(assert, w.run("cat .env"), "cat .env");
  typed(assert, w.run("cat notes.txt", { mode: "auto" }), "cat notes.txt in auto");
  shortened(assert, w.run("git status"), "rtk git status", "the same step shortens a plain command");
});

const READS = [["Read(./.env)", "deny"], ["Read(./secrets/**)", "ask"], ["Edit(/src/**)", "ask"], ["Edit(/src/**)", "deny"], ["Read", "deny"]];
for (const [rule, list] of READS) {
  test(`a ${list} rule on files (${rule}): \`grep x .env\` runs as typed, \`git status\` is shortened`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    w.rule(w.user, list, rule);
    typed(assert, w.run("grep x .env"), "grep x .env");
    shortened(assert, w.run("git status"), "rtk git status", "a command that reads no file");
  });
}
for (const command of ["head -3 a.txt", "tail -n 2 a.log", "rg foo src", "sed -n 1p a.txt", "less a.txt", "awk 1 a.txt"]) {
  test(`a deny rule on reading files: \`${command}\` runs as typed`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    w.rule(w.proj, "deny", "Read(./.env)");
    typed(assert, w.run(command), command);
  });
}

test("default mode: rtk says allow and an allow rule of the user names the command: shortened", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(w.user, "allow", "Bash(git status:*)");
  shortened(assert, w.run("git status", { mode: "default" }), "rtk git status");
});

for (const mode of ["default", "acceptEdits", "plan", null]) {
  test(`${mode ? `${mode} mode` : "no mode in the input"}: rtk says allow, no allow rule names the command: as typed (Claude Code would ask)`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    typed(assert, w.run("git status", { mode }), "no rules");
    w.rule(w.user, "allow", "Bash(ls:*)");
    typed(assert, w.run("git status", { mode }), "an allow rule for another command");
  });
}

test("default mode: rtk says nothing: as typed, with or without an allow rule", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.side({ claude: "none" });
  typed(assert, w.run("git status", { mode: "default" }), "nothing said");
  w.rule(w.user, "allow", "Bash(git status:*)");
  typed(assert, w.run("git status", { mode: "default" }), "nothing said, an allow rule");
});

for (const mode of ["auto", "bypassPermissions"]) {
  test(`${mode} mode: shortened with no rule and with an allow rule; nothing to pass when rtk says nothing`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    shortened(assert, w.run("git status", { mode }), "rtk git status", "no rule");
    w.rule(w.user, "allow", "Bash(git status:*)");
    shortened(assert, w.run("git status", { mode }), "rtk git status", "an allow rule");
    w.side({ claude: "none" });
    typed(assert, w.run("git status", { mode }), "rtk says nothing");
  });
}

const BREAKS = [
  ["rtk missing", (w) => ({ rtk: path.join(w.root, "no", "rtk") })],
  ["rtk failing", (w) => { w.side({ claude: "fail" }); return {}; }],
  ["rtk hanging", (w) => { w.side({ claude: "hang" }); return {}; }],
  ["rtk printing rubbish", (w) => { w.side({ claude: "rubbish" }); return {}; }],
  ["the user's settings not parsing", (w) => { w.put(w.user, "{ nope"); return {}; }],
  ["the project's settings not parsing", (w) => { w.put(w.proj, "{ nope"); return {}; }],
  ["the local settings not parsing", (w) => { w.put(w.local, "[1, 2"); return {}; }],
  ["the input not JSON", () => ({ input: "this is not json" })],
  ["the input empty", () => ({ input: "" })],
  ["the input without a command", () => ({ input: JSON.stringify({ tool_name: "Bash", tool_input: {}, permission_mode: "auto" }) })],
  ["the tool not Bash", () => ({ input: JSON.stringify({ tool_name: "Read", tool_input: { file_path: "a" }, permission_mode: "auto" }) })],
];
for (const [what, arrange] of BREAKS) {
  test(`${what}: as typed, exit code 0, no refusal, no output`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    typed(assert, w.run("git status", arrange(w)), what); // the hang ends by the step's own limit (spawnSync's 20 s would show as a signal)
  });
}

test("the step has no way in for another program: only the one it is given is started, whatever sits beside it or in the environment", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  const other = path.join(w.root, "other rtk", path.basename(w.rtk));
  fs.mkdirSync(path.dirname(other), { recursive: true }); fs.writeFileSync(other, "x");
  for (const name of ["rtk", "rtk.exe", "rtk.cmd", "rtk-step.json", "rtk.json", "config.json", "step.json"]) fs.writeFileSync(path.join(w.bin, name), JSON.stringify({ program: other, rtk: other, path: other }));
  const env = { RTK: other, RTK_PROGRAM: other, TRICKSTER_RTK: other, TRICKSTER_RTK_PROGRAM: other, RTK_PATH: other };
  shortened(assert, w.run("git status", { env }), "rtk git status");
  const starts = w.calls("spawn");
  assert.ok(starts.length >= 1, "the step started rtk");
  assert.deepEqual([...new Set(starts.map((call) => path.resolve(call.file).toLowerCase()))], [path.resolve(w.rtk).toLowerCase()], "only the program it was given, no shell, no other file");
});

test("the step is one file that requires only node's own modules, so its copy in ~/.trickster/bin runs alone", { timeout: 120000, skip: SKIP }, async () => {
  const source = fs.readFileSync(SOURCE, "utf8");
  assert.doesNotMatch(source, /require\(\s*["'`]\.{1,2}\//, "a copy in ~/.trickster/bin has no neighbours to require");
  assert.doesNotMatch(source, /require\(\s*["'`](?!node:)/, "only node's own modules");
  assert.ok(source.length > 0);
});

// Security review of #908 (docs/specs/only-rtk.md value 6 after it): the five blocking findings, each with its test
const MERGE = "gh pr merge 1";
const answer = (ran) => JSON.parse(ran.stdout).hookSpecificOutput;

test("finding 1: the project is the folder the session started in (CLAUDE_PROJECT_DIR) as well as the current one", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(w.local, "ask", "Bash(gh pr merge:*)");
  const elsewhere = path.join(w.root, "somewhere else é");
  typed(assert, w.run(MERGE, { cwd: elsewhere, env: { CLAUDE_PROJECT_DIR: w.project } }), "after a cd into another folder");
  shortened(assert, w.run("git status", { cwd: elsewhere, env: { CLAUDE_PROJECT_DIR: w.project } }), "rtk git status");
});

test("finding 1: a worktree (.git is a file) also takes the main checkout's two settings files", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  const main = path.join(w.root, "main é"), tree = path.join(w.root, "trees é", "a");
  fs.mkdirSync(path.join(main, ".git", "worktrees", "a"), { recursive: true });
  fs.mkdirSync(tree, { recursive: true });
  fs.writeFileSync(path.join(tree, ".git"), `gitdir: ${H.forward(path.join(main, ".git", "worktrees", "a"))}\n`);
  w.rule(path.join(main, ".claude", "settings.local.json"), "ask", "Bash(gh pr merge:*)");
  typed(assert, w.run(MERGE, { cwd: tree }), "the ask rule of the main checkout's local settings");
  w.rule(path.join(main, ".claude", "settings.json"), "deny", "Bash(gh pr close:*)");
  typed(assert, w.run("gh pr close 1", { cwd: tree }), "and its settings.json");
});

for (const mode of ["auto", "bypassPermissions"]) {
  test(`finding 2: in ${mode} mode the rewrite goes on without rtk's decision, with an allow rule too`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    w.rule(w.user, "allow", "Bash(git push)");
    for (const command of ["git push --force origin main", "git status"]) {
      const out = answer(w.run(command, { mode }));
      assert.equal(out.updatedInput.command, `rtk ${command}`);
      assert.equal(out.permissionDecision, undefined, `${command}: no decision passed on`);
      assert.equal(out.permissionDecisionReason, undefined, `${command}: no reason passed on`);
    }
  });
}

test("finding 2: default mode: an allow rule that does not parse names no command; an exact rule names only that command", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(w.user, "allow", "Bash(git push)", "mcp__github__*", "mcp__x(");
  typed(assert, w.run("git push --force origin main", { mode: "default" }), "rtk reads `Bash(git push)` as a prefix; the step does not");
  typed(assert, w.run("git status", { mode: "default" }), "a rule that cannot be read names nothing");
  const out = answer(w.run("git push", { mode: "default" }));
  assert.equal(out.permissionDecision, "allow", "the exact command, named by a rule of the user: allow passed on");
});

test("finding 2: a PowerShell rule is no allow for a Bash command; a rule that cannot be read still names every command for ask and deny", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(w.user, "allow", "PowerShell(git status:*)");
  typed(assert, w.run("git status", { mode: "default" }), "PowerShell is not Bash");
  const v = stepWorld(t);
  v.rule(v.user, "ask", "Bash(((");
  typed(assert, v.run("git status"), "an ask rule in doubt");
});

test("finding 3: where Claude Code asks by itself, a command that reads files runs as typed, an allow rule or not", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(w.user, "allow", "Bash(ls:*)", "Bash(grep:*)", "Bash(find:*)", "Bash(git status:*)");
  for (const command of ["ls ../../private", "grep -r password ../../private", "find . -delete"]) typed(assert, w.run(command, { mode: "default" }), command);
  shortened(assert, w.run("git status", { mode: "default" }), "rtk git status", "a command that reads no file");
});

for (const [what, rule, command] of [
  ["a star escaped", "Bash(git add \\*)", "git add *"],
  ["brackets and a quote escaped", 'Bash(git commit -m "fix\\(ui\\)*)', 'git commit -m "fix(ui): x"'],
  ["a Windows path with its backslashes", "Bash(type C:\\tmp\\x:*)", "type C:\\tmp\\x"],
]) {
  test(`finding 4: a deny rule with ${what} names the command`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    w.rule(w.user, "deny", rule);
    typed(assert, w.run(command), rule);
  });
}

test("finding 5: the organisation's remote-settings.json in the Claude folder counts as managed", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(path.join(w.claude, "remote-settings.json"), "deny", "Bash(gh pr merge:*)");
  typed(assert, w.run(MERGE), "a deny rule from the server");
  w.put(path.join(w.claude, "remote-settings.json"), "{ nope");
  typed(assert, w.run("git status"), "one that cannot be read");
});

const POLICY = { skip: SKIP || (!H.WIN && "the registry policies are read on Windows only"), timeout: 120000 };
test("finding 5 (Windows): the system policy in HKLM (reg.exe, here a fake the preload puts in its place) counts; a policy that cannot be read is as typed", POLICY, async (t) => {
  const w = stepWorld(t);
  const policy = (rules) => ({ env: { FAKE_POLICY: JSON.stringify({ permissions: { deny: rules } }) } });
  typed(assert, w.run(MERGE, policy(["Bash(gh pr merge:*)"])), "a deny rule in the policy");
  shortened(assert, w.run("git status", policy(["Bash(gh pr merge:*)"])), "rtk git status", "another command");
  typed(assert, w.run("git status", { env: { FAKE_POLICY: "{ nope" } }), "a policy that does not parse");
  assert.ok(w.calls("policy").length >= 2, "reg was asked (through the fake), HKLM and HKCU");
  const before = w.calls("policy").length;
  w.rule(w.user, "deny", "Bash(git status:*)");
  typed(assert, w.run("git status"), "settled before any rewrite");
  assert.equal(w.calls("policy").length, before, "the policies are read only when a rewrite is about to be passed on");
});

test("finding 5: the policy readers, parsed alone with a start of the test's own (a caller in the process; the real registry is never touched)", { timeout: 120000, skip: SKIP }, async () => {
  const { policies } = require(SOURCE);
  const settings = { permissions: { deny: ["Bash(gh pr merge:*)"] } };
  const line = (json) => ({ status: 0, stdout: `\nHKEY\\x\n    Settings    REG_SZ    ${json}\n` });
  const asked = [];
  const found = policies((file, args) => { asked.push([file, ...args]); return args[1].startsWith("HKLM") ? line(JSON.stringify(settings)) : { status: 1, stdout: "" }; }, "win32");
  assert.deepEqual(found, [settings]);
  assert.equal(asked.length, 2, "HKLM and HKCU");
  assert.ok(path.win32.isAbsolute(asked[0][0]) && /reg(\.exe)?$/i.test(asked[0][0]), "reg by its full path");
  assert.deepEqual(policies(() => ({ status: 1, stdout: "" }), "win32"), [], "not there");
  assert.throws(() => policies(() => line("{ nope"), "win32"), "a value that is there and does not parse");
  assert.throws(() => policies(() => ({ error: new Error("blocked"), status: null }), "win32"), "reg cannot start: not the same as not there");
  assert.deepEqual(policies(() => { throw new Error("no program"); }, "linux"), [], "no policy source on linux");
});

test("a rule with many free stars does not hang the step (the rule's parts are looked for in order)", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(w.user, "ask", "Bash(* a * the * in * x *)");
  const began = Date.now(), command = `echo ${"a the in ".repeat(1000)}`.trim();
  shortened(assert, w.run(command, { timeout: 15000 }), `rtk ${command}`, "no `x` in the command: the rule names nothing");
  assert.ok(Date.now() - began < 8000, `took ${Date.now() - began} ms`);
});
