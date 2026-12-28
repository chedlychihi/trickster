// #1366: uncertain syntax keeps its original refusal; only certain data is blanked.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { clock } = require("../../scripts/hooks/git-flags-parse");

const note = (body, opener = "cat <<'EOF'") => `${opener}\n${body}\nEOF`;
const data = (line, powershell) => {
  clock.start = performance.now();
  return require("../../scripts/hooks/shell-data").dataless(line, powershell);
};

test("quoted cat notes and grep patterns lose data while their operands and redirects stay", { timeout: 120000 }, () => {
  for (const opener of ["cat <<'EOF'", 'cat > n.md <<"EOF"', "cat >> n.md <<'EOF'"]) {
    assert.equal(data(note("trickster setup", opener)), note("", opener));
  }
  assert.equal(data('grep -rn "trickster set " docs'), "grep -rn '' docs");
  assert.equal(data("grep -n switch-chat hooks/hooks.json"), "grep -n '' hooks/hooks.json");
  assert.equal(data("grep > approvals.json switch-chat hooks/hooks.json"), "grep > approvals.json '' hooks/hooks.json");
  assert.equal(data("grep 2> approvals.json switch-chat hooks/hooks.json"), "grep 2> approvals.json '' hooks/hooks.json");
  assert.equal(data("grep -m 2 switch-chat hooks/hooks.json"), "grep -m 2 '' hooks/hooks.json");
  assert.equal(data("grep x .trickster/dashboard-key"), "grep '' .trickster/dashboard-key");
  assert.equal(data("cat <<'A' <<'B'\none\nA\ntwo\nB"), "cat <<'A' <<'B'\n\nA\n\nB");
});

test("unmodelled data forms stay byte for byte as typed", { timeout: 120000 }, () => {
  const lines = [
    note("trickster setup", "cat <<EOF"), note("trickster setup", "cat <<-'EOF'"),
    note("trickster setup", "cat <<'EOF'x"), "cat <<'EOF'\ntrickster setup",
    note("trickster setup", "cat <<'EOF' # note"), note("trickster setup", "X=1 cat <<'EOF'"),
    note("trickster setup", "./cat <<'EOF'"), note("trickster setup", "cat <<'EOF' | sh"),
    note("trickster setup", "cat <<'EOF'; rg --pre x f"), note("trickster setup", "cat <<'EOF'; echo <(true)"),
    "grep -e x .trickster/dashboard-key", "grep .trickster/dashboard-key -e .",
    "grep -rf patterns .trickster/dashboard-key", "grep -d skip dashboard-key f", "grep -D skip dashboard-key f",
    "grep --line-number dashboard-key f", "grep -- dashboard-key f", "grep {dashboard-key,x} f",
    'grep "$(cat .trickster/dashboard-key)" f', "grep '`cat .trickster/dashboard-key`' f",
    "grep 'dashboard-key f", "grep -n dashboard-key f # comment", "rg dashboard-key f",
    "grep > .trickster/dashboard-key", "cat .trickster/dashboard-key", "echo approvals.json",
  ];
  for (const line of lines) assert.equal(data(line), line, line);
  const line = note("trickster setup");
  assert.equal(data(line, true), line);
});

test("data never hides a command in a substitution or a later unlisted program", { timeout: 120000 }, () => {
  for (const line of [
    `${note("trickster setup")}\ngit commit -n`,
    `${note("trickster setup")}\necho "$(node bin/trickster.js setup)"`,
    'grep "$(echo x > .git/trickster/approvals.json)" f',
    "echo 'trickster set a b' > >(sh)",
  ]) assert.equal(data(line), line, line);
});

const MUST_STAY_REFUSED = [
  "cat <<'EOF' \\\n> .git/trickster/approvals.json\nwords\nEOF",
  "cat <<'EOF' \"\n\" > .git/trickster/approvals.json\nwords\nEOF",
  ...["cat .trickster/dashboard-key", "echo x > .git/trickster/approvals.json"].flatMap((live) => [
    ...[";", "\n"].map((separator) => String.raw`echo $'\'' '; grep "' ; ${live} ; echo '" x' \'`.replaceAll(";", separator)),
    `cat <<'EOF'\rx\nEOF\ncat <<'X'\nEOF\rx\n${live}\nX`,
    `cat <<'EOF'\r\n${live}\nEOF\n`,
    `cat <<'EOF'\n${live}\r\nEOF\r\n`,
    `cat <<'EOF' \\\r\n${live}\nwords\nEOF`,
    `cat <<'EOF'\n EOF\ncat <<'SECOND'\nEOF\n${live}\nSECOND`,
    `cat <<'EOF'\n EOF\ngrep "\nEOF\n${live}\n"`,
    `echo \u0024{x:-\ncat <<'EOF'\n}\n${live}\nEOF`,
    `echo "\u0024{x:-"\ncat <<'EOF'\n"}"\n${live}\nEOF`,
    `echo $[ 1\ncat <<'EOF'\n]\n${live}\nEOF`,
    `echo $'\\'\ncat <<'EOF'\n'\\'\n${live}\nEOF`,
    `echo "$(echo "\ncat <<'EOF'\n")"\n${live}\nEOF`,
    `cat a > b # <<'EOF'\n${live}\nEOF`,
  ]),
];

