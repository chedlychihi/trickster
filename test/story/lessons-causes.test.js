// Journey lesson-loop (#982, docs/specs/lessons-reach-builders.md): `trickster story lessons` counts the causes reviewers record,
// lists the marked lesson lines, and a reviewer's SubagentStart hands it both. Verdict facts are written to the temp project's own
// facts log. Choices of these tests (not fixed by the spec): a cause and a marked line are each printed on a line holding the cause;
// an open cause's line says `open`, one of the at most 3 to ask also says `ask`, a broken line's `came back`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { CLI } = require("../helpers/story-mgmt");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const { tpls, day, markOf, world, rows, has, listed, greps, OPEN, ASK, BACK, agentsOf } = require("../helpers/lessons-world");

const T = { timeout: 240000 };
const NAME = "old name left in a text", TEST = "new condition built without its test";
const PR = "PR text not rewritten after a fix", PATHS = "path compared as a string";
test.after(() => tpls.dispose());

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

test("causes: came back asks git once for each reviewed commit, and not for a finding from before the line", T, (t) => {
  const p = world(t);
  const [a, b] = p.ids;
  const sha = p.commitMain(".claude/rules/area.md", markOf(NAME, day(-1)));
  p.commitMain("docs/rules/taste.md", markOf(TEST, day(5)));
  for (const [story, cause] of [[a, NAME], [a, NAME], [b, NAME], [a, TEST], [b, TEST]]) p.finding(story, cause, { sha });
  const trace = path.join(p.dir, "trace é.txt");

  assert.match(listed(p.lessons([], p.wt, { GIT_TRACE: trace }), NAME), BACK);

  assert.equal(greps(trace), 1);
});

test("causes: a long marked line keeps its mark", T, (t) => {
  const p = world(t, 0);
  p.commitMain("docs/rules/taste.md", `- ${"long words ".repeat(40)}(lesson: ${NAME}, 2030-02-01)\n`);

  const line = p.lessons().find((one) => one.startsWith("  - long words"));

  assert.ok(line.endsWith(`(lesson: ${NAME}, 2030-02-01)`), line);
  assert.ok(line.trim().length <= 300, String(line.length));
});

test("causes: a tracked link out of the project is not read", T, (t) => {
  const p = world(t, 0);
  const outside = path.join(p.dir, "outside é.md");
  fs.writeFileSync(outside, markOf("cause behind a link", "2030-02-01"));
  p.put("docs/rules/real.md", markOf(NAME, "2030-02-01"));
  try { fs.symlinkSync(outside, path.join(p.main, "docs", "rules", "linked.md"), "file"); } catch { t.skip("this OS refuses file links here"); return; }
  gitIn(p.main, "add", "-f", "docs/rules");

  const lines = p.lessons();

  listed(lines, NAME);
  assert.deepEqual(rows(lines, "cause behind a link"), []);
});

test("causes: the command says when the lines cannot be read", T, (t) => {
  const p = world(t);
  for (const id of p.ids) p.finding(id, NAME);
  fs.writeFileSync(path.join(p.main, ".git", "index"), "not an index é");

  const lines = p.lessons();

  listed(lines, NAME);
  assert.ok(lines.some((line) => /lesson lines could not be read/i.test(line)), lines.join("\n"));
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
  const agent = agentsOf(p);
  fs.mkdirSync(path.join(p.main, ".claude", "rules"), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".claude", "rules", "area.md"), markOf(PATHS, day(-1)) + markOf(NAME, day(-1)));
  gitIn(p.main, "add", "-f", ".claude/rules/area.md");

  const first = agent("card-reviewer");
  assert.ok(first.told.includes(PATHS), `no verdict yet, the line is handed: ${first.told}`);
  const run = p.command("card-reviewer", first.id, ["CHANGES", "--sha", p.head(), "--classes", NAME]);
  assert.equal(run.status, 0, run.stderr);
  first.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", tool_input: { message: "CHANGES: reviewed é\nsrc/a.js:1 a problem\nProcesses left: none" } });
  first.hook({ hook_event_name: "SubagentStop", last_assistant_message: "sent é" });

  const trace = path.join(p.dir, "trace é.txt");
  p.env.GIT_TRACE = trace;
  const fresh = agent("security-reviewer").told;
  delete p.env.GIT_TRACE;
  assert.equal(greps(trace), 0, "a reviewer's start asks git nothing per finding");
  assert.ok(!fresh.includes("Earlier notes") && fresh.includes(NAME) && fresh.includes(PATHS), fresh);
  const again = agent("card-reviewer").told;
  assert.ok(again.includes("Earlier notes") && again.includes(NAME) && again.includes(PATHS), again);
  assert.ok(!agent("builder").told.includes(NAME), "a builder is handed no causes");

  const index = path.join(p.main, ".git", "index"), kept = fs.readFileSync(index);
  fs.writeFileSync(index, "not an index é");
  const unread = agent("card-reviewer").told;
  fs.writeFileSync(index, kept);
  assert.ok(unread.includes(NAME) && !unread.includes(PATHS), unread);
  const hookFailed = p.allFacts().filter((one) => one.kind === "hook-failed");
  assert.ok(hookFailed.some((one) => /ls-files/.test(one.data.error)), JSON.stringify(hookFailed));

  const file = path.join(p.main, "trickster.config.json");
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, work: { ...config.work, profiles: { normal: { lessonMin: 0 } } } }, null, 2));
  const off = agent("card-reviewer").told;
  assert.ok(!off.includes(NAME) && !off.includes(PATHS), off);
});
