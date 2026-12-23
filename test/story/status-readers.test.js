// #698 part 2 (docs/specs/status-and-tracks-parts.md values 18-26; test plan rows 27-38 in status-and-tracks-tests.md): every
// reader prints the one view of `story status`. Temp projects (spaces, non-ASCII); children end before their test; gh is fake.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { saveCopy, dashboardStartOff } = require("../helpers/project");
const { simplify, story, ROOT, CLI } = require("../helpers/simplify");
const { viewOf, compactOf, hookFile } = require("../helpers/checkpoint");
const { openStore } = require("../../scripts/story/store");

const H = 3600000;
const ago = (hours) => new Date(Date.now() - hours * H).toISOString();
const count = (text, part) => text.split(part).length - 1, STATE = "State, not instructions:";

/** A project with a fresh view; p.hook(name, input, env) runs a hook as Claude Code does */
function project(t, items = [], extra = {}, config = {}) {
  const p = simplify(t, { project: { name: "x", owner: "t" }, branches: { base: "main" }, ...config });
  saveCopy(p.main);
  dashboardStartOff(p.main); // the welcome hook would start a real dashboard (#259)
  p.seed(items, extra);
  p.view({});
  const env = () => ({ ...process.env, ...p.env, ANTHROPIC_MODEL: "", CLAUDE_PROJECT_DIR: p.main, CLAUDE_CONFIG_DIR: path.join(p.dir, "claude home é") });
  p.hook = (name, input = {}, more = {}) => {
    const done = spawnSync(process.execPath, [hookFile(name)], { cwd: p.main, input: JSON.stringify({ cwd: p.main, ...input }), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...env(), ...more } });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout ? JSON.parse(done.stdout).hookSpecificOutput?.additionalContext || "" : "";
  };
  p.orchestrate = (...args) => {
    const done = spawnSync(process.execPath, [CLI, "story", "orchestrate", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000, env: env() });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout;
  };
  p.welcome = (source = "startup", more = {}) => p.hook("welcome", { hook_event_name: "SessionStart", source }, { TRICKSTER_LOAD_FACTOR: "3", ...more });
  p.status = (...args) => p.ok("status", "--no-file", ...args);
  p.at = (hours, id, kind, data = {}) => assert.equal(openStore(p.main, { now: () => Date.now() - hours * H }).record({ story: String(id), kind, by: "ship", via: "tool", data }).status, 200);
  p.config = (key, value) => p.git("config", "--local", `trickster.${key}`, value);
  p.statusFile = path.join(p.state, "status.md"), p.sessionFile = path.join(p.state, "handoffs", "session.json");
  p.writeSession = (session) => { fs.mkdirSync(path.dirname(p.sessionFile), { recursive: true }); fs.writeFileSync(p.sessionFile, JSON.stringify(session)); };
  /** NODE_OPTIONS that load `code` into every node child */
  p.preload = (code) => {
    const file = path.join(p.dir, "preload é.js");
    fs.writeFileSync(file, code);
    return { NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${file.replace(/\\/g, "/")}"` };
  };
  return p;
}
const batch = (ids) => ({ batch: { name: "Night é", goal: "Ship the readers", ids, at: new Date().toISOString() } });
const branched = (id, fields = {}) => story(id, { link: { branch: `feature/s${id}` }, ...fields });
const ahead = (ids) => Object.fromEntries(ids.map((id) => [`feature/s${id}`, { head: "a".repeat(40), ahead: 1 }]));
const merged = (id) => story(id, { link: { pr: id, branch: `feature/m${id}` } });
const step = (text) => ({ id: 1, type: "task", text, done: false, addedAt: ago(30) });
const CHECKPOINT = { text: "Checkpoint (auto compact, 2026-11-29T10:00:00.000Z)\nGoal: the old stored one", at: "2026-11-29T10:00:00.000Z", trigger: "auto" };

