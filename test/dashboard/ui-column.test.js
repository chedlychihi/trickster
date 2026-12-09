// #406 part 9 (docs/specs/dashboard-components.md, Test plan): column({ stage, count, cards, empty, actions, data }) is a head
// over its cards, or the slim box of an empty stage; gridOf(filled) is the one width rule of a stage row.
const test = require("node:test");
const assert = require("node:assert/strict");
const { ui, HOSTILE, tagsOf, attr } = require("../helpers/ui-tags");

const STAGE = { id: "checks", label: "Checks" };
const html = (input) => ui().column({ stage: STAGE, count: 2, cards: "<a>card</a>", ...input });
const rootOf = (input) => tagsOf(html(input), "column")[0];
const shown = (out) => out.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("a column with cards draws its head with name and count over its card list, which does not scroll", { timeout: 30000 }, () => {
  const out = html();
  const root = rootOf();
  assert.deepEqual([attr(root, "data-stage"), attr(root, "data-col"), attr(root, "data-column"), attr(root, "data-empty")], ["checks", "checks", "checks", null]);
  assert.match(out, /data-col-head="checks"/);
  assert.match(out, /data-slot="cards"[^>]*><a>card<\/a>/);
  assert.doesNotMatch(out, /data-scroll/);
  assert.equal(shown(out), "Checks 2 card");
});

test("a column with no cards draws the slim box with name and count, linking where asked", { timeout: 30000 }, () => {
  const out = html({ count: 0, cards: "", empty: { href: "?stage=checks", title: "Checks: under review" } });
  const root = tagsOf(out, "column")[0];
  assert.deepEqual([attr(root, "data-stage"), attr(root, "data-empty"), attr(root, "href"), attr(root, "title")], ["checks", "true", "?stage=checks", "Checks: under review"]);
  assert.doesNotMatch(out, /data-slot="cards"|data-col-head/);
  assert.equal(shown(out), "Checks 0");
});

test("a hostile name, count, title and href are escaped", { timeout: 30000 }, () => {
  for (const out of [html({ stage: { id: "checks", label: HOSTILE }, count: HOSTILE }),
    html({ cards: "", stage: { id: "checks", label: HOSTILE }, count: HOSTILE, empty: { href: HOSTILE, title: HOSTILE } })]) {
    assert.ok(!out.includes("<script>") && !out.includes(HOSTILE), out);
  }
});

test("an unknown stage id draws the neutral column and reaches no markup; an extension stage keeps its id", { timeout: 30000 }, () => {
  const bad = html({ stage: { id: 'x" onclick="alert(1)', label: "Odd" } });
  assert.equal(attr(tagsOf(bad, "column")[0], "data-stage"), "");
  assert.doesNotMatch(bad, /onclick|alert/);
  assert.equal(attr(rootOf({ stage: { id: "ext-sign-off", label: "Sign off", extension: true } }), "data-stage"), "ext-sign-off");
});

test("gridOf gives equal columns of at least 200 px and a 78 px slot per empty stage, for any count", { timeout: 30000 }, () => {
  const { gridOf } = ui();
  assert.equal(gridOf([true, false, true]), "minmax(200px,1fr) 78px minmax(200px,1fr)");
  assert.equal(gridOf([true]), "minmax(200px,1fr)");
  assert.equal(gridOf([false, false]), "78px 78px");
  assert.equal(gridOf([]), "minmax(200px,1fr)", "no stage at all still lays out");
  assert.equal(gridOf([true, false], { min: 170, slim: 34 }), "minmax(170px,1fr) 34px", "Group by main keeps its own sizes");
});
