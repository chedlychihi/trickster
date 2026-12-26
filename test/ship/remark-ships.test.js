// #1293: a builder's remark ships, an open problem (`open: <what>`) does not; #1264: a later ship sends the changed PR
// text, never over one edited on GitHub.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { world } = require("../helpers/next-step");
const { shipping, read, put } = require("../helpers/ship");
const { keep } = require("../../scripts/hooks/agents-entry");
const { templateSet } = require("../helpers/project");

const template = templateSet();
test.after(() => template.dispose());

const T = { timeout: 240000 };
const report = (p, first, ...lines) => [`${first}: built`, ...lines, "Processes left: none", `fact: built branch=feature/x commit=${p.head()}`].join("\n");
async function ends(p, ...said) {
  const one = p.agent("builder");
  assert.equal(one.start().status, 0);
  one.stop(report(p, ...said));
  await p.settle();
}

test("a builder's remark with open: none ships by itself", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  await ends(p, "DONE_WITH_CONCERNS", "not run on Windows", "open: none");
  assert.equal(p.rows().length, 1);
});

test("an open problem stops the ship, also after a first line DONE", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  await ends(p, "DONE", "open: the card's step 2 is not done");
  assert.equal(p.rows().length, 0);
  assert.match(p.next(), /"A change" \(#1\).*concerns/i);
});

test("an older report with concerns and no open: line ships when its end check is green", T, async (t) => {
  const p = world(t, { profile: { builderCheck: "new" } });
  p.work("two"); p.handoff();
  p.row({ kind: "check", story: "1", sha: p.head(), status: "green" });
  await ends(p, "DONE_WITH_CONCERNS");
  assert.equal(p.rows().length, 1);
});

// one row a form: the report's lines → what the agent's stop reads (null: the report says nothing)
const FORMS = [
  ...["open: a red lane", "- open: a red lane", "**open:** a red lane", "**open**: a red lane", "`open: a red lane`", "> open: a red lane",
    "- **open:** a red lane", "| open: a red lane |", "| open | a red lane |", "| **open** | a red lane |", "## Open\n\n- a red lane",
    "### **Open**\na red lane", "## Open\n- none\n- a red lane"].map((said) => [said, "a red lane"]),
  ...["**open:** none", "open: none (all lanes ran)", "| open | none |", "## Open\nnone", "## Open\n- none (all done)\n\nNot run: none"].map((said) => [said, ""]),
  ["## Open after this job\n- a note", null], ["more words", null],
];

test("a hand-back's open problem is read in every form of the table and kept for the agent's stop", T, () => {
  for (const [said, open] of FORMS) {
    const entry = {};
    keep(entry, { agent_id: "a1", tool_input: { message: `DONE: built\n${said}\nProcesses left: none\nfact: built branch=feature/x commit=abcdef1` } });
    assert.equal(entry.open, open, said);
  }
});

test("recording the line again holds what the stop held: the report's status word is kept with the evidence", T, async (t) => {
  for (const builderCheck of ["none", "related"]) {
    const p = world(t, { profile: { builderCheck } });
    p.work("two"); p.handoff(); // the hand-off says DONE
    await ends(p, "DONE_WITH_CONCERNS");
    const done = p.run("story", ["refact", "1"], { cwd: p.main });
    assert.equal(done.status, 0, p.say(done));
    await p.settle();
    assert.equal(p.rows().length, 0, builderCheck);
  }
});

test("a dirty check row is no green end check: a report with concerns or PARTIAL and no open: line is held", T, async (t) => {
  for (const [first, row] of [["DONE_WITH_CONCERNS", { dirty: true }], ["PARTIAL", null]]) {
    const p = world(t, { profile: { builderCheck: "none" } });
    p.work("two"); p.handoff();
    if (row) p.row({ kind: "check", story: "1", sha: p.head(), status: "green", ...row });
    await ends(p, first);
    assert.equal(p.rows().length, 0, first);
  }
});

/** shipped once, then a new commit and a new body file, shipped again → { pr, run } */
function reshipped(t, onGithub) {
  const p = shipping(t, { template });
  const ship = () => { const run = p.run("ship", p.args); assert.equal(run.status, 0, run.stderr); return run; };
  p.commit("A/input.txt", "two"); ship();
  if (onGithub) put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, body: onGithub }))));
  p.commit("A/input.txt", "three");
  fs.writeFileSync(p.body, "## Changes\nA newer text.\n");
  const run = ship();
  return { pr: read(p.file)[0], run };
}

test("a later ship with a changed body file updates the pull request's text", T, (t) => {
  assert.match(reshipped(t).pr.body, /A newer text/);
});

