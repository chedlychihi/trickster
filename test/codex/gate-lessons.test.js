// #891 (docs/features/how-trickster-learns.md, re-specced 12-12): `trickster story lessons` counts the cause records kept in the trust
// folder, groups refusals that repeat and prints one line per group; the Improvements step of the batch runs it. Fake cause
// records in a temp project's own trust folder; never the real one. Every child is run to its end by spawnSync.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { ROOT } = require("../helpers/project");
const { causeTrust } = require("../../scripts/lib/causes");
const { validateConfig, FORMAT } = require("../../scripts/lib/config");

const HOUR = 3600e3;
const profile = (knobs) => ({ work: { profiles: { normal: knobs } } });

/** A project and a writer of fake cause records into ITS trust folder */
function lessonsProject(t, config = {}) {
  const p = storyProject(t, config);
  const causes = path.join(causeTrust(p.main), "causes");
  fs.mkdirSync(causes, { recursive: true });
  assert.ok(fs.realpathSync.native(causes).startsWith(fs.realpathSync.native(p.main)), "the trust folder is the temp project's");
  let n = 0;
  return Object.assign(p, {
    causes,
    /** one record; `ago` in hours; `times` copies with the reason from `reason(i)` */
    record({ command = "ship", reason, ago = 1, lanes, times = 1 }) {
      for (let i = 0; i < times; i += 1) {
        const at = Date.now() - ago * HOUR - n * 1000;
        const text = typeof reason === "function" ? reason(i) : reason;
        fs.writeFileSync(path.join(causes, `${at}-rec${n += 1}.json`), `${JSON.stringify({ at: new Date(at).toISOString(), command, story: null, pr: null,
          head: null, reason: text, failing: [], output: `${at}-rec${n}.log`, ...(lanes ? { lanes } : {}) })}\n`);
      }
    },
    lessons(...args) {
      const done = spawnSync(process.execPath, [CLI, "story", "lessons", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
      assert.doesNotMatch(done.stderr, /unknown command|usage|A story is its number/i, "story lessons is not built yet");
      return done;
    },
  });
}
const linesOf = (done) => done.stdout.split(/\r?\n/).filter(Boolean);
const groups = (done) => linesOf(done).filter((line) => /^\d+x /.test(line));
const shas = ["abc1234", "def5678a", "0123abcd9", "9f8e7d6c5b"];

test("lessons groups refusals equal after the marks, most frequent first, and shows a trap's name", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  p.record({ times: 4, reason: (i) => `PR #${i + 1}: #${i + 20}'s approval is at ${shas[i]}` });
  p.record({ times: 3, command: "hook", reason: (i) => `could not read "file ${i}.txt" in C:\\work\\dir${i}\\a.js at 2026-12-0${i + 1} 10:0${i}` });
  p.record({ times: 2, command: "hook", reason: (i) => `stale lock at /tmp/lock${i}/x; retry later in ${i + 5} s` });
  p.record({ times: 1, command: "hook", reason: "stale lock at /tmp/other/y" }); // no second part: joins the group above
  p.record({ times: 2, command: "hook", reason: "Blocked: the waiting command (agent trap `sleep`)." });
  p.record({ times: 2, command: "hook", reason: "Blocked: a heredoc script (agent trap `inline script`)." });
  p.record({ times: 1, command: "once", reason: "a single oddity" });
  p.record({ times: 3, command: "check", reason: "lane unit failed", lanes: [{ lane: "unit", command: "x", exit: 1, timeout: false, complete: true, files: [] }] });
  const before = fs.readdirSync(p.causes).sort();

  const done = p.lessons();

  assert.equal(done.status, 0, done.stderr);
  assert.match(linesOf(done)[0], /^Refusals since \d\d-\d\d \d\d:\d\d: \d+, at least$/);
  const shown = groups(done);
  assert.match(shown[0], /^4x ship: .*approval is at/, shown.join("\n")); // numbers, shas and `#n` are one mark each
  assert.match(shown[1], /^3x hook: /, shown.join("\n")); // quoted text, a path and a date are one mark each
  assert.ok(shown.some((line) => /^3x hook: stale lock/.test(line)), `the part after ';' joins the group: ${shown.join("\n")}`);
  assert.ok(shown.some((line) => /^2x hook: Blocked: the waiting command.*\[told: trap sleep\]$/.test(line)), shown.join("\n"));
  assert.ok(shown.some((line) => /^2x hook: Blocked: a heredoc script.*\[told: trap inline script\]$/.test(line)), "two Blocked: lines stay two groups");
  assert.equal(done.stdout.includes("single oddity"), false, "a refusal seen once is not shown");
  assert.equal(done.stdout.includes("lane unit"), false, "a record with a lanes field is left out");
  assert.deepEqual(fs.readdirSync(p.causes).sort(), before, "the command writes nothing");
});

test("lessons keeps the same quoted text after `agent trap` as two groups", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  p.record({ times: 2, command: "hook", reason: "refused (agent trap `sleep`)." });
  p.record({ times: 2, command: "hook", reason: "refused (agent trap `python`)." });

  const shown = groups(p.lessons());

  assert.equal(shown.length, 2, shown.join("\n"));
});

test("lessons prints at most 10 groups and cuts a reason at 160 characters", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  for (let g = 0; g < 12; g += 1) p.record({ times: 2, command: `gate${String.fromCharCode(97 + g)}`, reason: g === 0 ? `long reason ${"word ".repeat(80)}` : `reason number ${g}` });

  const shown = groups(p.lessons());

  assert.equal(shown.length, 10, shown.join("\n"));
  const long = shown.find((line) => /gatea: /.test(line));
  assert.ok(long.replace(/^\d+x gatea: /, "").length <= 160, `${long.length} characters`);
});

