// #1198 (docs/features/reviews-and-building.md, journey extend-place): `trickster extend check` holds an own agent or skill to the
// form, `extend place` writes its entry only after a passed try, and doctor names an entry that can never work.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { agentFile, NAME, FILE, ENTRY } = require("../helpers/own-agents");
const { loadConfig } = require("../../scripts/lib/config");

const T = { timeout: 180000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const cli = (cwd, ...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000 });
const config = (dir) => fs.readFileSync(path.join(dir, "trickster.config.json"), "utf8");
const PLACE = ["extend", "place", NAME, "--files", "src/commands/**", "--result", "stop"];

/** a project whose worktree holds the agent's file and, unless `tried` is null, the hand-off of a try */
function made(t, { agent = agentFile(), tried = "CHANGES: the planted fault found\nProcesses left: none\n", older = false, format, extra } = {}) {
  const p = project(t, format ? { config: minimalConfig({ version: format, ...extra }) } : {});
  put(p.wt, FILE, agent);
  p.tried = path.join(p.dir, "try é.md");
  if (tried !== null) {
    fs.writeFileSync(p.tried, tried);
    const at = new Date(Date.now() + (older ? -3600000 : 60000));
    fs.utimesSync(p.tried, at, at);
  }
  p.place = (extra = ["--tried", p.tried]) => cli(p.wt, ...PLACE, ...extra);
  return p;
}

/** refused by `extend` itself (never the CLI's usage for an unknown command), saying why */
function refused(run, why) {
  assert.notEqual(run.status, 0, say(run));
  assert.doesNotMatch(say(run), /setup --detect/, "`trickster extend` exists");
  assert.match(say(run), why);
}

const agents = (dir) => (JSON.parse(config(dir)).extensions || []).filter((one) => one.kind === "agent");

test("a good agent file passes `extend check`", T, (t) => {
  const p = made(t);
  const run = cli(p.wt, "extend", "check", NAME);
  assert.equal(run.status, 0, say(run));
});

test("a good file and a passed try: `place` writes the entry and the config is valid", T, (t) => {
  const p = made(t);
  const run = p.place();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(agents(p.wt), [{ kind: "agent", name: NAME, files: ["src/commands/**"], result: "stop" }]);
  assert.doesNotThrow(() => loadConfig(p.wt));
});

// an agent entry is known from format 24: an older version then says the file is newer, not "unknown entry"
for (const [before, after] of [[23, 24], [25, 25]]) {
  test(`\`place\` into a config at format ${before} leaves it at ${after}`, T, (t) => {
    const p = made(t, { format: before });
    const run = p.place();
    assert.equal(run.status, 0, say(run));
    assert.equal(JSON.parse(config(p.wt)).version, after);
  });
}

// the raised number would hide the steps below it from every later update, so `place` runs them itself
for (const [format, extra, expected] of [
  [14, { trickster: "0.8.0" }, { trickster: undefined, minVersion: "0.8.0" }],
  [16, { trickster: undefined, graph: { afterMerge: false } }, { graph: undefined }],
]) {
  test(`\`place\` into a config at format ${format} converts it before raising the number`, T, (t) => {
    const p = made(t, { format, extra });
    const run = p.place();
    assert.equal(run.status, 0, say(run));
    const written = JSON.parse(config(p.wt));
    assert.equal(written.version, 24);
    for (const [key, value] of Object.entries(expected)) assert.equal(written[key], value, key);
  });
}

for (const [what, options, extra] of [
  ["no --tried", {}, []],
  ["a hand-off that is not there", { tried: null }],
  ["a hand-off older than the agent file", { older: true }],
  ["APPROVED on the planted fault", { tried: "APPROVED: all fine\nProcesses left: none\n" }],
]) {
  test(`\`place\` refuses ${what} and leaves the config as it was`, T, (t) => {
    const p = made(t, options);
    const before = config(p.wt);
    refused(p.place(extra), /tried|hand-?off|try/i);
    assert.equal(config(p.wt), before);
  });
}

test("`place --result stop` refuses an agent that may change files", T, (t) => {
  const p = made(t, { agent: agentFile({ tools: "Read, Edit" }) });
  const before = config(p.wt);
  refused(p.place(), /Edit/);
  assert.equal(config(p.wt), before);
});

