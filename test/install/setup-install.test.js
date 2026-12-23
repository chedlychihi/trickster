// Setup and install, part 1 (docs/specs/setup-install.md, Test plan): hook git-flags (git's arguments, not text
// matching) and the hook registered; the deny list and the allow list: test/install/setup-install-deny.test.js.
// The hook runs as the plugin runs it: a child process with the PreToolUse JSON on stdin; exit 2 refuses.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");
const HOOK = path.join(ROOT, "scripts", "hooks", "git-flags.js");

/** { code, stderr } of the hook for one command, as the Bash or the PowerShell tool */
function run(command, tool = "Bash", extra = {}) {
  const child = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ tool_name: tool, tool_input: { command }, ...extra }), encoding: "utf8", windowsHide: true, timeout: 20000,
  });
  return { code: child.status, stderr: child.stderr || "" };
}

const PASSES = [
  'git commit -m "x --no-verify"', // text after -m
  "git commit -amn", // n is -m's value
  "git commit -F msg-n.txt",
  "git push -n", // dry run
  "git merge -n", // no stat
  "git rebase -n main",
  "git status && git log -n 3",
  "cat .trickster/approvals.json", // reading it
  "Get-Content .trickster/approvals.json",
  "trickster story fact 19 note --data '{\"text\":\"mentions approvals.json\"}'", // a text naming it
  'git commit -m "touch approvals.json"',
  'echo "git commit -n" | grep commit', // text, not a command
  // #383: the allowed git reads; --output is refused in any position (fix round 1)
  "git diff --output-indicator-new=+ HEAD",
  "git diff src/output.js", // a path naming output, no escape or expansion character
  "git log --format=%H -n 1 -- docs/output-format.md",
  'git commit -m "write $HOME/output (x)"', // a commit message is data
  "git diff --no-index -- f ../../outside.txt", // reads like Get-Content * (spec, Not included)
  "git log --ext-diff -p", // runs only a command from git config, which no allowed rule can set
  "git diff --textconv",
];
for (const command of PASSES) {
  test(`git-flags lets through: ${command}`, () => {
    for (const tool of ["Bash", "PowerShell"]) {
      const done = run(command, tool);
      assert.equal(done.code, 0, `${tool}: ${done.stderr}`);
    }
  });
}

