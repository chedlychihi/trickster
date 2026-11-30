// Setup and install, part 1 (docs/specs/setup-install.md, Test plan): hook git-flags (git's arguments, not text
// matching), the deny list trimmed with its settings repair, the hook registered. Later parts add their tests here.
// The hook runs as the plugin runs it: a child process with the PreToolUse JSON on stdin; exit 2 refuses.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const HOOK = path.join(ROOT, "scripts", "hooks", "git-flags.js");
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));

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
  ["bash -c \"git commit -n -m x\"", "-n"],
  ["sh -c 'git commit --no-verify'", "--no-verify"],
  ["pwsh -Command \"git commit --no-verify\"", "--no-verify"],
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
  'trickster "setup" --allow', "trickster  setup  --allow", 'pwsh -c "trickster setup --allow"', "bash -c 'trickster setup --allow'",
  "cd x && trickster setup --allow", "trickster setup --answers a.json",
  // fix round 1: through a package runner, a node option with a value, the PowerShell script and cmd
  "npx trickster setup --allow", "npm exec trickster -- setup --allow", "node -r ./x.js .trickster/pkg/v0.1.4/bin/trickster.js setup --allow",
  "trickster.ps1 setup --allow", "cmd /c trickster setup --allow",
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

test("git-flags lets the main conversation run trickster setup (the ask rule prompts) and a subagent other trickster commands", () => {
  for (const tool of ["Bash", "PowerShell"]) {
    for (const command of SETUP) assert.equal(run(command, tool).code, 0, `${tool}, main thread: ${command}`);
    for (const command of ["trickster story list", 'git commit -m "trickster setup --allow"', 'echo "trickster setup --allow"', "trickster check --light",
      "trickster story fact 19 note --data '{\"text\":\"x\"}'", "node .trickster/pkg/v0.1.4/bin/trickster.js story show 383", "cd x && trickster.cmd story list"]) {
      assert.equal(run(command, tool, { agent_id: "a1b2" }).code, 0, `${tool}, subagent: ${command}`);
    }
  }
});

test("hooks.json runs git-flags for Bash and PowerShell before a command", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const entry = hooks.PreToolUse.find((one) => /Bash/.test(one.matcher) && /PowerShell/.test(one.matcher) && one.hooks.some((h) => /pinned\.js"? git-flags/.test(h.command)));
  assert.ok(entry, "no PreToolUse entry for Bash|PowerShell runs `pinned.js git-flags`");
});

test("trickster hook git-flags runs the same hook through the CLI", () => {
  const child = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "hook", "git-flags"], {
    input: JSON.stringify({ tool_input: { command: "git commit -n -m x" } }), encoding: "utf8", windowsHide: true, timeout: 20000,
  });
  assert.equal(child.status, 2, child.stderr);
});

// --- the deny list after part 1 ----------------------------------------------------------------------------------

const TEXT_RULES = ["git * --no-verify*", "git commit * -n", "git commit * -n *", "*approvals.json*"]
  .flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`]);
const KEPT_PREFIX = ["git commit --no-verify:*", "git commit -n:*", "git push --no-verify:*"].flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`]);

test("denyRules keeps the prefix rules and the guarded-branch pushes, and no text-matching rule", () => {
  const { withDefaults } = lib("config");
  const rules = lib("settings-deny").denyRules(withDefaults({ version: 1, trickster: "0.1.3", project: { name: "x" }, branches: { base: "main", live: "main" } }));
  for (const rule of KEPT_PREFIX) assert.ok(rules.includes(rule), `kept: ${rule}`);
  assert.ok(rules.includes("Bash(git push origin main:*)"));
  for (const rule of TEXT_RULES) assert.ok(!rules.includes(rule), `removed: ${rule}`);
});

test("the settings deny rules for approvals.json are the Edit rule only", () => {
  const { DENY } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  assert.deepEqual(DENY, ["Edit(**/trickster/approvals.json)"]);
});