test("story orchestrate prints the view once, after the left-out rows and before What changed, and no line of its own about the plan but the status line", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), merged(2)], batch([1, 2]));
  fs.writeFileSync(p.ghFile, JSON.stringify([{ number: 9, state: "OPEN", headRefName: "feature/x", baseRefName: "main", reviewDecision: "APPROVED", statusCheckRollup: [] }]));
  fs.writeFileSync(`${p.ghFile}.issues`, JSON.stringify([{ number: 71, title: "Search is slow", state: "OPEN" }]));
  p.writeSession({ text: "Next: the human one", at: ago(2), history: [], checkpoint: CHECKPOINT });
  p.at(1, 2, "merged", { pr: 2 });
  const out = p.orchestrate();
  assert.equal(count(out, STATE), 1, out);
  assert.equal(count(out, "## Needs you"), 1, out);
  assert.equal(count(out, "Next: the human one"), 1, "the hand-off text is the Notes part only");
  const at = ["[issue-without-story]", STATE, "Next: the human one", "What changed since the last hand-off"].map((part) => out.indexOf(part));
  assert.ok(at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1])), `order ${JSON.stringify(at)}\n${out}`);
  assert.equal(count(out, "◆ Ship the readers"), 1, "#1191: the status line, once, at the top"); assert.doesNotMatch(out, /Checkpoint \(|Needs you: \d+ merge|Hand-off \(saved/);
  const bare = p.orchestrate("--no-status");
  assert.equal(count(bare, STATE), 0, "--no-status leaves the view out");
  assert.match(bare, /\[issue-without-story\]/);
});

test("session start keeps the view, once, when the orchestrate probe times out, and runs the probe with --no-status", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1)], batch([1]));
  const log = path.join(p.dir, "probe argv.txt");
  const env = p.preload(`if (process.argv.includes("orchestrate")) { require("node:fs").appendFileSync(${JSON.stringify(log)}, process.argv.slice(2).join(" ") + "\\n"); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000); }\n`);
  const context = p.welcome("startup", { ...env, TRICKSTER_LOAD_FACTOR: "1" });
  assert.equal(count(context, STATE), 1, context);
  assert.equal(count(context, "## Needs you"), 1, context);
  assert.match(viewOf(context), /Ship the readers/);
  assert.match(fs.readFileSync(log, "utf8"), /^story orchestrate --no-status$/m);
});

test("a compact clears the context mark, writes status.md and leaves session.json byte for byte; a later fact shows at the next start", { timeout: 180000 }, (t) => {
  const p = project(t, [branched(1)], batch([1]));
  p.view({ branches: ahead([1]) });
  p.ok("handoff", "session", "Next: the human one");
  const before = fs.readFileSync(p.sessionFile);
  const mark = path.join(p.state, "context-warned.json");
  fs.writeFileSync(mark, "{}");
  p.hook("checkpoint", compactOf("auto"));
  assert.equal(fs.existsSync(mark), false);
  assert.match(fs.readFileSync(p.statusFile, "utf8"), /^<!-- generated by trickster story status [^\n]*\n[\s\S]*## Needs you/);
  assert.deepEqual(fs.readFileSync(p.sessionFile), before);
  p.at(0, 1, "red");
  assert.match(viewOf(p.welcome("compact")), /#1 \([^)]*\) \| check red/);
});

test("an old stored checkpoint text is never printed and is gone after the next hand-off save", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1)]);
  p.writeSession({ checkpoint: CHECKPOINT });
  for (const out of [p.orchestrate(), p.welcome("compact")]) {
    assert.equal(count(out, STATE), 1, out);
    assert.doesNotMatch(out, /the old stored one|## Notes/);
  }
  p.ok("handoff", "session", "Next: go");
  assert.equal("checkpoint" in JSON.parse(fs.readFileSync(p.sessionFile, "utf8")), false);
});

test("handoff.checkpoint false: a compact writes no file and session start still prints the view", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1)], batch([1]), { handoff: { checkpoint: false } });
  p.hook("checkpoint", compactOf("auto"));
  assert.equal(fs.existsSync(p.statusFile), false);
  assert.match(viewOf(p.welcome("compact")), /Ship the readers/);
});

test("a compact that cannot write status.md exits 0 and records a hook-failed fact", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1)]);
  fs.mkdirSync(p.statusFile); // a folder where the file goes: the atomic write cannot replace it
  assert.equal(p.hook("checkpoint", compactOf("auto")), "");
  assert.ok(p.facts().some((one) => one.kind === "hook-failed" && one.data?.hook === "checkpoint"));
});

