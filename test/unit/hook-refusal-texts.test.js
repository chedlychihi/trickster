// #835 (docs/specs/hook-refusal-texts.md): each hook refusal ends with one remedy that fits it; the refusal itself still happens.
const test = require.main === module ? require("node:test") : () => {}; // #996: the mechanical step requires this file for `mechanical` only
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { run } = require("../helpers/git-flags");

const hooks = (name) => require(path.join(ROOT, "scripts", "hooks", name));
const WRONG_FACT = /Report the wrong fact/i;

/** #996: the refusal texts of the fact-guard hook of the project at root against the remedy each is expected to end with */
const FACT_CASES = [
  ["trickster switch autoMerge on", /only the owner sets a switch.*ask the owner to run it/],
  ["trickster profile turbo", /only the owner chooses a profile.*ask the owner to run it/],
  ["trickster work turbo", /only the owner chooses the work profile.*ask the owner to run it/],
  ["trickster story retro close 5", /only the main conversation does.*name the problem in your hand-off/],
  ["trickster story restore", /only the main conversation does.*say in your hand-off what to undo, restore or reopen/],
  ["trickster story answer 3 yes", /the owner does.*put the question in your hand-off/],
  ["trickster story fact 1 look-ok", /never records it.*leave it to the owner/],
  ["echo x >> hook-calls.jsonl", /the call log is the hook's.*ask the owner/],
  ["cat dashboard.json", /start token is the owner's.*ask the owner/],
  ["git config trickster.mode away", /git config are the owner's.*ask the owner/],
  ["echo x > runs.jsonl", /the check's own.*run `trickster check` to record a result/],
];
const OTHER_CASES = [ // [name, file, the remedy its text keeps, times it appears]
  ["trust-guard", "scripts/hooks/trust-guard.js", "cat, head, tail, rg or ls", 1],
  ["git-flags", "scripts/hooks/git-flags.js", "run each git command as its own call", 1],
  ["story CLI", "scripts/story/cli.js", "the owner can run it from a terminal", 3],
  ["pr-format", "scripts/hooks/pr-format.js", "Start from this body", 1],
];
function mechanical(root, files) {
  if (!files.some((file) => /^scripts\/(hooks|story)\//.test(file))) return [];
  const other = OTHER_CASES.filter(([, file, remedy, times]) => files.includes(file) && fs.readFileSync(path.join(root, file), "utf8").split(remedy).length - 1 < times)
    .map(([name, file, remedy]) => ({ file, problem: `${name} refusal no longer holds "${remedy}" in ${file}`, fix: `test/unit/hook-refusal-texts.test.js: change the text of the ${name} case, or restore the remedy` }));
  const { refusal } = require(path.join(root, "scripts", "hooks", "fact-guard.js"));
  const file = "test/unit/hook-refusal-texts.test.js";
  return other.concat(FACT_CASES.flatMap(([command, remedy]) => {
    const why = refusal(command);
    if (!why) return [{ file, problem: `fact-guard no longer refuses: ${command}`, fix: `${file}: the case "${command}" (or restore the refusal)` }];
    if (remedy.test(why) && !WRONG_FACT.test(why)) return [];
    return [{ file, problem: `fact-guard refusal of "${command}" is now: ${why}`, fix: `${file}: change the text of "${command}" from ${remedy} to the new text` }];
  }));
}

test("fact-guard: a refusal about no fact ends with its own remedy, never the wrong-fact line", { timeout: 120000 }, () => {
  assert.deepEqual(mechanical(ROOT, ["scripts/hooks/fact-guard.js"]), []);
});

test("fact-guard: only the forced-fact refusal tells the agent to report the wrong fact, and the hook prints it once", { timeout: 120000 }, (t) => {
  const { main } = project(t);
  const guard = (command) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], {
    input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, agent_id: "builder", cwd: main }), cwd: main, encoding: "utf8", windowsHide: true, timeout: 30000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: main } });
  const forced = guard('trickster story fact 1 merged --force "x"');
  assert.equal(forced.status, 2);
  assert.equal((forced.stderr.match(/report the wrong fact in your hand-off/gi) || []).length, 1, forced.stderr);
  const other = guard("trickster switch autoMerge on");
  assert.equal(other.status, 2);
  assert.doesNotMatch(other.stderr, WRONG_FACT);
  assert.match(other.stderr, /ask the owner to run it/);
  for (const command of ["echo x >> hook-calls.jsonl", "cat dashboard.json", "git config trickster.mode away", "echo x > runs.jsonl"]) {
    const done = guard(command);
    assert.equal(done.status, 2, command);
    assert.doesNotMatch(done.stderr, WRONG_FACT, command);
  }
});

test("trust-guard: the refusal names the file that tripped it and the reader that passes", { timeout: 120000 }, () => {
  const { refusal } = hooks("trust-guard.js");
  const why = refusal("echo {} > switches.json");
  assert.ok(why, "a write is still refused");
  assert.match(why, /switches\.json/);
  assert.match(why, /ask the owner/);
  assert.match(why, /cat, head, tail, rg or ls/);
  assert.equal(refusal("cat switches.json"), null, "a plain read still passes");
});

test("git-flags: the too-complex refusal names the budget and the way to split", { timeout: 120000 }, () => {
  const done = run(Array(2000).fill("echo a").join("; "), "Bash", false, { TRICKSTER_GIT_FLAGS_BUDGET_MS: "1" });
  assert.equal(done.code, 2, done.stderr);
  assert.match(done.stderr, /too complex to check within its time budget; run each git command as its own call/);
});

test("story CLI: a subagent's refused --force names who can run it, never a wait-and-retry", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  const read = () => ["stories.json", "facts.jsonl"].map((name) => (fs.existsSync(path.join(p.state, name)) ? fs.readFileSync(path.join(p.state, name), "utf8") : ""));
  const before = read();
  const as = (...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "builder" } });
  for (const args of [["set", "1", "--title", "X", "--force", "y"], ["fact", "1", "merged", "--data", "{}", "--force", "y"]]) {
    const done = as(...args);
    assert.equal(done.status, 1, done.stderr);
    assert.match(done.stderr, /ask the main conversation/, args[0]);
    assert.match(done.stderr, /the owner can run it from a terminal/, args[0]);
    assert.doesNotMatch(done.stderr, /again after 30 s/, args[0]);
  }
  assert.deepEqual(read(), before, "nothing written");
});

