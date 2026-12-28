// #329 Watch and learn, the journey (docs/features/how-trickster-learns.md, Test plan): a fixture transcript in a folder with
// spaces and non-ASCII letters -> `story learn` prints the pack's path -> `story learn --apply <labels>` files the ideas.
// The rules behind it: test/story/watch-and-learn-rules.test.js, test/lib/watch-and-learn-lib.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { learnProject, conversation } = require("../helpers/learn");
const { withoutPlatformNote } = require("../helpers/project");

const TOKEN = `ghp_${"Ab1".repeat(12)}`;
const SKIPPED = [
  { type: "user", message: { role: "user", content: "<task-notification>SKIPME one</task-notification>" } },
  { type: "user", message: { role: "user", content: "<task-notification>SKIPME two</task-notification>" } },
  { type: "user", message: { role: "user", content: "Another Claude session sent a message:\nSKIPME three" } },
  { type: "user", message: { role: "user", content: '<agent-message from="builder">SKIPME four</agent-message>' } },
  { type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "SKIPME five" }] } },
  { type: "user", isSidechain: true, message: { role: "user", content: "SKIPME six" } },
  { type: "user", isMeta: true, message: { role: "user", content: "SKIPME seven" } },
  { type: "user", isCompactSummary: true, message: { role: "user", content: "SKIPME eight: this session is being continued" } },
  { type: "user", message: { role: "user", content: "<command-name>/clear</command-name> SKIPME nine" } },
  { type: "user", message: { role: "user", content: "<system-reminder>SKIPME ten</system-reminder>" } },
  { type: "user", message: { role: "user", content: "[Request interrupted by user]" } },
  "{ this line SKIPME is not json",
];
// 4 status questions, 1 correction, 1 approval, the token prompt, the pasted frame in mid-text (a real prompt)
const PROMPTS = [
  { prompt: "is it running? the build please check one", before: SKIPPED.slice(0, 3) },
  { prompt: "is it running? the build please check two", before: SKIPPED.slice(3, 6) },
  { prompt: "no, wrong: you edited the main branch again", before: SKIPPED.slice(6, 9) },
  { prompt: "is it running? the build please check three", before: SKIPPED.slice(9) },
  { prompt: `my key is ${TOKEN} do not lose it`, before: [] },
  "yes ok go on",
  "is it running? the build please check four",
  'please read <agent-message from="x"> KEEPME and say why it came',
];
const CATS = ["status-question", "status-question", "correction", "status-question", "other", "approval", "status-question", "other"];

test("journey: transcript -> pack -> labels -> one idea, cleanup, no second filing", (t) => {
  const p = learnProject(t);
  const { lines, at } = conversation(PROMPTS);
  const file = p.write("Écoute et apprends 29/session.jsonl", lines);
  p.seedFacts([
    { ts: new Date(at[0].first - 120e3).toISOString(), kind: "built", story: "a-9", by: "builder" }, // before window 1
    { ts: new Date(at[0].first + 5e3).toISOString(), kind: "agent-started", story: "a-1", by: "orchestrator" },
    { ts: new Date(at[0].prompt - 5e3).toISOString(), kind: "tests-written", story: "a-1", by: "test-writer" },
  ]);

  const run1 = p.learn(["--transcript", file]);
  assert.equal(run1.status, 0, run1.stderr);
  const pack = run1.pack;
  assert.equal(pack.windows.length, 8, "one window per real prompt; no skipped line makes one");
  assert.doesNotMatch(run1.packText, /SKIPME/, "notifications, hand-backs, tool results, sidechain, meta, compact summary, wrappers: none");
  assert.match(run1.packText, /KEEPME/, "a pasted frame in mid-text is the user's prompt");
  assert.ok(pack.windows.every((w) => w.turns.length === 2), "2 prior turns each");
  assert.match(JSON.stringify(pack.windows[0].turns), /Bash/, "a tool call counts as its name inside the turn");
  assert.deepEqual(pack.windows[0].facts.map((f) => f.kind), ["agent-started", "tests-written"]);
  assert.ok(pack.windows.slice(1).every((w) => w.facts.length === 0));
  assert.equal(pack.windows[4].prompt, "[redacted]");
  assert.ok(!run1.packText.includes(TOKEN), "the token is nowhere in the pack");
  const packFile = path.join(p.tmp, `learn-${pack.pack}.json`);
  assert.ok(fs.existsSync(packFile), "the pack is written to <state>/tmp/learn-<hash>.json");
  assert.ok(!fs.readFileSync(packFile, "utf8").includes(TOKEN));
  assert.equal(p.ideas().length, 0, "learn alone files nothing");

  const backup = path.join(p.scratch, "pack.backup.json");
  fs.copyFileSync(packFile, backup);
  const labels = p.labels(pack, CATS);
  const labelsCopy = path.join(p.scratch, "labels.backup.json");
  fs.copyFileSync(labels, labelsCopy);
  const run2 = p.apply(labels);
  assert.equal(run2.status, 0, run2.stderr);
  assert.match(run2.stdout, /Learn: 1 ideas filed \(status-question\)/);
  const [idea, ...more] = p.ideas();
  assert.equal(more.length, 0, "only the status question repeated 3 times");
  assert.ok(idea.title.length <= 120 && /^Learn \S+: status-question x4: /.test(idea.title), idea.title);
  assert.match(idea.details, /evidence: "[^"]+"/);
  const phrases = idea.details.match(/evidence: (.*)/)[1].match(/"[^"]+"/g);
  assert.ok(phrases.length <= 3 && phrases.every((x) => x.slice(1, -1).split(/\s+/).length <= 8));
  assert.match(idea.details, /suggest: (dashboard|rule|workflow)/);
  assert.deepEqual(p.packFiles(), [], "the pack is removed");
  assert.ok(!fs.existsSync(labels), "the labels file is removed");
  const [fact, ...rest] = p.learned();
  assert.equal(rest.length, 0);
  assert.equal(fact.story, null, "storyless");
  assert.equal(fact.data.pack, pack.pack);
  assert.equal(fact.data.windows, 8);
  assert.equal(fact.data.counts["status-question"], 4);
  assert.doesNotMatch(JSON.stringify(fact), /running|cause|KEEPME/, "counts only, no prompt text");

  fs.copyFileSync(backup, packFile);
  fs.copyFileSync(labelsCopy, labels);
  const again = p.apply(labels);
  assert.equal(again.status, 0, again.stderr);
  assert.equal(p.ideas().length, 1, "a second apply of the same pack files nothing");
  assert.equal(p.learned().length, 1, "and records no second fact");
  assert.deepEqual(p.packFiles(), []);
});