// [command, text the refusal must name]
const REFUSED = [
  ["git commit --no-verify -m x", "--no-verify"],
  ["git commit --no-ver -m x", "--no-verify"],
  ["git commit --no-verify=1 -m x", "--no-verify"],
  ["git commit -n -m x", "-n"],
  ["git commit -anm x", "-n"],
  ["git -C dir commit -n -m x", "-n"],
  ["git -c user.name=t commit --no-verify", "--no-verify"],
  // #391 redesign (docs/specs/git-flags-nested.md): a runner's body is not read; the nesting rule names the plain form
  ["bash -c \"git commit -n -m x\"", "git reached through bash"],
  ["sh -c 'git commit --no-verify'", "git reached through sh"],
  ["pwsh -Command \"git commit --no-verify\"", "git reached through pwsh"],
  ["git add . && git commit -m x --no-verify", "--no-verify"],
  ["git push --no-verify origin feature/x", "--no-verify"],
  ["git push origin feature/x --no-ver", "--no-verify"],
  ["git merge --no-verify feature/x", "--no-verify"],
  ["git rebase --no-verify main", "--no-verify"],
  ["git cherry-pick --no-verify abc", "--no-verify"],
  ["git -c core.HooksPath=/x commit -m x", "core.hooksPath"],
  ["git config core.hooksPath /x", "core.hooksPath"],
  ["GIT_CONFIG_COUNT=1 git commit -m x", "GIT_CONFIG_COUNT"],
  ["GIT_CONFIG_PARAMETERS=\"'core.hooksPath=/x'\" git commit -m x", "GIT_CONFIG_PARAMETERS"],
  ["echo {} > .trickster/approvals.json", "approvals.json"],
  ["echo {} >> trickster/approvals.json", "approvals.json"],
  ["Set-Content .trickster/approvals.json '{}'", "approvals.json"],
  ["'{}' | Out-File .trickster/approvals.json", "approvals.json"],
  ["echo {} | tee .trickster/approvals.json", "approvals.json"],
  ["Copy-Item other.json .trickster/approvals.json", "approvals.json"],
  ["cp other.json .trickster/approvals.json", "approvals.json"],
  ["mv other.json .trickster/approvals.json", "approvals.json"],
  ["rm .trickster/approvals.json", "approvals.json"],
  ["Remove-Item .trickster/approvals.json", "approvals.json"],
  // #383: --output writes a file at any path, for every git subcommand
  ["git diff --output=.trickster/approvals.json", "--output"],
  ["git log -p --output .trickster/approvals.json", "--output"],
  ["git show --output=x/approvals.json", "--output"],
  ["git diff --output=notes.txt", "--output"],
  ["git -C dir log --output=o.txt", "--output"],
  ["git format-patch --output x.patch HEAD~1", "--output"],
  ["bash -c \"git diff --output=o.txt\"", "--output"],
  // fix round 1: `--no-index` reads `-G --` as a value, so --output after -- is an option too; quoting forms reach git as --output
  ["git diff -- --output=x", "--output"],
  ["git diff --no-index -G -- --output=.trickster/approvals.json a b", "--output"],
  ["git diff --no-index -O -- --output=o.txt f g", "--output"],
  ["git diff -G -- --output=w.txt a b", "--output"], // outside a repo: implicit no-index
  ["git diff $'--output=o.txt'", "--output"],
  ["git diff `--output=o.txt", "--output"],
  ["git diff --out`put=o.txt", "--output"],
  ["git diff ('--output=o.txt')", "--output"],
  ["git diff @('--output=o.txt')", "--output"],
  // fix round 2: any escape or expansion in a git call (not commit or merge) whose letters spell output
  ["git diff \\-\\-output=p1.txt", "--output"],
  ["git diff --o\\utput=p2.txt", "--output"],
  ["git diff {--output=p3.txt,}", "--output"],
  ["git diff $'\\055-output=p4.txt'", "--output"],
  ["git diff $\"--output=p5.txt\"", "--output"],
  ["git diff \"--out$()put=q1.txt\"", "--output"],
  ["git diff --output$null=q2.txt", "--output"],
  ["git diff ('--out'+'put=q3.txt')", "--output"],
  ["git diff @'\n--output=q4.txt\n'@", "--output"],
  ["GIT_CONFIG_PARAMETERS=\"'diff.external=x'\" git log", "GIT_CONFIG_PARAMETERS"],
  ["$env:GIT_CONFIG_COUNT=1; git diff", "GIT_CONFIG_COUNT"],
];
for (const [command, names] of REFUSED) {
  test(`git-flags refuses, naming ${names}: ${command}`, () => {
    for (const tool of ["Bash", "PowerShell"]) {
      const done = run(command, tool);
      assert.equal(done.code, 2, `${tool}: should refuse (stderr: ${done.stderr})`);
      assert.ok(done.stderr.toLowerCase().includes(names.toLowerCase()), `${tool}: the refusal names ${names}: ${done.stderr}`);
    }
  });
}

// owner decision 25-11: the stash list is shared by every worktree, so no form of stash is allowed
for (const command of ["git stash", "git stash push -u -m x", "git stash pop", "git stash apply", "git stash drop", "git stash clear", "git stash -u", "git -C dir stash", "git add . && git stash pop"]) {
  test(`git-flags refuses git stash, telling to commit WIP: ${command}`, () => {
    for (const tool of ["Bash", "PowerShell"]) {
      const done = run(command, tool);
      assert.equal(done.code, 2, `${tool}: should refuse (stderr: ${done.stderr})`);
      assert.ok(done.stderr.includes("commit WIP on your own branch instead"), `${tool}: ${done.stderr}`);
    }
  });
}

// #383: a subagent (hook input with agent_id) never runs trickster setup: it would widen its own allow list
const SETUP = ["trickster setup --allow", "trickster.cmd setup --allow", "node .trickster/pkg/v0.1.4/bin/trickster.js setup --allow",
  'trickster "setup" --allow', "trickster  setup  --allow",
  "cd x && trickster setup --allow", "trickster setup --answers a.json",
  // fix round 1: through a package runner, a node option with a value, the PowerShell script
  "npx trickster setup --allow", "npm exec trickster -- setup --allow", "node -r ./x.js .trickster/pkg/v0.1.4/bin/trickster.js setup --allow",
  "trickster.ps1 setup --allow",
  // fix round 2: a subagent's trickster subcommand must be a plain word as written (Bash, then PowerShell forms)
  "trickster s\\etup --allow", "trickster \\setup --allow", "trickster {setup,} --allow", "trickster se{t,}up --allow",
  "trickster $\"setup\" --allow", "trickster $'\\x73etup' --allow",
  "trickster \"set$()up\" --allow", "trickster set$null --allow", "trickster ('set'+'up') --allow",
  "trickster @'\nsetup\n'@ --allow", "trickster --% setup --allow"];
