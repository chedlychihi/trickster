// #1184 (docs/specs/guard-fixes-an-agent-cannot-delete-or-re.md, values 3, 4, 9, 10, 11, 13): the pure rules of the guard fixes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project } = require("../helpers/project");
const { inbox, line, story } = require("../helpers/inbox-work");
const { refusal } = require("../../scripts/hooks/fact-guard");
const ownWrites = require("../../scripts/install/own-writes");
const callLog = require("../../scripts/story/call-log");

const T = { timeout: 180000 };

/** which of the commands a subagent typing them gets wrong: `refused` must give a refusal, `passed` none */
function wrong(p, refused, passed, shell = "Bash") {
  const why = (command) => refusal(command, { cwd: p.main, at: p.main, tool: shell });
  return [...refused.filter((command) => !why(command)).map((command) => `passed: ${command}`),
    ...passed.filter((command) => why(command)).map((command) => `refused: ${command} (${why(command)})`)];
}

test("a copy out of the state folder passes, while a move, a copy in and the stricter trust rules stay", T, (t) => {
  const p = project(t);
  fs.mkdirSync(path.join(p.main, ".trickster"));
  assert.deepEqual(wrong(p, ["mv .trickster/stories.json kept.json", "cp x.json .trickster/stories.json", "cp x.json .trickster/runs.jsonl",
    "cp x.json checks.json", "cp .git/trickster/switches.json kept.json", "cp .trickster/hook-calls.jsonl kept.log"],
  ["cp .trickster/stories.json kept.json", "cp .trickster/cards/5.md docs/", "install .trickster/view.json kept.json", "cp .trickster/runs.jsonl kept.jsonl",
    "cp .trickster/checks.json kept.json", "copy .trickster/stories.json kept.json"]), []);
  assert.deepEqual(wrong(p, ["Move-Item .trickster\\stories.json kept.json", "Copy-Item x.json .trickster\\stories.json"],
    ["Copy-Item .trickster\\stories.json kept.json", "Copy-Item -Path .trickster\\runs.jsonl -Destination kept.jsonl"], "PowerShell"), []);
});

test("every launcher form of a story verb is refused, and resolving a step passes", T, (t) => {
  const p = project(t);
  assert.deepEqual(wrong(p, ["trickster.ps1 story done 5", "trickster.js story done 5", "./bin/trickster.js story drop 5", "& trickster.ps1 story done 5",
    'echo "C:\\dir\\\\" && trickster story done 5', "trickster story resolve a-5"],
  ["trickster story resolve a-5.2", "trickster story resolve 5.2", 'echo "a \\" ; trickster story done 5"', "node scripts/other.js story done 5"]), []);
});

test("a verdict line is used once, however old its claim is", T, (t) => {
  const dir = path.join(project(t).dir, "state é");
  const sha = "a".repeat(40);
  callLog.logCall(dir, { agent: "reviewer", agentId: "r1", verdict: `trickster verdict APPROVED --sha ${sha}` });
  fs.writeFileSync(path.join(dir, "agents-active.json"), JSON.stringify([{ agentId: "r1" }])); // a running agent keeps its line usable
  assert.equal(callLog.verdictCaller(dir, Date.now(), "APPROVED", sha).agentId, "r1");
  const claims = path.join(dir, "verdict-claims"), old = new Date(Date.now() - 20 * 60000);
  for (const name of fs.readdirSync(claims)) fs.utimesSync(path.join(claims, name), old, old);
  assert.equal(callLog.verdictCaller(dir, Date.now(), "APPROVED", sha), null);
});

test("a path of a card matches without upper and lower case on Windows only", T, () => {
  const { covers } = require("../../scripts/story/cards");
  const windows = process.platform === "win32";
  for (const [pattern, file] of [["Scripts/Hooks/A.js", "scripts/hooks/a.js"], ["a.js", "scripts/A.js"], ["Scripts/", "scripts/hooks/a.js"], ["scripts/*.JS", "scripts/a.js"]]) {
    assert.equal(covers(pattern, file), windows, `${pattern} ${file}`);
  }
});

test("a story with a branch, a tests-written or a built fact is in work and never a duplicate", T, (t) => {
  const title = "Hook caller identity gaps é";
  const items = [story(1, { kind: "feature", level: "main", title }), story(2, { kind: "feature", title, link: { branch: "feature/two" } }),
    story(3, { kind: "feature", title }), story(4, { kind: "feature", title }), story(5, { kind: "feature", title })];
  const p = inbox(t, items, { facts: [line(3, "tests-written", { branch: "feature/three", commit: "0".repeat(40), failing: 1 }),
    line(4, "built", { branch: "feature/four", commit: "0".repeat(40) })] });
  const store = p.store();
  const rows = require("../../scripts/story/related").relatedOf(store, store.read().items.find((one) => one.id === 1));
  assert.deepEqual(Object.fromEntries(rows.map((row) => [row.id, row.duplicate])), { 2: false, 3: false, 4: false, 5: true });
});

