// Card pictures (docs/specs/dashboard-story-panel.md, "Card pictures", story #75, owner 27-11 from the GNG target shots):
// the ▣ count, the Before/After cover on a Your look card, the After merge card's thumbnails and the Done card's one,
// through a server on port 0 (stopped by its test) over helpers/board3.js with stories of 0, 1 and 2+ pictures.
// Values marked "(to confirm)" in the spec are tested at their Recommended answer.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { board3, serve, ask, part, elements, first, attr, text, lib } = require("./helpers/board3");
const { PNG, SIGN_OFF } = require("./helpers/panel4");

const cardOf = (html, id) => first(html, `<a\\b[^>]*class="[^"]*\\bstory-card\\b[^"]*"[^>]*data-story="${id}"`, "a");
const imgs = (html) => [...html.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
const src = (img) => /\ssrc="([^"]*)"/.exec(img)?.[1];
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
const page = async (t, options) => { const fixture = withPictures(t, options); const dashboard = await serve(t, fixture.where.main); return { ...fixture, dashboard, html: (await ask(dashboard, "/")).body }; };

test("count: ▣ n right after ☑ d/t on a board card; alone without steps; none without pictures; no cover outside Your look", async (t) => {
  const { html } = await page(t);
  assert.match(text(cardOf(html, 8)), /☑ 0\/1 ▣ 3/);
  assert.match(text(cardOf(html, 13)), /▣ 2/);
  assert.match(text(cardOf(html, 27)), /▣ 1/);
  assert.doesNotMatch(text(cardOf(html, 4)), /▣/);
  for (const id of [13, 4]) assert.deepEqual(imgs(cardOf(html, id)), [], `#${id}: no cover outside Your look or without pictures`);
});

test("Your look cover: two thumbnails, first Before and last After, each label under it; one picture: one Before", async (t) => {
  const { html, names } = await page(t);
  const card = cardOf(html, 8);
  const shots = imgs(card);
  assert.deepEqual(shots.map(src), [`/api/pictures/${names[8][0]}`, `/api/pictures/${names[8][2]}`]);
  assert.deepEqual(shots.map((img) => attr(img, "alt")), ["Before", "After"]);
  assert.ok(shots.every((img) => /loading="lazy"/.test(img)), "lazy");
  const after = card.slice(card.indexOf(shots[0]));
  assert.ok(after.indexOf("Before") > 0 && after.indexOf("Before") < after.indexOf(shots[1]), "Before under the first");
  assert.ok(card.lastIndexOf("After") > card.indexOf(shots[1]), "After under the second");
  assert.doesNotMatch(card, /Panel label/, "the cards keep Before/After");
  assert.ok(card.indexOf(shots[0]) < card.indexOf("☑"), "the cover sits above the counts");
  const one = cardOf(html, 27);
  assert.deepEqual(imgs(one).map(src), [`/api/pictures/${names[27][0]}`]);
  assert.match(text(one), /\bBefore\b/);
  assert.doesNotMatch(text(one), /\bAfter\b/);
});

test("After merge card: small thumbnails at the right with the label above each", async (t) => {
  const { html, names } = await page(t, { config: { extensions: SIGN_OFF } });
  const card = cardOf(part(html, "after-merge"), 16);
  const shots = imgs(card);
  assert.deepEqual(shots.map(src), [`/api/pictures/${names[16][0]}`, `/api/pictures/${names[16][1]}`]);
  const before = card.search(/>\s*Before\s*</i), after = card.search(/>\s*After\s*</i);
  assert.ok(before >= 0 && after >= 0, "both labels");
  assert.ok(before < card.indexOf(shots[0]) && card.indexOf(shots[0]) < after && after < card.indexOf(shots[1]), "each label above its picture");
  assert.ok(card.indexOf(shots[0]) > card.indexOf("Shipped one"), "after the title: at the card's right");
});

test("Done card: one thumbnail at the right, the last picture, alt After, no label; none without pictures", async (t) => {
  const { html, names } = await page(t);
  const done = part(html, "after-merge");
  const card = first(done, '<article\\b[^>]*data-done-story="16"', "article");
  const shots = imgs(card);
  assert.deepEqual(shots.map(src), [`/api/pictures/${names[16][1]}`]);
  assert.equal(attr(shots[0], "alt"), "After");
  assert.doesNotMatch(text(card), /\bBefore\b/);
  assert.deepEqual(imgs(first(done, '<article\\b[^>]*data-done-story="17"', "article")), []);
});

test("every card picture is served by GET /api/pictures/<name>; a hostile file name is escaped and never a path", async (t) => {
  const { where, dashboard, html } = await page(t);
  const shot = src(imgs(cardOf(html, 8))[0]);
  assert.ok(shot, "the cover's first picture is drawn");
  const got = await ask(dashboard, shot);
  assert.equal(got.status, 200, shot);
  assert.match(got.type, /^image\/png/);
  where.patch(13, { pictures: [{ path: path.join(where.dir, "pictures", '"><script>alert(1)</script>.png'), by: "you" }] });
  where.patch(8, { pictures: [{ path: path.join(where.dir, "pictures", '"><script>alert(1)</script>.png'), by: "you" }] });
  const hostile = (await ask(dashboard, "/")).body;
  assert.doesNotMatch(hostile, /<script>alert/);
  assert.doesNotMatch(hostile, /src="[^"]*[\\:][^"]*"[^>]*alt=|<img\b[^>]*src="[A-Za-z]:/, "never a file path");
  assert.match(text(cardOf(hostile, 13)), /▣ 1/);
});
