// #1386 part A (docs/features/reviews-and-building.md, Spec values 1 and 2, Test plan "notes"): the agents-status hook, run as Claude
// Code runs it, saves a reviewer's hand-back in the main checkout's hand-off folder and tells the next review where it is.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const { roleOf } = require("../../scripts/dashboard/report-results");

const T = { timeout: 240000 };
const tpls = templateSet();
test.after(() => tpls.dispose());

/** story #1 on feature/x; p.agent(role) starts an agent with its brief on disk, so its start line can be read */
function world(t) {
  const p = gating(t, { template: tpls });
  const claude = path.join(p.dir, "claude é");
  p.env.CLAUDE_CONFIG_DIR = claude;
  const session = path.join(claude, "projects", "a folder é", "s-1");
  p.folder = path.join(p.main, ".trickster", "handoffs");
  p.notes = () => (fs.existsSync(p.folder) && fs.statSync(p.folder).isDirectory() ? fs.readdirSync(p.folder).filter((name) => name.endsWith(".md")).sort() : []);
  p.note = (name) => fs.readFileSync(path.join(p.folder, name), "utf8");
  let count = 0;
  p.agent = (role, { branch = "feature/x", brief = true, says } = {}) => {
    const id = `${role}-n${++count}`;
    fs.rmSync(path.join(p.main, ".trickster", "agents-active.json"), { force: true }); // agents here are not all stopped: none holds a place
    const started = p.start(role, { branch });
    assert.equal(started.status, 0, started.stderr);
    const own = path.join(session, "subagents", `agent-${id}.jsonl`);
    if (brief) {
      fs.mkdirSync(path.dirname(own), { recursive: true });
      const content = says || `Job card on story #1, branch ${branch}. Read it with: trickster story card show 1`;
      fs.writeFileSync(own, `${JSON.stringify({ isSidechain: true, agentId: id, type: "user", message: { role: "user", content } })}\n`);
    }
    const base = { session_id: "s-1", agent_id: id, agent_type: `trickster:${role}`, ...(brief ? { transcript_path: `${session}.jsonl` } : {}) };
    const hook = (more) => { const run = p.hook({ ...base, ...more }); assert.equal(run.status, 0, run.stderr); return run; };
    const begun = hook({ hook_event_name: "SubagentStart" });
    return {
      id, transcript: own,
      wake: () => hook({ hook_event_name: "SubagentStart" }),
      told: begun.stdout.trim() ? String(JSON.parse(begun.stdout).hookSpecificOutput?.additionalContext || "") : "",
      handBack: (message) => p.hook({ ...base, hook_event_name: "PreToolUse", tool_name: "SubagentHandback", tool_input: { message } }),
      stop: (message) => hook({ hook_event_name: "SubagentStop", last_assistant_message: message }),
      changes: () => { const run = p.command(role, id, ["CHANGES", "--sha", p.head()]); assert.equal(run.status, 0, run.stderr); },
    };
  };
  return p;
}

const report = (body) => `CHANGES: reviewed é\n${body}\nProcesses left: none`;
const NAME = "1-r1-card-reviewer.md";

test("notes: only a reviewer's passing hand-back is saved, one file per agent, its first line naming the review", T, (t) => {
  const p = world(t);
  for (const role of ["builder", "test-writer"]) {
    const run = p.agent(role).handBack("BLOCKED: no notes é\nNot run: none\nProcesses left: none");
    assert.equal(run.status, 0, run.stderr);
  }
  const reviewer = p.agent("card-reviewer");
  reviewer.changes();
  const gone = path.join(p.dir, "gone é", "1-handoff.md");
  assert.equal(reviewer.handBack(report(`the notes are in \`${gone}\``)).status, 2, "a hand-back naming a missing hand-off file is refused");
  assert.deepEqual(p.notes(), [], "neither a builder, a test-writer nor a refused hand-back leaves a file");

  assert.equal(reviewer.handBack(report("src/a.js:1 the first wording é")).status, 0);
  assert.deepEqual(p.notes(), [NAME]);
  assert.equal(reviewer.handBack(report("src/a.js:1 the second wording é")).status, 0);
  reviewer.stop("sent é");
  assert.deepEqual(p.notes(), [NAME], "a repeat and the stop after it keep the one file");
  const [first] = p.note(NAME).split("\n");
  for (const part of ["card-reviewer", "CHANGES", p.head(), "feature/x"]) assert.ok(first.includes(part), `first line lacks ${part}: ${first}`);
  assert.match(first, /\d{4}-\d{2}-\d{2}/);
  assert.doesNotMatch(first, /\blens=/);
  assert.match(p.note(NAME), /the second wording é/);
  assert.doesNotMatch(p.note(NAME), /the first wording/);
  assert.equal(roleOf(NAME)?.id, 1);
});