test("lessons says No refusal repeated when no group reaches the minimum", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  p.record({ command: "a", reason: "one" });
  p.record({ command: "b", reason: "two" });

  const done = p.lessons();

  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /No refusal repeated/);
  assert.equal(groups(done).length, 0);
});

test("lessons counts the refusals of the start window in the first line", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  p.record({ times: 2, reason: "same" });
  p.record({ ago: 5, reason: "other" });

  const first = linesOf(p.lessons())[0];

  assert.match(first, /: 3, at least$/, first);
});

test("lessons prints the start in local time, counts without lane records and shows the newest record's own text", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  p.record({ ago: 3, reason: "waited for #111" });
  p.record({ ago: 2, reason: "waited for #222" });
  p.record({ ago: 1, reason: "waited for #333" }); // the newest
  p.record({ times: 4, command: "check", reason: "lane unit failed", lanes: [{ lane: "unit" }] });
  const since = new Date(2026, 0, 5, 7, 9); // local 05-01 07:09; the records are all newer

  const done = p.lessons("--since", since.toISOString());

  assert.equal(linesOf(done)[0], "Refusals since 05-01 07:09: 3, at least");
  assert.equal(groups(done)[0], "3x ship: waited for #333");
});

test("lessons starts at the line's start by default and --since moves it", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  p.record({ times: 2, command: "recent", ago: -1, reason: "after the line was set" }); // an hour ahead of now
  p.record({ times: 2, command: "older", ago: 30, reason: "before the line" });
  p.ok("add", "Story one", "--kind", "feature");
  p.ok("line", "after", String(p.id("Story one")));

  assert.deepEqual(groups(p.lessons()).map((line) => line.split(" ")[1]), ["recent:"]);
  const since = p.lessons("--since", new Date(Date.now() - 40 * HOUR).toISOString());
  assert.deepEqual(groups(since).map((line) => line.split(" ")[1]).sort(), ["older:", "recent:"]);
});

test("lessons without a line starts 12 hours back", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  p.record({ times: 2, command: "recent", ago: 2, reason: "inside" });
  p.record({ times: 2, command: "older", ago: 20, reason: "outside" });

  assert.deepEqual(groups(p.lessons()).map((line) => line.split(" ")[1]), ["recent:"]);
});

test("lessons skips a cut-off file, a link and a folder named like a record, and still lists the rest", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  p.record({ times: 2, reason: "good ones" });
  const at = Date.now();
  fs.writeFileSync(path.join(p.causes, `${at}-cut.json`), '{"at":"2026-12-12T10:00:00.0');
  fs.mkdirSync(path.join(p.causes, `${at + 1}-dir.json`));
  try { fs.symlinkSync(path.join(p.causes, fs.readdirSync(p.causes).find((name) => /rec1\.json$/.test(name))), path.join(p.causes, `${at + 2}-link.json`)); } catch { /* no link right: the other two stay */ }

  const done = p.lessons();

  assert.equal(done.status, 0, done.stderr);
  assert.match(groups(done)[0], /^2x ship: good ones/, done.stdout);
});

test("lessons exits 0 with no repeat when the causes folder is missing", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t);
  fs.rmSync(p.causes, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

  const done = p.lessons();

  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /No refusal repeated/);
});

test("lessons with lessonMin 0 says it is off and lists nothing", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t, profile({ lessonMin: 0 }));
  p.record({ times: 3, reason: "repeated" });

  const done = p.lessons();

  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /\boff\b/i);
  assert.equal(groups(done).length, 0);
});

test("lessons with lessonMin 3 hides a group of 2 and shows a group of 3", { timeout: 120000 }, (t) => {
  const p = lessonsProject(t, profile({ lessonMin: 3 }));
  p.record({ times: 2, command: "two", reason: "twice" });
  p.record({ times: 3, command: "three", reason: "thrice" });

  assert.deepEqual(groups(p.lessons()).map((line) => line.split(" ")[1]), ["three:"]);
});

test("the work profile knob lessonMin takes 0 and 2 to 20; 1 and 21 are refused naming it", { timeout: 120000 }, () => {
  const config = (lessonMin) => ({ version: FORMAT, trickster: require("../helpers/project").PIN, work: { profiles: { normal: { lessonMin } } } });
  for (const good of [0, 2, 20]) assert.deepEqual(validateConfig(config(good)), [], String(good));
  for (const bad of [1, 21]) assert.ok(validateConfig(config(bad)).some((line) => /lessonMin/.test(line)), `${bad} refused`);
});

test("the Improvements step runs the command and counts its groups in the same 3; the rule and the knob are written", { timeout: 120000 }, () => {
  const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
  const batch = read("skills", "orchestrate", "batch.md");
  const step = batch.slice(batch.indexOf("\nImprovements: "), batch.indexOf("## Usage limit"));
  assert.match(step, /trickster story lessons/);
  assert.match(step, /same 3/);
  assert.match(read("rules", "playbook-loop.md"), /trickster story lessons|refusal.*repeat/i);
  assert.match(read("docs", "features", "night-and-away.md"), /lessonMin/);
});

test("the cause loop's texts: the reviewer's rule shows a cause, the session's end runs the command, the rule names the mark and the no", { timeout: 120000 }, () => {
  const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
  assert.match(read("rules", "agent-reports.md"), /text not searched for the old name/);
  assert.match(read("skills", "session-end", "SKILL.md"), /trickster story lessons/);
  const loop = read("rules", "playbook-loop.md");
  for (const part of [/trickster story lessons/, /\(lesson: /, /no lesson: /]) assert.match(loop, part);
});
