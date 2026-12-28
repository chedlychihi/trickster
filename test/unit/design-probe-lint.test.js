// #675 design probe (docs/features/reviews-and-building.md), Test plan 1 and 7: the doc lint of a `spec v3` doc's `## Design probe`
// section (templateProblems, the check behind `doctor --audit`) and the marks `spec`, `spec v2`, `spec v3` read by
// lintFile and specs.js. Pure rules on values. Message choice of these tests (the spec leaves it): a refusal names the
// section "Design probe"; one about a label names it; "none" names none; length names 240; lines names 12.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { LABELS, ANSWERS, sectionOf, specText } = require("../helpers/probe-spec");
const { specText: v4Spec } = require("../helpers/spec-ready");

const lib = (...parts) => require(path.join(ROOT, ...parts)); // inside each test: one missing module fails its tests only
const FILE = "docs/specs/probe.md";
const problemsOf = (text) => lib("scripts", "audit", "doc-templates.js").templateProblems({ [FILE]: text }).map((one) => one.text);
const v3 = (section, options = {}) => specText(1, { mark: "spec v3", section, ...options });
const answers = (at, text) => ANSWERS.map((one, index) => (index === at ? text : one));

test("lint: a spec v3 doc with the five labels in order passes", () => {
  assert.deepEqual(problemsOf(v3(sectionOf())), []);
});

test("lint: a spec v3 doc without the section is refused naming the missing section", () => {
  assert.match(problemsOf(v3(null)).join("\n"), /section "## Design probe" is missing/);
});

test("lint: a label missing is refused naming it", () => {
  const text = sectionOf().split("\n").filter((line) => !line.startsWith("Wins:")).join("\n");
  assert.match(problemsOf(v3(text)).join("\n"), /Wins/);
});

// #1345 value 1
test("lint: every missing section is named in one call, the first misplaced one only, a missing one once", () => {
  const text = (parts) => v4Spec(1, { parts, critique: false });
  const three = problemsOf(text({ "Design probe": "", Rollout: null, Contract: null }));
  assert.equal(three.length, 3, three.join("\n"));
  for (const pattern of [/"## Rollout" is missing/, /"## Contract" is missing/, /section "## Design probe" is empty/]) assert.equal(three.filter((one) => pattern.test(one)).length, 1, `${pattern} in:\n${three.join("\n")}`);
  const moved = `${text({}).replace(/## Rollout\n\n[^#]*/, "")}\n## Rollout\n\nNone.\n`;
  assert.equal(problemsOf(moved).length, 1, problemsOf(moved).join("\n"));
  assert.equal(problemsOf(text({ "Spec values": null })).length, 1, "Use cases needs Spec values: not reported without them");
});

// specs merged the same day put it after Wins: an order rule would refuse them
test("lint: the Loop row is optional and may stand anywhere among the five, once", () => {
  const [head, ...rows] = sectionOf().split("\n"), loop = "Loop: none: nothing here stays open";
  assert.deepEqual(problemsOf(v3([head, ...rows, loop].join("\n"))), []);
  assert.deepEqual(problemsOf(v3([head, loop, ...rows].join("\n"))), []);
  assert.match(problemsOf(v3([head, loop, ...rows, loop].join("\n"))).join("\n"), /Loop/);
});

test("lint: labels out of order are refused naming the section", () => {
  const [head, ...rest] = sectionOf().split("\n");
  const swapped = [head, rest[1], rest[0], ...rest.slice(2)].join("\n");
  assert.match(problemsOf(v3(swapped)).join("\n"), /Design probe/);
});

test("lint: a bare none, n/a or nothing is refused; none with fewer than 4 words of reason too", () => {
  for (const bare of ["none", "n/a", "nothing", "none: n/a", "none: no use"]) {
    assert.match(problemsOf(v3(sectionOf(answers(0, bare)))).join("\n"), /none/i, bare);
  }
});

