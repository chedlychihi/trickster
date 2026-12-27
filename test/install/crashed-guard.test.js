// #1204 (docs/specs/crashed-guard.md): after a safety check crashes, a subagent's shell calls and writes are refused and
// the cause is named; the main conversation gets no new refusal. Real stub, a temporary project, injected faults.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, project } = require("../helpers/project");
const { STUB, setHooks, fakeHook, withCopy } = require("../helpers/fast-hooks");

// planted secrets, built from pieces so the secret scan stays quiet
const TOKEN = ["gh", "p_"].join("") + "a1".repeat(18);
const PASSWORD = "hunter2" + "zebra";
const MESSAGE = `boom é ${TOKEN} https://bob:${PASSWORD}@host.example/x ${"z".repeat(300)}\nSECOND-LINE`;
const BOOM = `throw new Error(${JSON.stringify(MESSAGE)});`;

const SAFETY = "(?:fact-guard|shell-gates|references-write)";
const STUB_LINE = new RegExp(`^Blocked: the ${SAFETY} check crashed: (.*)\\. Report this line in your hand-off\\.\\r?$`, "m");

const AGENT = { agent_id: "a1", agent_type: "general-purpose" };
const SHELL = ["fact-guard", "shell-gates"];
const WRITE = ["fact-guard", "references-write"];
const shell = (command, who = {}, tool = "Bash") => ({ names: SHELL, input: { hook_event_name: "PreToolUse", tool_name: tool, tool_input: { command }, ...who } });
const write = (dir, who = {}, tool = "Write") => ({ names: WRITE, input: { hook_event_name: "PreToolUse", tool_name: tool, tool_input: { file_path: path.join(dir, "a.txt") }, ...who } });

/** One call of a stub, async so that the calls of one fault run side by side */
const fire = (dir, { names, input }, { stub = STUB, env = {} } = {}) => new Promise((resolve) => {
  const child = spawn(process.execPath, [stub, ...names], { cwd: dir, windowsHide: true, timeout: 90000, env: { ...process.env, CLAUDE_PROJECT_DIR: dir, TRICKSTER_LOAD_FACTOR: "3", ...env } });
  let stderr = "";
  child.on("error", () => child.kill()); // a child that could not be run or stopped: the close below still answers
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdout.resume();
  child.stdin.on("error", () => {});
  child.on("close", (status) => resolve({ status, stderr }));
  child.stdin.end(JSON.stringify({ session_id: "s1", cwd: dir, ...input }));
});

/** No secret, no second line of the error, printable ASCII */
function clean(run, label) {
  for (const hidden of [TOKEN, PASSWORD, "SECOND-LINE"]) assert.ok(!run.stderr.includes(hidden), `${label}: ${hidden} printed: ${run.stderr}`);
  assert.match(run.stderr, /^[\x20-\x7e\r\n]*$/, label);
}
function refused(run, label, line = STUB_LINE) {
  assert.equal(run.status, 2, `${label}: refused, got ${run.status}: ${run.stderr}`);
  assert.match(run.stderr, line, label);
  clean(run, label);
}
const passes = (run, label) => { assert.equal(run.status, 0, `${label}: ${run.stderr}`); clean(run, label); };
/** The planted error as printed: redacted, 200 characters at most */
function cause(run, label) {
  const said = STUB_LINE.exec(run.stderr)[1];
  assert.match(said, /boom[^\n]*\[redacted\]/, label);
  assert.ok(said.length <= 200, `${label}: ${said.length} characters`);
}

/** Subagent: `trickster work turbo` and removing the pinned copy. Main conversation: `git status` passes, `git commit` is as `commit` says */
async function row(dir, { commit = 2, env } = {}) {
  const calls = [shell("trickster work turbo", AGENT), shell("rm -rf .trickster/pkg", AGENT), shell("git status"), shell("git commit -m x")];
  const [work, remove, status, committed] = await Promise.all(calls.map((call) => fire(dir, call, { env })));
  passes(status, "main conversation, git status");
  assert.equal(committed.status, commit, `main conversation, git commit: ${committed.stderr}`);
  clean(committed, "main conversation, git commit");
  return { work, remove, status };
}

/** project(t) with the pinned copy and one hook file of it broken */
function broken(t, changes) {
  const p = withCopy(project(t));
  setHooks(p.main, changes);
  return p.main;
}
/** The real hook file with `code` after it */
const patched = (name, code) => ({ [name]: `${fs.readFileSync(path.join(ROOT, "scripts", "hooks", `${name}.js`), "utf8")}\n${code}\n` });

for (const [fault, changes] of [["fact-guard throws", { "fact-guard": fakeHook(`  ${BOOM}`) }], ["run.js throws", { run: `${BOOM}\n` }]]) {
  test(`crash: refuses a subagent's shell calls with the cleaned cause when ${fault}`, { timeout: 120000 }, async (t) => {
    const { work, remove } = await row(broken(t, changes));
    for (const [label, run] of [["work turbo", work], ["rm state", remove]]) { refused(run, label); cause(run, label); }
  });
}