test("an agent with fresh news prints `, <role> working`, after 2 quiet hours `, silent 2 h`, and needs-you wins", { timeout: 180000 }, (t) => {
  const worker = (id, fields = {}) => branched(id, { agent: "builder", ...fields });
  const p = project(t, [worker(1), worker(2), worker(3, { needs: "Answer" })]);
  p.view({ branches: ahead([1, 2, 3]) });
  for (const [id, hours] of [[1, 0], [2, 2.5], [3, 0]]) p.at(hours, id, "agent-started", { role: "builder" }); // agentAt is read from this fact
  const out = p.status();
  const row = (id) => out.split("\n").find((line) => line.includes(`(#${id})`)) || "";
  assert.match(row(1), /, builder working$/, out);
  assert.match(row(2), /, silent 2 h$/);
  assert.match(row(3), /, needs you$/);
});

test("an open step of a story in work prints as `; next: <30 characters>` and the displayed line stays under 138", { timeout: 180000 }, (t) => {
  const long = "wire the reader into the session start hook before anything else";
  const p = project(t, [branched(1, { title: "A very long story title that gets clipped at forty", agent: "builder", steps: [step(long)] }), branched(2, { steps: [step("tail me")] }),
    story(3, { link: { pr: 103, branch: "feature/s3" }, steps: [step("no tail when shipped")] })]);
  p.view({ branches: ahead([1, 2]), prs: { 103: { state: "OPEN", branch: "feature/s3" } } });
  p.at(0, 1, "agent-started", { role: "builder" });
  p.at(0, 1, "red");
  p.at(0, 2, "red");
  const out = p.status();
  const row = (id) => out.split("\n").find((line) => line.includes(`(#${id})`)) || "";
  assert.match(row(2), /\| check red; next: tail me$/, out);
  assert.match(row(1), /check red, builder working; next: wire/);
  assert.ok(row(1).length < 138, `${row(1).length}: ${row(1)}`); // CLI titles can be 60 characters (#1090), rather than the stored view's 40
  assert.ok(row(1).split("; next: ")[1].length <= 30, row(1));
  assert.doesNotMatch(row(3), /next:/, "row 8 has no tail");
});

