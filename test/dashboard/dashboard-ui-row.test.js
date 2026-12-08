// #406 part 7 (docs/specs/dashboard-components.md, "Spec values": row `look` two | one; Test plan: `row` draws `sub` only in `two`
// and its actions keep their `data-*`): row({ lead, text, sub, meta, actions, tone, look, href, data }). A string slot is text;
// markup the caller built from escaped parts goes through raw(). `one`, the neutral look, draws no second line.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("../helpers/ui-tags");

const html = (input) => ui().row({ text: "Merge gate", sub: "pr-shipper", ...input });
const tagOf = (input) => tagsOf(html(input), "row")[0];
const shown = (out) => out.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("LOOKS names two and one, and ui/index.js re-exports the family as ROW_LOOKS and ROW_TONES", { timeout: 30000 }, () => {
  assert.deepEqual(namesOf(require(path.join(ROOT, "scripts", "dashboard", "ui", "row.js")).LOOKS).sort(), ["one", "two"]);
  assert.deepEqual(namesOf(ui().ROW_LOOKS).sort(), ["one", "two"]);
  assert.ok(namesOf(ui().ROW_TONES).includes("neutral"));
  assert.equal(typeof ui().row, "function");
});

test("every look shows in its data-look, and only two draws the sub line", { timeout: 30000 }, () => {
  assert.equal(attr(tagOf({ look: "two" }), "data-look"), "two");
  assert.match(shown(html({ look: "two" })), /Merge gate pr-shipper/);
  assert.equal(attr(tagOf({ look: "one" }), "data-look"), "one");
  assert.equal(shown(html({ look: "one" })), "Merge gate");
});

test("an unknown look or tone draws the neutral one and the value is nowhere in the HTML", { timeout: 30000 }, () => {
  for (const bad of [HOSTILE, "purple", "", null, 7, {}]) {
    const out = html({ look: bad, tone: bad });
    const tag = tagsOf(out, "row")[0];
    assert.deepEqual([attr(tag, "data-look"), attr(tag, "data-tone")], ["one", "neutral"], String(bad));
    if (typeof bad === "string" && bad) assert.ok(!out.includes(bad), `value ${bad} reached the markup`);
  }
  assert.equal(attr(tagOf({ tone: "you" }), "data-tone"), "you");
});

test("every string slot is escaped", { timeout: 30000 }, () => {
  for (const name of ["lead", "text", "sub", "meta", "actions"]) {
    const out = html({ look: "two", [name]: HOSTILE });
    assert.ok(!out.includes("<script>") && !out.includes(HOSTILE) && out.includes("&lt;script&gt;"), `${name}: ${out}`);
  }
});

test("an absent slot draws no word for it, a zero is shown", { timeout: 30000 }, () => {
  assert.doesNotMatch(ui().row(), /undefined|null|NaN/);
  assert.equal(shown(ui().row({ meta: 0 })), "0", "a zero is shown");
});

test("raw() markup is drawn as it is, and only raw(): a plain object of the same shape is not markup", { timeout: 30000 }, () => {
  assert.ok(html({ actions: ui().raw('<button data-stop="">Stop</button>') }).includes('<button data-stop="">Stop</button>'), "the action keeps its data-*");
  assert.ok(!html({ actions: { html: "<script>x</script>" } }).includes("<script>"), "a value read from a file cannot pose as markup");
});

test("href draws a link, escaped", { timeout: 30000 }, () => {
  const link = tagOf({ href: '/runs?a=1&b="' });
  assert.match(link, /^<a\b/);
  assert.equal(attr(link, "href"), "/runs?a=1&amp;b=&quot;");
});

test("data adds full data-* names, data-kind included, and cannot override data-ui, data-look or data-tone", { timeout: 30000 }, () => {
  const tag = tagOf({ look: "two", data: { "data-need": "4", "data-kind": "merge", "data-cloud": "", "data-ui": "menu", "data-look": "one", "data-tone": "you", onclick: "alert(1)" } });
  assert.deepEqual(["data-need", "data-kind", "data-ui", "data-look", "data-tone"].map((name) => attr(tag, name)), ["4", "merge", "row", "two", "neutral"]);
  assert.match(tag, /\sdata-cloud(?=[\s>])/);
  assert.doesNotMatch(tag, /onclick/);
});