test("`place --result stop` refuses an agent with no shell to record its verdict with", T, (t) => {
  const p = made(t, { agent: agentFile({ tools: "Read, Grep, Glob" }) });
  const before = config(p.wt);
  refused(p.place(), /Bash or PowerShell/);
  assert.equal(config(p.wt), before);
});

test("`extend check` sees a refused key in quotes and a tool with a rule in brackets", T, (t) => {
  const p = made(t, { agent: agentFile({ '"permissionMode"': "bypassPermissions", "'hooks'": "{}", tools: "Read, Bash, Agent(x)" }) });
  const run = cli(p.wt, "extend", "check", NAME);
  for (const fault of [/permissionMode/, /hooks/, /Agent is refused/]) refused(run, fault);
});

test("`place --result stop` refuses Edit with a rule in brackets", T, (t) => {
  const p = made(t, { agent: agentFile({ tools: "Read, Bash, Edit(src/**)" }) });
  refused(p.place(), /Edit/);
});

test("halfway (file written, no entry): after a refused `place`, `place` again finishes", T, (t) => {
  const p = made(t, { tried: null });
  refused(p.place(), /tried|hand-?off|try/i);
  fs.writeFileSync(p.tried, "CHANGES: found\n");
  const at = new Date(Date.now() + 60000);
  fs.utimesSync(p.tried, at, at);
  const run = p.place();
  assert.equal(run.status, 0, say(run));
  assert.equal(agents(p.wt).length, 1);
});

test("`extend check` names every fault of a dangerous agent file in one run", T, (t) => {
  const p = project(t);
  put(p.wt, ".claude/agents/card-reviewer.md", "---\nname: other-name\ndescription: Checks things\ntools: \"*, Agent\"\neffort: high\npermissionMode: bypassPermissions\n" +
    `hooks: {}\nmcpServers: {}\n---\n${"x".repeat(7000)}\n`);
  const run = cli(p.wt, "extend", "check", "card-reviewer");
  for (const fault of [/name/i, /card-reviewer/, /Use when/, /\*/, /\bAgent\b/, /model/, /effort/, /agent-traps/, /Input/, /Steps/, /Limits/, /Report/, /permissionMode/, /hooks/, /mcpServers/, /6 ?KB/i]) refused(run, fault);
});

test("`extend check` refuses an agent file with no list of tools", T, (t) => {
  const p = made(t, { agent: agentFile({ tools: null }) });
  refused(cli(p.wt, "extend", "check", NAME), /tools/);
});

test("`extend check` passes a good skill and names every fault of a dangerous one", T, (t) => {
  const p = project(t);
  put(p.wt, ".claude/skills/release-notes/SKILL.md", "---\nname: release-notes\ndescription: Use when a release is prepared\n---\n1. Read the changes.\n2. Write the notes.\n\nEnds with the notes file.\n");
  const good = cli(p.wt, "extend", "check", "release-notes");
  assert.equal(good.status, 0, say(good));
  put(p.wt, ".claude/skills/release-notes/SKILL.md", `---\nname: other\ndescription: Notes\nallowed-tools: Bash\nhooks: {}\n---\n${"x".repeat(7000)}\n`);
  const bad = cli(p.wt, "extend", "check", "release-notes");
  for (const fault of [/name/i, /Use when/, /allowed-tools/, /hooks/, /numbered|steps/i, /6 ?KB/i]) refused(bad, fault);
});

/** doctor in a project with `entry` on its config → its run, and the same project's run without it */
function doctor(t, entry, files = {}) {
  const p = project(t, { config: minimalConfig({ extensions: [] }) });
  const before = cli(p.main, "doctor");
  for (const [name, text] of Object.entries(files)) put(p.main, name, text);
  put(p.main, "trickster.config.json", minimalConfig({ extensions: [entry] }));
  return { before, run: cli(p.main, "doctor") };
}

for (const [what, entry, files, line] of [
  ["its file is deleted", ENTRY, { "A/x.txt": "x" }, `note: agent ${NAME}: its file ${FILE} is missing`],
  ["no file matches its patterns", { ...ENTRY, files: ["src/commands/**"] }, { [FILE]: agentFile() }, `note: agent ${NAME}: no file of this project matches src/commands/**, so nothing ever starts it`],
]) {
  test(`doctor keeps one note when ${what}, with its exit code as before`, T, (t) => {
    const { before, run } = doctor(t, entry, files);
    assert.ok(say(run).split(/\r?\n/).includes(line), say(run));
    assert.equal(run.status, before.status, say(run));
  });
}
