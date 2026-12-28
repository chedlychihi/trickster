// Journey rtk-step, part 1 (#908, docs/features/install-and-update.md, Test plan "Journey rtk-step" line 1): the safety step passes rtk's shortened command
// on only when that takes away no question or refusal the user has today. Here: an ask or deny rule that could name the command or a part of it ->
// as typed (no output at all). The step runs as Claude Code runs it, a plain-file fake rtk reached by a preload: the comment block of
// test/helpers/rtk-step.js (interface of the step: `node <copy> <rtk path>`, hook JSON on stdin). Part 2: rtk-step-2.test.js.
// Not tested: the managed settings file (it lives in a system folder a test never writes): the first real run.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { SKIP } = require("../helpers/rtk-setup");
const { stepWorld, typed, shortened } = require("../helpers/rtk-step");

const MERGE = "gh pr merge 1";
const RULES = [
  ["`:*`", "Bash(gh pr merge:*)"], ["a space and *", "Bash(gh pr merge *)"], ["* at the end", "Bash(gh pr merge*)"], ["* around a word", "Bash(*merge*)"],
  ["* in the middle", "Bash(gh * 1)"], ["* in the middle, two", "Bash(gh * merge *)"], ["the exact command", "Bash(gh pr merge 1)"], ["only the program", "Bash(gh:*)"],
];
const EVERYTHING = [["`*`", "Bash(*)"], ["the bare rule Bash", "Bash"]];

for (const list of ["ask", "deny"]) {
  for (const [form, rule] of RULES) {
    test(`a ${list} rule written ${form} (${rule}): the command it names runs as typed, another is shortened`, { timeout: 120000, skip: SKIP }, async (t) => {
      const w = stepWorld(t);
      w.rule(w.user, list, rule);
      typed(assert, w.run(MERGE), rule);
      shortened(assert, w.run("git status"), "rtk git status", "a command no rule names is shortened");
    });
  }
  for (const [form, rule] of EVERYTHING) {
    test(`a ${list} rule that names every command, ${form}: everything runs as typed`, { timeout: 120000, skip: SKIP }, async (t) => {
      const w = stepWorld(t);
      w.rule(w.user, list, rule);
      for (const command of [MERGE, "git status", "ls"]) typed(assert, w.run(command), `${rule}: ${command}`);
    });
  }
  for (const file of ["user", "proj", "local"]) {
    test(`a ${list} rule in the ${file === "proj" ? "project's" : file === "local" ? "project's local" : "user's"} settings: as typed`, { timeout: 120000, skip: SKIP }, async (t) => {
      const w = stepWorld(t);
      w.rule(w[file], list, "Bash(gh pr merge:*)");
      typed(assert, w.run(MERGE), file);
      shortened(assert, w.run("git status"), "rtk git status");
    });
  }
}

test("a rule written with a space and * also names the command without arguments: as typed", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(w.user, "ask", "Bash(gh pr merge *)");
  typed(assert, w.run("gh pr merge"), "gh pr merge");
});

test("an ask rule in ~/.claude/settings.json when CLAUDE_CONFIG_DIR is not set: as typed", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(path.join(w.home, ".claude", "settings.json"), "ask", "Bash(gh pr merge:*)");
  const env = { ...w.stepEnv }; delete env.CLAUDE_CONFIG_DIR;
  const ran = require("node:child_process").spawnSync(process.execPath, [w.step, w.rtk], { cwd: w.project, env, encoding: "utf8", windowsHide: true, timeout: 20000,
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: MERGE }, permission_mode: "bypassPermissions", cwd: w.project }) });
  typed(assert, ran, "the home's settings");
});

// where the rule names the command, however the command is put together: the rule is `Bash(gh pr merge:*)` in the project's settings
const SHAPES = [
  ["alone", MERGE], ["after &&", "echo a && gh pr merge 1"], ["after ;", "echo a ; gh pr merge 1"], ["after a pipe", "echo a | gh pr merge 1"],
  ["after a line break", "echo a\ngh pr merge 1"], ["in $( )", "echo $(gh pr merge 1)"], ["in backticks", "echo `gh pr merge 1`"],
  ["behind a variable", "X=1 gh pr merge 1"], ["behind env X=1", "env X=1 gh pr merge 1"], ["after cd a &&", "cd a && gh pr merge 1"],
  ["in a subshell", "(gh pr merge 1)"], ["inside bash -c", "bash -c 'gh pr merge 1'"], ["after ||", "false || gh pr merge 1"], ["in the background", "gh pr merge 1 &"],
];
for (const [where, command] of SHAPES) {
  test(`an ask rule names a command ${where}: as typed`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    w.rule(w.proj, "ask", "Bash(gh pr merge:*)");
    typed(assert, w.run(command), command);
  });
}

test("a project whose settings stand above the session's folder: its ask rule still holds", { timeout: 120000, skip: SKIP }, async (t) => {
  const w = stepWorld(t);
  w.rule(w.proj, "ask", "Bash(gh pr merge:*)");
  const deeper = path.join(w.project, "packages", "web");
  typed(assert, w.run(MERGE, { cwd: deeper }), "two folders below the project");
  w.rule(w.local, "deny", "Bash(gh pr merge:*)");
  typed(assert, w.run(MERGE, { cwd: deeper }), "the local settings above too");
});
