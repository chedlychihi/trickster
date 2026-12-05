// #406 part 5 (docs/specs/dashboard-components.md, "Components", "Spec values" and Test plan): button({ label, icon, kind, tone,
// small, href, data }), kind plain | primary, tone none | red, small the rows' size, the Retry variant (target 7) with its label
// and data-*. `data` is an object of full attribute names ("data-retry": "7"); a name that is not data-* is dropped.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("./helpers/ui-tags");

const tagOf = (input) => tagsOf(ui().button({ label: "Go", ...input }), "button")[0];

test("KINDS names plain and primary, and ui/index.js re-exports the button family", () => {
  assert.deepEqual(namesOf(require(path.join(ROOT, "scripts", "dashboard", "ui", "button.js")).KINDS).sort(), ["plain", "primary"]);
  assert.equal(typeof ui().button, "function");
});

test("every kind, tone and size shows in its data-<param>; the defaults are plain, none and false", () => {
  assert.equal(attr(tagOf({ kind: "primary" }), "data-kind"), "primary");
  assert.equal(attr(tagOf({ kind: "plain" }), "data-kind"), "plain");
  assert.equal(attr(tagOf({ tone: "red" }), "data-tone"), "red");
  assert.equal(attr(tagOf({ tone: "none" }), "data-tone"), "none");
  assert.equal(attr(tagOf({ small: true }), "data-small"), "true");
  const bare = tagOf({});
  assert.deepEqual(["data-kind", "data-tone", "data-small"].map((name) => attr(bare, name)), ["plain", "none", "false"]);
});

test("an unknown kind or tone draws the plain, no-tone button and the value is nowhere in the HTML", () => {
  for (const bad of [HOSTILE, "purple", "", null, 7]) {
    const html = ui().button({ label: "Go", kind: bad, tone: bad });
    const tag = tagsOf(html, "button")[0];
    assert.deepEqual([attr(tag, "data-kind"), attr(tag, "data-tone")], ["plain", "none"], String(bad));
    if (typeof bad === "string" && bad) assert.ok(!html.includes(bad), `value ${bad} reached the markup`);
  }
});

test("no href draws a button element; an href draws a link, escaped", () => {
  assert.match(tagOf({}), /^<button\b/);
  assert.match(tagOf({ href: "/runs/1" }), /^<a\b[^>]*href="\/runs\/1"/);
  const html = ui().button({ label: "Go", href: 'javascript:alert("1")"><x' });
  assert.ok(!html.includes('"><x') && !html.includes("<x"), html);
});

test("the label and a known icon are drawn; a hostile label is escaped and an unknown icon draws none", () => {
  const html = ui().button({ label: "Copy link", icon: "copy" });
  assert.ok(html.includes("Copy link") && html.includes("<svg"), html);
  assert.equal(attr(tagsOf(html, "button")[0], "data-icon"), "copy");
  const hostile = ui().button({ label: HOSTILE, icon: HOSTILE });
  assert.ok(!hostile.includes("<script>") && !hostile.includes(HOSTILE) && !hostile.includes("<svg"), hostile);
  assert.ok(hostile.includes("&lt;script&gt;"), hostile);
});

test("the Retry variant keeps its label, its icon and its data-*; a hostile value is escaped and a non-data name dropped", () => {
  const html = ui().button({ label: "Retry", icon: "refresh", data: { "data-retry": "27", "data-peek-retry": "" } });
  const tag = tagsOf(html, "button")[0];
  assert.ok(html.includes("Retry") && html.includes("<svg"), html);
  assert.equal(attr(tag, "data-retry"), "27");
  assert.equal(attr(tag, "data-peek-retry"), "");
  const bad = ui().button({ label: "Retry", data: { "data-x": HOSTILE, 'x" onclick="alert(1)': "1", onclick: "alert(1)" } });
  assert.ok(!bad.includes(HOSTILE) && !bad.includes("<script>") && !bad.includes("onclick"), bad);
});
