// Journey rtk-step, part 2 (#908, docs/specs/only-rtk.md value 6, Test plan "Journey rtk-step" lines 2 to 4): a command rtk turns into more than `rtk` in
// front of the same words, or that reads files under a read or edit rule, runs as typed; in a mode where Claude Code asks by itself, rtk's "allow" is
// passed on only when an allow rule of the user names the command; rtk missing, failing, hanging or printing rubbish, a broken settings file or a broken
// input all end as typed, exit code 0, no refusal; the step has no way in for another program. The fixtures: the comment block of test/helpers/rtk-step.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SKIP } = require("../helpers/rtk-setup");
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
