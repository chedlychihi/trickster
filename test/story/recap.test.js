// #1010 (docs/specs/recap.md), #1270 (docs/specs/recap-in-chat.md): what is new and what it does for the user. `story recap` writes one line a story and prints
// the recap. Temp projects (spaces, non-ASCII); merged facts through the store, gh is fake.
const test = require("node:test");
const assert = require("node:assert/strict");
const { minimalConfig } = require("../helpers/project");
const { story } = require("../helpers/simplify");
const { openStore } = require("../../scripts/story/store");
const { H, done, project, count, body, HEAD, table, row, LONG, old, terminal } = require("../helpers/recap");
test("recap: a line is kept on the story as kind, what, what it gives and the time", { timeout: 120000 }, (t) => {
  const p = project(t, 1);
  p.line(1, "better", "Checks run faster", "A run takes 11 minutes.");
  const { at, ...line } = p.item(1).recap || {};
  assert.deepEqual(line, { kind: "better", what: "Checks run faster", gives: "A run takes 11 minutes." });
  assert.ok(!Number.isNaN(Date.parse(at)), `at: ${at}`);
});

test("recap: New and Better as tables in order, newest merge first, small fixes in one last line, no titles or numbers", { timeout: 120000 }, (t) => {
  const p = project(t, 5);
  [[1, 5], [2, 1], [3, 4], [4, 3], [5, 2]].forEach(([id, hours]) => p.merged(id, hours));
  p.line(3, "better", "Faster checks", "A run takes 11 minutes, before it was 47.");
  p.line(1, "new", "Look OK in chat", "You approve a screen by writing \"Look OK\".");
  p.line(2, "new", "Recap", "You read what is new in one minute.");
  p.line(4, "fixed");
  p.line(5, "fixed");
  const out = p.recap();
  assert.match(out.split("\n")[0], HEAD);
  assert.equal(body(out), [
    ...table("New", row("Recap", "You read what is new in one minute."), row("Look OK in chat", "You approve a screen by writing \"Look OK\".")),
    ...table("Better", row("Faster checks", "A run takes 11 minutes, before it was 47.")),
    "", "*Also 2 small fixes: `/recap all`*",
  ].join("\n"));
});

test("recap: --all lists the small fixes in their table, leaves out empty groups and has no last line", { timeout: 120000 }, (t) => {
  const p = project(t, 2);
  p.merged(1, 2); p.merged(2, 1);
  p.line(1, "fixed"); p.line(2, "fixed");
  assert.equal(body(p.recap("--all")), table("Fixed", row("What 2 é", "You get 2."), row("What 1 é", "You get 1.")).join("\n"));
});

