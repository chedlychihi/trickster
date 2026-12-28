// Journey lesson-loop (#982, docs/specs/lessons-reach-builders.md): `trickster story lessons` counts the causes reviewers record,
// lists the marked lesson lines, and a reviewer's SubagentStart hands it both. Verdict facts are written to the temp project's own
// facts log. Choices of these tests (not fixed by the spec): a cause and a marked line are each printed on a line holding the cause;
// an open cause's line says `open`, one of the at most 3 to ask also says `ask`, a broken line's `came back`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { gitIn, templateSet } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const Facts = require("../../scripts/story/facts");

const T = { timeout: 240000 };
const tpls = templateSet();
test.after(() => tpls.dispose());

const NAME = "old name left in a text", TEST = "new condition built without its test";
const PR = "PR text not rewritten after a fix", PATHS = "path compared as a string";
const day = (offset) => new Date(Date.now() + offset * 86400e3).toISOString().slice(0, 10);
const markOf = (cause, date) => `- Search the old name before renaming. (lesson: ${cause}, ${date})\n`;

/** A project with `count` stories (p.ids), finding() a reviewer's CHANGES verdict fact, lessons() the command's lines */
function world(t, count = 2, config = {}) {
  const p = storyProject(t, { template: tpls, ...config });
  p.ids = Array.from({ length: count }, (_, n) => { p.ok("add", `Story number ${n + 1}`, "--kind", "feature"); return p.id(`Story number ${n + 1}`); });
  p.sha = () => gitIn(p.main, "rev-parse", "HEAD").trim();
  p.finding = (story, cause, { sha = p.sha(), at = Date.now() - 60e3, role = "card-reviewer" } = {}) =>
    Facts.appendFact(path.join(p.state, "facts.jsonl"), { story: String(story), kind: "verdict", by: "hook", via: "tool",
      data: { role, verdict: "CHANGES", sha, classes: [].concat(cause) } }, at);
  p.put = (file, text) => { fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true }); fs.writeFileSync(path.join(p.main, file), text); };
  p.commitMain = (file, text) => { p.put(file, text); gitIn(p.main, "add", "-f", file); gitIn(p.main, "commit", "-qm", "a line é"); return p.sha(); };
  p.lessons = (args = [], cwd = p.wt) => {
    const done = spawnSync(process.execPath, [CLI, "story", "lessons", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout.split(/\r?\n/).filter(Boolean);
  };
  p.no = (story, cause) => p.ok("log", String(story), "--kind", "decision", "--source", "owner: no é", `no lesson: ${cause}`);
  return p;
}
const rows = (lines, cause) => lines.filter((line) => line.toLowerCase().includes(cause.toLowerCase()));
const has = (lines, cause, re) => rows(lines, cause).some((line) => re.test(line));
const listed = (lines, cause) => { assert.ok(rows(lines, cause).length, `${cause} is not listed:\n${lines.join("\n")}`); return rows(lines, cause).join("\n"); };
const OPEN = /\bopen\b/, ASK = /\bask\b/, BACK = /came back/;

test("causes: a cause on two stories is open, with both numbers; on one story it is listed, not open; --since leaves causes", T, (t) => {
  const p = world(t);
  const [a, b] = p.ids;
  p.finding(a, NAME);
  p.finding(b, NAME, { role: "security-reviewer" });
  p.finding(a, TEST);
  p.finding(a, TEST); // the same story twice is one story

  const lines = p.lessons(["--since", "2099-01-01"]);

  assert.match(lines[0], /^Refusals since /, "causes stand below the refusals");
  const two = listed(lines, NAME);
  for (const part of [/\b2 stories\b/, new RegExp(`#${a}\\b`), new RegExp(`#${b}\\b`), OPEN]) assert.match(two, part);
  assert.match(listed(lines, TEST), new RegExp(`#${a}\\b`));
  assert.ok(!has(lines, TEST, OPEN), "one story is not open");
});

test("causes: with lessonMin 3 two stories are not enough", T, (t) => {
  const p = world(t, 3, { work: { profiles: { normal: { lessonMin: 3 } } } });
  for (const id of p.ids) p.finding(id, NAME);
  for (const id of p.ids.slice(1)) p.finding(id, TEST);

  const lines = p.lessons();

  listed(lines, TEST);
  assert.ok(has(lines, NAME, OPEN) && !has(lines, TEST, OPEN), lines.join("\n"));
});

test("causes: a marked line is listed with its file and closes its cause; an untracked file or another place is not read", T, (t) => {
  const p = world(t, 2, { playbook: { team: "notes/how we work é.md" } });
  for (const id of p.ids) p.finding(id, NAME);
  p.commitMain(".claude/rules/area.md", `---\npaths:\n  - "src/**"\n---\n${markOf(NAME, "2030-02-01")}`);
  p.commitMain("CLAUDE.md", markOf("cause in claude md", "2030-02-01"));
  p.commitMain("docs/rules/taste.md", markOf("cause in taste", "2030-02-01"));
  p.commitMain("notes/how we work é.md", markOf("cause in the playbook", "2030-02-01"));
  p.commitMain("README.md", markOf("cause in the readme", "2030-02-01"));
  p.put("docs/rules/draft.md", markOf("cause not tracked", "2030-02-01"));

  const lines = p.lessons();

  assert.match(listed(lines, NAME), /\.claude\/rules\/area\.md/);
  assert.ok(!has(lines, NAME, OPEN), "the line is newer than every finding");
  assert.match(listed(lines, "cause in claude md"), /CLAUDE\.md/);
  assert.match(listed(lines, "cause in taste"), /taste\.md/);
  assert.match(listed(lines, "cause in the playbook"), /how we work é\.md/);
  assert.deepEqual([...rows(lines, "cause in the readme"), ...rows(lines, "cause not tracked")], []);
});

test("causes: a line came back only on a reviewed commit that holds it with its date, until a no", T, (t) => {
  const p = world(t);
  const [a, b] = p.ids;
  const before = p.sha();
  const first = p.commitMain(".claude/rules/area.md", markOf(NAME, day(-3)));

  p.finding(a, NAME, { sha: before });
  p.finding(b, NAME, { sha: "f".repeat(40) });
  let lines = p.lessons();
  listed(lines, NAME);
  assert.ok(!has(lines, NAME, BACK), "a branch cut before the line, or a commit that cannot be read, is no break");

  p.finding(a, NAME, { sha: first });
  assert.match(listed(p.lessons(), NAME), BACK);

  const second = p.commitMain(".claude/rules/area.md", markOf(NAME, day(-2)));
  assert.ok(!has(p.lessons(), NAME, BACK), "a commit with the line's old date is no break of the new line");
  p.finding(b, NAME, { sha: second });
  assert.match(listed(p.lessons(), NAME), BACK);

  p.no(a, NAME);
  lines = p.lessons();
  listed(lines, NAME);
  assert.ok(!has(lines, NAME, BACK), "answered");
});

test("causes: the 3 with most stories are asked; a no on one of its stories closes a cause until a newer finding", T, (t) => {
  const p = world(t, 6);
  const [a, b, c, d, e, other] = p.ids;
  for (const [cause, ids] of [[PATHS, [a, b]], [PR, [a, b, c]], [NAME, [a, b, c, d, e]], [TEST, [a, b, c, d]]]) for (const id of ids) p.finding(id, cause);
  const asked = (lines) => [NAME, TEST, PR, PATHS].filter((cause) => has(lines, cause, ASK));

  let lines = p.lessons();
  assert.deepEqual(asked(lines), [NAME, TEST, PR], lines.join("\n"));
  assert.match(listed(lines, PATHS), OPEN, "the fourth stays open");

  p.no(other, NAME);
  assert.match(listed(p.lessons(), NAME), OPEN, "a no on a story that never had the cause is no answer");
  p.no(b, NAME);
  lines = p.lessons();
  assert.ok(!has(lines, NAME, OPEN), lines.join("\n"));
  assert.deepEqual(asked(lines), [TEST, PR, PATHS]);

  p.finding(c, NAME, { at: Date.now() + 60e3 });
  assert.match(listed(p.lessons(), NAME), OPEN, "a newer finding opens it again");
});

test("causes: a no on an archived story still counts", T, (t) => {
  const p = world(t);
  const [a, b] = p.ids;
  for (const id of p.ids) p.finding(id, NAME);
  p.no(a, NAME);
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  const old = new Date(Date.now() - 20 * 86400e3).toISOString();
  Object.assign(list.items.find((one) => one.id === a), { doneAt: old, updatedAt: old, touchedAt: old, resolution: { kind: "done", by: "claude", at: old } });
  fs.writeFileSync(file, JSON.stringify(list));
  const cleaned = spawnSync(process.execPath, [CLI, "cleanup"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(cleaned.status, 0, cleaned.stderr);
  assert.ok(JSON.parse(fs.readFileSync(file, "utf8")).items.find((one) => one.id === a).archived, "story a is archived");

  const lines = p.lessons();

  assert.match(listed(lines, NAME), new RegExp(`#${b}\\b`));
  assert.ok(!has(lines, NAME, OPEN), lines.join("\n"));
});

test("causes: case is ignored, none and the security-look call are no causes, most stories stand first", T, (t) => {
  const p = world(t, 3);
  const [a, b, c] = p.ids;
  p.finding(a, [TEST, "none", "needs-security-look: a token"]);
  p.finding(b, [TEST.toUpperCase(), "None", "needs-security-look: a token"]);
  for (const id of [a, b, c]) p.finding(id, NAME);
  p.commitMain("docs/rules/taste.md", markOf(TEST.toUpperCase(), "2030-02-01"));

  const lines = p.lessons();

  assert.match(listed(lines, TEST), /\b2 stories\b/);
  assert.ok(!has(lines, TEST, OPEN), "the mark in another case answers it");
  assert.equal(lines.some((line) => /needs-security-look|\bnone\b/i.test(line)), false, lines.join("\n"));
  const at = (cause) => lines.findIndex((line) => line.toLowerCase().includes(cause.toLowerCase()));
  assert.ok(at(NAME) >= 0 && at(NAME) < at(TEST), lines.join("\n"));
});

test("causes: a verdict from before the fixed start date is not counted", T, (t) => {
  const p = world(t);
  for (const id of p.ids) p.finding(id, TEST, { at: Date.parse("2026-01-01T12:00:00Z") });
  for (const id of p.ids) p.finding(id, NAME);

  const lines = p.lessons();

  listed(lines, NAME);
  assert.deepEqual(rows(lines, TEST), []);
});

test("causes: a second clone reads the merged line", T, (t) => {
  const p = world(t, 0);
  p.commitMain(".claude/rules/area.md", markOf(NAME, day(-1)));
  const clone = path.join(p.dir, "second clone é");
  gitIn(p.dir, "clone", "-q", p.main, clone);

  assert.match(listed(p.lessons([], clone), NAME), /area\.md/);
});

test("causes: a reviewer's start hands it the counted causes and the lines, with or without earlier notes; lessonMin 0 hands none", T, (t) => {
  const p = gating(t, { template: tpls });
  const claude = path.join(p.dir, "claude é");
  p.env.CLAUDE_CONFIG_DIR = claude;
  const session = path.join(claude, "projects", "a folder é", "s-1");
  let count = 0;
  /** an agent started as Claude Code does, its brief on disk → { told: its own context, base, hook } */
  const agent = (role) => {
    const id = `${role}-n${++count}`;
    fs.rmSync(path.join(p.main, ".trickster", "agents-active.json"), { force: true });
    assert.equal(p.start(role).status, 0);
    const own = path.join(session, "subagents", `agent-${id}.jsonl`);
    fs.mkdirSync(path.dirname(own), { recursive: true });
    fs.writeFileSync(own, `${JSON.stringify({ isSidechain: true, agentId: id, type: "user", message: { role: "user", content: "Job card on story #1, branch feature/x" } })}\n`);
    const base = { session_id: "s-1", agent_id: id, agent_type: `trickster:${role}`, transcript_path: `${session}.jsonl` };
    const hook = (more) => { const run = p.hook({ ...base, ...more }); assert.equal(run.status, 0, run.stderr); return run; };
    const out = hook({ hook_event_name: "SubagentStart" }).stdout.trim();
    return { id, hook, told: out ? String(JSON.parse(out).hookSpecificOutput?.additionalContext || "") : "" };
  };
  fs.mkdirSync(path.join(p.main, ".claude", "rules"), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".claude", "rules", "area.md"), markOf(PATHS, day(-1)));
  gitIn(p.main, "add", "-f", ".claude/rules/area.md");

  const first = agent("card-reviewer");
  assert.ok(first.told.includes(PATHS), `no verdict yet, the line is handed: ${first.told}`);
  const run = p.command("card-reviewer", first.id, ["CHANGES", "--sha", p.head(), "--classes", NAME]);
  assert.equal(run.status, 0, run.stderr);
  first.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", tool_input: { message: "CHANGES: reviewed é\nsrc/a.js:1 a problem\nProcesses left: none" } });
  first.hook({ hook_event_name: "SubagentStop", last_assistant_message: "sent é" });

  const fresh = agent("security-reviewer").told;
  assert.ok(!fresh.includes("Earlier notes") && fresh.includes(NAME) && fresh.includes(PATHS), fresh);
  const again = agent("card-reviewer").told;
  assert.ok(again.includes("Earlier notes") && again.includes(NAME) && again.includes(PATHS), again);
  assert.ok(!agent("builder").told.includes(NAME), "a builder is handed no causes");

  const file = path.join(p.main, "trickster.config.json");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, work: { ...config.work, profiles: { normal: { lessonMin: 0 } } } }, null, 2));
  const off = agent("card-reviewer").told;
  assert.ok(!off.includes(NAME) && !off.includes(PATHS), off);
});