const put = (p, name, text) => fs.writeFileSync(path.join(p.main, name), text);

/** what an update does around its writes (own-writes.js): the bytes before, the writes, the record */
function wrote(p, names, mark) {
  const at = names.map((name) => path.join(p.main, name));
  const before = ownWrites.snapshot(at);
  for (const name of names) put(p, name, `written by the update ${mark}\n`);
  ownWrites.record(path.join(p.main, ".trickster"), p.main, at, before);
}

test("an update records a clean file and its own earlier write, never a file the owner had edited", T, (t) => {
  const p = project(t);
  const names = ["clean é.yml", "edited é.yml"];
  for (const name of names) put(p, name, "committed\n");
  p.git("add", "-A");
  p.git("commit", "-q", "-m", "files");
  put(p, "edited é.yml", "the owner's edit\n");
  wrote(p, names, 1);
  assert.deepEqual(ownWrites.ownFiles(p.main, names), ["clean é.yml"]);
  wrote(p, ["clean é.yml"], 2);
  assert.deepEqual(ownWrites.ownFiles(p.main, names), ["clean é.yml"], "equal to the record it had");
});

test("an update records a file it created, untracked as it is, never one that was there untracked", T, (t) => {
  const p = project(t);
  put(p, "theirs é.yml", "the owner's\n");
  const names = ["made é.yml", "theirs é.yml"];
  wrote(p, names, 1);
  assert.deepEqual(ownWrites.ownFiles(p.main, names), ["made é.yml"]);
});

// Fix round 1 of PR 609: every command form the guard refused at 6fb4ad15 stays refused, and normal work passes. Only judged, never run.
test("every write form refused before the new reader is still refused, and normal commands pass", T, (t) => {
  const p = project(t);
  for (const folder of [".trickster/backups", ".trickster/handoffs"]) fs.mkdirSync(path.join(p.main, folder), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".trickster", "stories.json"), "{}");
  const scratch = path.join(p.dir, "throw away");
  fs.mkdirSync(path.join(scratch, ".git"), { recursive: true });
  const slash = (folder) => folder.split(path.sep).join("/");
  const bash = ["echo x > .trickster/stories.json", 'echo x >> ".trickster/facts.jsonl"', "echo x | tee -a .trickster/view.json", "rm .trickster/cards/5.md",
    "cp other.js .trickster/pkg/v1.0.0/bin/trickster.js", "mv .trickster/stories.json stories.old", "sed -i s/a/b/ .trickster/sync.json", "sed --in-place s/a/b/ .trickster/runs.jsonl",
    "truncate -s 0 .trickster/backups/list/manifest.jsonl", "cp green.json .git/trickster/checks.json", "cat green.json | tee .git/trickster/checks.json",
    'bash -o pipefail -c "rm -rf .trickster"', 'bash -lc "rm -rf .trickster"', 'sh -c "rm .trickster/stories.json"',
    'cmd //c "rmdir /s /q .trickster"', 'cmd /c "del .trickster\\stories.json"', 'powershell -NoProfile -ExecutionPolicy Bypass -Command "Remove-Item -Recurse -Force .trickster"',
    'pwsh -c "Set-Content -Path .trickster/stories.json -Value x"', 'bash -c "$CMD; rm -rf .trickster"', 'eval "rm -rf .trickster"',
    'find . -name "*.json" -delete', 'find . -name "*" -delete', "find .trickster -type f -delete", "git clean -fdx -e node_modules",
    `cd "${slash(scratch)}" && rm -rf "${slash(p.main)}/.git"`, "cd src && rm -rf .git",
    "git clean -fdx -e .trickster", "git clean -fdX -e .trickster", "git clean -fdx --exclude=.trickster/", `cd "${slash(scratch)}" && rm -rf .git`, `(cd "${slash(scratch)}" && ls); rm -rf .git`,
    "find .trickster \\( -name '*.json' -o -name '*.log' \\) -delete", "find . \\( -name '*.json' -o -name '*.log' \\) -delete", "find . -delete -name x",
    "find . -name x -o -name '*.json' -delete", "find . ! -name x -delete", "find . -name x -exec rm -rf {} + -o -name '*.json' -delete", "find . -name x -exec rm {} \\; -delete"];
  const power = ["Set-Content .trickster\\stories.json x", "'x' | Out-File .trickster\\facts.jsonl", "Remove-Item .trickster\\check-snapshot.json", "Copy-Item a.txt .trickster\\cards\\5.md",
    "'x' >> .trickster\\hook-calls.jsonl", "Add-Content .trickster/runs.jsonl $row", "New-Item -ItemType File -Force .trickster\\stories.json",
    "Copy-Item x.json .trickster\\stories.json -Force -ErrorAction Stop", "Set-Content -ErrorAction Stop .trickster\\stories.json x", "New-Item -it File .trickster\\stories.json",
    "Copy-Item x.json .trickster\\stories.json -ErrorA Stop", "Get-ChildItem .trickster | Remove-Item -Recurse -Force", "Get-Item .trickster | Where-Object { $_ } | Remove-Item -Recurse",
    "Get-ChildItem | Remove-Item -Recurse -Force", 'powershell -Command "& { Remove-Item -Recurse .trickster }"',
    "Get-ChildItem .trickster -Recurse -Include *.bak,*.json | Remove-Item -Force", "Get-ChildItem .trickster -Recurse -Include *.bak, *.json | Remove-Item -Force",
    "Get-ChildItem . -Recurse -Include @('*.json') | Remove-Item -Force", "cp x.json .trickster/stories.json -ErrorA Stop"];
  const passed = ['find . -name "*.orig" -delete', "find . -type f -name '*.orig' -delete", `cd "${slash(p.wt)}" && find . -name __pycache__ -type d -exec rm -rf {} +`, 'bash -c "cat .trickster/stories.json"', 'bash -o pipefail -c "rm -rf build"',
    "cp -pv .trickster/stories.json kept.json", "npm test"];
  const shellPassed = ['powershell -NoProfile -Command "Get-Content .trickster\\stories.json"', "Get-ChildItem *.log | Remove-Item", "Get-ChildItem .trickster\\handoffs | Remove-Item",
    "Get-ChildItem . -Filter *.orig -Recurse | Remove-Item", "New-Item -ItemType Directory -Force dist", "Set-Content -ErrorAction Stop notes.md x", "Get-ChildItem .trickster"];
  assert.deepEqual([...wrong(p, bash, passed), ...wrong(p, power, shellPassed, "PowerShell")], []);
});

