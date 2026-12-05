// #406 part 5 (docs/specs/dashboard-components.md, "Components", "Spec values" and Test plan): chip({ text, tone, icon, title, href }),
// one tone allowlist (TONES in ui/chip.js), an icon only from ICON_NAMES, an unknown tone draws neutral, every text escaped.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("./helpers/ui-tags");

const family = (name) => require(path.join(ROOT, "scripts", "dashboard", "ui", name));
const { ICON_NAMES } = require(path.join(ROOT, "scripts", "dashboard", "html.js"));
const STAGES = ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge", "hold", "done"];
const BASE = ["neutral", "muted", "faint", "accent", "you", "green", "red", "amber", "blue", "violet", "red-ink", "kind-feature", "kind-fix", "kind-docs", "kind-other"];
const toneOf = (input) => attr(tagsOf(ui().chip({ text: "x", ...input }), "chip")[0], "data-tone");

test("TONES names every spec tone, and ui/index.js re-exports the chip family", () => {
  const names = namesOf(family("chip").TONES);
  for (const tone of BASE) assert.ok(names.includes(tone), `TONES lacks ${tone}`);
  assert.equal(typeof ui().chip, "function");
});

test("every tone shows in data-tone, a known stage as stage-<id>, none given draws neutral", () => {
  for (const tone of [...BASE, ...STAGES.map((stage) => `stage-${stage}`)]) assert.equal(toneOf({ tone }), tone);
  for (const tone of namesOf(family("chip").TONES)) assert.equal(toneOf({ tone }), tone, tone);
  assert.equal(toneOf({}), "neutral");
});

test("an unknown tone draws the neutral chip and the value is nowhere in the HTML", () => {
  for (const tone of [HOSTILE, "purple", "stage-nope", "kind-bogus", "", null, 7]) {
    const html = ui().chip({ text: "x", tone });
    assert.equal(attr(tagsOf(html, "chip")[0], "data-tone"), "neutral", String(tone));
    if (typeof tone === "string" && tone) assert.ok(!html.includes(tone), `tone ${tone} reached the markup`);
  }
});

test("a known icon draws its svg and data-icon; an unknown icon draws none and the value is nowhere in the HTML", () => {
  for (const name of ["route", "branch", "user"]) {
    assert.ok(ICON_NAMES.includes(name), `${name} is an ICON_NAMES name`);
    const html = ui().chip({ text: "x", icon: name });
    assert.equal(attr(tagsOf(html, "chip")[0], "data-icon"), name);
    assert.ok(html.includes("<svg"), html);
  }
  for (const icon of [HOSTILE, "purple", "", null]) {
    const html = ui().chip({ text: "x", icon });
    assert.ok(!html.includes("<svg") && attr(tagsOf(html, "chip")[0], "data-icon") === null, html);
    if (icon) assert.ok(!html.includes(icon), `icon ${icon} reached the markup`);
  }
});

test("a hostile text and title are escaped", () => {
  const html = ui().chip({ text: HOSTILE, title: HOSTILE });
  assert.ok(!html.includes("<script>") && !html.includes(HOSTILE), html);
  assert.ok(html.includes("&lt;script&gt;"), html);
  assert.ok(attr(tagsOf(html, "chip")[0], "title").includes("&quot;"), html);
  assert.ok(ui().chip({ text: "Feature", title: "the kind" }).includes('title="the kind"'));
});

test("an href makes the chip a link, escaped; no href draws no link", () => {
  assert.ok(ui().chip({ text: "Sub-story of #2", href: "/story/2" }).includes('href="/story/2"'));
  assert.ok(!ui().chip({ text: "Feature" }).includes("<a "));
  const html = ui().chip({ text: "x", href: 'javascript:alert("1")"><x' });
  assert.ok(!html.includes('"><x') && !html.includes("<x"), html);
});
