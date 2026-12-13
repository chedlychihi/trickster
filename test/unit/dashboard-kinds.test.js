// One list of kinds (docs/specs/dashboard-base.md, Spec value 6, the part #911 part 1 builds): scripts/dashboard/ui/kinds.json
// holds every allowed list of the parts, so the parts of today and the new parts read the same one:
// { chip: { tones }, button: { kinds, tones }, dot: { statuses }, menu: { looks }, section: { looks }, row: { looks, tones }, stageGraph: { looks } }
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/dashboard-live");

const UI = path.join(ROOT, "scripts", "dashboard", "ui");
const names = (list) => (Array.isArray(list) ? [...list] : Object.keys(list));
const kinds = () => JSON.parse(fs.readFileSync(path.join(UI, "kinds.json"), "utf8"));

test("kinds.json is the list each part allows today, in the same order", { timeout: 120000 }, () => {
  const ui = require(path.join(UI, "index.js"));
  const { GRAPH_LOOKS } = ui;
  const one = kinds();
  assert.deepEqual(one.chip.tones, names(ui.CHIP_TONES));
  assert.deepEqual(one.button, { kinds: names(ui.KINDS), tones: names(ui.BUTTON_TONES) });
  assert.deepEqual(one.dot.statuses, names(ui.STATUSES));
  assert.deepEqual(one.menu.looks, names(ui.MENU_LOOKS));
  assert.deepEqual(one.section.looks, names(ui.SECTION_LOOKS));
  assert.deepEqual(one.row, { looks: names(ui.ROW_LOOKS), tones: names(ui.ROW_TONES) });
  assert.deepEqual(one.stageGraph.looks, names(GRAPH_LOOKS));
});

test("no part keeps a list of its own: each reads kinds.json", { timeout: 120000 }, () => {
  for (const part of ["chip", "button", "dot", "menu", "section", "row", "stage-graph"]) {
    const source = fs.readFileSync(path.join(UI, `${part}.js`), "utf8");
    assert.match(source, /require\(["']\.\/kinds(\.json)?["']\)/, `${part}.js reads the one list`);
  }
  const chip = fs.readFileSync(path.join(UI, "chip.js"), "utf8");
  assert.doesNotMatch(chip, /"neutral", "muted"/, "chip.js has no copy of its tones");
});

test("the files of the new parts, when they exist, read the same list and write none of their own", { timeout: 120000 }, () => {
  const src = path.join(ROOT, "dashboard-src");
  if (!fs.existsSync(src)) return; // part 2 is not built yet; the check starts with it
  const files = fs.readdirSync(src, { recursive: true }).filter((name) => /\.(js|jsx|svelte)$/.test(name) && !/node_modules/.test(name));
  for (const name of files) {
    const text = fs.readFileSync(path.join(src, name), "utf8");
    if (/data-tone|data-status|data-look/.test(text)) assert.match(text, /kinds(\.json)?["']/, `${name} reads the one list`);
  }
});
