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
  const page = await get(await serve(t, where.main));
  assert.match(text(card(page, 6)), /^#6\b.*Feature/, "the kind capitalised (#85 B3)");
  assert.match(text(card(page, 6)), /v1/, "the milestone chip");
  assert.match(text(card(page, 4)), /ui/, "the work tag");
  assert.match(text(card(page, 5)), /☑ 1\/2/);
  assert.match(text(card(page, 6)), /builder/);
  assert.match(text(card(page, 6)), /Edit scripts\/search\.js · 10 min/, "doing · n min");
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

test("card: the PR links to github.com when origin names it, else stays text; Flat cards carry the parent chip, titles no [main story] (#222)", async (t) => {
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
  assert.match(text(card(flat, 6)), /↑ #2 Search/);
  assert.doesNotMatch(text(card(flat, 6)), /\[Search\]/);
});

test("Needs you: rows with kind, text, unblocks and their buttons, ordered by unblocks then id; escaped; empty line", async (t) => {
  const where = board3(t);
  where.add({ title: "Waits for tax", after: 11 });
  where.add({ title: "Db", needs: "Blocker: db is down" });
  where.patch(12, { needs: `Q ${HOSTILE}` });
  const dashboard = await serve(t, where.main);
  const block = part(await get(dashboard), "needs-you");
  const rows = elements(block, '<div\\b[^>]*\\bdata-need="', "div");
  assert.deepEqual(rows.map((row) => attr(row, "data-need")), ["11", "8", "9", "12", "28"], "unblocks high to low, then id");
  const by = Object.fromEntries(rows.map((row) => [attr(row, "data-need"), row]));
  assert.equal(attr(by[11], "data-kind"), "question");
  assert.equal(attr(by[28], "data-kind"), "blocker");
  assert.equal(attr(by[8], "data-kind"), "look");
  assert.equal(attr(by[9], "data-kind"), "merge");
  assert.equal(attr(by[11], "data-unblocks"), "1");
  assert.match(text(by[11]), /Which tax rule applies\? unblocks 1/);
  assert.match(text(by[8]), /Your look: Admin review/);
  assert.match(text(by[9]), /Waiting merge: Release notes, PR #40/);
  assert.match(text(by[11]), /Open.*Answer/);
  assert.match(text(by[8]), /Look/);
  assert.doesNotMatch(text(by[8]), /Answer/);
  assert.doesNotMatch(block, /<script>alert/);
  assert.match(text(block), /Needs you · 5/);
  const quiet = board3(t);
  quiet.patch(11, { needs: null }); quiet.patch(8, { stage: "building" }); quiet.patch(9, { stage: "building" });
  const empty = await serve(t, quiet.main);
  // board3 keeps Inbox items, so #283's Sweep row still waits on you: no story row, no empty line
  const quietBlock = part(await get(empty), "needs-you");
  assert.equal(elements(quietBlock, '<div\\b[^>]*\\bdata-need="', "div").length, 0);
  assert.match(text(quietBlock), /Sweep:/);
  assert.doesNotMatch(text(quietBlock), /Nothing waits on you/);
  assert.match(await get(empty), /<title>Board · trickster<\/title>/, "no (0)");
});

test("Inbox strip: the count leaves out snoozed, stale first, 5 rows then Show all, four exits, Inbox empty", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const strip = part(await get(dashboard), "inbox");
  const rows = elements(strip, '<div\\b[^>]*\\bdata-inbox-item="', "div");
  assert.deepEqual(rows.map((row) => attr(row, "data-inbox-item")), ["22", "24", "25", "26"], "oldest touched first; the snoozed one is no row");
  assert.match(text(strip), /Inbox · 4 · 1 stale/);
  assert.match(text(strip), /1 snoozed/);
  assert.match(text(rows[0]), /stale/);
  assert.match(text(rows[0]), /40 d/);
  assert.doesNotMatch(text(rows[1]), /stale/);
  for (const exit of ["Accept", "Duplicate", "Decline", "Snooze"]) assert.match(text(rows[0]), new RegExp(exit));
  for (const title of ["Six", "Seven", "Eight"]) where.add({ title, stage: "inbox" }, "you");
  const many = part(await get(dashboard), "inbox");
  assert.equal(elements(many, '<div\\b[^>]*\\bdata-inbox-item="', "div").length, 5);
  assert.equal(attr(first(many, '<a\\b[^>]*href="\\?col=inbox"', "a"), "href"), "?col=inbox");
  assert.match(text(many), /Show all 7/);
  assert.equal(elements(part(await get(dashboard, "?col=inbox"), "inbox"), '<div\\b[^>]*\\bdata-inbox-item="', "div").length, 7);
  const bare = board3(t);
  for (const id of [22, 23, 24, 25, 26]) bare.patch(id, { stage: "done" });
  assert.match(text(part(await get(await serve(t, bare.main)), "inbox")), /Inbox empty/);
});

test("column heads: hint titles, the WIP hint over and at the limit, an empty column", async (t) => {
  const where = board3(t, { config: { dashboard: { wip: { building: 1, checks: 1 } } } });
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);
  assert.equal(attr(colhead(page, "todo"), "title"), "Waiting for its spec, in your order.");
  assert.equal(attr(colhead(page, "spec"), "title"), "Spec agreed; its failing tests are being written.");
  assert.equal(attr(colhead(page, "merge"), "title"), "Approved; waiting for its merge.");
  const count = (id) => text(first(colhead(page, id), "<a\\b[^>]*\\bdata-column-filter\\b", "a"));
  assert.equal(count("todo"), "4");
  assert.equal(count("building"), "3/1", "over the limit");
  assert.match(colhead(page, "building"), /title="Limit 1: finish one before starting another"/);
  assert.equal(count("checks"), "1/1", "at the limit");
  assert.doesNotMatch(colhead(page, "checks"), /Limit 1: finish one/);
  assert.equal(attr(first(colhead(page, "todo"), "<a\\b[^>]*\\bdata-column-filter\\b", "a"), "href"), "?col=todo");
  const narrow = await get(dashboard, "?main=3");
  assert.equal(text(first(colhead(narrow, "todo"), "<a\\b[^>]*\\bdata-column-filter\\b", "a")), "0", "a column with no card");
});

test("After merge: each resolution's trail, day groups per sort, Show older, the empty line", async (t) => {
  const dashboard = await serve(t, board3(t).main);
  const page = await get(dashboard);
  const after = section(page, "after-merge");
  const done = (id) => text(first(after, `<article\\b[^>]*\\bdata-done-story="${id}"`, "article"));
  assert.match(done(16), /Shipped one.*Done in.*#33/);
  assert.match(done(17), /Moved to #4/);
  assert.match(done(18), /Duplicate of #4/);
  assert.match(done(19), /Won't do: Not needed/);
  assert.match(first(after, '<article\\b[^>]*\\bdata-done-story="19"', "article"), /&lt;script&gt;/, "the reason is escaped");
  assert.doesNotMatch(after, /<script>alert/);
  assert.match(done(20), new RegExp(`Done ${dayLabel(Date.now() - 4 * DAY)}`), "an older story without a resolution");
  assert.match(text(after), /Done · last 7 days\s*5/);
  assert.doesNotMatch(after, /data-done-story="21"/);
  assert.deepEqual(orderOf(after, [16, 17, 18, 19, 20]), [20, 19, 17, 18, 16], "# ↑: oldest day left, cards by number");
  const hrefs = elements(after, "<a\\b[^>]*href=\"\\?[^\"]*sort=", "a").map((link) => attr(link, "href"));
  assert.ok(hrefs.some((href) => /sort=num-desc/.test(href)) && hrefs.some((href) => /sort=newest/.test(href)), hrefs.join());
  assert.deepEqual(orderOf(section(await get(dashboard, "?sort=num-desc"), "after-merge"), [16, 17, 18, 19, 20]), [20, 19, 18, 17, 16]);
  assert.deepEqual(orderOf(section(await get(dashboard, "?sort=newest"), "after-merge"), [16, 17, 18, 19, 20]), [16, 18, 17, 19, 20], "newest day left, newest done first");
  assert.match(text(after), /Show older/);
  const older = section(await get(dashboard, "?older=1"), "after-merge");
  assert.match(older, /data-done-story="21"/);
  assert.doesNotMatch(text(older), /Show older/);
  assert.match(text(section(await get(dashboard, "?main=2"), "after-merge")), /Nothing finished in 7 days/);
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
  where.patch(15, { stage: "todo", resolution: undefined });
  const empty = section(await get(dashboard), "hold-line", "details");
  assert.doesNotMatch(empty.slice(0, empty.indexOf(">")), /\bopen\b/, "folded at 0");
  assert.match(text(empty), /On hold · 0/);
  assert.equal(attr(first(empty, '<a\\b[^>]*href="\\?col=hold"', "a"), "href"), "?col=hold");
});

test("column heads: dashboard.stageHints overrides a stage's hint", async (t) => {
  const where = board3(t, { config: { dashboard: { wip: { building: 1, checks: 1 }, stageHints: { merge: "Ours: merges wait here" } } } });
  const page = await get(await serve(t, where.main));
  assert.equal(attr(colhead(page, "merge"), "title"), "Ours: merges wait here");
  assert.equal(attr(colhead(page, "todo"), "title"), "Waiting for its spec, in your order.", "the others keep the default");
});
