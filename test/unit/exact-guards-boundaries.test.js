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

test("the sleep gate resets its shared clock, and a failed cleanup keeps a refusal", { timeout: 120000 }, () => {
  const { gate, trapFor } = require("../../scripts/hooks/shell-traps");
  const previous = { ...clock };
  try {
    clock.start = -Infinity;
    const input = { tool_name: "Bash", tool_input: { command: "git status # then; sleep 5" } };
    assert.equal(gate(input).code, 0);
    assert.equal(trapFor("git status # then; sleep 5\nsleep 2")?.trap, "sleep");
    assert.equal(gate({ tool_name: "PowerShell", tool_input: { command: "git status <# comment; Start-Sleep 5 #>" } }).code, 0);
    clock.budget = -1;
    assert.equal(gate(input).code, 2);
    assert.equal(trapFor("sleep 5")?.trap, "sleep");
    assert.equal(trapFor("echo fine"), null);
  } finally { Object.assign(clock, previous); }
});
