// Journey palette-texts (docs/specs/colour-system.md, Test plan 6, story #1278): what the texts of the design way must hold.
// Read-only tests of this checkout's files.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (file) => (fs.existsSync(path.join(ROOT, file)) ? fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n") : "");
// marks and line breaks are the writer's choice
const plain = (text) => text.replace(/[*_`"]/g, "").replace(/\s*\n[\s>]*/g, " ").replace(/ +/g, " ");

test("the table of runs names the run Palettes: and its file", { timeout: 120000 }, () => {
  assert.match(read("skills/orchestrate/ux-round.md"), /^\|[^\n|]*`Palettes:`[^\n|]*\|[^\n]*`ux-/m);
});

test("both example messages stand in the texts as the user reads them", { timeout: 120000 }, () => {
  const texts = plain(["rules/colour-system.md", "rules/screen-look.md", "rules/web-design.md", "agents/ux-reviewer.md",
    ...["ux-draw", "ux-looks", "ux-round", "ux-built"].map((name) => `skills/orchestrate/${name}.md`)].map(read).join("\n"));
  for (const message of [
    "Your small grey text is hard to read, for example Updated 3 min ago. Repair only that grey (Recommended) / show me new colours / leave it.",
    "1 Calm (Recommended): quiet, for a tool you open every morning. Colours from GitHub's own design system.",
  ]) assert.ok(texts.includes(message), message);
});

test("each proven colour system has a line with link, raw address, licence and date", { timeout: 120000 }, () => {
  const lines = read("rules/colour-system.md").split("\n");
  for (const name of ["Radix", "Primer", "Carbon", "USWDS"]) {
    const line = lines.find((one) => one.includes(name) && one.includes("https://"));
    assert.ok(line, `${name}: no line with an address`);
    const addresses = new Set(line.match(/https:\/\/[^\s)|>\]`]+/g));
    assert.ok(addresses.size >= 2, `${name}: link and raw file address`);
    assert.ok([...addresses].some((url) => /raw\.githubusercontent\.com|\/raw\/|unpkg\.com|cdn\.jsdelivr\.net|\.(json|css|scss|ts|js)$/.test(url)), `${name}: no raw file address`);
    assert.match(line, /\b(MIT|Apache|CC0|ISC|BSD|public domain)\b/i, `${name}: licence`);
    assert.match(line, /\b\d{4}-\d\d-\d\d\b/, `${name}: date`);
  }
});
