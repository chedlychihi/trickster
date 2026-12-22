// Readers of the card (#895, "Readers of the card"): review, route, night size, kind, Targets, overlap, spec sources,
// story branch, first use read the steps table. Old saved cards: only `## Files` and `## First real run` are still read.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig } = require("../helpers/project");
const Cards = require("../../scripts/story/cards");
const Route = require("../../scripts/story/route");
const { kindOf } = require("../../scripts/codex/kinds");
const { parseSource } = require("../../scripts/story/specs");
const { storyBranchOf } = require("../../scripts/story/extras");
const { cardText, cardFor, knowWith, oldCard, RISK } = require("../helpers/card");

const T = { timeout: 120000 };
const UI = { ui: { files: ["web/**"] } };
const stat = (...files) => files.map((file) => ` ${file} | 3 +`).join("\n");
const steps = (...rows) => cardText({ steps: rows, risk: [] });

test("review: a diff with each step's file, its test and the Also run file is clean", T, () => {
  const result = Cards.review(cardText(), stat("src/cart.js", "test/cart.test.js", "docs/changes/12-total.md", "test/invoice.test.js"));
  assert.equal(result.ok, true, Cards.formatReview(result));
});

test("review: a step is unmet when only its test file changed", T, () => {
  const result = Cards.review(cardText(), stat("test/cart.test.js", "docs/changes/12-total.md"));
  assert.equal(result.ok, false);
  assert.equal(result.unmet.length, 1);
  assert.match(Cards.formatReview(result), /^Unmet step 1\b/m);
  assert.deepEqual(result.outside, []);
});

test("review: Don't touch bars a file and a file in no column is outside", T, () => {
  const result = Cards.review(cardText(), stat("src/cart.js", "docs/changes/12-total.md", "src/invoice/pdf.js", "README.md"));
  assert.deepEqual(result.forbidden, ["src/invoice/pdf.js"]);
  assert.deepEqual(result.outside, ["src/invoice/pdf.js", "README.md"]);
});

test("night size: distinct code files of the File column, not steps, tests or docs", T, () => {
  const rows = ["src/a.js", "src/a.js", "test/a.test.js", "docs/x.md", "README.md", "src/b.js"].map((file) => ["x", `\`${file}\``, "none: y"]);
  assert.equal(Route.buildItems(steps(...rows)), 2);
});

test("route: the File column routes a protected file risky and a docs card tiny", T, () => {
  assert.equal(Route.routeOf(cardFor(["src/core/store.js"]), { runtime: { protected: ["src/core/"] } }).path, "risky");
  assert.equal(Route.routeOf(steps(["x", "`docs/changes/a.md` (new)", "none: docs"])).why, "tiny: docs only");
});

test("route: changed lines are counted from the Change cells", T, () => {
  assert.equal(Route.routeOf(steps(["`total()`: 4 changed lines", "`src/cart.js`", "`test/cart.test.js`"])).why, "tiny: 4 lines");
});

test("route: the new parser file is itself a risky path", T, () => {
  assert.equal(Route.riskyHit(["scripts/story/card-shape.js"]), "scripts/story/card-shape.js");
});

for (const [kind, text, config] of [
  ["screen", cardFor(["web/cart.html"], { risk: [] }), UI],
  ["screen", cardText({ know: knowWith("Targets", "shots/cart.png@abcdef1 (owner confirmed)"), risk: [] }), {}],
  ["prompts", cardFor(["skills/orchestrate/SKILL.md"], { risk: [] }), {}],
  ["risky", cardFor(["scripts/hooks/guard.js"], { risk: RISK }), {}],
]) {
  test(`kind: a ${kind} card is read from its File column${config.ui || kind !== "screen" ? "" : "'s Targets row"}`, T, (t) => {
    const { main } = project(t);
    assert.equal(kindOf(text, config, main).kind, kind);
  });
}

