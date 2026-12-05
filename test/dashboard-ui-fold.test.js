// #406 part 6 (docs/specs/dashboard-components.md, "Components", "Spec values" and Test plan): fold({ summary, count, open, body, data }),
// the chevron `<details>` fold, one look. `open` sets the attribute (only `true` does). `data` is an object of full data-* names, as button's:
// the Board's hooks (data-inflight, data-estimate) sit on the fold itself. `count` is text (escaped). summary and body are not pinned here.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { ui, HOSTILE, tagsOf, attr } = require("./helpers/ui-tags");

const html = (input) => ui().fold({ summary: "Recent runs", body: "<p>row</p>", ...input });
const tagOf = (input) => tagsOf(html(input), "fold")[0];

test("fold draws a details element with its summary, its body and data-ui=fold; ui/index.js re-exports the family", () => {
  assert.equal(typeof require(path.join(ROOT, "scripts", "dashboard", "ui", "fold.js")).fold, "function");
  assert.equal(typeof ui().fold, "function");
  const out = html({});
  assert.match(tagOf({}), /^<details\b/);
  assert.match(out, /<summary\b[^>]*>[\s\S]*Recent runs[\s\S]*<\/summary>/);
  assert.ok(out.includes("<p>row</p>") && out.trimEnd().endsWith("</details>"), out);
});

test("open sets the attribute only for true: false, absent and a hostile string leave the fold shut", () => {
  assert.match(tagOf({ open: true }), /\sopen(?=[\s>=])/);
  for (const shut of [false, undefined, null, "open", HOSTILE, 1]) {
    const out = html({ open: shut });
    assert.doesNotMatch(tagsOf(out, "fold")[0], /\sopen(?=[\s>=])/, String(shut));
    assert.ok(!out.includes(HOSTILE), `value ${shut} reached the markup`);
  }
});

test("count is drawn in the summary; a hostile count is escaped; no count draws none", () => {
  const summary = (out) => /<summary\b[\s\S]*?<\/summary>/.exec(out)?.[0] ?? "";
  assert.match(summary(html({ count: 12 })), /\b12\b/);
  const bad = html({ count: HOSTILE });
  assert.ok(!bad.includes("<script>") && !bad.includes(HOSTILE) && bad.includes("&lt;script&gt;"), bad);
  assert.doesNotMatch(html({}), /undefined|null|NaN/);
});

test("data adds full data-* names to the fold, escaped; a non-data name, an inline handler and data-ui are dropped", () => {
  const tag = tagOf({ data: { "data-inflight": "", "data-estimate": "7" } });
  assert.equal(attr(tag, "data-estimate"), "7");
  assert.match(tag, /\sdata-inflight(?=[\s>=])/);
  assert.equal(tagsOf(html({ data: { "data-ui": "button" } }), "fold").length, 1, "data-ui stays the fold's");
  const bad = html({ data: { "data-x": HOSTILE, 'x" onclick="alert(1)': "1", onclick: "alert(1)", "data-ui": "button" } });
  assert.ok(!bad.includes(HOSTILE) && !bad.includes("<script>") && !bad.includes("onclick") && !bad.includes('data-ui="button"'), bad);
});
