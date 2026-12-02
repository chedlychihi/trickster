// Dashboard part 3 (docs/specs/dashboard-part3.md, "Test plan" 5-7 and the Needs you and Inbox strip values): the card,
// the column heads, After merge, On hold, Needs you and the Inbox strip, over the fixture of helpers/board3.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, part, elements, first, attr, text, dayLabel, DAY, HOSTILE } = require("./helpers/board3");

const get = async (dashboard, query = "") => { const answer = await ask(dashboard, `/${query}`); assert.equal(answer.status, 200, query); return answer.body; };
const card = (page, id) => first(page, `<a\\b[^>]*\\bdata-story="${id}"`, "a");
const colhead = (page, id) => first(page, `<div\\b(?=[^>]*\\bclass="[^"]*\\bch\\b)(?=[^>]*\\bdata-column="${id}")`, "div");
const section = (page, cls, tag = "section") => first(page, `<${tag}\\b[^>]*class="[^"]*\\b${cls}\\b`, tag);
const orderOf = (html, ids) => ids.map((id) => [id, html.indexOf(`data-done-story="${id}"`)]).filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1]).map(([id]) => id);
const origin = (where, url) => where.git("remote", "add", "origin", url);

test("card: id pill and kind, Codex, you, milestone and work tag, steps, agent, check dots, the changed stamp", async (t) => {
  const where = board3(t);
  where.patch(5, { steps: where.store.read().items.find((one) => one.id === 5).steps.map((step, index) => ({ ...step, done: index === 0 })) });
  where.move(5, "building", { branch: "feature/a-5-pay" }); // a To do story is a one-line row: the steps count is on the rich card of a story in work
  const page = await get(await serve(t, where.main));
  // rewritten for #342 (final-board, 7r C with B's labels): the kind label first, the id in the meta line
  assert.match(text(card(page, 6)), /^Search Feature\b.*builder\b.*#6\b/, "the main chip, the kind capitalised, then the foot: agent chip, id (#355: main, kind, route; the agent in the foot)");
  assert.match(text(card(page, 6)), /v1/, "the milestone chip");
  assert.match(text(card(page, 4)), /ui/, "the work tag");
  assert.match(text(card(page, 5)), /☑ 1\/2/);
  assert.match(text(card(page, 6)), /builder/);
  assert.match(text(card(page, 6)), /Edit search\.js · 10 min/, "doing (cut to its file name) · n min");
  assert.match(card(page, 6), /✓/);
  assert.match(card(page, 6), /●/, "a running lane");
  assert.match(card(page, 7), /✕/, "a red lane");
  assert.match(text(card(page, 12)), /· Codex/);
  assert.doesNotMatch(text(card(page, 6)), /Codex/);
  assert.match(text(card(page, 11)), /\byou\b/, "needs you");
  assert.doesNotMatch(text(card(page, 4)), /\byou\b/);
  assert.equal(attr(card(page, 4), "data-updated"), where.store.read().items.find((one) => one.id === 4).updatedAt);
  assert.match(card(page, 14), /title="No change for 24 h"/, "stalled");
  assert.doesNotMatch(card(page, 4), /No change for 24 h|Over its estimate/);
  assert.match(card(page, 12), /title="Codex work"/, "the whole title in title");
});

test("card: the PR links to github.com when origin names it, else stays text; Flat cards carry the main label, titles no [main story] (#222, #342)", async (t) => {
  const github = board3(t);
  origin(github, "https://github.com/acme/shop.git");
  // A github.com origin makes the server read the open PRs (#237): the fake gh answers, never the real one
  const before = { TRICKSTER_GH: process.env.TRICKSTER_GH, FAKE_GH_FILE: process.env.FAKE_GH_FILE };
  Object.assign(process.env, { TRICKSTER_GH: require("node:path").join(__dirname, "helpers", "fake-gh.js"), FAKE_GH_FILE: require("node:path").join(github.dir, "prs.json") });
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const linked = await get(await serve(t, github.main));
  assert.match(card(linked, 6), /href="https:\/\/github\.com\/acme\/shop\/pull\/31"/);
  assert.match(text(card(linked, 6)), /PR #31/);
  const elsewhere = board3(t);
  origin(elsewhere, "https://git.example.org/acme/shop.git");
  const plain = await get(await serve(t, elsewhere.main));
  assert.match(text(card(plain, 6)), /PR #31/);
  assert.doesNotMatch(card(plain, 6), /\/pull\/31/);
  const flat = await get(await serve(t, elsewhere.main), "?group=off");
  assert.match(card(flat, 4), /title="Cart total"/);
  assert.match(card(flat, 6), /data-main-label title="Search">Search</, "the main story's short label (#342)");
  assert.doesNotMatch(text(card(flat, 6)), /\[Search\]/);
});

test("On hold: folded line with the count link and the parked date; drawn at 0 too (#238)", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const hold = section(await get(dashboard), "hold-line", "details");
  assert.doesNotMatch(hold.slice(0, hold.indexOf(">")), /\bopen\b/);
  assert.match(text(hold), /On hold · 1/);
  assert.equal(attr(first(hold, '<a\\b[^>]*href="\\?col=hold"', "a"), "href"), "?col=hold");
  assert.match(text(hold), /Parked story/);
  assert.match(text(hold), /Parked until.*2099/);
  assert.match(section(await get(dashboard, "?col=hold"), "hold-line", "details").slice(0, 200), /\bopen\b/);
  where.move(15, "todo");
  where.patch(15, { resolution: undefined });
  const empty = section(await get(dashboard), "hold-line", "details");
  assert.doesNotMatch(empty.slice(0, empty.indexOf(">")), /\bopen\b/, "folded at 0");
  assert.match(text(empty), /On hold · 0/);
  assert.equal(attr(first(empty, '<a\\b[^>]*href="\\?col=hold"', "a"), "href"), "?col=hold");
});
