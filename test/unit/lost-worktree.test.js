// #919 (docs/specs/own-cleanup.md, value 6; journey lost-worktree): the rule "is this folder a worktree git lists that has no .git file", as the
// shell guard asks it. Interface chosen by these tests (the spec leaves it):
//   scripts/hooks/lost-worktree.js exports gate(input) like the other shell gates: input = { tool_name: "Bash"|"PowerShell", cwd, tool_input: { command } };
//     it returns { code: 2, message } for a refusal, else nothing (or any result whose code is not 2). The refusal's message holds, with the folders by
//     their real names (fs.realpathSync.native) and forward slashes, <folder> the worktree's own root (never the subfolder a session is in):
//     `this folder lost its .git file: git would change <main folder>: run trickster worktree repair <folder>`.
//   scripts/hooks/shell-gates.js lists the gate in GATES under the name "lost-worktree".
//   The refused words are add, commit, checkout, switch, reset, restore, merge, rebase, stash, clean, push. The folder is the session's cwd (also a
//     subfolder of the worktree), a leading `cd <folder> &&`, or `git -C <folder>`, read as the other guards read a line (rtk in front included).
//   The worktrees are read from <main>/.git/worktrees/*/gitdir (no git process); paths are compared by realpath, never as strings.
// Fixture: test/helpers/lost-worktree.js (temp project, worktrees inside it; the spellings are listed there).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { WORDS, norm, real, shown, refusal, forms, shared, copy, tree } = require("../helpers/lost-worktree");

const TOOLS = ["Bash", "PowerShell"];
const fixed = shared({ after: (fn) => test.after(fn) }); // one fixture for the file, removed when the file ends
const fx = () => fixed;
const gate = () => require("../../scripts/hooks/lost-worktree").gate;
const judge = (tool_name, cwd, command) => { const result = gate()({ hook_event_name: "PreToolUse", tool_name, cwd, tool_input: { command } }); return result; };
const refused = (result) => result?.code === 2;

/** The labels of the forms whose verdict is not `want` ("refused" | "allowed"; for a refusal the exact text too) */
function wrong(F, tail, want, text) {
  const f = fx(), bad = [];
  for (const tool of TOOLS) {
    for (const { label, cwd, command } of forms(F, tail, { main: f.main, outside: f.outside, sub: F === f.lost ? f.sub : null })) {
      let result;
      try { result = judge(tool, cwd, command); } catch (error) { bad.push(`${tool} ${label}: threw ${error.message}`); continue; }
      if (want === "refused" && !(refused(result) && norm(result.message).includes(text))) bad.push(`${tool} ${label}: ${refused(result) ? `text: ${result.message}` : "allowed"}`);
      if (want === "allowed" && refused(result)) bad.push(`${tool} ${label}: refused: ${result.message}`);
    }
  }
  return bad;
}

for (const [word, args] of Object.entries(WORDS)) {
  test(`refuses git ${word} in a lost worktree in every spelling of the folder, in Bash and PowerShell`, { timeout: 120000 }, () => {
    assert.deepEqual(wrong(fx().lost, `${word} ${args}`, "refused", refusal(fx().lost, fx().main)), []);
  });
}

test("the refusal names the main folder and the worktree's own root, also for a session in a subfolder", { timeout: 120000 }, () => {
  const f = fx(), result = judge("Bash", f.sub, "git commit -m x");
  assert.ok(refused(result), "refused");
  assert.ok(norm(result.message).includes(`this folder lost its .git file: git would change ${norm(real(f.main))}: run trickster worktree repair ${shown(f.lost)}`), result.message);
});

for (const word of ["status", "log", "diff"]) {
  test(`git ${word} stays allowed in a lost worktree in every spelling of the folder`, { timeout: 120000 }, () => {
    assert.deepEqual(wrong(fx().lost, word, "allowed"), []);
  });
}

test("every guarded word stays allowed in a healthy worktree inside the project, in every spelling", { timeout: 120000 }, () => {
  const bad = Object.entries(WORDS).flatMap(([word, args]) => wrong(fx().healthy, `${word} ${args}`, "allowed").map((line) => `${word}: ${line}`));
  assert.deepEqual(bad, []);
});

test("a healthy worktree whose folder name starts like the lost one's (a longer name) is not refused", { timeout: 120000 }, () => {
  assert.deepEqual(wrong(fx().twin, "commit -m x", "allowed"), []);
});

test("every guarded word stays allowed in the main folder", { timeout: 120000 }, () => {
  const bad = Object.entries(WORDS).flatMap(([word, args]) => wrong(fx().main, `${word} ${args}`, "allowed").map((line) => `${word}: ${line}`));
  assert.deepEqual(bad, []);
});

test("a command outside any repository is allowed", { timeout: 120000 }, () => {
  const f = fx();
  assert.equal(refused(judge("Bash", f.outside, "git commit -m x")), false);
  assert.equal(refused(judge("PowerShell", f.outside, `git -C "${norm(f.outside)}" push origin HEAD`)), false);
});

test("a listed worktree whose folder is gone is not lost: nothing is refused for it", { timeout: 120000 }, () => {
  const f = fx();
  assert.ok(fs.readFileSync(path.join(f.main, ".git", "worktrees", "gone-one", "gitdir"), "utf8").includes("gone one"), "git still lists it");
  assert.equal(refused(judge("Bash", f.main, `cd "${norm(f.gone)}" && git commit -m x`)), false);
  assert.equal(refused(judge("Bash", f.main, `git -C "${norm(f.gone)}" add -A`)), false);
});

test("a command that has no folder and no git word is allowed in a lost worktree", { timeout: 120000 }, () => {
  const f = fx();
  for (const command of ["ls -la", "npm test", "echo commit", "node scripts/x.js push"]) assert.equal(refused(judge("Bash", f.lost, command)), false, command);
});

test("a worktree list that cannot be read refuses nothing: a listing entry that is a folder, not a file", { timeout: 120000 }, (t) => {
  const p = copy(t);
  const folder = tree(p, "lost one", { lose: true });
  const entry = path.join(p.main, ".git", "worktrees", "lost-one", "gitdir");
  fs.rmSync(entry);
  fs.mkdirSync(entry);
  const result = gate()({ tool_name: "Bash", cwd: folder, tool_input: { command: "git commit -m x" } });
  assert.equal(refused(result), false, "unreadable: the other gates stay, this one stays silent");
});

test("a worktree list that cannot be read refuses nothing: .git/worktrees is a file", { timeout: 120000 }, (t) => {
  const p = copy(t);
  const folder = tree(p, "lost one", { lose: true });
  const dir = path.join(p.main, ".git", "worktrees");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.writeFileSync(dir, "not a folder\n");
  const result = gate()({ tool_name: "Bash", cwd: folder, tool_input: { command: "git commit -m x" } });
  assert.equal(refused(result), false);
});
