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
