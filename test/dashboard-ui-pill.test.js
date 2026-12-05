// #406 part 5 (docs/specs/dashboard-components.md, "Components" and "Spec values"): pill({ text, status }) takes its status from
// STATUSES in ui/dot.js (green, red, amber, faint, running, waiting, stopped, skipped); anything else draws faint; text escaped.
const test = require("node:test");
const assert = require("node:assert/strict");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("./helpers/ui-tags");

test("ui/index.js re-exports pill, and every STATUSES name shows in data-status with its text", () => {
  assert.equal(typeof ui().pill, "function");
  for (const status of namesOf(ui().STATUSES)) {
    const html = ui().pill({ text: "4 stale", status });
    const tags = tagsOf(html, "pill");
    assert.equal(tags.length, 1, status);
    assert.equal(attr(tags[0], "data-status"), status);
    assert.ok(html.includes("4 stale"), html);
  }
});

test("an unknown or missing status draws the faint pill and the value is nowhere in the HTML", () => {
  for (const status of [HOSTILE, "purple", "", undefined, null, 7]) {
    const html = ui().pill({ text: "t", status });
    assert.equal(attr(tagsOf(html, "pill")[0], "data-status"), "faint", String(status));
    if (typeof status === "string" && status) assert.ok(!html.includes(status), `status ${status} reached the markup`);
  }
});

test("a hostile text is escaped", () => {
  const html = ui().pill({ text: HOSTILE, status: "red" });
  assert.ok(!html.includes("<script>") && !html.includes(HOSTILE), html);
  assert.ok(html.includes("&lt;script&gt;"), html);
});