test("lint: none with a reason of at least 4 words passes", () => {
  assert.deepEqual(problemsOf(v3(sectionOf(answers(0, "none: the spec covers every use case")))), []);
});

test("lint: an answer of 240 characters passes, one of 241 is refused naming the limit", () => {
  assert.deepEqual(problemsOf(v3(sectionOf(answers(1, "x".repeat(240))))), []);
  assert.match(problemsOf(v3(sectionOf(answers(1, "x".repeat(241))))).join("\n"), /240/);
});

test("lint: continuation lines join by one space and CRLF reads as LF, so 100 + 139 characters on two lines pass", () => {
  const [head, first, ...rest] = sectionOf().split("\n");
  const two = (long) => [head, first, `General form: ${"x".repeat(100)}`, `    ${"y".repeat(long)}`, ...rest.slice(1)].join("\n");
  assert.deepEqual(problemsOf(v3(two(139), { crlf: true })), [], "240 characters once joined");
  assert.match(problemsOf(v3(two(140), { crlf: true })).join("\n"), /240/);
});

test("lint: a section of 12 lines passes, blank lines and CRLF do not count, one of 13 lines is refused naming the limit", () => {
  const base = sectionOf().split("\n"); // the heading and five labels
  const more = Array.from({ length: 6 }, (_, at) => `  more of the last answer ${at}`);
  assert.equal(base.length + more.length, 12);
  const spaced = [...base.flatMap((line) => [line, ""]).slice(0, -1), ...more];
  assert.deepEqual(problemsOf(v3(spaced.join("\n"))), [], "blank lines do not count");
  assert.deepEqual(problemsOf(v3([...base, ...more].join("\n"), { crlf: true })), [], "CRLF does not change the count");
  assert.match(problemsOf(v3([...base, ...more, "  one line too many"].join("\n"))).join("\n"), /12/);
});

test("lint: two Design probe sections are refused", () => {
  assert.match(problemsOf(v3(`${sectionOf()}\n\n${sectionOf()}`)).join("\n"), /Design probe/);
});

test("lint: an empty section (the heading alone) is refused", () => {
  assert.match(problemsOf(v3("## Design probe")).join("\n"), /Design probe/);
});

test("lint: a section inside a fenced block or a comment does not count", () => {
  assert.match(problemsOf(v3(`\`\`\`\n${sectionOf()}\n\`\`\``)).join("\n"), /Design probe/);
  assert.match(problemsOf(v3(`<!--\n${sectionOf()}\n-->`)).join("\n"), /Design probe/);
});

test("lint: the five labels of the fixture are the labels PROBE_LABELS holds, in order", () => {
  assert.deepEqual(lib("scripts", "story", "design-probe.js").PROBE_LABELS, LABELS);
});

test("marks: lintFile accepts spec, spec v2 and spec v3 and refuses spec v1, spec v99, spec v03 and no mark", () => {
  const { lintFile } = lib("scripts", "checks", "cheap-gates.js");
  const markerProblems = (mark) => lintFile(FILE, specText(1, { mark }), { specMarker: true }).filter((line) => /marker|mark\b/i.test(line));
  for (const mark of ["spec", "spec v2", "spec v3", "spec v4"]) assert.deepEqual(markerProblems(mark), [], mark);
  for (const mark of ["spec v1", "spec v99", "spec v03", null]) assert.equal(markerProblems(mark).length, 1, String(mark));
});

test("marks: specs.js reads the ## Touches of a v3 spec and not of spec v1, v99 or v03", () => {
  const { parseSource } = lib("scripts", "story", "specs.js");
  const files = (mark) => parseSource(specText(1, { mark })).files;
  assert.deepEqual(files("spec v3"), ["src/cart.js"]);
  assert.deepEqual(files("spec v2"), ["src/cart.js"]);
  for (const mark of ["spec v1", "spec v99", "spec v03"]) assert.deepEqual(files(mark), [], mark);
});