test("a later ship keeps a text edited on GitHub and says so", T, (t) => {
  const { pr, run } = reshipped(t, "Edited by a person.");
  assert.equal(pr.body, "Edited by a person.");
  assert.match(run.stdout, /PR 1: .*kept/);
});

test("a pull request text holding a secret is refused before the push", T, (t) => {
  const p = shipping(t, { template });
  p.commit("A/input.txt", "two");
  fs.writeFileSync(p.body, `## Changes\nThe token is ${"ghp_" + "a1".repeat(15)}\n`);
  const run = p.run("ship", p.args);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /github-token/);
  assert.equal(fs.existsSync(p.file) ? read(p.file).length : 0, 0);
  assert.equal(p.git("ls-remote", "origin", "refs/heads/feature/x").trim(), "");
});

test("a later ship never writes over a text a person wrote into a draft nothing was saved for", T, (t) => {
  const p = shipping(t, { template });
  p.commit("A/input.txt", "two");
  assert.equal(p.run("ship", p.args).status, 0);
  fs.rmSync(path.join(p.state, "pr-texts.json"));
  const draft = (body) => put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, isDraft: true, body }))));
  draft("Written by a person.");
  assert.equal(p.run("ship", p.args).status, 0);
  assert.equal(read(p.file)[0].body, "Written by a person.");
  draft("A builder works on this story."); // the end check's placeholder
  assert.equal(p.run("ship", p.args).status, 0);
  assert.notEqual(read(p.file)[0].body, "A builder works on this story.");
});

test("a text is not sent while the saved texts are locked, so a newer text is never taken for a person's edit", T, (t) => {
  const p = shipping(t, { template });
  p.commit("A/input.txt", "two");
  assert.equal(p.run("ship", p.args).status, 0);
  const lock = path.join(p.state, "pr-texts.json.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() })); // held by this live test
  fs.writeFileSync(p.body, "## Changes\nA newer text.\n");
  assert.notEqual(p.run("ship", p.args).status, 0);
  fs.rmSync(lock);
  fs.writeFileSync(p.body, "## Changes\nThe newest text.\n");
  assert.equal(p.run("ship", p.args).status, 0);
  assert.match(read(p.file)[0].body, /The newest text/);
});

test("a draft's placeholder or empty text is ours whatever is saved; a person's text is kept", T, (t) => {
  const { sendText, PLACEHOLDER } = require("../../scripts/ship/pr-text");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pr text é "));
  const file = path.join(dir, "github.json"), bodyFile = path.join(dir, "body.md"), texts = path.join(dir, "pr-texts.json");
  const before = { ...process.env };
  Object.assign(process.env, { TRICKSTER_GH: path.join(__dirname, "../helpers/fake-gh.js"), FAKE_GH_FILE: file });
  t.after(() => {
    for (const name of ["TRICKSTER_GH", "FAKE_GH_FILE", "FAKE_GH_DOWN"]) if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name];
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* a locked temp folder stays */ }
  });
  fs.writeFileSync(bodyFile, "new text\n");
  const draft = (body) => fs.writeFileSync(file, JSON.stringify([{ number: 1, isDraft: true, body }]));
  const send = () => sendText({ state: dir, root: dir }, { repo: "acme/shop", pr: read(file)[0], title: "A change", bodyFile });
  const SAVED = { nothing: {}, last: { "acme/shop#1": "last text" }, pending: { "acme/shop#1 pending": "pending text" } };
  SAVED.both = { ...SAVED.last, ...SAVED.pending };
  // [the draft's body, the saved forms under which it is ours]
  const rows = [[PLACEHOLDER, Object.keys(SAVED)], ["", Object.keys(SAVED)], ["last text", ["last", "both"]],
    ["pending text", ["pending", "both"]], ["Written by a person.", []]];
  const wrong = [];
  for (const [body, ours] of rows) for (const [name, saved] of Object.entries(SAVED)) {
    draft(body); fs.writeFileSync(texts, JSON.stringify(saved)); send();
    const got = read(file)[0].body.trim(), want = ours.includes(name) ? "new text" : body;
    if (got !== want) wrong.push(`body "${body}", saved ${name}: "${got}"`);
  }
  assert.deepEqual(wrong, []);
  // a failed edit leaves the placeholder; the next ship sends the text
  draft(PLACEHOLDER); fs.writeFileSync(texts, "{}");
  const pr = read(file)[0];
  process.env.FAKE_GH_DOWN = "1";
  assert.throws(() => sendText({ state: dir, root: dir }, { repo: "acme/shop", pr, title: "A change", bodyFile }), /could not connect/);
  delete process.env.FAKE_GH_DOWN;
  send();
  assert.equal(read(file)[0].body.trim(), "new text", "after a failed edit");
});
