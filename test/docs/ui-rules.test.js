const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

// Story #364 (docs/features/screen-work.md, Test plan): the UI rules a project's screen agents read, the taste file, the
// path rule and the ux-reviewer's picture check. Read-only tests of this checkout's files; no temp folder, no server.

// The first project's words, spelled in pieces (as test/docs/phase4b-docs.test.js does)
const FIRST_PROJECT = new RegExp([["\\bg", "ng\\b"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"], ["\\bb", "ot\\b"], ["\\bw", "ow\\b"],
  ["war", "craft"], ["todos", "\\.js"], ["chi", "hi"], ["\\bmyth", "ic"], ["sat", "ori"]].map((parts) => parts.join("")).join("|"), "i");
const PERSONAL = /[A-Za-z]:[\\/]+Users[\\/]+\w|\/home\/\w|\bDesk[t]op\b/;

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n");
const lines = (file) => read(file).split("\n");
const headings = (file) => lines(file).filter((line) => /^## /.test(line)).map((line) => line.slice(3));

const RULE_HEADINGS = {
  "web-design": ["Direction", "What a page says", "The system", "Banned", "States", "Screenshots", "A redesign"],
  "ux-references": ["Line", "Settings panel", "List", "Dashboard page"],
  "visual-templates": ["Draft: three rough looks", "Showing screens", "What approved screens share", "Approved screens"],
  screens: ["Before a screen", "Load it on screen files"],
  taste: ["Who writes", "Line", "Lines"],
};
const RULES = Object.keys(RULE_HEADINGS);

test("each UI rule ships in rules/ with its headings and at most 150 lines", () => {
  for (const name of RULES) {
    const file = `rules/${name}.md`;
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
    assert.match(read(file), /^# \S/, `${file} starts with a heading`);
    assert.deepEqual(headings(file), RULE_HEADINGS[name], `${file}: its headings`);
    assert.ok(lines(file).length <= 150, `${file}: ${lines(file).length} lines`);
  }
});

test("no UI rule names a first-project word or a personal path", () => {
  for (const name of RULES) {
    const file = `rules/${name}.md`;
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
    assert.doesNotMatch(read(file), FIRST_PROJECT, file);
    assert.doesNotMatch(read(file), PERSONAL, file);
  }
});

test("trickster rule prints each UI rule from the core", () => {
  for (const name of RULES) {
    const out = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "rule", `rule:${name}`], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(out.status, 0, `rule:${name}: ${out.stderr}`);
    assert.match(out.stdout, /^# \S/, `rule:${name} prints the rule`);
  }
});

test("the taste template names the line shape and holds no line", () => {
  const text = read("rules/taste.md");
  assert.match(text, /date · screen · what they chose · instead of what/);
  assert.match(text, /docs\/rules\/taste\.md/);
  assert.doesNotMatch(text.split("## Lines")[1] || "x", /^- /m, "the template's Lines section is empty");
});

test("the screens rule names the other rules, the taste file, drawing first and the path-rule stub", () => {
  const text = read("rules/screens.md");
  for (const name of ["web-design", "visual-templates"]) assert.match(text, new RegExp(`rule:${name}|rules/${name}`), name);
  assert.match(text, /docs\/rules\/taste\.md/);
  assert.match(text, /\bdraw/i);
  assert.match(text, /paths:/);
  assert.match(text, /ui\.files/);
  assert.match(text, /trickster rule rule:screens/);
});

// #404 (docs/features/screens.md): a screen spec lists every feature it keeps, moves or drops.
test("the screens rule asks every screen spec for its feature keep-list, drops seen by the owner", () => {
  const before = read("rules/screens.md").split("## Before a screen")[1].split("\n## ")[0].replace(/\s+/g, " ");
  assert.match(before, /keep-list/, "no keep-list step");
  assert.match(before, /kept, moved or dropped/);
  assert.match(before, /drop names its reason and the owner sees it/);
});

test("the visual-templates rule asks for 3 rough looks and keeps the approved list in the project", () => {
  const text = read("rules/visual-templates.md");
  assert.match(text, /3 rough looks/i);
  assert.doesNotMatch(text, /never 3|2 good (design )?choices/i);
  assert.match(text, /docs\/rules\/approved-screens\.md/);
});

test("the ux-references rule names its line shape and one kind per screen sort", () => {
  assert.match(read("rules/ux-references.md"), /pattern · tool · link · YYYY-MM-DD · where it is used/);
});

test("ux-reviewer reads the four rules and the taste file", () => {
  const text = read("agents/ux-reviewer.md");
  for (const name of ["screens", "web-design", "ux-references", "visual-templates"]) assert.match(text, new RegExp(`rule:${name}`), name);
  assert.match(text, /docs\/rules\/taste\.md/);
  assert.doesNotMatch(text, /team playbook's taste lines/, "the taste lines moved to the taste file");
});

test("builder and test-writer read the screens rule and the taste file on a screen change", () => {
  for (const name of ["builder", "test-writer"]) {
    const text = read(`agents/${name}.md`);
    assert.match(text, /rule:screens/, name);
    assert.match(text, /docs\/rules\/taste\.md/, name);
    assert.ok(lines(`agents/${name}.md`).length <= 40, `${name} stays at 40 lines`);
  }
});

test("ux-reviewer's picture check compares result and target by region and names both verdict lines", () => {
  const text = read("agents/ux-reviewer.md");
  assert.match(text, /Picture check/);
  assert.match(text, /region/i);
  assert.match(text, /trickster shot/);
  assert.match(text, /Picture check: MATCHES/);
  assert.match(text, /Picture check: CHANGES <n>/);
  assert.match(text, /back to the builder/i);
  assert.match(text, /before the (owner's|user's) (look|Look)/);
  assert.ok(lines("agents/ux-reviewer.md").length <= 40, "ux-reviewer stays at 40 lines");
});

test("orchestrate sends a screen build through the picture check before the look, and taste lines to the taste file", () => {
  const notice = read("skills/orchestrate/notice.md");
  assert.match(notice, /picture check/i);
  assert.ok(notice.search(/picture check/i) < notice.search(/`ui\.lookStep`/), "the picture check comes before the user's look");
  assert.match(read("skills/orchestrate/batch.md"), /Taste:[^\n]*docs\/rules\/taste\.md/);
});

test("this repo's taste file holds the template headings and seeded lines of the line shape", () => {
  const file = "docs/rules/taste.md";
  assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
  assert.deepEqual(headings(file), RULE_HEADINGS.taste.filter((name) => name !== "Line"), "the template's headings");
  const entries = read(file).split("## Lines")[1].split("\n").filter((line) => /^- /.test(line));
  assert.ok(entries.length >= 8, `${entries.length} seeded lines`);
  for (const entry of entries) assert.match(entry, /^- \d\d-\d\d · [^·]+ · [^·]+ · (instead of|over) \S/, entry);
  assert.match(entries.join("\n"), /3 rough looks/i, "the #342 pick, now 3 rough looks (#1187)");
  assert.match(entries.join("\n"), /Dashboard/);
});

test("this repo loads the screens rule on its dashboard files", () => {
  const text = read(".claude/rules/screens.md");
  assert.match(text, /^---\npaths:\n(?:\s+- .*\n)*\s+- "?scripts\/dashboard\/\*\*"?\n(?:\s+- .*\n)*---\n/);
  assert.match(text, /trickster rule rule:screens/);
});

test("parity rows 345 to 347 are done and name their rule file", () => {
  const rows = read("docs/parity.md").split("\n");
  for (const [key, rule] of [["Taste (the owner", "rules/taste.md"], ["UX references per screen kind", "rules/ux-references.md"], ["Web design (pages", "rules/web-design.md"]]) {
    const row = rows.find((line) => line.startsWith(`| ${key}`));
    assert.ok(row, key);
    assert.match(row, /\| done /, `${key}: done`);
    assert.ok(row.includes(rule), `${key}: names ${rule}`);
  }
  assert.match(rows.find((line) => line.startsWith("| Application rules:")), /rules\/screens\.md/);
});

test("the docs lane runs this test file and names it", () => {
  const raw = JSON.parse(read("trickster.config.json")).lanes.find((one) => one.name === "docs");
  const lane = require("../../scripts/lanes/globs").expandLane(ROOT, raw);
  assert.ok(lane.command.split(" ").includes("test/docs/ui-rules.test.js"), "in the lane command");
  assert.ok(lane.files.includes("test/docs/**"), "in the lane files");
});

// #1181 (docs/features/screen-work.md section 6)
const filesUnder = (dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map((one) => `${dir}/${String(one).replace(/\\/g, "/")}`).filter((one) => one.endsWith(".md"));
const inOrder = (text, markers) => { let at = 0; for (const marker of markers) { const found = text.indexOf(marker, at); assert.ok(found >= 0, `${marker} missing or out of order`); at = found + marker.length; } };

test("the eight steps of the design way stand once, in order, in ux-draw.md, the four lenses in ux-read.md, the night's commits in ux-round.md", () => {
  inOrder(read("skills/orchestrate/ux-draw.md"), ["Screen brief", "Content", "Real screens", "Rough looks", "Sections", "Draft read", "judges", "Layout note", "Try-out"]);
  inOrder(read("skills/orchestrate/ux-read.md").split("## The four lenses")[1], ["Task", "Look", "Real content", "Better fit"]);
  assert.match(read("skills/orchestrate/ux-round.md"), /Polish: <part>/, "the night rules");
  const elsewhere = ["skills", "rules", "agents"].flatMap(filesUnder).filter((file) => file !== "skills/orchestrate/ux-draw.md" && /Try-out/.test(read(file)));
  assert.deepEqual(elsewhere, [], "the steps stand only once");
});

const NINE = ["Chunking", "Proximity", "Alignment", "Focal point", "Graceful degradation", "Component consistency", "Visual hierarchy", "Stable disclosure", "Legibility"];
const CONCEPTS = {
  "skills/orchestrate/ux-draw.md": ["jobs to be done", "content first", "content inventory", "information architecture", "component design", "usability test", "design regression", "interaction pattern", "fresh eyes", "artifact lifecycle", "design patterns", "diverge, then converge", "wireframe", "self-review", "colour system"],
  "skills/orchestrate/ux-read.md": ["design handoff", "design critique", "purpose", "root cause", "anchoring", "white-box review"],
  "skills/orchestrate/ux-round.md": [],
  "skills/orchestrate/ux-built.md": [],
  "rules/component-sheet.md": ["interaction design", "progressive disclosure", "signifiers", "UX writing", "edge cases"],
  "rules/screen-drafting.md": [...NINE, "Visibility of system status", "User control", "Error prevention", "Constraints and defaults", "Error recovery", "Inline validation", "Labels and instructions", "Redundant entry", "Recognition over recall", "Action consistency", "Front-loading"],
  "rules/screen-building.md": ["Minimum content size", "Wrapping", "Content sets the size", "Reflow", "Shared column tracks", "Layout shift", "Late content", "Scrollbar gutter", "Scroll chaining", "Focus management", "Focus not obscured", "Status messages"],
  "agents/ux-reviewer.md": [],
};

/** the lines of every section whose heading ends in "(named concepts)" */
function namedLines(file) {
  let inside = false;
  return (fs.existsSync(path.join(ROOT, file)) ? lines(file) : []).filter((line) => {
    if (/^#+ /.test(line)) { inside = /\(named concepts\)\s*$/.test(line); return false; }
    return inside;
  });
}
const listed = (line) => /^\s*(\|\s*\d+\s*\||- |\d+\. )/.test(line);

test("under (named concepts) each of these texts holds in bold its own concepts and no other word, in a list or a table", () => {
  const wrong = [];
  for (const [file, names] of Object.entries(CONCEPTS)) {
    const bold = namedLines(file).flatMap((line) => [...line.matchAll(/\*\*([^*]+)\*\*/g)].map((one) => {
      if (!/^\s*(\||- |\d+\. )/.test(line)) wrong.push(`${file}: **${one[1]}** is in no list or table`);
      return one[1].replace(/:$/, "").trim().toLowerCase();
    }));
    const own = names.map((name) => name.toLowerCase());
    for (const name of own.filter((one) => !bold.includes(one))) wrong.push(`${file}: ${name} is missing`);
    for (const name of bold.filter((one) => !own.includes(one))) wrong.push(`${file}: ${name} does not belong there`);
  }
  assert.deepEqual(wrong, []);
});

test("a drawing is read page first, then part by part, with a limit, and one read only", () => {
  const round = read("skills/orchestrate/ux-read.md");
  const at = ["25 percent", "Part by part", "No agent reads again"].map((words) => round.indexOf(words));
  assert.ok(at.every((place) => place >= 0), `all three stand there: ${at}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in this order");
  assert.match(round, /At most 12 findings/);
  assert.match(round, /Way: short/);
});

test("what a draft leaves out is listed by the drawer, checked by the reader and shown to the user with the draft", () => {
  assert.match(read("rules/component-sheet.md"), /^\| Given up \|/m);
  for (const file of ["ux-draw", "ux-read"]) assert.match(read(`skills/orchestrate/${file}.md`), /content inventory[^\n]*"Given up"/, file);
  assert.match(read("skills/orchestrate/ux-round.md"), /message that shows it[^\n]*leaves out[^\n]*content inventory/);
});

test("the two lists hold at most 12 lines each (the 9 of composition apart), every line a bold concept, each named by its own agent only", () => {
  for (const [file, limit] of [["rules/screen-drafting.md", 9 + 12], ["rules/screen-building.md", 12]]) {
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
    const entries = namedLines(file).filter(listed);
    assert.ok(entries.length > 0 && entries.length <= limit, `${file}: ${entries.length} lines`);
    for (const entry of entries) assert.match(entry, /^\s*(\|\s*\d+\s*\|\s*|- |\d+\. )\*\*/, `${file}: opens with its concept`);
  }
  const ux = read("agents/ux-reviewer.md"), builder = read("agents/builder.md"), screens = read("rules/screens.md");
  assert.match(ux, /screen-drafting/);
  assert.doesNotMatch(ux, /screen-building/);
  assert.match(builder, /screen-building/);
  assert.doesNotMatch(builder, /screen-drafting/);
  assert.match(screens, /screen-drafting/);
  assert.match(screens, /screen-building/);
});

// #1181 (docs/features/screen-work.md section 7, Spec value 17): the features offered before a screen is drawn
test("every screen kind of ux-references has an offer line in the file's line shape that says when it fits", () => {
  for (const kind of RULE_HEADINGS["ux-references"].filter((name) => name !== "Line")) {
    const offers = read("rules/ux-references.md").split(`## ${kind}\n`)[1].split("\n## ")[0].split("\n").filter((line) => line.startsWith("- offer: "));
    assert.ok(offers.length > 0, `${kind}: no offer line`);
    for (const line of offers) {
      assert.match(line, /^- offer: [^·]+ · [^·]+ · https:\/\/\S+ · \d{4}-\d\d-\d\d · \S/, `${kind}: the line shape`);
      assert.match(line, /fits when/i, `${kind}: when it fits`);
    }
  }
});

// #1181 (docs/features/screen-work.md section 8, Spec value 18)
test("both critic files run on opus at medium effort", () => {
  for (const name of ["ux-reviewer", "spec-reviewer"]) {
    const head = read(`agents/${name}.md`).split("\n---")[0];
    assert.match(head, /^model: opus$/m, `${name}: model`);
    assert.match(head, /^effort: medium$/m, `${name}: effort`);
  }
});

// #1493 value 2 (docs/specs/screens-get-simpler.md): with the look step off, no text asks for a look
test("every sentence under rules/, skills/ and the two session hooks that asks for a look names ui.lookStep", () => {
  const files = [...["rules", "skills"].flatMap(filesUnder), "scripts/hooks/welcome.js", "scripts/hooks/guided-collab.js"];
  const sentences = (file) => (file.endsWith(".js") ? lines(file)
    : read(file).split(/\n(?=\s*(?:$|[-*|#]|\d+\. ))/m).flatMap((block) => block.replace(/\s+/g, " ").split(/(?<=[.!?]) (?=[A-Z*`])/)));
  const asks = files.flatMap((file) => sentences(file).filter((one) => /Look OK|look-shown|user's look|owner's look/i.test(one)).map((one) => ({ file, one })));
  assert.ok(asks.length >= 5, `${asks.length} sentences found`);
  assert.deepEqual(asks.filter(({ one }) => !one.includes("ui.lookStep")).map(({ file, one }) => `${file}: ${one.trim().slice(0, 90)}`), []);
});

test("the recap skill sends no pictures of its own: the next step does", () => {
  assert.doesNotMatch(read("skills/recap/SKILL.md"), /merged on your standing yes/);
});
