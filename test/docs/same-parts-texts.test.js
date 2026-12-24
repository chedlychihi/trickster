// Screens from the same parts (docs/specs/same-parts-data.md, Test plan "Texts", story #1187): the steps of the way are agent
// work, so only a step that would be skipped is checked in its text, never the wording around it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");

test("ux-draw.md: the runs are problems, research, looks, sections, improve, in that order", () => {
  const text = read("skills/orchestrate/ux-draw.md");
  let at = 0;
  for (const run of ["`Problems:`", "`Research:`", "`Looks:`", "`Sections:`", "`Improve:`"]) {
    at = text.indexOf(run, at);
    assert.ok(at >= 0, `${run} is missing or out of order`);
  }
});

test("a screen story is named in the first message about it, where stories are filed and in the collaboration rule", () => {
  for (const file of ["skills/orchestrate/list.md", "rules/collaborating.md"]) assert.match(read(file), /screen story[^\n]*first message|first message[^\n]*screen story/i, file);
});

test("ux-read.md: no page is put together, and each new part is compared with the list", () => {
  const text = read("skills/orchestrate/ux-read.md");
  assert.doesNotMatch(text, /put them together once/i);
  assert.match(text, /compar[^\n]*`new`[^\n]*\blist\b|`new`[^\n]*compar[^\n]*\blist\b/i);
});

test("ux-built.md: the built screen is read section by sheet, then the page by the layout note, then what lies between", () => {
  assert.match(read("skills/orchestrate/ux-built.md"), /section[^\n]*sheet[\s\S]*layout note[\s\S]*between/i);
});

test("ux-round.md Away: the looks are made and the pick waits", () => {
  const away = /^## Away[^\n]*\n([\s\S]*?)(?=^## )/m.exec(read("skills/orchestrate/ux-round.md"))[1];
  assert.match(away, /looks[^\n]*pick[^\n]*wait/i);
});

// #1322 (docs/specs/measured-alignment.md): the reader's order, so no measurement anchors the first look.
test("ux-read.md: the draft read goes picture alone, then the measurements file, then the code", { timeout: 120000 }, () => {
  const text = read("skills/orchestrate/ux-read.md");
  assert.match(text, /picture alone[^\n]*measurements file[^\n]*code/i);
  assert.doesNotMatch(text, /brief has no `Breaks:` line/);
});

test("ux-round.md step 4: the printed lines go into a measurements file for the read", { timeout: 120000 }, () => {
  assert.match(read("skills/orchestrate/ux-round.md"), /^4\. [^\n]*measurements file/m);
});

test("ux-built.md: the picture is read before the lines of --breaks, and a row that opens runs with --steps", { timeout: 120000 }, () => {
  const text = read("skills/orchestrate/ux-built.md");
  assert.match(text, /picture[^\n]*before[^\n]*lines[^\n]*--breaks|lines of `--breaks`[^\n]*after[^\n]*picture/i);
  assert.match(text, /open[^\n]*--steps/i);
});
