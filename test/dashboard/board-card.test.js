// #483: the Board's one story card (docs/specs/dashboard-plan.md "Board (part 2)", docs/rules/dashboard-look.md "Card",
// target docs/specs/pictures/dashboard-plan-1.png; keep-list rows 6, 7, 15, 51, 68). Read by data-* and visible text only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, byAttr, oneByAttr, attr, text } = require("../helpers/board3");

const T = { timeout: 120000 };
const pageOf = async (t, where) => { const answer = await ask(await serve(t, where.main), "/old"); assert.equal(answer.status, 200); return answer.body; };
const card = (page, id) => oneByAttr(page, "data-story", String(id));
const status = (page, id) => oneByAttr(card(page, id), "data-card-status");
const item = (where, id) => where.store.read().items.find((one) => one.id === id);

test("card: id pill with its stage and the main story, title, description, then agent and PR, and kind and route icons on the time line", T, async (t) => {
  const where = board3(t);
  where.patch(6, { details: "Search over every product name", route: { path: "risky" } });

  const page = await pageOf(t, where);

  const six = card(page, 6);
  assert.match(text(six), /^#6 #2 Search Search box Search over every product name 0\/1 builder #31 (just now|\d+ min ago)/);
  assert.equal(attr(oneByAttr(six, "data-ui", "id-pill"), "data-stage"), "building");
  assert.equal(attr(oneByAttr(six, "data-main-label"), "title"), "Search");
  assert.equal(text(oneByAttr(status(page, 6), "data-agent-chip")), "builder");
  assert.equal(attr(oneByAttr(status(page, 6), "data-ui", "pr-link"), "data-status"), "amber");
  assert.equal(attr(oneByAttr(status(page, 6), "data-route-chip"), "data-icon"), "risk");
  assert.equal(attr(oneByAttr(status(page, 6), "data-kind-chip"), "data-icon"), "spark");
  const foot = oneByAttr(status(page, 6), "data-card-foot");
  assert.deepEqual(byAttr(foot, "role", "img").map((one) => [attr(one, "aria-label"), attr(one, "title"), text(one)]), [["feature", "feature", ""], ["risky", "risky", ""]]);
  assert.equal(byAttr(foot, "data-card-time").length, 1, "on the time's line");
  assert.equal(byAttr(foot, "data-agent-chip").length, 0);
  const time = oneByAttr(status(page, 6), "data-card-time");
  assert.deepEqual([attr(time, "data-since"), attr(time, "data-as")], [item(where, 6).updatedAt, "ago"]);
});

test("card: with no agent, PR or check there is no chip row", T, async (t) => {
  const four = card(await pageOf(t, board3(t)), 4);

  assert.equal(byAttr(four, "data-card-chips").length, 0);
  assert.equal(byAttr(four, "data-card-foot").length, 1);
});

test("card: a Next story is the same card, with its description", T, async (t) => {
  const where = board3(t);
  where.patch(4, { details: "Sum the lines" });

  const four = card(await pageOf(t, where), 4);

  assert.equal(text(oneByAttr(four, "data-card-desc")), "Sum the lines");
  assert.equal(attr(oneByAttr(four, "data-ui", "id-pill"), "data-stage"), "todo");
  assert.equal(byAttr(four, "data-card-time").length, 1);
});

test("card: no main name for a story with none or one that is its own parent (rows 15, 51)", T, async (t) => {
  const where = board3(t);
  where.patch(7, { parent: 7 });

  const page = await pageOf(t, where);

  assert.equal(byAttr(card(page, 7), "data-main-label").length, 0, "its own parent");
  assert.equal(byAttr(card(page, 12), "data-main-label").length, 0, "no main");
});

test("card: milestone, tag, size, steps, pictures, needs-you and the agent's last tool stay off it", T, async (t) => {
  const where = board3(t);
  where.patch(5, { size: "XL", tag: "backend", pictures: [{ path: "a.png" }] });

  const page = await pageOf(t, where);

  assert.doesNotMatch(text(card(page, 5).replace(/<span class="peek-body"[\s\S]*<\/a>$/, "")), /\bv1\b|backend|\bXL\b|\d\/\d|▣|Card field/);
  assert.equal(byAttr(card(page, 11), "data-you-badge").length, 0);
  assert.doesNotMatch(text(card(page, 6)), /Edit search\.js/);
  assert.equal(byAttr(card(page, 9), "data-state-pill").length, 0);
});

test("card: a story with sub-stories shows their bar and count, past 12 the rest as +n more (row 15)", T, async (t) => {
  const where = board3(t);
  for (let n = 0; n < 13; n++) where.patch(where.add({ title: `Piece ${n}`, kind: "chore" }), { parent: 7 });

  const page = await pageOf(t, where);

  const bar = oneByAttr(card(page, 7), "data-card-subs");
  assert.equal(text(bar), "+1 more 0/13");
  assert.equal((bar.match(/<i /g) || []).length, 12);
  assert.equal(text(oneByAttr(card(page, 6), "data-card-subs")), "0/1");
  assert.equal(byAttr(card(page, 4), "data-card-subs").length, 0);
});

test("card: a story with a check and no PR names the check's result on the status line", T, async (t) => {
  const where = board3(t);
  where.record("7000-red", { at: new Date().toISOString(), pid: 1, branch: "fix/a-14-stalled", story: 14, lanes: [{ name: "unit", status: "red", seconds: 3 }] });

  const page = await pageOf(t, where);

  const check = oneByAttr(status(page, 14), "data-check");
  assert.deepEqual([attr(check, "data-check"), text(check)], ["failed", "check failed"]);
  assert.equal(byAttr(status(page, 7), "data-check").length, 0, "with a PR the PR chip carries the check");
});

test("card: a parked story says until when", T, async (t) => {
  const page = await pageOf(t, board3(t));

  assert.match(text(status(page, 15)), /Parked until 2099-01-01/);
});

test("card: the changed mark sits hidden on the status line and the card is a focusable link (rows 6, 7)", T, async (t) => {
  const six = card(await pageOf(t, board3(t)), 6);

  const mark = oneByAttr(oneByAttr(six, "data-card-status"), "data-card-changed");
  assert.match(mark, /^<span[^>]*\shidden[\s>]/);
  assert.match(six, /^<a\b/);
  assert.equal(attr(six, "href"), "/story/6");
});

test("card: its in-place peek keeps the open steps, the pictures and Your look's two verbs (row 68)", T, async (t) => {
  const where = board3(t);
  where.patch(8, { pictures: [{ path: "before.png" }, { path: "after.png" }] });

  const page = await pageOf(t, where);

  assert.match(text(oneByAttr(card(page, 5), "data-peek-body")), /Card field/);
  const look = oneByAttr(card(page, 8), "data-peek-body");
  assert.deepEqual(byAttr(look, "data-src").map((one) => attr(one, "data-src")), ["/api/pictures/before.png", "/api/pictures/after.png"]);
  assert.deepEqual(byAttr(look, "data-look").map((one) => attr(one, "data-look")), ["ok", "changes"]);
  assert.equal(byAttr(card(page, 8), "data-look").length, 2);
});

test("a card's chip icons point at drawings the page holds once, outside every swapped part", T, async (t) => {
  const page = await pageOf(t, board3(t));
  const used = [...card(page, 6).matchAll(/<use href="#([\w-]+)"/g)].map((one) => one[1]);
  assert.ok(used.includes("ico-spark"), "the kind icon");
  assert.ok(used.includes("glyph-building"), "the stage glyph");
  const sprite = oneByAttr(page, "data-icon-sprite");
  for (const id of used) assert.equal(page.split(`<symbol id="${id}"`).length - 1, 1, id);
  assert.equal(byAttr(sprite, "data-part").length, 0);
  assert.ok(page.indexOf("data-icon-sprite") > page.indexOf("</main></div>"), "after the page's own content");
});
