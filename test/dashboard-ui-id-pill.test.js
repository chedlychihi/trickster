// #406 part 4 (docs/specs/dashboard-components.md, "Components" and Test plan): idPill({ id, stage, href, shape }), two
// shapes (round with the stage glyph, tag without), a known stage in data-stage, hostile id, stage, shape and href escaped.
const test = require("node:test");
const assert = require("node:assert/strict");
const { ui, HOSTILE, tagsOf, attr } = require("./helpers/ui-tags");

const STAGES = ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge", "hold", "done"];

test("round draws the stage glyph and the id; tag draws the id with no glyph", () => {
  const round = ui().idPill({ id: 12, stage: "building", shape: "round" });
  const tag = ui().idPill({ id: 12, stage: "building", shape: "tag" });
  assert.equal(attr(tagsOf(round, "id-pill")[0], "data-shape"), "round");
  assert.equal(attr(tagsOf(tag, "id-pill")[0], "data-shape"), "tag");
  assert.ok(round.includes("<svg") && round.includes("#12"), round);
  assert.ok(!tag.includes("<svg") && tag.includes("#12"), tag);
});

test("every stage shows in data-stage; an unknown stage or shape draws a neutral pill without the value", () => {
  for (const stage of STAGES) assert.equal(attr(tagsOf(ui().idPill({ id: 1, stage, shape: "round" }), "id-pill")[0], "data-stage"), stage);
  for (const bad of [HOSTILE, "purple"]) {
    const html = ui().idPill({ id: 1, stage: bad, shape: bad });
    assert.ok(!html.includes(bad), `value ${bad} reached the markup`);
    assert.ok(["round", "tag"].includes(attr(tagsOf(html, "id-pill")[0], "data-shape")), html);
  }
});

test("a hostile id is escaped", () => {
  const html = ui().idPill({ id: '1"><x', stage: "todo", shape: "tag" });
  assert.ok(!html.includes('"><x') && !html.includes("<x"), html);
});

test("an href makes the pill a link, escaped; no href draws no link", () => {
  assert.ok(ui().idPill({ id: 12, stage: "todo", shape: "tag", href: "/story/12" }).includes('href="/story/12"'));
  assert.ok(!ui().idPill({ id: 12, stage: "todo", shape: "tag" }).includes("<a "));
  const html = ui().idPill({ id: 12, stage: "todo", shape: "tag", href: 'javascript:alert("1")"><x' });
  assert.ok(!html.includes('"><x') && !html.includes("<x"), html);
});