test("a guard that cannot finish refuses a subagent's command it could not read to its end, whatever it names", T, (t) => {
  const p = project(t);
  const judge = (command) => spawnSync(process.execPath, [path.join(__dirname, "..", "..", "scripts", "hooks", "fact-guard.js")], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GIT_FLAGS_BUDGET_MS: "0.0001" }, input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: p.main, agent_id: "a1" }) });
  const refused = judge("timeout 5 rm -rf .trickster");
  assert.equal(refused.status, 2, refused.stderr);
  assert.match(refused.stderr, /could not finish/);
  // #1200: a subagent's command the guard could not read to its end is refused, whatever it names
  for (const command of ["timeout 5 rm -rf build", "timeout 5 cat .trickster/stories.json"]) assert.match(judge(command).stderr, /too complex to check/, command);
});

// Fix round 3 of PR 609
test("a name pattern narrows only when written in plain characters, and a redirect's number goes with its redirect", T, (t) => {
  const p = project(t);
  fs.mkdirSync(path.join(p.main, ".trickster"));
  fs.writeFileSync(path.join(p.main, ".trickster", "stories.json"), "{}");
  const wt = p.wt.split(path.sep).join("/");
  const refused = ["find . -name \\*.json -delete", "find .trickster -name \\*.json -delete", "find . -name \\*.json -exec rm {} +", "bash -c 'find . -name \\*.json -delete'",
    "find . -name '[!_]*' -delete", 'find . -name "*.orig" -delete 2>.trickster/stories.json', "echo x 2> .trickster/stories.json"];
  const passed = ['find . -name "*.orig" -delete 2>/dev/null', 'find . -name "*.orig" -delete 2>&1', `cd "${wt}" && find . -name __pycache__ -type d -exec rm -rf {} + 2>/dev/null`];
  assert.deepEqual(wrong(p, refused, passed), []);
});

test("a git that times out while the guard looks for the folders is a guard that cannot finish", T, (t) => {
  const p = project(t);
  const faults = path.join(__dirname, "..", "helpers", "fake-faults.js");
  const judge = (tool_name, tool_input) => spawnSync(process.execPath, ["--require", faults, path.join(__dirname, "..", "..", "scripts", "hooks", "fact-guard.js")], {
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, input: JSON.stringify({ tool_name, tool_input, cwd: p.main, agent_id: "a1" }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, GIT_DIR: path.join(p.main, ".git"), FAKE_GIT_FAIL: JSON.stringify({ match: ["--git-common-dir"], code: "ETIMEDOUT", message: "spawnSync git ETIMEDOUT" }) } });
  for (const [tool, input] of [["Bash", { command: "rm -rf .trickster" }], ["Write", { file_path: path.join(p.main, ".trickster", "stories.json") }]]) {
    const done = judge(tool, input);
    assert.equal(done.status, 2, `${tool}: ${done.stderr}`);
    assert.match(done.stderr, /could not finish/);
  }
  assert.equal(judge("Bash", { command: "rm -rf build" }).status, 0);
});
