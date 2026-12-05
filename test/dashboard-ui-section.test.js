// #406 part 6 (docs/specs/dashboard-components.md, "Spec values": section `look` rule | box; Test plan: `section` with no body draws its
// `empty` line): section({ title, count, look, empty, body, data }). rule: AGENTS, DETAILS; box: the In flight frame. The first look listed,
// rule, is the neutral one. `data` is an object of full data-* names, as button's. `actions` is not pinned here (markup or a list is the builder's call).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("./helpers/ui-tags");

const html = (input) => ui().section({ title: "Agents", body: "<p>row</p>", ...input });
const tagOf = (input) => tagsOf(html(input), "section")[0];
const shown = (out) => out.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

test("LOOKS names rule and box, and ui/index.js re-exports the family as SECTION_LOOKS without a bare LOOKS", () => {
  assert.deepEqual(namesOf(require(path.join(ROOT, "scripts", "dashboard", "ui", "section.js")).LOOKS).sort(), ["box", "rule"]);
  assert.deepEqual(namesOf(ui().SECTION_LOOKS).sort(), ["box", "rule"]);
  assert.equal(typeof ui().section, "function");
  assert.equal(ui().LOOKS, undefined, "families keep their own names in the index");
  assert.ok(ui().CHIP_TONES && ui().BUTTON_TONES && ui().MENU_LOOKS, "the other families' names stay");
});

test("every look shows in its data-look; the default is rule", () => {
  assert.equal(attr(tagOf({ look: "box" }), "data-look"), "box");
  assert.equal(attr(tagOf({ look: "rule" }), "data-look"), "rule");
  assert.equal(attr(tagOf({}), "data-look"), "rule");
});

test("an unknown look draws the rule look and the value is nowhere in the HTML", () => {
  for (const bad of [HOSTILE, "purple", "", null, 7, {}]) {
    const out = html({ look: bad });
    assert.equal(attr(tagsOf(out, "section")[0], "data-look"), "rule", String(bad));
    if (typeof bad === "string" && bad) assert.ok(!out.includes(bad), `value ${bad} reached the markup`);
  }
});

test("the title, the count and the body are drawn; a hostile title and count are escaped", () => {
  const out = html({ count: 2 });
  assert.match(shown(out), /Agents[^\w]*2\b/);
  assert.ok(out.includes("<p>row</p>"), out);
  const bad = html({ title: HOSTILE, count: HOSTILE });
  assert.ok(!bad.includes("<script>") && !bad.includes(HOSTILE) && bad.includes("&lt;script&gt;"), bad);
  assert.doesNotMatch(ui().section({ body: "<p>x</p>" }), /undefined|null|NaN/);
});

test("no body draws the empty line, escaped; a body draws it instead of the empty line", () => {
  for (const none of [undefined, "", null]) assert.match(shown(html({ body: none, empty: "No agent is running." })), /No agent is running\./, String(none));
  assert.ok(!shown(html({ empty: "No agent is running." })).includes("No agent is running."), "a body replaces the empty line");
  const bad = html({ body: "", empty: HOSTILE });
  assert.ok(!bad.includes("<script>") && !bad.includes(HOSTILE) && bad.includes("&lt;script&gt;"), bad);
  assert.doesNotMatch(html({ body: "" }), /undefined|null|NaN/, "no body and no empty line draws no word for it");
});

test("data adds full data-* names, escaped; a non-data name, data-ui and data-look cannot be overridden", () => {
  const tag = tagOf({ data: { "data-agents": "", "data-details": "6" } });
  assert.equal(attr(tag, "data-details"), "6");
  assert.match(tag, /\sdata-agents(?=[\s>=])/);
  const over = html({ look: "box", data: { "data-look": "rule", "data-ui": "menu" } });
  assert.equal(tagsOf(over, "section").length, 1);
  assert.equal(attr(tagsOf(over, "section")[0], "data-look"), "box");
  assert.equal(over.match(/data-look=/g).length, 1, "one data-look");
  const bad = html({ data: { "data-x": HOSTILE, 'x" onclick="alert(1)': "1", onclick: "alert(1)" } });
  assert.ok(!bad.includes(HOSTILE) && !bad.includes("<script>") && !bad.includes("onclick"), bad);
});