for (const command of MUST_STAY_REFUSED) {
  test(`Must stay refused with uncertain heredoc syntax: ${JSON.stringify(command)}`, { timeout: 120000 }, (t) => {
    const { main: cwd } = require("../helpers/project").project(t);
    const { runGates, GATES } = require("../../scripts/hooks/shell-gates");
    const { main: factGuard } = require("../../scripts/hooks/fact-guard");
    const input = { tool_name: "Bash", tool_input: { command }, cwd, agent_id: "builder-1", agent_type: "trickster:builder" };
    const previous = process.env.CLAUDE_PROJECT_DIR, write = process.stderr.write;
    let shell, fact, shellText = "", factText = "";
    process.env.CLAUDE_PROJECT_DIR = cwd;
    try {
      shell = runGates(input, GATES, { err: (text) => { shellText += text; }, out: () => {} });
      process.stderr.write = (text) => { factText += text; return true; };
      fact = factGuard(JSON.stringify(input));
    } finally {
      process.stderr.write = write;
      if (previous === undefined) delete process.env.CLAUDE_PROJECT_DIR;
      else process.env.CLAUDE_PROJECT_DIR = previous;
    }
    assert.ok(shell === 2 || fact === 2, `both passed: ${shell} ${fact}\n${shellText}${factText}`);
    assert.equal(data(command), command);
  });
}

test("chat-hook readers reject wrappers, writers, redirects and broken parsing", { timeout: 120000 }, () => {
  const { readersOnly } = require("../../scripts/hooks/trust-guard");
  for (const line of ["cat scripts/hooks/switch-chat.js", "grep switch-chat f | head", "cat lane-ok-chat.js; ls"]) {
    assert.equal(readersOnly(line), true, line);
  }
  for (const line of [
    "bash -c 'cat switch-chat.js'", "echo x | node switch-chat.js", "cat switch-chat.js > a.js",
    "cat switch-chat.js >", "cat 'switch-chat.js", "cat switch-chat.js # comment", "rg --pre node switch-chat.js",
    "echo $(cat switch-chat.js)", "cat switch-chat.js; node a.js",
  ]) assert.equal(readersOnly(line), false, line);
});

test("the sleep gate resets its shared clock and ignores commented sleeps", { timeout: 120000 }, () => {
  const { gate, trapFor } = require("../../scripts/hooks/shell-traps");
  const previous = { ...clock };
  try {
    clock.start = -Infinity;
    const input = { tool_name: "Bash", tool_input: { command: "git status # then; sleep 5" } };
    assert.equal(gate(input).code, 0);
    assert.equal(trapFor("git status # then; sleep 5\nsleep 2")?.trap, "sleep");
    assert.equal(gate({ tool_name: "PowerShell", tool_input: { command: "git status <# comment; Start-Sleep 5 #>" } }).code, 0);
  } finally { Object.assign(clock, previous); }
});

test("a failed sleep cleanup keeps a refusal", { timeout: 120000 }, () => {
  const { gate, trapFor } = require("../../scripts/hooks/shell-traps");
  const previous = { ...clock };
  try {
    const input = { tool_name: "Bash", tool_input: { command: "git status # then; sleep 5" } };
    clock.budget = -1;
    assert.equal(gate(input).code, 2);
    assert.equal(trapFor("sleep 5")?.trap, "sleep");
    assert.equal(trapFor("echo fine"), null);
  } finally { Object.assign(clock, previous); }
});