test("targets: a screen card takes its screen files from File and its spec from the Spec row", T, (t) => {
  const { main } = project(t);
  fs.mkdirSync(path.join(main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(main, "docs", "specs", "cart.md"), "# Cart\n");
  const { reason } = Cards.targetComparison(cardFor(["web/cart.html"], { risk: [] }), main, UI);
  assert.match(reason || "", /docs\/specs\/cart\.md[^\n]*web\/cart\.html/);
});

test("spec sources (overlap, clashes): files from the File column only, FORMAT from Change", T, () => {
  const source = parseSource(steps(["FORMAT 12 step", "`src/cart.js`", "`test/cart.test.js`"]), "card");
  assert.deepEqual(source.files, ["src/cart.js"]);
  assert.deepEqual(source.formats, [12]);
});

test("story branch: a screen file in the File column opens a story branch", T, () => {
  assert.deepEqual(storyBranchOf({ kind: "feature" }, [cardFor(["web/cart.html"])], UI), { on: true, why: "screen files" });
});

/** a store holding story 1 with `text` as its saved card */
function stored(t, text) {
  const { main } = project(t, { config: minimalConfig() });
  const store = require("../../scripts/story/store").openStore(main);
  store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Cart é", kind: "chore" }));
  Cards.saveCard(store.dir, 1, text);
  return { main, store };
}

test("ship: the File column is what the story declared", T, (t) => {
  const { store } = stored(t, cardFor(["src/cart.js"]));
  const { notes } = require("../../scripts/story/overlap").undeclaredChanges(store, 1, ["src/cart.js", "src/other.js"], { prsUnread: true });
  assert.equal(notes.length, 1);
  assert.match(notes[0], /: src\/other\.js$/);
});

test("first use: the First real run row of the risk table is the thing to try", T, (t) => {
  const { store } = stored(t, cardText());
  assert.equal(require("../../scripts/story/first-use").realRunOf(store, 1), "a dry run on a copied cart");
});

test("old card (guard): overlap still reads its ## Files", T, () => {
  assert.ok(parseSource(oldCard(), "card").files.includes("src/cart.js"));
});

test("old card (guard): first use still reads its ## First real run", T, (t) => {
  const { store } = stored(t, oldCard({ extra: "## First real run\n- a fresh temp project" }));
  assert.equal(require("../../scripts/story/first-use").realRunOf(store, 1), "a fresh temp project");
});

test("first use (guard): a spec the card's Spec row names still gives the run", T, (t) => {
  const { main, store } = stored(t, cardText({ risk: [] }));
  fs.mkdirSync(path.join(main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(main, "docs", "specs", "cart.md"), "# Cart\n\n## First real run\n\n- try the cart é\n");
  assert.equal(require("../../scripts/story/first-use").realRunOf(store, 1), "try the cart é");
});

test("review: a bare path in Don't touch still bars, alone or in a list (#393)", T, () => {
  for (const cell of ["scripts/ship/x.js (new, if needed)", "src/a.js,scripts/ship/x.js"]) {
    assert.deepEqual(Cards.review(cardText({ know: knowWith("Don't touch", cell) }), stat("scripts/ship/x.js")).forbidden, ["scripts/ship/x.js"], cell);
  }
});

test("review: a guarded path in every cell but File is outside the card", T, () => {
  const guarded = "`scripts/hooks/a.js`";
  const text = cardText({ brief: [["Goal", guarded], ["Why now", guarded], ["Done when", guarded]], steps: [[guarded, "`docs/a.md`", guarded]],
    know: ["Spec", "Reuse", "Traps", "Work in", "Also run", "Targets", "Probe"].map((name) => [name, guarded]), risk: RISK.map(([mode]) => [mode, guarded]) });
  assert.deepEqual(Cards.review(text, stat("docs/a.md", "scripts/hooks/a.js", "test/a.test.js")).outside, ["scripts/hooks/a.js"]);
});