test("the settings repair removes exactly the text rules once; the owner's rules and the kept ones stay", () => {
  const { REPAIRS } = lib("migrations");
  const repair = (settings) => REPAIRS.reduce((next, step) => step.settings ? step.settings(next) : next, structuredClone(settings));
  const own = ["Bash(curl:*)", "Bash(git * --no-verify-docs*)", "Bash(rm -rf:*)"];
  const before = { model: "x", permissions: { allow: ["Read"], ask: ["Bash(trickster approve:*)"], deny: [...own.slice(0, 1), ...TEXT_RULES, ...KEPT_PREFIX, "Edit(**/trickster/approvals.json)", ...own.slice(1)] } };
  const after = repair(before);
  assert.deepEqual(after.permissions.deny, [own[0], ...KEPT_PREFIX, "Edit(**/trickster/approvals.json)", ...own.slice(1)]);
  assert.deepEqual(after.permissions.allow, ["Read"]);
  assert.equal(after.model, "x");
  assert.deepEqual(repair(after), after, "a second run changes nothing");
});

test("update runs the repair: prepareSettings drops the old text rules from a project's settings", (t) => {
  const { prepareSettings } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  const top = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(top, { recursive: true, force: true, maxRetries: 3 }); } catch { /* never throws */ } });
  fs.mkdirSync(path.join(top, ".claude"));
  const file = path.join(top, ".claude", "settings.json");
  fs.writeFileSync(file, JSON.stringify({ permissions: { deny: ["Bash(curl:*)", ...TEXT_RULES, ...KEPT_PREFIX] } }));
  prepareSettings(top)();
  const deny = JSON.parse(fs.readFileSync(file, "utf8")).permissions.deny;
  for (const rule of TEXT_RULES) assert.ok(!deny.includes(rule), rule);
  for (const rule of ["Bash(curl:*)", ...KEPT_PREFIX, "Edit(**/trickster/approvals.json)"]) assert.ok(deny.includes(rule), rule);
});

/** Claude Code's rule matching (the same reading as test/phase2-config.test.js): `prefix:*` is `prefix *` and the bare prefix */
function denies(rules, shell, command) {
  return rules.some((item) => {
    const found = /^(\w+)\((.*)\)$/.exec(item);
    if (!found || found[1] !== shell) return false;
    const pattern = found[2].endsWith(":*") ? `${found[2].slice(0, -2)} *` : found[2];
    const regex = pattern.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    return (pattern.endsWith(" *") && pattern.indexOf("*") === pattern.length - 1 && command === pattern.slice(0, -2)) || new RegExp(`^${regex}$`, "s").test(command);
  });
}

test("no pin loaded (the hook skipped): git commit -n and --no-verify are still refused by the kept prefix rules", () => {
  const rules = lib("settings-deny").denyRules(lib("config").withDefaults({ version: 1, trickster: "0.1.3", project: { name: "x" }, branches: { base: "main", live: "main" } }));
  for (const shell of ["Bash", "PowerShell"]) {
    for (const command of ["git commit -n", "git commit -n -m x", "git commit --no-verify -m x", "git push --no-verify origin x"]) {
      assert.equal(denies(rules, shell, command), true, `${shell}: ${command}`);
    }
    assert.equal(denies(rules, shell, 'git commit -m "x --no-verify"'), false, "a message naming the flag is no longer denied");
  }
});

// #383: the git rules of the allow list, read as Claude Code matches them: git status in both shells, fetch and branch
// only as the exact commands, so an option that deletes a branch, runs a command or moves a ref still prompts; owner
// 30-11: diff, log and show prompt (their --output bypasses are story #388)
test("the allow list lets git status through and no diff, log, show or fetch and branch command with other options", () => {
  const { ALLOW } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  for (const shell of ["Bash", "PowerShell"]) {
    for (const command of ["git status", "git status --short", "git fetch origin", "git fetch origin main", "git branch --list", "git branch --show-current"]) {
      assert.equal(denies(ALLOW, shell, command), true, `${shell} allows: ${command}`);
    }
    for (const command of ["git log --oneline -n 3", "git diff HEAD", "git show HEAD",
      "git branch --list --no-list -D main", "git branch --list -D x", "git fetch --upload-pack=calc origin", "git fetch --upload-p=calc .",
      "git fetch . +HEAD:refs/tags/v0.1.0", "git fetch origin --update-head-ok +x:main", "git fetch origin main --upload-pack=calc"]) {
      assert.equal(denies(ALLOW, shell, command), false, `${shell} prompts: ${command}`);
    }
  }
});
