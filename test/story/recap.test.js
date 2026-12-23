// #1010 (docs/specs/recap.md): what is new and what it does for the user. `story recap` writes one line a story and prints
// the recap. Temp projects (spaces, non-ASCII); merged facts through the store, gh is fake.
const test = require("node:test");
const assert = require("node:assert/strict");
const { minimalConfig } = require("../helpers/project");
const { simplify, story } = require("../helpers/simplify");
const { openStore } = require("../../scripts/story/store");

const H = 3600000;
const done = (id, fields = {}) => story(id, { link: { pr: id, branch: `feature/m${id}` }, ...fields });
/** A project whose stories 1..n (or `items`) are seeded; p.merged(id, hoursAgo) is the merge fact of its PR */
function project(t, items) {
  const p = simplify(t);
  p.seed(Array.isArray(items) ? items : Array.from({ length: items }, (_, i) => done(i + 1)));
  p.merged = (id, hours, pr = id) => assert.equal(openStore(p.main, { now: () => Date.now() - hours * H }).record({ story: String(id), kind: "merged", by: "ship", via: "tool", data: { pr } }).status, 200);
  p.line = (id, kind, what = `What ${id} é`, gives = `You get ${id}.`) => p.ok("recap", String(id), kind, what, gives);
  p.recap = (...args) => p.ok("recap", ...args).replace(/\r/g, "").trimEnd();
  return p;
}
const count = (text, part) => text.split("\n").filter((line) => line.trim() === part).length;
/** the text under its "Recap since …" head */
const body = (out) => out.slice(out.indexOf("\n") + 1);
const HEAD = /^Recap since (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d\d-\d\d$/;

test("recap: a line is kept on the story as kind, what, what it gives and the time", { timeout: 120000 }, (t) => {
  const p = project(t, 1);
  p.line(1, "better", "Checks run faster", "A run takes 11 minutes.");
  const { at, ...line } = p.item(1).recap || {};
  assert.deepEqual(line, { kind: "better", what: "Checks run faster", gives: "A run takes 11 minutes." });
  assert.ok(!Number.isNaN(Date.parse(at)), `at: ${at}`);
});

test("recap: New, Better, Fixed in that order, newest merge first, fixes counted, no titles or numbers", { timeout: 120000 }, (t) => {
  const p = project(t, 5);
  [[1, 5], [2, 1], [3, 4], [4, 3], [5, 2]].forEach(([id, hours]) => p.merged(id, hours));
  p.line(3, "better", "Checks run faster", "A run takes 11 minutes, before it was 47.");
  p.line(1, "new", "Look OK in chat", "You approve a screen by writing \"Look OK\".");
  p.line(2, "new", "Recap", "You read what is new in one minute.");
  p.line(4, "fixed");
  p.line(5, "fixed");
  const out = p.recap();
  assert.match(out.split("\n")[0], HEAD);
  assert.equal(body(out), [
    "", "New",
    "  Recap", "    You read what is new in one minute.",
    "  Look OK in chat", "    You approve a screen by writing \"Look OK\".",
    "Better",
    "  Checks run faster", "    A run takes 11 minutes, before it was 47.",
    "Fixed",
    "  2 small fixes (--all shows them)",
  ].join("\n"));
});

test("recap: --all lists the small fixes, and an empty group is left out", { timeout: 120000 }, (t) => {
  const p = project(t, 2);
  p.merged(1, 2); p.merged(2, 1);
  p.line(1, "fixed"); p.line(2, "fixed");
  const out = p.recap("--all");
  for (const id of [1, 2]) assert.equal(count(out, `What ${id} é`) + count(out, `You get ${id}.`), 2, out);
  assert.ok(out.indexOf("What 2 é") < out.indexOf("What 1 é"), out);
  assert.doesNotMatch(out, /^(New|Better)$|--all shows them|small fix/m);
});

test("recap: at most 12 entries, the newest, then how many more", { timeout: 180000 }, (t) => {
  const p = project(t, 14);
  for (let id = 1; id <= 14; id++) { p.merged(id, 15 - id); p.line(id, "new"); }
  const out = p.recap();
  const shown = out.split("\n").filter((line) => /^  What \d+ é$/.test(line)).map((line) => Number(line.match(/\d+/)[0]));
  assert.deepEqual(shown, [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  assert.match(out, /^\s*and 2 more$/m);
});

test("recap: two parts give two lines, and a story merged in two pull requests stands once", { timeout: 120000 }, (t) => {
  const p = project(t, [story(1), done(2, { parent: 1 }), done(3, { parent: 1 })]);
  p.merged(2, 3); p.merged(3, 2); p.merged(3, 1, 30);
  p.line(2, "new"); p.line(3, "new");
  const out = p.recap();
  assert.equal(count(out, "What 2 é"), 1, out);
  assert.equal(count(out, "What 3 é"), 1, out);
});

test("recap: a merged story without a line stands under Not described yet with its title", { timeout: 120000 }, (t) => {
  const p = project(t, 2);
  p.merged(1, 2); p.merged(2, 1);
  p.line(1, "new");
  const out = p.recap();
  const at = out.indexOf("Not described yet");
  assert.ok(at >= 0 && out.indexOf("Story 2 é") > at, out);
  assert.equal(count(out, "What 1 é"), 1, out);
  assert.doesNotMatch(out, /Story 1 é/);
});

test("recap: 24 hours without a period, whatever hand-off was saved; --since takes a longer one", { timeout: 120000 }, (t) => {
  const p = project(t, 3);
  p.merged(1, 72); p.merged(2, 5);
  for (const id of [1, 2, 3]) p.line(id, "new"); // 3 has a line and no merge
  p.ok("handoff", "session", "Next: nothing");
  const day = p.recap();
  assert.equal(count(day, "What 2 é"), 1, day);
  assert.doesNotMatch(day, /What [13] é/);
  const week = p.recap("--since", "7d");
  assert.equal(count(week, "What 1 é"), 1, week);
  assert.equal(count(week, "What 2 é"), 1, week);
  assert.doesNotMatch(week, /What 3 é/);
});

test("recap: with nothing merged one line says so, with the time of the last merge", { timeout: 120000 }, (t) => {
  const p = project(t, 1);
  p.merged(1, 100);
  p.line(1, "new");
  const out = p.recap();
  assert.equal(out.split("\n").length, 1, out);
  assert.match(out, /nothing/i);
  const last = new Date(Date.now() - 100 * H);
  const two = (n) => String(n).padStart(2, "0");
  const days = [[last.getDate(), last.getMonth()], [last.getUTCDate(), last.getUTCMonth()]].flatMap(([d, m]) => [`${two(d)}-${two(m + 1)}`, `${two(m + 1)}-${two(d)}`]);
  assert.ok(days.some((day) => out.includes(day)), out);
});

test("recap --next: names each story without a line and keeps its time until none is missing", { timeout: 120000 }, (t) => {
  const p = project(t, 3);
  p.merged(1, 3); p.merged(2, 2); p.merged(3, 30); // 3 is older than the first period
  p.line(1, "new");
  const first = p.recap("--next");
  assert.match(first, /story recap 2 /);
  assert.doesNotMatch(first, /story recap [13] /);
  p.line(2, "new");
  const whole = p.recap("--next");
  assert.equal(count(whole, "What 1 é"), 1, whole);
  assert.equal(count(whole, "What 2 é"), 1, whole);
  assert.doesNotMatch(whole, /Story 3 é|story recap \d/);
});

test("recap --next: a batch done and then the night's end show every merge once, a hand-off between changes nothing", { timeout: 120000 }, (t) => {
  const p = project(t, 2);
  p.merged(1, 2);
  p.line(1, "new");
  const batchDone = p.recap("--next");
  assert.equal(count(batchDone, "What 1 é"), 1, batchDone);
  p.merged(2, 0);
  p.line(2, "new");
  p.ok("handoff", "session", "Next: nothing");
  const end = p.recap("--next");
  assert.equal(count(end, "What 2 é"), 1, end);
  assert.doesNotMatch(end, /What 1 é/);
  assert.doesNotMatch(p.recap("--next"), /What \d é/);
});

test("recap --next: a story's second pull request asks for a new line, the old one is not shown as new", { timeout: 120000 }, (t) => {
  const p = project(t, 1);
  p.merged(1, 2);
  p.line(1, "new", "First half");
  assert.equal(count(p.recap("--next"), "First half"), 1);
  p.merged(1, 0, 30);
  const asked = p.recap("--next");
  assert.match(asked, /story recap 1 /);
  assert.doesNotMatch(asked, /First half/);
  p.line(1, "better", "Second half");
  assert.equal(count(p.recap("--next"), "Second half"), 1);
});

test("recap: a request does not move the time of --next", { timeout: 120000 }, (t) => {
  const p = project(t, 1);
  p.merged(1, 2);
  p.line(1, "new");
  p.recap();
  p.recap("--since", "7d");
  assert.equal(count(p.recap("--next"), "What 1 é"), 1);
});

test("recap: good sentences are written, to 140 characters", { timeout: 180000 }, (t) => {
  const p = project(t, 1);
  for (const text of ["Choose and/or skip a step.", "Runs go on 24/7.", "Type /recap to read what is new.", "Read/write of config.json works.", "é".repeat(140)]) {
    p.line(1, "new", text, text);
    const { what, gives } = p.item(1).recap;
    assert.deepEqual([what, gives], [text, text]);
  }
});

test("recap: a long text, a line break, a number, a backslash, a file path or an unknown kind is refused in either text", { timeout: 180000 }, (t) => {
  const p = project(t, 1);
  p.line(1, "new"); // the command exists: what follows is refused for its content
  for (const bad of ["é".repeat(141), "One line.\nAnother.", "Fixes #12 for you.", "See PR 12 for it.", "Paths with a \\ work.", "You can edit a/b.js now."]) {
    p.refuses(["recap", "1", "new", bad, "Good."], /./);
    p.refuses(["recap", "1", "new", "Good.", bad], /./);
  }
  p.refuses(["recap", "1", "improved", "Good.", "Good."], /new.*better.*fixed/);
});

test("recap: the profile knob is auto by default, takes ask and refuses another value by its key", { timeout: 120000 }, () => {
  const { withDefaults, validateConfig } = require("../../scripts/lib/config");
  const work = (value) => JSON.parse(minimalConfig({ work: { profiles: { light: { recap: value } } } }));
  assert.equal(withDefaults(JSON.parse(minimalConfig())).work.profiles.normal.recap, "auto");
  assert.deepEqual(validateConfig(work("ask")), []);
  assert.equal(withDefaults(work("ask")).work.profiles.light.recap, "ask");
  assert.ok(validateConfig(work("never")).some((line) => line.startsWith("work.profiles.light.recap: ")), validateConfig(work("never")).join("\n"));
});

test("recap --next: a crash after the printing shows the recap again", { timeout: 120000 }, (t) => {
  const p = project(t, 1);
  p.merged(1, 2);
  p.line(1, "new");
  const crash = () => { throw new Error("crash"); };
  assert.throws(() => require("../../scripts/story/recap").run(["--next"], { store: openStore(p.main), out: crash }), /crash/);
  assert.equal(count(p.recap("--next"), "What 1 é"), 1);
});

test("recap --next: a damaged recap.json counts as the first time", { timeout: 120000 }, (t) => {
  const p = project(t, 2);
  p.merged(1, 30); p.merged(2, 2);
  p.line(1, "new"); p.line(2, "new");
  require("node:fs").writeFileSync(require("node:path").join(p.state, "recap.json"), "{ not json");
  const out = p.recap("--next");
  assert.equal(count(out, "What 2 é"), 1, out);
  assert.doesNotMatch(out, /What 1 é/);
});
