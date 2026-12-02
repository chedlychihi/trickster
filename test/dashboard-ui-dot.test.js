// #406 part 4 (docs/specs/dashboard-components.md, "Spec values" and Test plan): dot({ status, title }), one status
// allowlist (STATUSES in ui/dot.js), an unknown status draws the faint look, every text escaped.
const test = require("node:test");
const assert = require("node:assert/strict");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("./helpers/ui-tags");

const NAMES = ["green", "red", "amber", "faint", "running", "waiting", "stopped", "skipped"];

test("STATUSES names exactly green, red, amber, faint, running, waiting, stopped and skipped", () => {
  assert.deepEqual(namesOf(ui().STATUSES).sort(), [...NAMES].sort());
});

test("every status draws one dot whose data-status is that status", () => {
  for (const status of NAMES) {
    const html = ui().dot({ status, title: "unit" });
    const tags = tagsOf(html, "dot");
    assert.equal(tags.length, 1, status);
    assert.equal(attr(tags[0], "data-status"), status);
    assert.equal(attr(tags[0], "title"), "unit");
  }
});

test("an unknown status draws the faint dot and the value is nowhere in the HTML", () => {
  for (const status of [HOSTILE, "purple", "", undefined, null, 7]) {
    const html = ui().dot({ status, title: "t" });
    assert.equal(attr(tagsOf(html, "dot")[0], "data-status"), "faint", String(status));
    if (typeof status === "string" && status) assert.ok(!html.includes(status), `status ${status} reached the markup`);
  }
});

test("a hostile title is escaped", () => {
  const html = ui().dot({ status: "green", title: HOSTILE });
  assert.ok(!html.includes("<script>") && !html.includes(HOSTILE), html);
  assert.ok(attr(tagsOf(html, "dot")[0], "title").includes("&lt;script&gt;"), html);
});