test("a second, different pack that repeats the category adds 'seen again' to the old idea, not a new idea", (t) => {
  const p = learnProject(t);
  assert.equal(p.round(["status-question", "status-question", "status-question"], { tag: "a" }).applied.status, 0);
  const [first] = p.ideas();
  assert.ok(first);
  const later = p.round(["status-question", "status-question", "status-question"], { tag: "b", name: "two.jsonl", start: Date.now() + 3600e3 });
  assert.equal(later.applied.status, 0, later.applied.stderr);
  assert.equal(p.ideas().length, 1, "the duplicate files nothing");
  assert.match(JSON.stringify(p.item(first.id).log), /seen again/);
});

test("two status questions in run A and two in run B of one session file one idea; two alone file nothing", (t) => {
  const p = learnProject(t);
  const a = p.round(["status-question", "status-question"], { tag: "a" });
  assert.equal(a.applied.status, 0, a.applied.stderr);
  assert.match(a.applied.stdout, /Learn: nothing repeated/);
  assert.equal(p.ideas().length, 0, "two alone: nothing filed");
  const b = p.round(["status-question", "status-question"], { tag: "b", name: "two.jsonl", start: Date.now() + 3600e3 });
  assert.match(b.applied.stdout, /Learn: 1 ideas filed \(status-question\)/);
  assert.equal(p.ideas().length, 1);
  assert.match(p.ideas()[0].title, /status-question x4/, "2 + 2 reaches 4");
});

test("the first run prints the notice once; a learned fact with first: true marks it shown", (t) => {
  const p = learnProject(t);
  const one = p.write("one.jsonl", conversation(["is it running? one"]).lines);
  const run1 = p.learn(["--transcript", one]);
  assert.match(run1.stdout + run1.stderr, /Learn reads this session's prompts on this machine; off: learn\.enabled false/);
  p.apply(p.labels(run1.pack, ["status-question"]));
  assert.equal(p.learned().filter((f) => f.data.first === true).length, 1);
  const two = p.write("two.jsonl", conversation(["is it running? two"], { start: Date.now() + 3600e3 }).lines);
  const run2 = p.learn(["--transcript", two]);
  assert.equal(run2.status, 0, run2.stderr);
  assert.doesNotMatch(run2.stdout + run2.stderr, /Learn reads this session's prompts/);
  p.apply(p.labels(run2.pack, ["status-question"], { name: "l2.json" }));
  assert.equal(p.learned().filter((f) => f.data.first === true).length, 1, "marked once");
});

test("learn.enabled false: nothing printed, nothing written, exit 0", (t) => {
  const p = learnProject(t, { learn: { enabled: false } });
  const file = p.write("s.jsonl", conversation(["is it running?"]).lines);
  const done = p.learn(["--transcript", file]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(withoutPlatformNote(done.stdout + done.stderr), "");
  assert.deepEqual(p.packFiles(), []);
});

test("story learn prints one path, the pack's file, and no message text", { timeout: 120000 }, (t) => {
  const p = learnProject(t);
  const file = p.write("s.jsonl", conversation(["is it running? KEEPME"]).lines);
  const done = p.learn(["--transcript", file]);
  assert.equal(done.status, 0, done.stderr);
  assert.doesNotMatch(done.stdout, /KEEPME|assistant one/);
  const [line, ...more] = done.stdout.trim().split(/\r?\n/);
  assert.deepEqual(more, [], done.stdout);
  assert.match(done.stderr, /then: trickster story learn --apply <answer file>/); // the next step, for the conversation
  assert.deepEqual([path.basename(line)], p.packFiles(), line);
  assert.match(JSON.parse(fs.readFileSync(line, "utf8")).windows[0].prompt, /KEEPME/);
});

test("no transcript found: one line, exit 0", (t) => {
  const p = learnProject(t);
  const done = p.learn([]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout + done.stderr, /Learn: no transcript found/);
});

test("#1186: the pack and the learned fact count the session's reports without a for-you line, by role", (t) => {
  const p = learnProject(t);
  const run = (role, more) => JSON.stringify({ kind: "agent", role, story: 1, at: new Date().toISOString(), outcome: "DONE", line: "DONE", ...more });
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "runs.jsonl"), `${[run("builder"), run("builder"), run("test-writer", { plain: "Fertig é" }), run("docs-checker", { outcome: "ended" }), run("qa-runner", { at: "2020-01-01T00:00:00.000Z" })].join("\n")}\n`);
  const packed = p.learn(["--transcript", p.write("session é.jsonl", conversation(["a thing"]).lines)]);
  assert.deepEqual(packed.pack.noLine, { builder: 2 }, "no line, a report, this session");
  p.apply(p.labels(packed.pack, ["other"]));
  assert.deepEqual(p.learned()[0].data.noLine, { builder: 2 });
});