test("notes: a stop without a hand-back saves the last message, and the newest three per role stay", T, (t) => {
  const p = world(t);
  for (const n of [1, 2, 3, 4]) {
    p.agent("spec-reviewer").stop(report(`finding number ${n} é`));
    if (n === 1) {
      assert.deepEqual(p.notes(), ["1-r1-spec-reviewer.md"]);
      assert.match(p.note("1-r1-spec-reviewer.md").split("\n")[0], /\bnone\b/, "no verdict: none");
    }
  }
  const names = p.notes();
  assert.equal(names.length, 3, names.join(" "));
  assert.deepEqual(names.map((name) => /finding number (\d)/.exec(p.note(name))?.[1]).sort(), ["2", "3", "4"]);
});

test("notes: a long report is clipped at a line end and a planted secret is redacted", T, (t) => {
  const p = world(t);
  const token = ["ghp", "_", "A1b2".repeat(9)].join(""); // built from pieces: this file holds no token
  const line = (n) => `src/a.js:${String(n).padStart(4, "0")} ${"x".repeat(80)} é`;
  const body = [`the key is ${token}`, ...Array.from({ length: 430 }, (_, at) => line(at + 1))].join("\n");
  const message = report(body);
  assert.ok(Buffer.byteLength(message) > 40000);
  assert.equal(p.agent("card-reviewer").handBack(message).status, 0, "a long report is never refused");
  assert.deepEqual(p.notes(), [NAME]);
  const saved = p.note(NAME);
  assert.ok(!saved.includes(token), "the token is not on disk");
  assert.match(saved, /\[redacted\]/);
  assert.ok(Buffer.byteLength(saved) <= 33000, `${Buffer.byteLength(saved)} bytes`);
  const kept = saved.split("\n").filter((one) => one.startsWith("src/a.js:"));
  assert.ok(kept.length > 250, `${kept.length} finding lines kept`);
  assert.deepEqual(kept, kept.map((_, at) => line(at + 1)), "whole lines, from the start");
});

test("notes: a save that fails changes no verdict and no exit", T, (t) => {
  const p = world(t);
  const first = p.agent("card-reviewer");
  assert.equal(first.handBack(report("src/a.js:1 saved é")).status, 0);
  assert.deepEqual(p.notes(), [NAME]);
  fs.rmSync(p.folder, { recursive: true, force: true, maxRetries: 5 });
  fs.writeFileSync(p.folder, "a file where the folder belongs é");
  const second = p.agent("card-reviewer");
  second.changes();
  const run = second.handBack(report("src/a.js:1 not saved é"));
  assert.equal(run.status, 0, run.stderr);
  second.stop("sent é");
  assert.equal(p.factsOf("verdict").length, 1);
});

test("notes: the next review of that role and branch is told the file, until the story's merge or reopen", T, (t) => {
  const p = world(t);
  const reviewer = p.agent("card-reviewer");
  assert.equal(reviewer.told, "", "nothing earlier, nothing told");
  reviewer.changes();
  assert.equal(reviewer.handBack(report("src/a.js:1 a problem é")).status, 0);
  reviewer.stop("sent é");

  const next = p.agent("card-reviewer").told;
  assert.match(next, new RegExp(`Earlier notes .*${NAME.replace(".", "\\.")}: CHANGES at ${p.sha9()}, .*\\d{4}.*Check whether each is fixed, then review the whole diff as usual\\.`));
  p.branch("feature/y");
  assert.doesNotMatch(p.agent("card-reviewer", { branch: "feature/y" }).told, /Earlier notes/, "another branch");
  assert.doesNotMatch(p.agent("security-reviewer").told, /Earlier notes/, "another role");
  assert.doesNotMatch(p.agent("card-reviewer", { brief: false }).told, /Earlier notes/, "a brief that cannot be read");

  // a file the reviewer wrote itself, newer than that review's start, is the one named
  const own = path.join(p.folder, "1-card-reviewer.md");
  fs.writeFileSync(own, "my own notes é\n");
  const at = (key) => Date.parse(new RegExp(` ${key}=(\\S+)`).exec(p.note(NAME).split("\n")[0])[1]);
  const written = (ms) => fs.utimesSync(own, new Date(ms), new Date(ms));
  written((at("start") + at("date")) / 2);
  assert.match(p.agent("card-reviewer").told, /Earlier notes .*[\\/]1-card-reviewer\.md:/);
  written(at("date") + 5000);
  assert.ok(p.agent("card-reviewer").told.includes(NAME), "written after that review: not its file");
  written((at("start") + at("date")) / 2);
  const other = path.join(p.folder, "1-r9-card-reviewer.md");
  fs.writeFileSync(other, `card-reviewer verdict=CHANGES sha=${p.head()} branch=feature/y date=${new Date(at("date") + 1000).toISOString()} start=${new Date(at("start")).toISOString()} agent=other\n`);
  assert.ok(p.agent("card-reviewer").told.includes(NAME), "another branch ran over that review: the file may be its own");
  fs.rmSync(other);

  p.fact({ kind: "merged", data: { pr: 1, branch: "feature/x" } });
  require("../../scripts/story/store").openStore(p.main).reconcile();
  assert.doesNotMatch(p.agent("card-reviewer").told, /Earlier notes/, "after the merge");
  const after = p.agent("card-reviewer");
  assert.equal(after.handBack(report("src/a.js:1 found after the merge é")).status, 0);
  after.stop("sent é");
  assert.match(p.agent("card-reviewer").told, /Earlier notes/, "a note saved after the merge");
  delete p.env.TRICKSTER_AGENT;
  const reopened = p.run("story", ["reopen", "1", "not done é"], { cwd: p.main });
  assert.equal(reopened.status, 0, reopened.stderr);
  assert.doesNotMatch(p.agent("card-reviewer").told, /Earlier notes/, "after the reopen");
});