for (const command of SETUP) {
  test(`git-flags refuses a subagent's trickster setup: ${command}`, () => {
    for (const tool of ["Bash", "PowerShell"]) {
      const done = run(command, tool, { agent_id: "a1b2" });
      assert.equal(done.code, 2, `${tool}: should refuse (stderr: ${done.stderr})`);
      assert.match(done.stderr, /trickster setup/, `${tool}: the refusal names trickster setup`);
    }
  });
}
// #391 redesign (Decision 1 c): a nested trickster is refused for every session, the main conversation too
for (const command of ['pwsh -c "trickster setup --allow"', "bash -c 'trickster setup --allow'", "cmd /c trickster setup --allow"]) {
  test(`git-flags refuses a nested trickster in every session: ${command}`, () => {
    for (const tool of ["Bash", "PowerShell"]) for (const extra of [{}, { agent_id: "a1b2" }]) {
      const done = run(command, tool, extra);
      assert.equal(done.code, 2, `${tool}: should refuse (stderr: ${done.stderr})`);
      assert.match(done.stderr, /trickster reached through/, `${tool}: ${done.stderr}`);
    }
  });
}

// #375 (docs/specs/switch-part-a.md, Spec value 1): a PR merges only through `trickster merge` (its merge gate); gh's own
// merge is refused in every form a tool call can take, with its own message naming `trickster merge`
const GH_MERGES = [
  "gh pr merge 5", "gh pr merge 5 --squash --delete-branch", "gh pr merge https://github.com/o/r/pull/5 --merge",
  "gh pr merge feature/x --auto", "gh -R o/r pr merge 5", "gh --repo o/r pr merge 5", "gh.exe pr merge 5",
  "C:/Users/x/bin/gh.exe pr merge 5", "git fetch && gh pr merge 5", "gh pr view 5; gh pr merge 5", "echo y | gh pr merge 5",
  "gh api -X PUT repos/o/r/pulls/5/merge", "gh api --method PUT repos/o/r/pulls/5/merge -f merge_method=squash",
  "gh api repos/o/r/pulls/5/merge -X PUT",
];
for (const command of GH_MERGES) {
  test(`git-flags refuses gh's own PR merge, naming trickster merge: ${command}`, { timeout: 10000 }, () => {
    for (const tool of ["Bash", "PowerShell"]) {
      const done = run(command, tool);
      assert.equal(done.code, 2, `${tool}: should refuse (stderr: ${done.stderr})`);
      assert.match(done.stderr, /trickster merge/, `${tool}: ${done.stderr}`);
      assert.doesNotMatch(done.stderr, /skips git hooks/, `${tool}: its own message, not the hook-skip one`);
    }
  });
}
for (const command of ["gh pr view 5", "gh pr list --state open", "gh pr create --title x --body-file C:/Users/x/body.md", "gh pr checks 5",
  "gh api repos/o/r/pulls/5/merge", "gh api repos/o/r/pulls/5", "trickster merge 5", "trickster merge --train",
  'git commit -m "use trickster merge, never gh pr merge"', 'gh pr create --title t --body "do not run gh pr merge 5"',
  'echo "gh pr merge 5"', "cat notes/gh-pr-merge.md"]) {
  test(`git-flags lets a gh call or text that merges nothing through: ${command}`, { timeout: 10000 }, () => {
    for (const tool of ["Bash", "PowerShell"]) {
      const done = run(command, tool);
      assert.equal(done.code, 0, `${tool}: ${done.stderr}`);
    }
  });
}

test("git-flags lets the main conversation run trickster setup (the ask rule prompts) and a subagent other trickster commands", () => {
  for (const tool of ["Bash", "PowerShell"]) {
    for (const command of SETUP) assert.equal(run(command, tool).code, 0, `${tool}, main thread: ${command}`);
    for (const command of ["trickster story list", 'git commit -m "trickster setup --allow"', 'echo "trickster setup --allow"', "trickster check --light",
      "trickster story fact 19 note --data '{\"text\":\"x\"}'", "node .trickster/pkg/v0.1.4/bin/trickster.js story show 383", "cd x && trickster.cmd story list"]) {
      assert.equal(run(command, tool, { agent_id: "a1b2" }).code, 0, `${tool}, subagent: ${command}`);
    }
  }
});