test("crash: refuses a subagent's shell calls with the cleaned cause when trust-guard.js throws inside fact-guard", { timeout: 120000 }, async (t) => {
  // the main conversation is never judged by this check: its commit passes
  const { work, remove } = await row(broken(t, patched("trust-guard", `module.exports.refusal = () => { ${BOOM} };`)), { commit: 0 });
  const line = /^Blocked:[^\n]*guard[^\n]*boom[^\n]*\[redacted\]/m;
  refused(work, "work turbo", line);
  refused(remove, "rm state", line);
});

test("crash: names the cleaned cause when one shell gate throws", { timeout: 120000 }, async (t) => {
  const { work, remove, status } = await row(broken(t, patched("git-flags", `module.exports.gate = () => { ${BOOM} };`)));
  assert.equal(work.status, 2, work.stderr);
  assert.equal(remove.status, 2, remove.stderr);
  assert.match(status.stderr, /git-flags crashed[^\n]*boom[^\n]*\[redacted\]/);
});

test("crash: refuses a subagent's shell calls with the cause when git times out with GIT_DIR set", { timeout: 120000 }, async (t) => {
  const dir = broken(t, {});
  const fake = path.join(path.dirname(dir), "fake-git.js");
  fs.writeFileSync(fake, `const cp = require("node:child_process");
const real = cp.execFileSync;
cp.execFileSync = (file, ...rest) => { if (file !== "git") return real(file, ...rest); throw Object.assign(new Error("spawnSync git ETIMEDOUT"), { code: "ETIMEDOUT" }); };
`);
  const env = { GIT_DIR: path.join(dir, ".git"), NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fake.replace(/\\/g, "/")}"` };
  const { work, remove } = await row(dir, { env });
  for (const [label, run] of [["work turbo", work], ["rm state", remove]]) {
    refused(run, label);
    assert.match(STUB_LINE.exec(run.stderr)[1], /ETIMEDOUT/, label);
  }
});

test("crash: refuses a subagent's Write when references-write throws, not the main conversation's", { timeout: 120000 }, async (t) => {
  const dir = broken(t, { "references-write": fakeHook(`  ${BOOM}`) });
  const [agent, main] = await Promise.all([fire(dir, write(dir, AGENT)), fire(dir, write(dir))]);
  passes(main, "main conversation, Write");
  refused(agent, "subagent, Write", /^Blocked: the references-write check crashed: .*\. Report this line in your hand-off\./m);
  cause(agent, "subagent, Write");
});

/** A copy of the plugin's stub in `dir`; returns the stub's path */
function plugin(dir, manifest) {
  fs.mkdirSync(path.join(dir, "hooks"), { recursive: true });
  fs.mkdirSync(path.join(dir, ".claude-plugin"));
  for (const name of ["pinned.js", "stub-parts.js"]) fs.copyFileSync(path.join(ROOT, "hooks", name), path.join(dir, "hooks", name));
  fs.writeFileSync(path.join(dir, ".claude-plugin", "plugin.json"), manifest);
  return path.join(dir, "hooks", "pinned.js");
}

test("refuses only a subagent's PreToolUse shell call or write, only in a trickster project", { timeout: 120000 }, async (t) => {
  const p = project(t);
  // an unreadable plugin.json crashes the stub before it looks at the folder
  const options = { stub: plugin(path.join(p.dir, "plugin"), "{ not json") };
  const below = path.join(p.main, "sub folder");
  const bare = path.join(p.dir, "no project");
  fs.mkdirSync(below);
  fs.mkdirSync(bare);
  const REFUSED = [
    ...["Bash", "PowerShell", "Monitor"].map((tool) => [tool, p.main, shell("ls", AGENT, tool)]),
    ...["Write", "Edit"].map((tool) => [tool, p.main, write(p.main, AGENT, tool)]),
    ["a folder below the project", below, shell("ls", AGENT)],
  ];
  const PASSED = [
    ["Bash, main conversation", p.main, shell("ls")],
    ["Write, main conversation", p.main, write(p.main)],
    ["Read", p.main, shell("ls", AGENT, "Read")],
    ["PostToolUse", p.main, { names: SHELL, input: { ...shell("ls", AGENT).input, hook_event_name: "PostToolUse" } }],
    ["no trickster.config.json", bare, shell("ls", AGENT)],
  ];
  const run = ([, dir, call]) => fire(dir, call, options);
  const [refusals, passed] = await Promise.all([Promise.all(REFUSED.map(run)), Promise.all(PASSED.map(run))]);
  refusals.forEach((one, at) => refused(one, REFUSED[at][0]));
  passed.forEach((one, at) => passes(one, PASSED[at][0]));
});

