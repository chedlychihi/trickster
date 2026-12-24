// #339 (docs/specs/short-messages.md, Spec value 8 and Test plan "Journey short-messages-count"): `trickster story learn
// --messages [<record>]` counts the replies after an agent's report and the replies to the user on a made-up session record:
// how many, the middle one in words, how many over 120 words, all words. Only counts: no message text, nothing saved; it works
// with learn.enabled off and leaves the pack of `story learn` as it is. Every child ends before its test does.
// Choices (the spec leaves them open): the two lines are found by the words "report" and "user"; the numbers of a line are its
// integers in the order count, middle, over, all (the threshold 120 itself is left out); an even count is not tested (the
// middle of two is not said); a failure of "no record" is read from stdout and stderr, its exit code is not tested.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { learnProject } = require("../helpers/learn");
const { CLI } = require("../helpers/story-mgmt");

const T0 = Date.UTC(2026, 11, 14, 9, 0, 0);
let tick = 0;
const stamp = () => new Date(T0 + (tick += 60e3)).toISOString();
const words = (n, tag = "zorblax") => Array.from({ length: n }, (_, at) => `${tag}${at}`).join(" ");
const user = (text) => JSON.stringify({ type: "user", timestamp: stamp(), message: { role: "user", content: text } });
const say = (text, extra = {}) => JSON.stringify({ type: "assistant", timestamp: stamp(), ...extra, message: { role: "assistant", content: [{ type: "text", text }] } });
const tool = (name) => JSON.stringify({ type: "assistant", timestamp: stamp(), message: { role: "assistant", content: [{ type: "tool_use", name, input: { command: words(7, "hidden") } }] } });

/** The record: 5 replies to the user (6, 8, 9, 10 and 150 words), 3 after a report (5, 20 and 131), one report with no reply text */
function record() {
  tick = 0;
  return [
    user("zorblax user one"), say(words(4, "firstpart")), tool("Bash"), say(words(6, "secondpart")), // one reply over 3 lines: 10 words
    say(words(40, "sidechain"), { isSidechain: true }), // an agent's own talk
    user("<task-notification>\n<task-id>abc</task-id>\nzorblax report one\n</task-notification>"), say(words(5)),
    user('<agent-message from="builder">zorblax report two</agent-message>'), say(words(12)), tool("Read"), say(words(8)), // 20 words
    user("Another Claude session sent a message:\nzorblax report three"), say(words(131)),
    user("<task-notification>zorblax report four</task-notification>"), tool("Bash"), say("  "), // an empty reply: no reply
    user("zorblax user two"), say(words(6)),
    user("zorblax user three"), say(words(9)),
    user("zorblax user four"), say(words(150)),
    user("zorblax user five"), say(words(8)),
  ];
}

function counted(t, config = {}) {
  const p = learnProject(t, config);
  const env = { ...process.env, CLAUDE_CONFIG_DIR: p.claude };
  delete env.TRICKSTER_AGENT;
  const learn = (args) => spawnSync(process.execPath, [CLI, "story", "learn", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env });
  const tmp = () => (fs.existsSync(p.tmp) ? fs.readdirSync(p.tmp).sort() : []);
  const facts = () => (fs.existsSync(path.join(p.state, "facts.jsonl")) ? fs.readFileSync(path.join(p.state, "facts.jsonl"), "utf8") : "");
  return { ...p, learn, tmp, facts, file: p.write("session record.jsonl", record()) };
}
const numbers = (line) => (line.match(/\d+/g) || []).filter((one) => one !== "120").map(Number);
const lineWith = (text, word) => { const found = text.split("\n").filter((one) => word.test(one)); assert.equal(found.length, 1, `${word}: ${text}`); return found[0]; };
const check = (done) => {
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.deepEqual(numbers(lineWith(done.stdout, /report/i)), [3, 20, 1, 156], "after a report: how many, middle, over 120, all words");
  assert.deepEqual(numbers(lineWith(done.stdout, /user/i)), [5, 9, 1, 183], "to the user: how many, middle, over 120, all words");
};

test("counts the replies after a report and to the user: split replies, tool names, an agent's own talk, an empty reply left out", { timeout: 120000 }, (t) => {
  const p = counted(t);
  check(p.learn(["--messages", p.file]));
});

test("prints no text of any message and keeps tool names and the reports themselves out of the counts", { timeout: 120000 }, (t) => {
  const p = counted(t);
  const done = p.learn(["--messages", p.file]);
  check(done); // the counts are there first, so a missing command is never a pass
  assert.doesNotMatch(done.stdout + done.stderr, /zorblax|firstpart|secondpart|sidechain|hidden/);
});

test("works with learn.enabled off", { timeout: 120000 }, (t) => {
  const p = counted(t, { learn: { enabled: false } });
  check(p.learn(["--messages", p.file]));
});

test("without a record it says no session record found; with the path guided-collab recorded it reads that one", { timeout: 120000 }, (t) => {
  const p = counted(t);
  const none = p.learn(["--messages"]);
  assert.match(none.stdout + none.stderr, /no session record found/);
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "transcript-path.json"), JSON.stringify({ [p.wt]: { session: "s1", path: p.file, at: new Date().toISOString() } }));
  check(p.learn(["--messages"]));
});

test("saves nothing and leaves the pack of story learn as it is", { timeout: 120000 }, (t) => {
  const p = counted(t);
  const before = p.learn(["--transcript", p.file]);
  assert.equal(before.status, 0, before.stderr);
  const packed = fs.readFileSync(before.stdout.trim(), "utf8");
  const files = p.tmp();
  const facts = p.facts();
  check(p.learn(["--messages", p.file]));
  assert.deepEqual(p.tmp(), files, "no file in the state's tmp folder");
  assert.equal(p.facts(), facts, "no fact written");
  const after = p.learn(["--transcript", p.file]);
  assert.equal(fs.readFileSync(after.stdout.trim(), "utf8"), packed, "the same pack, byte for byte");
  assert.ok(packed.includes('"pack"'), "a real pack was there to compare");
});