test("recap: at most 12 entries, the newest, then how many more", { timeout: 180000 }, (t) => {
  const p = project(t, 14);
  for (let id = 1; id <= 14; id++) { p.merged(id, 15 - id); p.line(id, "new"); }
  const out = p.recap();
  const shown = [...out.matchAll(/^\| \*\*What (\d+) é\*\* \|/gm)].map((found) => Number(found[1]));
  assert.deepEqual(shown, [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
  assert.equal(out.split("\n").at(-1), "*Also 2 more: `/recap all`*");
});

test("recap: the last line names small fixes and the rest together, and repeats the period asked for", { timeout: 180000 }, (t) => {
  const p = project(t, 14);
  for (let id = 1; id <= 14; id++) { p.merged(id, 15 - id); p.line(id, id === 14 ? "fixed" : "new"); }
  assert.equal(p.recap("--since", "7d").split("\n").at(-1), "*Also 1 small fix and 1 more: `/recap 7d all`*");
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
  assert.match(out, /\n\n\| Not described yet \| What you get \|\n\|---\|---\|\n\| (\*\*)?Story 2 é(\*\*)? \| *\|$/);
  assert.equal(count(out, "What 1 é"), 1, out);
  assert.doesNotMatch(out, /Story 1 é/);
});

test("recap: a story without a line is named by the short form of its title", { timeout: 120000 }, (t) => {
  const p = project(t, [done(1, { title: "Done section of the board: what is in it and why" })]);
  p.merged(1, 1);
  assert.match(p.recap(), /^\| \*\*Done section of the board\*\* \| *\|$/m);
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

test("recap --next: a line saved before the merge counts; only a second pull request asks for a new one", { timeout: 120000 }, (t) => {
  const p = project(t, 1);
  p.line(1, "new", "First half"); p.merged(1, 0);
  assert.equal(count(p.recap("--next"), "First half"), 1);
  p.merged(1, 0, 30);
  const asked = p.recap("--next");
  assert.match(asked, /story recap 1 /);
  assert.doesNotMatch(asked, /First half/);
  p.line(1, "better", "Second half");
  assert.equal(count(p.recap("--next"), "Second half"), 1);
});

test("recap: a request does not move the time of --next", { timeout: 120000 }, (t) => {
  const p = project(t, 1); p.merged(1, 2);
  p.line(1, "new");
  p.recap();
  p.recap("--since", "7d");
  assert.equal(count(p.recap("--next"), "What 1 é"), 1);
});

test("recap: a name of 40 and a sentence of 90 characters are written, as are words like paths", { timeout: 180000 }, (t) => {
  const p = project(t, 1);
  for (const [what, gives] of [["é".repeat(40), "é".repeat(90)], ["Skip and/or keep", "Runs go on 24/7."], ["The /recap command", "Read/write of config.json works."]]) {
    p.line(1, "new", what, gives);
    const saved = p.item(1).recap;
    assert.deepEqual([saved.what, saved.gives], [what, gives]);
  }
});

test("recap: a name over 40 or a sentence over 90 characters is refused with the limit", { timeout: 180000 }, (t) => {
  const p = project(t, 1);
  p.refuses(["recap", "1", "new", "é".repeat(41), "Good."], /40 characters/);
  p.refuses(["recap", "1", "new", "Good", "é".repeat(91)], /90 characters/);
});

test("recap: a line break, a number, a backslash, a file path or an unknown kind is refused in either text", { timeout: 180000 }, (t) => {
  const p = project(t, 1);
  p.line(1, "new"); // the command exists: what follows is refused for its content
  for (const bad of ["One line.\nAnother.", "Fixes #12 for you.", "See PR 12 for it.", "Paths with a \\ work.", "You can edit a/b.js now."]) {
    p.refuses(["recap", "1", "new", bad, "Good."], /./);
    p.refuses(["recap", "1", "new", "Good.", bad], /./);
  }
  p.refuses(["recap", "1", "improved", "Good.", "Good."], /new.*better.*fixed/);
});

test("recap: a |, <, * or [ is escaped, so no broken row, link or picture; inside backticks only the |", { timeout: 120000 }, (t) => {
  const p = project(t, 1); p.merged(1, 2);
  p.line(1, "new", "A | b < c * ![d](u)", "Run `x | <y> *z[0]` now.");
  const found = p.recap().split("\n").find((line) => line.includes("Run `"));
  assert.equal(found, String.raw`| **A \| b \< c \* !\[d](u)** | Run ` + "`x \\| <y> *z[0]` now. |");
});

test("recap --next: a New line over the limits is asked for again, and a request shows it as it is", { timeout: 120000 }, (t) => {
  const p = project(t, 1); p.merged(1, 2);
  old(p, 1, "new");
  const shown = p.recap();
  assert.ok(shown.includes(`| **${LONG.what}** | ${LONG.gives} |`), shown);
  assert.match(p.recap("--next"), /story recap 1 /);
});

test("recap --next: a long small fix is counted, not asked for", { timeout: 120000 }, (t) => {
  const p = project(t, 1); p.merged(1, 2);
  old(p, 1, "fixed");
  assert.match(p.recap("--next"), /^\*Also 1 small fix: `\/recap all`\*$/m);
});

test("recap: a terminal shows two aligned columns under New and Better, without Markdown signs", { timeout: 120000 }, (t) => {
  const p = project(t, 3);
  [1, 2, 3].forEach((id) => p.merged(id, 4 - id));
  p.line(1, "new", "Board", "Sections you can drag.");
  p.line(2, "new", "Look OK in chat", "You approve a screen there.");
  p.line(3, "better", "Settings list", "Five dead settings are gone.");
  const lines = terminal(p, 120);
  assert.doesNotMatch(lines.join("\n"), /[|*]/);
  assert.ok(lines.indexOf("New") >= 0 && lines.indexOf("Better") > lines.indexOf("New"), lines.join("\n"));
  const at = (name, gives) => { const line = lines.find((one) => one.includes(name)) || ""; assert.ok(line.includes(gives), lines.join("\n")); return line.indexOf(gives); };
  assert.equal(at("Board", "Sections you can drag."), at("Look OK in chat", "You approve a screen there."));
});

for (const [name, columns, width] of [["the given width", 50, 50], ["80 columns when the width is not known", undefined, 80]]) {
  test(`recap: in a terminal a long second column goes on under itself, in ${name}`, { timeout: 120000 }, (t) => {
    const p = project(t, 1);
    p.merged(1, 2);
    const gives = "You see at a glance what moves, what is stuck and what waits for you today";
    p.line(1, "new", "Board", gives);
    const lines = terminal(p, columns);
    const first = lines.findIndex((line) => line.includes("Board"));
    const col = first < 0 ? -1 : lines[first].indexOf("You see");
    assert.ok(col > 0, lines.join("\n"));
    const rest = [];
    for (let i = first + 1; i < lines.length && lines[i].startsWith(" ".repeat(col)); i++) rest.push(lines[i]);
    assert.ok(rest.length, `nothing goes on under the column:\n${lines.join("\n")}`);
    for (const line of rest) assert.notEqual(line[col], " ", lines.join("\n"));
    assert.equal([lines[first], ...rest].map((line) => line.slice(col).trim()).join(" "), gives);
    for (const line of lines) assert.ok([...line].length <= width, `${line.length}: ${line}`);
  });
}

test("recap: the profile knob is auto by default, takes ask and refuses another value by its key", { timeout: 120000 }, () => {
  const { withDefaults, validateConfig } = require("../../scripts/lib/config");
  const work = (value) => JSON.parse(minimalConfig({ work: { profiles: { normal: { recap: value } } } }));
  assert.equal(withDefaults(JSON.parse(minimalConfig())).work.profiles.normal.recap, "auto");
  assert.deepEqual(validateConfig(work("ask")), []);
  assert.equal(withDefaults(work("ask")).work.profiles.normal.recap, "ask");
  assert.ok(validateConfig(work("never")).some((line) => line.startsWith("work.profiles.normal.recap: ")), validateConfig(work("never")).join("\n"));
});

test("recap --next: a crash after the printing shows the recap again", { timeout: 120000 }, (t) => {
  const p = project(t, 1); p.merged(1, 2);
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
