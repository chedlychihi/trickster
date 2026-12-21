// Journey rtk-step, part 3 (#908, security review round 2): the step reads an ask or deny rule WIDER than Claude Code does, always: quotes and backslashes
// dropped, blanks folded, a star takes the blanks, slashes and colons beside it (`/**/` is no folder). In doubt the command runs as typed; a rule for
// another command must not stop the shortening. And one deadline for everything the step starts. Fixtures: the comment block of test/helpers/rtk-step.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { SKIP } = require("../helpers/rtk-setup");
const { stepWorld, typed, shortened, SOURCE } = require("../helpers/rtk-step");

// [what, rule, a command it names]
const NAMES = [
  ["`/**/` with no folder", "Bash(git add src/**/.env)", "git add src/.env"],
  ["`/**/` with a folder", "Bash(git add src/**/.env)", "git add src/a/b/.env"],
  ["two spaces in the rule", "Bash(gh  pr merge:*)", "gh pr merge 1"],
  ["a tab in the rule", "Bash(gh\tpr merge:*)", "gh pr merge 1"],
  ["a space after the bracket", "Bash( gh pr merge:*)", "gh pr merge 1"],
  ["two spaces in the command", "Bash(gh pr merge:*)", "gh  pr   merge 1"],
  ["a star escaped", "Bash(git add \\*)", "git add *"],
  ["brackets and a quote escaped", 'Bash(git commit -m "fix\\(ui\\)*)', 'git commit -m "fix(ui): x"'],
  ["a Windows path with its backslashes", "Bash(type C:\\tmp\\x:*)", "type C:\\tmp\\x"],
  ["a star in the middle", "Bash(gh * 1)", "gh pr merge 1"],
  ["stars around a word", "Bash(*merge*)", "gh pr merge 1"],
  ["a colon before the star", "Bash(gh pr merge:*)", "echo a && gh pr merge 1"],
  ["a rule that ends in a space and a star", "Bash(gh pr merge *)", "gh pr merge"],
];
// rules for another command: `git status` stays shortened (else the step shortens nothing)
const OTHER = ["Bash(gh pr merge:*)", "Bash(git push:*)", "Bash(rm -rf:*)", "Bash(git add src/**/.env)", "Bash(*curl* | *sh*)", "Bash(npm run build:*)", "Bash(docker *)", "Bash(git commit -m \"fix\\(ui\\)*)", "Bash(git stash:*)"];

for (const list of ["ask", "deny"]) {
  for (const [what, rule, command] of NAMES) {
    test(`a ${list} rule with ${what} names the command: as typed`, { timeout: 120000, skip: SKIP }, async (t) => {
      const w = stepWorld(t);
      w.rule(w.user, list, rule);
      typed(assert, w.run(command), `${rule} against ${command}`);
    });
  }
  test(`${list} rules for other commands leave \`git status\` shortened`, { timeout: 120000, skip: SKIP }, async (t) => {
    const w = stepWorld(t);
    w.rule(w.user, list, ...OTHER);
    shortened(assert, w.run("git status"), "rtk git status", OTHER.join(" "));
  });
}

test("one deadline for the whole step: the policy reads get what rtk left, and none starts after it", { timeout: 120000, skip: SKIP }, async () => {
  const { policies } = require(SOURCE);
  const timeouts = [];
  const start = (file, args, options) => { timeouts.push(options.timeout); return { status: 1, stdout: "" }; };
  policies(start, "win32", Date.now() + 1000);
  assert.equal(timeouts.length, 2);
  assert.ok(timeouts.every((one) => one > 0 && one <= 1000), `each read within the deadline: ${timeouts}`);
  timeouts.length = 0;
  assert.throws(() => policies(start, "win32", Date.now() - 1), "a deadline that has passed: nothing is started");
  assert.deepEqual(timeouts, []);
});