// #375 fix round 1 (security review 1-6): more forms of gh's own merge, and the wrappers that hid a command's name
const MERGE_FORMS = [
  "gh pr -R o/r merge 5", "gh pr --repo=o/r merge 5", "gh pr --repo o/r merge 5", // -R after `pr`
  "gh api -X PUT repos/o/r/pulls/$PR/merge", "gh api -X PUT repos/o/r/pulls/${n}/merge", "gh api -X PUT 'repos/o/r/pulls/1/merge?merge_method=squash'",
  "gh api -X=PUT repos/o/r/pulls/1/merge", "gh api -Xput repos/o/r/pulls/1/merge", "gh api --method=put repos/o/r/pulls/1/merge",
  "gh api graphql -f query='mutation{mergePullRequest(input:{pullRequestId:\"x\"}){clientMutationId}}'",
  "gh api graphql -f query='mutation{enablePullRequestAutoMerge(input:{pullRequestId:\"x\"}){clientMutationId}}'",
  "gh alias set mm 'pr merge'", "gh alias set --shell mm 'gh pr merge $1'",
  // round 2 (security C): graphql by path or URL, an alias file
  "gh api /graphql -f query='mutation{mergePullRequest(input:{})}'", "gh api https://api.github.com/graphql -f query='mutation{mergePullRequest(input:{})}'", "gh alias import aliases.yml",
];
const WRAPPERS = [(x) => `& { ${x} }`, (x) => `{ ${x}; }`, (x) => `if ($true) { ${x} }`, (x) => `1 | % { ${x} }`, (x) => `1 | ForEach-Object { ${x} }`,
  (x) => `command ${x}`, (x) => `exec ${x}`, (x) => `nohup ${x}`, (x) => `timeout 60 ${x}`,
  // round 2 (security C): runner options with a value, nice, sudo, env -i, glued braces, PowerShell script-block runners
  (x) => `timeout -s KILL 60 ${x}`, (x) => `timeout --signal KILL 60 ${x}`, (x) => `nice -n 5 ${x}`,
  (x) => `sudo -u me ${x}`, (x) => `env -i ${x}`, (x) => `& {${x}}`, (x) => `{${x}}`, (x) => `Invoke-Command -ScriptBlock { ${x} }`,
  (x) => `icm { ${x} }`, (x) => `Start-Job { ${x} }`, (x) => `1 | ForEach-Object -Process { ${x} }`,
  // round 3 (security D): POSIX options are case-sensitive: these take no value, so the next word is the command
  (x) => `sudo -H ${x}`, (x) => `sudo -P ${x}`];
// #391 redesign (docs/specs/git-flags-nested.md): these are runners now, refused by the nesting rule, not read
const NESTING = [(x) => `echo 5 | xargs ${x}`, (x) => `Invoke-Expression -Command '${x}'`, (x) => `cmd /k ${x}`, (x) => `cmd /r ${x}`,
  (x) => `cmd /c"${x}"`, (x) => `echo 5 | xargs -n 1 ${x}`, (x) => `. { ${x} }`, (x) => `echo 5 | xargs -i ${x}`, (x) => `echo 5 | xargs -l ${x}`,
  (x) => `pwsh -c "${x}"`, (x) => `powershell -Command "${x} --squash"`, (x) => `bash -c '${x}'`, (x) => `cmd /c ${x}`,
  (x) => `cmd.exe /c "${x}"`, (x) => `iex "${x}"`, (x) => `Invoke-Expression '${x}'`];
const refusedAs = (command, message) => test(`git-flags refuses, with its own message: ${command}`, { timeout: 10000 }, () => {
  for (const tool of ["Bash", "PowerShell"]) {
    const done = run(command, tool);
    assert.equal(done.code, 2, `${tool}: should refuse (stderr: ${done.stderr})`);
    assert.match(done.stderr, message, `${tool}: ${done.stderr}`);
  }
});
for (const command of [...MERGE_FORMS, ...WRAPPERS.map((wrap) => wrap("gh pr merge 5"))]) refusedAs(command, /trickster merge/);
for (const command of WRAPPERS.map((wrap) => wrap("git commit --no-verify -m x"))) refusedAs(command, /skips git hooks/);
for (const [inner, word] of [["gh pr merge 5", "gh"], ["git commit --no-verify -m x", "git"]]) for (const wrap of NESTING) refusedAs(wrap(inner), new RegExp(`${word} reached through .+ can't be checked`));
test("git-flags lets an alias that merges nothing through: gh alias set co 'pr checkout'", { timeout: 10000 }, () => {
  assert.equal(run("gh alias set co 'pr checkout'").code, 0);
});

test("hooks.json runs shell-gates (git-flags inside) for Bash and PowerShell before a command", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const entry = hooks.PreToolUse.find((one) => /Bash/.test(one.matcher) && /PowerShell/.test(one.matcher) && one.hooks.some((h) => /pinned\.js"?(?: [\w-]+)* shell-gates/.test(h.command)));
  assert.ok(entry, "no PreToolUse entry for Bash|PowerShell runs `pinned.js shell-gates` (which runs git-flags, #410)");
});

test("trickster hook git-flags runs the same hook through the CLI", () => {
  const child = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "hook", "git-flags"], {
    input: JSON.stringify({ tool_input: { command: "git commit -n -m x" } }), encoding: "utf8", windowsHide: true, timeout: 20000,
  });
  assert.equal(child.status, 2, child.stderr);
});
