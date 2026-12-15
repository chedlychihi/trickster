// Card pictures (docs/specs/dashboard-story-panel.md, "Card pictures", story #75, owner 27-11 from the GNG target shots):
// the Board card draws none of them since #483 (the in-place peek holds them; the Done row keeps its one thumbnail),
// through a server on port 0 (stopped by its test) over helpers/board3.js with stories of 0, 1 and 2+ pictures.
// Values marked "(to confirm)" in the spec are tested at their Recommended answer.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { board3, serve, ask, byAttr, first, attr, text, lib } = require("./helpers/board3");
const { PNG } = require("./helpers/panel4");

const cardOf = (html, id) => first(html, `<a\\b[^>]*class="[^"]*\\bstory-card\\b[^"]*"[^>]*data-story="${id}"`, "a");
const imgs = (html) => [...html.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
/** board3 plus pictures: #8 (Your look) 3, #27 One shot (Your look) 1, #13 (Next) 2, #16 (Done) 2, #4 and #17 none */
function withPictures(t, options) {
  const where = board3(t, options);
  const { savePicture } = lib("story", "pictures.js");
  where.add({ title: "One shot", kind: "feature" });
  where.move(27, "spec"); where.move(27, "building", { branch: "feature/a-27-shot" }); where.move(27, "look");
  const names = {};
  for (const [id, n] of [[8, 3], [27, 1], [13, 2], [16, 2]]) {
    const files = Array.from({ length: n }, () => savePicture(where.dir, { type: "image/png", data: PNG }).path);
    names[id] = files.map((file) => path.basename(file));
    where.patch(id, { pictures: files.map((file, i) => ({ path: file, by: "you", ...(i === 1 ? { label: "Panel label" } : {}) })) });
  }
  where.patch(8, { steps: [{ id: 1, text: "Look", done: false }], nextStep: 2 });
  return { where, names };
}
const page = async (t, options) => { const fixture = withPictures(t, options); const dashboard = await serve(t, fixture.where.main); return { ...fixture, dashboard, html: (await ask(dashboard, "/old")).body }; };

test("a card draws no picture and no count; its in-place peek holds the last 3 for board-peek.js to draw", { timeout: 120000 }, async (t) => {
  const { html, names } = await page(t);
  for (const id of [4, 8, 13, 27]) {
    assert.deepEqual(imgs(cardOf(html, id)), [], `#${id}: no image`);
    assert.doesNotMatch(text(cardOf(html, id)), /▣/, `#${id}: no count`);
  }
  assert.deepEqual(byAttr(cardOf(html, 8), "data-src").map((one) => attr(one, "data-src")), names[8].map((name) => `/api/pictures/${name}`));
  assert.equal(byAttr(cardOf(html, 4), "data-src").length, 0, "no pictures");
});

test("every card picture is served by GET /api/pictures/<name>; a hostile file name is escaped and never a path", { timeout: 120000 }, async (t) => {
  const { where, dashboard, html } = await page(t);
  const shot = attr(byAttr(cardOf(html, 8), "data-src")[0], "data-src");
  const got = await ask(dashboard, shot);
  assert.equal(got.status, 200, shot);
  assert.match(got.type, /^image\/png/);
  where.patch(13, { pictures: [{ path: path.join(where.dir, "pictures", '"><script>alert(1)</script>.png'), by: "you" }] });
  const hostile = (await ask(dashboard, "/old")).body;
  assert.doesNotMatch(hostile, /<script>alert/);
  assert.doesNotMatch(hostile, /data-src="[^"]*[\\:][^"]*"/, "never a file path");
});