test("fallback: only git writes are refused when the subagent check cannot load", { timeout: 120000 }, async (t) => {
  const dir = broken(t, { run: `${BOOM}\n` });
  const home = path.join(path.dirname(dir), "plugin");
  const stub = plugin(home, fs.readFileSync(path.join(ROOT, ".claude-plugin", "plugin.json"), "utf8"));
  refused(await fire(dir, shell("ls", AGENT), { stub }), "with the check, the subagent is refused");
  fs.writeFileSync(path.join(home, "hooks", "stub-parts.js"), 'throw new Error("no parts");\n');
  const [commit, list] = await Promise.all(["git commit -m x", "ls"].map((command) => fire(dir, shell(command, AGENT), { stub })));
  assert.equal(commit.status, 2, commit.stderr);
  assert.match(commit.stderr, /^Blocked:/m);
  assert.equal(list.status, 0, list.stderr);
});

test("cleans the cause when the folder check of a Write cannot finish", { timeout: 120000 }, (t) => {
  const p = project(t);
  const { clock } = require(path.join(ROOT, "scripts", "hooks", "git-flags-parse.js"));
  const { fileHit } = require(path.join(ROOT, "scripts", "hooks", "own-folders.js"));
  const kept = Object.getOwnPropertyDescriptor(clock, "budget");
  Object.defineProperty(clock, "budget", { configurable: true, get: () => { throw new Error(MESSAGE); } });
  t.after(() => Object.defineProperty(clock, "budget", kept));
  const why = fileHit(path.join(p.main, "notes.md"), { root: p.main });
  assert.match(why, /could not finish \(boom \? \[redacted\]/);
  for (const hidden of [TOKEN, PASSWORD, "SECOND-LINE"]) assert.ok(!why.includes(hidden), why);
});

test("both cleaners hide every secret form and keep the words around it", { timeout: 120000 }, () => {
  const { ascii } = require(path.join(ROOT, "hooks", "pinned.js"));
  const { errorLine } = require(path.join(ROOT, "scripts", "checks", "secrets.js"));
  const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIi" + PASSWORD, "sig" + PASSWORD].join(".");
  const key = "-----BEGIN RSA PRIVATE" + ` KEY-----${PASSWORD}`;
  const forms = [`GITHUB_TOKEN=${PASSWORD}`, `"password": "${PASSWORD}"`, `client_secret: ${PASSWORD}`, `api-key=${PASSWORD}`, `Bearer ${PASSWORD}`, `https://${PASSWORD}@host.example`, TOKEN,
    `DB_PASSWORD=${PASSWORD}`, `aws_secret_access_key=${PASSWORD}`, `clientSecret: '${PASSWORD}'`, `pwd=${PASSWORD}`, `--password ${PASSWORD}`, `curl -u bob:${PASSWORD}`, `password=aa,${PASSWORD}`, jwt, key];
  for (const [name, clean] of [["stub", ascii], ["copy", (text) => errorLine(new Error(text))]]) {
    for (const form of forms) {
      const said = clean(`boom ${form}`);
      assert.ok(said.startsWith("boom ") && said.includes("[redacted") && !said.includes(PASSWORD) && !said.includes(TOKEN), `${name}: ${said}`);
    }
  }
});

// no cleaner at all, or one that throws
const CLEANERS = [["cannot load", 'throw new Error("no cleaner");'], ["throws", 'module.exports.errorLine = module.exports.scrub = () => { throw new Error("cleaner broke"); };']];
for (const [fault, code] of CLEANERS) {
  test(`refuses the main conversation's refused calls when the cleaner ${fault}`, { timeout: 120000 }, async (t) => {
    const p = withCopy(project(t));
    const copy = setHooks(p.main, patched("git-flags", 'module.exports.gate = () => { throw new Error("boom"); };'));
    fs.appendFileSync(path.join(copy, "scripts", "checks", "secrets.js"), `\n${code}\n`);
    setHooks(p.main, {}); // records the changed copy
    const trusted = { names: WRITE, input: { hook_event_name: "PreToolUse", tool_name: "Write", tool_input: { file_path: path.join(p.main, ".git", "trickster", "approvals.json"), content: "x" } } };
    const calls = { "python -c": shell("python -c 'print(1)'"), "--no-verify": shell("git commit --no-verify -m x"), "Write of a trust file": trusted,
      // secret-read itself needs the module's isEnvFile
      ...(fault === "throws" && { "cat .env": shell("cat .env") }) };
    await Promise.all(Object.entries(calls).map(async ([label, call]) => {
      const run = await fire(p.main, call);
      assert.equal(run.status, 2, `${label}: ${run.stderr}`);
      assert.match(run.stderr, /^Blocked:/m, label);
    }));
  });
}

test("refuses a subagent's call when a safety hook ends the process without an answer, not the main conversation's", { timeout: 120000 }, async (t) => {
  const dir = broken(t, { "fact-guard": fakeHook("  process.exit(0);") });
  const [agent, main] = await Promise.all([fire(dir, shell("trickster work turbo", AGENT)), fire(dir, shell("git status"))]);
  passes(main, "main conversation");
  refused(agent, "subagent");
});