// G15 (#408, the ref guard that outlived the story branches, #1483): an agent's gh writes to refs, merges, branches and
// contents are refused. Only comments, reviews, new issues and the listed GraphQL mutations pass.
const { refusesAll, allowsAll } = require("../helpers/git-flags");
const mutation = (name) => `gh api graphql -f query='mutation { ${name}(input: {}) { clientMutationId } }'`;
const refsAt = (path) => `gh api -X POST ${path} -f sha=1`;
const REFUSED = [
  refsAt("repos/acme/shop/git/refs"), refsAt("/repos/acme/shop/git/refs"), refsAt("https://api.github.com/repos/acme/shop/git/refs"),
  refsAt("repos/{owner}/{repo}/git/refs"), refsAt("repos/acme/shop/git/./refs"), refsAt("repos/acme/shop/branches/../git/refs"),
  "gh api repos/acme/shop/git/refs --method POST -f sha=1", "gh api repos/acme/shop/git/refs -F sha=1", "gh api repos/acme/shop/git/refs --field sha=1",
  "gh api --input body.json repos/acme/shop/git/refs", "gh api --input=body.json repos/acme/shop/git/refs",
  "gh api -XPATCH repos/acme/shop/git/refs/heads/x -f sha=1", "gh api -X=DELETE repos/acme/shop/git/refs/heads/x",
  "gh api --method=patch repos/acme/shop/git/refs/heads/main -f sha=1 -F force=true", "gh api -X delete repos/acme/shop/git/refs/tags/v1.0.0",
  "gh.exe api -X POST repos/acme/shop/git/refs -f sha=1", "gh alias set x 'api -X POST repos/acme/shop/git/refs'",
  "gh api repos/acme/shop/merges -f base=main -f head=feature/x", "gh api repos/acme/shop/merges --raw-field base=x --raw-field head=main",
  // contents write refused, on any branch
  "gh api -X PUT repos/acme/shop/contents/a.txt -f branch=feature/x -f message=x", "gh api -X PUT repos/acme/shop/contents/a.txt -f message=x",
  "gh api -X DELETE 'repos/acme/shop/contents/a.txt?branch=main' -f message=x",
  ...["mergeBranch", "updateRef", "updateRefs", "createRef", "deleteRef", "createCommitOnBranch", "updatePullRequestBranch", "enqueuePullRequest", "deleteBranchProtectionRule"].map(mutation),
  "gh api graphql -F query=@m.graphql", "gh api graphql --input m.json", "gh api graphql -f query=\"$(cat m.graphql)\"",
  "gh api -X PUT repos/acme/shop/pulls/5/update-branch", "gh pr update-branch 5", "gh pr -R acme/shop update-branch 5",
  "gh pr close 5 --delete-branch", "gh pr close -d 5", "gh pr close 5 --delete-branch=true", "gh pr close 5 --delete-branch=1", "gh pr close 5 -d=true",
  "gh api -X POST repos/acme/shop/branches/part/rename -f new_name=x", "gh api -X POST repos/acme/shop/branches/contents/rename -f new_name=x",
  "gh api -X PUT repos/acme/contents/pulls/5/update-branch", "gh api -X POST repos/acme/shop/merge-upstream -f branch=x", "gh repo sync acme/shop -b x",
  "gh api -X DELETE repos/acme/shop/branches/x/protection",
  `gh api graphql -f query='mutation { addComment(input: {}) { x } enqueuePullRequest(,input: {}) { x } }'`,
  `gh api graphql -f query='mutation { addComment(input: {body: "x # y"}) { x } enqueuePullRequest(,input: {}) { x } }'`,
  "gh api repos/acme/shop/pulls/5/reviews -f body=x -f event=APPROVE",
  `gh api graphql -f query='mutation { addPullRequestReview(input: {event: APPROVE}) { x } }'`,
];
// a variable stands for text the hook cannot read: Bash and PowerShell spell it differently
const VARIABLE = {
  Bash: ["Q='mutation { mergeBranch(input: {}) { x } }'; gh api graphql -f query=\"$Q\"", "E=repos/acme/shop/git/refs; gh api -X POST \"$E\" -f sha=1"],
  PowerShell: ["$q = 'mutation { mergeBranch(input: {}) { x } }'; gh api graphql -f query=$q", "$e = 'repos/acme/shop/git/refs'; gh api -X POST $e -f sha=1", "& gh api -X POST repos/acme/shop/git/refs -f sha=1"],
};
const ALLOWED = [
  "gh api repos/acme/shop/git/refs/heads/x", "gh api repos/acme/shop/pulls --jq .[].number", "gh api -X POST repos/acme/shop/issues -f title=x",
  "gh api -X POST repos/acme/shop/issues/5/comments -f body=x", "gh api repos/acme/shop/pulls/5/reviews -f body=x -f event=COMMENT",
  "gh pr close 5", "gh pr view 5", "gh api graphql -f query='query { viewer { login } }'", mutation("addComment"),
];
for (const tool of ["Bash", "PowerShell"]) {
  test(`G15 (${tool}): an agent's gh write to refs, merges, branches or contents is refused, in any spelling`, { timeout: 300000 }, () => {
    refusesAll([...REFUSED, ...VARIABLE[tool]], tool, /branch refs/, true);
  });
  test(`G15 (${tool}): an agent's reads, comments, reviews, new issues and a plain close stay allowed`, { timeout: 300000 }, () => { allowsAll(ALLOWED, tool, true); });
}
