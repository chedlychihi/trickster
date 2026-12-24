// Journey palette-texts (docs/specs/colour-system.md, Test plan 6, story #1278); journeys motion-texts and font-texts
// (the Tests of colour-system-motion.md and colour-system-fonts.md): what the texts of the design way must hold.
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

const TEXTS = ["rules/colour-system.md", "rules/motion-system.md", "rules/screen-look.md", "rules/web-design.md", "agents/ux-reviewer.md",
  ...["ux-draw", "ux-looks", "ux-round", "ux-built"].map((name) => `skills/orchestrate/${name}.md`)];
const allTexts = () => TEXTS.map(read).join("\n");
const runLines = (run) => allTexts().split("\n").filter((line) => line.includes(`\`${run}`));
const holds = (messages) => { const texts = plain(allTexts()); for (const message of messages) assert.ok(texts.includes(message), message); };

test("Motion: yes stands at the run Sections:", { timeout: 120000 }, () => {
  assert.ok(runLines("Sections:").some((line) => line.includes("Motion: yes")), "no line names both");
});

test("the motion offer and the message that sends the page stand in the texts", { timeout: 120000 }, () => {
  holds(["Light motion: what opens or moves glides instead of jumping, as in IBM's tools. A little more to build",
    "Open the page and tap each one. 1 Quiet (Recommended): for a tool you open every morning. 2 Lively: for visitors who see it once. Or no motion"]);
});

// IBM Carbon's published durations and easings (@carbon/motion), as read 2026-12-24
const CARBON_MS = [70, 110, 150, 240, 400, 700];
const CARBON_CURVES = ["0.2, 0, 0.38, 0.9", "0, 0, 0.38, 0.9", "0.2, 0, 1, 0.9", "0.4, 0.14, 0.3, 1", "0, 0, 0.3, 1", "0.4, 0.14, 1, 1"];

test("every time and curve of rule motion-system is one Carbon publishes", { timeout: 120000 }, () => {
  const rule = read("rules/motion-system.md");
  const times = [...rule.matchAll(/(\d+) ?ms\b/g)].map((one) => Number(one[1]));
  for (const time of [110, 150, 240]) assert.ok(times.includes(time), `${time} ms is missing`);
  assert.deepEqual(times.filter((time) => !CARBON_MS.includes(time)), [], "times Carbon does not publish");
  const curves = [...rule.matchAll(/(?<![\d.])[01](?:\.\d+)?(?:\s*,\s*[01](?:\.\d+)?){3}(?![\d.])/g)].map((one) => one[0].split(",").map(Number).join(", "));
  assert.deepEqual([...new Set(curves)].sort(), [...CARBON_CURVES].sort());
});

test("each proven font pair has link, files, size, languages, licence and date", { timeout: 120000 }, () => {
  const lines = read("rules/colour-system.md").split("\n");
  for (const name of ["Plex", "Geist", "Mona Sans", "Merriweather"]) {
    const at = lines.findIndex((one) => one.includes(name) && one.includes(".woff2"));
    assert.ok(at >= 0, `${name}: no line with its files`);
    let head = at; // the languages may stand in the table's column names
    while (head > 0 && lines[head - 1].startsWith("|")) head--;
    assert.match(lines[at], /https:\/\//, `${name}: link`);
    assert.match(lines[at], /\d+ ?KB\b/, `${name}: size`);
    assert.match(`${lines[head]} ${lines[at]}`, /Latin|Cyrillic|Greek/, `${name}: languages`);
    assert.match(lines[at], /\bOFL\b/, `${name}: licence`);
    assert.match(lines[at], /\b\d{4}-\d\d-\d\d\b/, `${name}: date`);
  }
});

test("the download question and the font choice stand in the texts, and the run Palettes: names the letters", { timeout: 120000 }, () => {
  holds(["To show you real letters I load 2 free font pairs from their makers on GitHub (about 325 KB) into a work folder. OK?",
    "1 Plain (Recommended): easy to read in long lists. 2 Strong titles: for a page people see once. Or keep today's"]);
  assert.ok(runLines("Palettes:").some((line) => /letters|fonts?\b/i.test(line)), "no Palettes: line names the letters");
});

test("the texts say the font files stand in the project, come after a yes and never from another server", { timeout: 120000 }, () => {
  const sentences = plain(allTexts()).split(/(?<=[.!?|])\s/).filter((one) => /font|woff|download/i.test(one));
  for (const [what, pattern] of [["in the project", /\b(stand|stay|kept|are|lie)s? in the project/i],
    ["a yes before the download", /(\byes\b|\bask(s|ed)?\b)[^.]*download|download[^.]*(\byes\b|\basked\b)/i],
    ["never from another server", /never[^.]*another server/i]]) {
    assert.ok(sentences.some((one) => pattern.test(one)), what);
  }
});
