// #1184 (docs/specs/guard-fixes-an-agent-cannot-delete-or-re.md, values 3, 4, 9, 10, 11, 13): the pure rules of the guard fixes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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
