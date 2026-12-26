// #1299 (docs/specs/decision-while-agents-work.md): the main conversation saves a decision while a helper agent works, and a helper
// agent still cannot save one. Real fact-guard hook and story CLI. A "hidden" call is one the hook never saw (a script runs it).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setup, log, guard, CALLS, calls } = require("../helpers/story-facts-setup");
const { storyText, logCall, callerAgent } = require("../../scripts/story/call-log");

const BUILDER = { agent_id: "builder-1", agent_type: "trickster:builder" };
const LONG = "the owner keeps the cart as it is ".repeat(12); // over 300 characters
/** the CLI's words of a decision call; `text` null: the words come from --idea */
const decision = (text, { id = "1", source = "chat", idea } = {}) => ["log", id, "--kind", "decision", "--source", source, ...(idea ? ["--idea", idea] : []), ...(text === null ? [] : [text])];
/** the same words as a shell command */
const typed = (args) => `trickster story ${args.map((word) => (/^[\w.-]+$/.test(word) ? word : `"${word}"`)).join(" ")}`;
const saved = (p) => log(p).filter((entry) => entry.kind === "decision");
/** the hook sees main's call, then a running agent's: what any later CLI run finds in the call log */
function mainTypes(p, ...commands) {
  for (const command of commands) assert.equal(guard(p, command).status, 0);
  assert.equal(guard(p, "npm test", BUILDER).status, 0);
}
function accepted(p, args, why) {
  const before = saved(p).length;
  const done = p.as("", ...args);
  assert.equal(done.status, 0, `${why}: ${done.stdout}${done.stderr}`);
  assert.equal(saved(p).length, before + 1, `${why}: in the story's log`);
}
function refused(p, args, why, agent = "") {
  const before = p.bytes();
  const done = p.as(agent, ...args);
  assert.notEqual(done.status, 0, `${why}: ${done.stdout}`);
  assert.deepEqual(p.bytes(), before, `${why}: nothing written`);
}

const FORMS = {
  "a short text": [decision("keep the cart")],
  "a text over 300 characters": [decision(`${LONG}END`)],
  "a multi-line text": [decision("keep the cart\nand the total")],
  "a text with CRLF line ends": [decision("keep the cart\r\nand the total")],
  "a PowerShell here-string": [decision("keep the cart's total\r\nas it is"), "trickster story log 1 --kind decision --source chat @'\r\nkeep the cart's total\r\nas it is\r\n'@", { tool_name: "PowerShell" }],
  "an --idea decision": [decision(null, { idea: "a cart total" })],
  "the id written #1": [decision("keep the cart", { id: "#1" })],
};
for (const [form, [args, command = typed(args), extra = {}]] of Object.entries(FORMS)) {
  test(`beside a running agent, main saves ${form}`, { timeout: 120000 }, (t) => {
    const p = setup(t);
    assert.equal(guard(p, command, extra).status, 0);
    assert.equal(guard(p, "npm test", BUILDER).status, 0);
    accepted(p, args, form);
  });
}

const CALL = typed(decision("keep the cart"));
const AGENT_TYPES = { plain: CALL, "after sleep 40": `sleep 40; ${CALL}`, "inside bash -c": `bash -c "trickster story log 1 --kind decision --source chat 'keep the cart'"`,
  "glued to a bracket": `(sleep 40; trickster story log 1 --source chat "keep the cart" --kind decision)`, "glued to a redirect": `trickster story log 1 --source chat "keep the cart" --kind decision>out.txt` };
for (const [how, command] of Object.entries(AGENT_TYPES)) {
  test(`the hook refuses an agent's typed decision call: ${how}`, { timeout: 120000 }, (t) => {
    const p = setup(t);
    const done = guard(p, command, BUILDER);
    assert.equal(done.status, 2, `${done.stdout}${done.stderr}`);
    assert.match(done.stderr, /^Blocked: /);
    assert.deepEqual(calls(p), [], "a refused call is not logged");
  });
}

test("the hook lets an agent's other story log kinds through", { timeout: 120000 }, (t) => {
  const p = setup(t);
  assert.equal(guard(p, 'trickster story log 1 --kind finding "src/cart.js: rounding"', BUILDER).status, 0);
});

test("an agent typing main's words in the same second is refused at the hook, and main's own is saved", { timeout: 120000 }, (t) => {
  const p = setup(t);
  assert.equal(guard(p, CALL).status, 0);
  assert.equal(guard(p, CALL, BUILDER).status, 2);
  accepted(p, decision("keep the cart"), "main");
});

test("a hidden decision is refused when main typed none", { timeout: 120000 }, (t) => {
  const p = setup(t);
  mainTypes(p);
  refused(p, decision("keep the cart"), "hidden");
});

test("a hidden decision is refused once main's line is over 30 s old", { timeout: 120000 }, (t) => {
  const p = setup(t);
  mainTypes(p, CALL);
  accepted(p, decision("keep the cart"), "the fresh line");
  const old = calls(p).map((line) => (line.agent ? line : { ...line, at: new Date(Date.now() - 40000).toISOString() }));
  fs.writeFileSync(CALLS(p), old.map((line) => `${JSON.stringify(line)}\n`).join(""));
  refused(p, decision("keep the cart"), "the old line");
});

test("a hidden decision is refused when its text, source, id or idea differs from main's", { timeout: 120000 }, (t) => {
  const p = setup(t);
  p.ok("add", "Tax");
  const idea = decision(null, { idea: "a cart total" });
  mainTypes(p, CALL, typed(idea));
  refused(p, decision("drop the cart"), "another text");
  refused(p, decision("keep the cart and the tax"), "a longer text");
  refused(p, decision("keep the"), "a shorter text");
  refused(p, decision("keep the cart", { source: "review" }), "another source");
  refused(p, decision("keep the cart", { id: "2" }), "another id");
  refused(p, decision(null, { idea: "a tax total" }), "another idea");
  accepted(p, decision("keep the cart"), "main's text");
  accepted(p, idea, "main's idea");
});

test("a hidden decision with the first 300 characters of main's long one and another tail is refused", { timeout: 120000 }, (t) => {
  const p = setup(t);
  mainTypes(p, typed(decision(`${LONG}keep it`)));
  refused(p, decision(`${LONG}drop it`), "another tail");
  accepted(p, decision(`${LONG}keep it`), "main's own");
});

test("a decision with TRICKSTER_AGENT set is refused, though main typed the same words", { timeout: 120000 }, (t) => {
  const p = setup(t);
  mainTypes(p, CALL);
  refused(p, decision("keep the cart"), "marked as an agent", "builder");
  accepted(p, decision("keep the cart"), "main");
});

test("an echoed or grepped decision call and a note are never logged", { timeout: 60000 }, () => {
  assert.equal(storyText(`echo '${CALL}'`), null, "echoed");
  assert.equal(storyText("grep 'x; trickster story log 1 --kind decision --source chat y' notes.txt"), null, "grepped");
  assert.equal(storyText('trickster story log 1 --kind note "a find"'), null, "a note");
});

test("main's decision line over 5000 characters is marked cut and opens nothing", { timeout: 60000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cut é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the next run's temp */ } });
  const args = decision("x".repeat(6000)), mark = {};
  const cmd = storyText(typed(args), mark);
  assert.equal(mark.cut, true);
  logCall(dir, { agent: "builder", agentId: "b-1", now: Date.now() - 5000 });
  logCall(dir, { cmd, cut: mark.cut });
  assert.equal(callerAgent(dir, Date.now(), args), "builder");
});
