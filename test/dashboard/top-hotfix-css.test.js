// The dashboard top hotfix, served style rules (docs/specs/dashboard-top-hotfix.md, story #890, Test plan 2, 3, 6, 7, 8, 10):
// pure reads of the sheets in served order (helpers/served-css.js), no server. What the rules look like on screen is
// checked by screenshot (spec Test plan, visual-only); these pin the declarations that make it so.
const test = require("node:test");
const assert = require("node:assert/strict");
const { rules, rulesFor, valuesOf } = require("../helpers/served-css");

const T = { timeout: 120000 };
const px = (value) => Number(/^(\d+)px$/.exec(String(value))?.[1]);

test("a chip is one line: no wrapping, cut with an ellipsis", T, () => {
  assert.ok(valuesOf(".run-summary", "white-space").includes("nowrap"), "white-space:nowrap");
  assert.ok(valuesOf(".run-summary", "text-overflow").includes("ellipsis"), "text-overflow:ellipsis");
});

test("the In flight and Status rows grow with their content: no fixed height", T, () => {
  for (const part of ["[data-inflight]>summary", "[data-status-band]>summary"]) {
    const fixed = valuesOf(part, "height").filter((value) => value !== "auto");

    assert.deepEqual(fixed, [], `${part} sets height ${fixed}`);
    assert.ok(valuesOf(part, "min-height").length > 0, `${part} keeps a min-height`);
  }
});

test("Status and In flight share one frame rule and one summary rule", T, () => {
  const frame = rulesFor("[data-band-box]").filter((rule) => rule.decls.padding != null || rule.decls.border != null || rule.decls.background != null);
  const summary = rulesFor("[data-band-box]>[data-ui=fold]>summary").concat(rulesFor("[data-band-box] [data-ui=fold]>summary"));

  assert.ok(frame.length > 0, "a [data-band-box] frame rule");
  assert.deepEqual(valuesOf("[data-status-box]", "padding"), [], "Status has no padding of its own");
  assert.ok(summary.some((rule) => rule.decls.padding && rule.decls["min-height"]), "one summary rule with padding and min-height");
  for (const part of ["[data-inflight]>summary", "[data-status-band]>summary"]) assert.deepEqual(valuesOf(part, "padding"), [], `${part} has no padding of its own`);
});

test("the label column is one fixed width, on one line, in both bands", T, () => {
  const label = rulesFor("[data-band-label]");

  assert.ok(label.some((rule) => /^0 0 \d+px$|^\d+px$/.test(rule.decls.flex || rule.decls.width || "")) || label.some((rule) => px(rule.decls["--band-label"]) >= 90 || px(rule.decls.width) >= 90), "a fixed width of 90 px or more");
  assert.ok(valuesOf("[data-band-label]", "white-space").includes("nowrap"), "the label stays on one line");
});

test("counts stay on one line in the summaries", T, () => {
  assert.ok(valuesOf("[data-inflight]>summary [data-count]", "white-space").includes("nowrap") || valuesOf("[data-inflight]>summary", "white-space").includes("nowrap"), "In flight counts");
  assert.ok(valuesOf(".status-you", "white-space").includes("nowrap") || valuesOf("[data-status-band]>summary", "white-space").includes("nowrap"), "Status count");
});

test("under 1200 px the search box is an icon button; the bell and + Idea are never hidden", T, () => {
  const query = "(max-width:1199px)";
  const inside = rules().filter((rule) => rule.media === query);
  const hides = (part) => inside.filter((rule) => rule.selectors.some((one) => one.includes(part))).some((rule) => rule.decls.display === "none");

  assert.ok(inside.length > 0, `a ${query} block`);
  assert.ok(hides(".search-box span"), "the search words are hidden");
  assert.ok(hides(".search-box kbd"), "the / hint is hidden");
  assert.ok(inside.some((rule) => rule.selectors.some((one) => one.includes(".search-box")) && px(rule.decls.width) <= 40), "the button is at most 40 px wide");
  for (const part of ["data-needs-pill", "needs-pill", "data-idea-open"]) assert.equal(hides(part), false, `${part} stays visible`);
});

test("the + Filter button has the solid style of the All / Mine / Codex group", T, () => {
  const add = rulesFor(".menu.add>summary").concat(rulesFor("[data-add-filter]>summary"));
  const borders = add.flatMap((rule) => [rule.decls.border, rule.decls["border-style"]]).filter(Boolean);

  assert.ok(add.length > 0, "a rule for the button");
  assert.deepEqual(borders.filter((value) => /dashed|dotted/.test(value)), [], "no dashed border");
  assert.ok(borders.some((value) => /solid/.test(value)) || valuesOf(".menu>summary", "border").some((value) => /solid/.test(value)), "a solid border");
});
