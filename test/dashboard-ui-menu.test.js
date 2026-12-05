// #406 part 6 (docs/specs/dashboard-components.md, "Spec values": menu `look` menu | pop): menu({ summary, body, look, data }), the `<details>`
// menus (Display, Hand-off, Plan: look menu) and the popover (the needs-you popover: look pop). `data` is an object of full data-* names, as
// button's. The first look listed, menu, is the neutral one. summary and body are not pinned here (trusted markup or text is the builder's call).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("./helpers/ui-tags");

const html = (input) => ui().menu({ summary: "Display", body: "<p>Flat</p>", ...input });
const tagOf = (input) => tagsOf(html(input), "menu")[0];

test("LOOKS names menu and pop, and ui/index.js re-exports the family as MENU_LOOKS without a bare LOOKS", () => {
  assert.deepEqual(namesOf(require(path.join(ROOT, "scripts", "dashboard", "ui", "menu.js")).LOOKS).sort(), ["menu", "pop"]);
  assert.deepEqual(namesOf(ui().MENU_LOOKS).sort(), ["menu", "pop"]);
  assert.equal(typeof ui().menu, "function");
  assert.equal(ui().LOOKS, undefined, "families keep their own names in the index");
  assert.ok(ui().CHIP_TONES && ui().BUTTON_TONES, "part 5's names stay");
});

test("every look shows in its data-look; the default is menu; the summary and body are drawn", () => {
  assert.equal(attr(tagOf({ look: "pop" }), "data-look"), "pop");
  assert.equal(attr(tagOf({ look: "menu" }), "data-look"), "menu");
  assert.equal(attr(tagOf({}), "data-look"), "menu");
  const out = html({ look: "pop" });
  assert.match(out, /<summary\b[\s\S]*Display[\s\S]*<\/summary>/);
  assert.ok(out.includes("<p>Flat</p>"), out);
});

test("an unknown look draws the menu look and the value is nowhere in the HTML", () => {
  for (const bad of [HOSTILE, "purple", "", null, 7, {}]) {
    const out = html({ look: bad });
    assert.equal(attr(tagsOf(out, "menu")[0], "data-look"), "menu", String(bad));
    if (typeof bad === "string" && bad) assert.ok(!out.includes(bad), `value ${bad} reached the markup`);
  }
});

test("data adds full data-* names, escaped; a non-data name, data-ui and data-look cannot be overridden", () => {
  const tag = tagOf({ look: "pop", data: { "data-needs-menu": "1", "data-display": "" } });
  assert.equal(attr(tag, "data-needs-menu"), "1");
  assert.match(tag, /\sdata-display(?=[\s>=])/);
  const over = html({ look: "pop", data: { "data-look": "menu", "data-ui": "section" } });
  assert.equal(tagsOf(over, "menu").length, 1);
  assert.equal(attr(tagsOf(over, "menu")[0], "data-look"), "pop");
  assert.equal(over.match(/data-look=/g).length, 1, "one data-look");
  const bad = html({ data: { "data-x": HOSTILE, 'x" onclick="alert(1)': "1", onclick: "alert(1)" } });
  assert.ok(!bad.includes(HOSTILE) && !bad.includes("<script>") && !bad.includes("onclick"), bad);
});