test("notes: an older header with lens= is readable by the next review of that role and branch", { timeout: 120000 }, (t) => {
  const p = world(t);
  const first = p.agent("card-reviewer");
  first.stop("PARTIAL: waiting for evidence\nProcesses left: none");
  assert.equal(p.verdicts().length, 0);
  const file = path.join(p.folder, NAME);
  fs.writeFileSync(file, p.note(NAME).replace(/^card-reviewer /, "card-reviewer lens=speed "));
  const next = p.agent("card-reviewer").told;
  assert.ok(next.includes(NAME), next);
  assert.match(next, /none at [0-9a-f]{9}/);
});

test("notes: a stop's text never replaces a hand-back that went through, also after a wake or with an unreadable transcript", T, (t) => {
  const p = world(t);
  const woken = p.agent("card-reviewer");
  assert.equal(woken.handBack(report("src/a.js:1 the full findings é")).status, 0);
  woken.stop("sent é");
  woken.wake();
  woken.stop("you are welcome é");
  assert.deepEqual(p.notes(), [NAME]);
  assert.match(p.note(NAME), /the full findings é/);

  const blind = p.agent("security-reviewer");
  assert.equal(blind.handBack(report("src/a.js:1 the security findings é")).status, 0);
  fs.rmSync(blind.transcript);
  blind.stop("done é");
  assert.match(p.note("1-r1-security-reviewer.md"), /the security findings é/);

  const refused = p.agent("spec-reviewer");
  assert.equal(refused.handBack(report("src/a.js:1 never delivered é")).status, 0);
  const rows = [{ type: "assistant", message: { content: [{ type: "tool_use", id: "t-1", name: "SubagentHandback" }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t-1", is_error: true }] } }];
  fs.appendFileSync(refused.transcript, rows.map((row) => `${JSON.stringify(row)}\n`).join(""));
  refused.stop(report("src/a.js:1 the last message é"));
  assert.match(p.note("1-r1-spec-reviewer.md"), /the last message é/);
  assert.doesNotMatch(p.note("1-r1-spec-reviewer.md"), /never delivered/);
});

test("notes: a critic whose brief names no branch is told its note once the story has one", T, (t) => {
  const p = world(t);
  const store = () => require("../../scripts/story/store").openStore(p.main);
  const link = store().read().items.find((one) => one.id === 1).link;
  const setLink = (value) => store().change((list) => ({ list: { ...list, items: list.items.map((one) => (one.id === 1 ? { ...one, link: value } : one)) } }));
  const says = "Critique the spec of story #1 é";
  const critic = p.agent("spec-reviewer", { says });
  setLink(undefined); // a new story: no branch yet at the first hand-back
  critic.stop(report("the spec misses a case é"));
  assert.match(p.note("1-r1-spec-reviewer.md").split("\n")[0], / branch=unknown /);
  setLink(link);
  assert.match(p.agent("spec-reviewer", { says }).told, /Earlier notes .*1-r1-spec-reviewer\.md/);
});

test("notes: the hidden forms are taken after the scrub, so neither cleaner leaves a tail", (t) => {
  const folder = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "notes é "));
  process.env.NOTES_FAKE_TOKEN = ["firsthalf", "secondhalf"].join("&");
  t.after(() => { delete process.env.NOTES_FAKE_TOKEN; fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }); });
  const split = ["ghp", "_", "A1b2".repeat(4), "\u200b", "Zz9y".repeat(5)].join(""); // built from pieces: no token in this file
  require("../../scripts/story/handoffs").saveNote(folder, { id: 1, role: "card-reviewer", agent: "a-1", at: Date.now() },
    `token=${process.env.NOTES_FAKE_TOKEN}\nthe key ${split} é`);
  const saved = fs.readFileSync(path.join(folder, "1-r1-card-reviewer.md"), "utf8");
  assert.ok(!saved.includes("secondhalf"), saved);
  assert.ok(!saved.includes("Zz9y"), saved);
});

test("notes: a cleaner that fails writes no text", (t) => {
  const folder = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "notes é "));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  const { saveNote } = require("../../scripts/story/handoffs");
  const clean = () => { throw new Error("cleaner broke é"); };
  assert.throws(() => saveNote(folder, { id: 1, role: "card-reviewer", agent: "a-1", at: Date.now() }, "a secret é", { clean }), /cleaner broke/);
  assert.deepEqual(fs.readdirSync(folder), []);
});