test("pr-format: the refusal ends with a body skeleton built from the template's headings", { timeout: 120000 }, (t) => {
  const { main } = project(t);
  fs.mkdirSync(path.join(main, ".github"), { recursive: true });
  fs.writeFileSync(path.join(main, ".github", "pull_request_template.md"), "## What changed\n- what changed, in one line each\n\n## How it was tested\n- the commands and their counts\n");
  const { gate } = hooks("pr-format.js");
  const done = gate({ tool_name: "Bash", cwd: main, tool_input: { command: 'gh pr create --title "Cart" --body "nothing"' } });
  assert.equal(done.code, 2, "a body without the headings is still refused");
  assert.match(done.message, /Start from this body:\n## What changed\n<write here>\n\n## How it was tested\n<write here>\n$/);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "scripts", "hooks", "pr-format.js"), "utf8"), /phase 5/);
});

test("pr-format: a template heading is printed as printable ASCII only", { timeout: 120000 }, (t) => {
  const { main } = project(t);
  fs.mkdirSync(path.join(main, ".github"), { recursive: true });
  fs.writeFileSync(path.join(main, ".github", "pull_request_template.md"), "## R\u00e9sum\u00e9\n- text\n");
  const done = hooks("pr-format.js").gate({ tool_name: "Bash", cwd: main, tool_input: { command: 'gh pr create --title "Cart" --body "nothing"' } });
  assert.equal(done.code, 2);
  assert.match(done.message, /Start from this body:\n## R\?sum\?\n<write here>\n$/);
});

module.exports = { mechanical };