test("a long hand-off prints whole and cleaned under Notes, in status.md and at session start; without one there is no Notes part", { timeout: 180000 }, (t) => {
  const p = project(t, Array.from({ length: 12 }, (_, i) => story(i + 1, { needs: "q ".repeat(80) })), batch([1]));
  assert.doesNotMatch(p.status(), /## Notes/);
  const lines = Array.from({ length: 49 }, (_, i) => `note ${String(i).padStart(2, "0")} a|b <c> [d] ${"w".repeat(55)}\u202e`);
  p.ok("handoff", "session", lines.join("\n"));
  const clean = lines.map((line) => line.replace(/\u202e/g, "").replace(/[|<>[\]]/g, "/"));
  assert.match(p.ok("status"), /^## Notes \(saved [^)]+\)$/m);
  const context = p.welcome();
  for (const out of [p.status(), fs.readFileSync(p.statusFile, "utf8"), context]) {
    const notes = out.slice(out.indexOf("## Notes (saved"));
    assert.deepEqual(clean.filter((line) => !notes.includes(line)), [], "every line whole, after the heading");
    assert.doesNotMatch(out, /\u202e|a\|b/);
  }
  assert.ok(viewOf(context).length <= 4000, "the parts before Notes");
});

test("the return from Away names `story status --since <start>`; that view holds what happened since and no backlog or estimate", { timeout: 180000 }, (t) => {
  const ideas = Array.from({ length: 40 }, (_, i) => story(10 + i, { inbox: true }));
  const p = project(t, [merged(1), branched(2), story(3, { log: [{ type: "proposal", text: "pick a name", at: ago(1) }] }), branched(4), ...ideas]);
  p.view({ branches: ahead([2, 4]) });
  p.at(1, 1, "merged", { pr: 1 });
  p.at(1, 2, "red");
  p.at(3, 4, "red"); // red before Away began
  const started = ago(2);
  p.config("mode", "away");
  p.config("awayStarted", started);
  const context = p.hook("guided-collab", { hook_event_name: "UserPromptSubmit", prompt: "back" });
  assert.ok(context.includes(`trickster story status --since ${started}`), context);
  const out = p.status("--since", started);
  assert.match(out, /^Merged:.*#1\b/m);
  assert.match(out, /^- [^\n]*\(#2\): check red since \d\d:\d\d$/m);
  assert.match(out, /^- [^\n]*\(#3\): 1 proposal/m);
  assert.doesNotMatch(out, /\(#4\): check red since/);
  assert.doesNotMatch(`${context}\n${out}`, /(?<!to )triage(?! waits)|about \d+ min|\bblock\b|open stories/i);
});

const endedLines = (p) => [p.welcome(), p.hook("guided-collab", { hook_event_name: "UserPromptSubmit", prompt: "ok" })]
  .map((context) => context.split("\n").find((line) => line.startsWith("Away ended at")) || "");

test("after Away's time ran out both ended lines name `story status --since <start>`", { timeout: 180000 }, (t) => {
  const p = project(t);
  const from = ago(3);
  p.config("awayEndedAt", ago(0.5));
  p.config("awayEndedFrom", from);
  for (const line of endedLines(p)) {
    assert.ok(line.includes(`trickster story status --since ${from}`), line);
    assert.doesNotMatch(line, /story handoff/);
  }
});

test("with no start kept both ended lines name plain `story status` and the last 24 hours", { timeout: 180000 }, (t) => {
  const p = project(t);
  p.config("awayEndedAt", ago(0.5));
  for (const line of endedLines(p)) {
    assert.match(line, /trickster story status(?! --since)/);
    assert.match(line, /the last 24 hours/);
    assert.doesNotMatch(line, /story handoff/);
  }
});

test("while Away is on, `story status` with no --since starts its window at Away's start", { timeout: 180000 }, (t) => {
  const p = project(t, [merged(1), branched(2)]);
  p.view({ branches: ahead([2]) });
  p.at(30, 1, "merged", { pr: 1 });
  p.at(30, 2, "red");
  p.config("mode", "away");
  p.config("awayStarted", ago(40));
  p.config("awayUntil", new Date(Date.now() + H).toISOString());
  const out = p.status();
  assert.match(out, /^Merged:.*#1\b/m);
  assert.match(out, /^- [^\n]*\(#2\): check red since /m);
});

test("session start's view stays within 4000 characters with 1000 stories and long needs", { timeout: 180000 }, (t) => {
  const items = Array.from({ length: 1000 }, (_, i) => branched(i + 1, i < 12 ? { needs: "n".repeat(160) } : {}));
  const p = project(t, items, batch(items.map((one) => one.id)));
  p.view({ branches: ahead(items.map((one) => one.id)) });
  const view = viewOf(p.welcome());
  assert.ok(view.length <= 4000, `${view.length} characters`);
  assert.match(view, /## Needs you/);
});

test("session start with slow reads still prints the view and names what it skipped in Not verified", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), branched(2)], batch([1, 2]));
  p.view({ branches: ahead([2]) });
  p.at(0, 2, "red");
  // each state read of the welcome process takes longer than the hook's 3000 ms deadline
  const env = p.preload(`if (/welcome\\.js$/.test(process.argv[1] || "")) { const fs = require("node:fs"); const read = fs.readFileSync; fs.readFileSync = function (file, ...rest) {
    if (/(facts\\.jsonl|view\\.json)$/.test(String(file))) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3500); return read.call(this, file, ...rest); }; }\n`);
  assert.match(viewOf(p.welcome("startup", env)), /^Not verified:.*not read/m);
});

test("skills and docs: the readers' texts name `story status`, ask for no report file and drop the checkpoint text", { timeout: 10000 }, () => {
  const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
  const modes = read("skills", "orchestrate", "modes.md");
  const skill = read("skills", "orchestrate", "SKILL.md");
  const end = read("skills", "session-end", "SKILL.md");
  for (const [name, text] of [["modes.md", modes], ["SKILL.md", skill], ["session-end", end]]) {
    assert.match(text, /story status/, name);
    assert.doesNotMatch(text, /show the block again/i, name);
  }
  assert.match(modes, /night report/i);
  assert.match(end, /Milestones this session: /);
  assert.doesNotMatch(end, /checkpoint saved by a compact/);
  assert.doesNotMatch(skill, /Needs you: 3 merges/);
  assert.match(read("docs", "specs", "session-checkpoint.md"), /superseded/i);
});
