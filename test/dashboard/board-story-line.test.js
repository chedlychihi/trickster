// Journey board-story-line (docs/specs/board-lists.md "Story line", #965). Parts 2, 3, 4 and 6 (the name says which): one link a line to
// /story/<id> in every section, buttons keep their own action, and no link without a story.
const { world, open, need, section, words, ago, line, building, red, running, links, oneLink, lines, quietly } = require("../helpers/board-live-sample");
const { openPage } = require("../helpers/new-page");
const test = require("node:test");
const assert = require("node:assert/strict");

test("part 2: a Needs you row links its story once and its button opens the answers in place; a red run of main is a line with no link", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const asks = w.add("Which way?");
  w.patch(asks, { needs: "Left or right?" });
  red(w, "main-red", "main");
  const page = await open(t, await w.server());
  await section(page, "needs", `[data-line="${asks}"]`);
  const el = oneLink(page, '[data-section="needs"]', asks);
  const button = el.querySelectorAll("button").find((one) => /Answer/.test(words(one)));
  assert.ok(button, "an Answer button on the line");
  assert.equal(button.closest("a"), null, "the button is not inside the link");
  button.click();
  await page.until(() => page.$(`[data-section="needs"] [data-need="${asks}"] [data-answer-text]`), 4000, "the answer field under the row");
  assert.equal(page.url(), "/new", "the button did not open the story");
  assert.deepEqual(links(need(page, '[data-section="needs"] [data-line=""]')), []);
});

test("part 3: a check row links its story once; a red run of main is no link", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const busy = building(w, "Being checked", "feature/busy");
  running(w, "busy", "feature/busy", { story: busy });
  red(w, "main-red", "main");
  const page = await open(t, await w.server());
  await section(page, "checks", "[data-check]");
  oneLink(page, '[data-section="checks"]', busy);
  assert.deepEqual(links(need(page, '[data-section="checks"] [data-line=""]')), []);
});

test("part 4: an agent's card links its story once and its Copy lies outside the link; an agent without a story is no link", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const busy = w.add("Being built"), job = w.add("By Codex");
  w.agents([{ role: "builder", job: `#${busy} x`, since: ago(5), doingAt: ago(0), agentId: "a1" }, { role: "docs-checker", job: "monthly docs", since: ago(3), doingAt: ago(0), agentId: "a2" }]);
  w.write(`codex/${job}.json`, { id: job, branch: "feature/c", worktree: "wt", state: "done", changed: true, finishedAt: ago(26), files: { names: ["a.js"], total: 1 } });
  const page = await open(t, await w.server());
  await section(page, "agents", "[data-agent]");
  oneLink(page, '[data-section="agents"]', busy);
  const card = oneLink(page, '[data-section="agents"]', job);
  card.querySelector('[aria-expanded="false"]').click();
  const copy = card.querySelectorAll("button").find((one) => /Copy/.test(words(one)) || /Copy/.test(one.getAttribute("title") || one.getAttribute("aria-label") || ""));
  assert.ok(copy, "a Copy button on the finished job");
  assert.equal(copy.closest("a"), null);
  const bare = page.$$('[data-section="agents"] [data-agent]').find((el) => words(el).includes("monthly docs"));
  assert.ok(bare, "the agent without a story shows its job");
  assert.deepEqual(links(bare), []);
});

test("part 6: every line of the Plan's lists links its story once", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const busy = building(w, "Now story", "feature/now"), next = w.add("Next story"), done = w.add("Done story"), side = w.add("Detour story"), bare = w.add("Merged story");
  line(w, [busy, next, done, side, bare]);
  w.patch(next, { details: "" }); // Drift's row
  w.finish(done);
  w.finish(side);
  w.patch(side, { joined: { at: ago(30), why: "urgent" } });
  w.patch(bare, { link: { branch: "feature/merged", pr: 70 } });
  w.view({ ...w.store.read().view, prs: { 70: { state: "MERGED", mergedAt: ago(20) } }, branches: { "feature/now": { head: "a".repeat(40), ahead: 1 } } });
  const page = await open(t, await w.server());
  await section(page, "plan", `[data-list="done"] [data-line="${done}"]`);
  for (const [list, id] of [["now", busy], ["next", next], ["done", done], ["detours", side], ["done", bare], ["drift", next]]) oneLink(page, `[data-list="${list}"]`, id);
  const copy = need(page, '[data-list="drift"]').querySelectorAll("button");
  assert.ok(copy.length, "Drift has its copy button");
  assert.ok(copy.every((one) => !one.closest("a")));
});

test("part 6: a quiet agent says so in Now and stands before the one at work; the Codex row of Needs you says how many files", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: quietly(3) });
  const busy = w.add("At work"), silent = w.add("Silent"), codex = w.add("Codex done");
  w.agents([[busy, ago(0)], [silent, ago(14)]].map(([id, doingAt]) => ({ role: "builder", job: `#${id} x`, since: ago(20), doingAt, agentId: `a${id}` })));
  w.write(`codex/${codex}.json`, { id: codex, branch: "feature/c", worktree: "wt", state: "done", changed: true, finishedAt: ago(5), files: { names: ["a.js"], total: 5 } });
  const page = await open(t, await w.server());
  await section(page, "plan", '[data-list="now"]');
  assert.deepEqual(lines(page, "now").slice(0, 2), [silent, busy]);
  assert.match(words(need(page, `[data-list="now"] [data-line="${silent}"] .t-quiet`)), /^quiet for 14 min$/);
  assert.equal(page.$(`[data-list="now"] [data-line="${busy}"] .t-quiet`), null);
  assert.match(words(need(page, '[data-section="needs"]')), /Codex changed 5 files/);
});

test("part 6: a story line of the Plan's lists has a named button that copies the story's number", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const asks = w.add("Which way?"), busy = building(w, "Now story", "feature/now"), next = w.add("Next story"), done = w.add("Done story"), side = w.add("Detour story"), gap = w.add("Merged story");
  w.patch(asks, { needs: "Left or right?" });
  line(w, [asks, busy, next, done, side, gap]);
  w.patch(next, { details: "" }); // Drift's row
  w.finish(done);
  w.finish(side);
  w.patch(side, { joined: { at: ago(30), why: "urgent" } });
  w.patch(gap, { link: { branch: "feature/merged", pr: 70 } });
  w.view({ ...w.store.read().view, prs: { 70: { state: "MERGED", mergedAt: ago(20) } }, branches: { "feature/now": { head: "a".repeat(40), ahead: 1 } } });
  const copied = [];
  const page = await openPage(t, await w.server(), "/new", { clipboard: { writeText: async (text) => { copied.push(text); } } });
  await page.until(() => page.$("[data-columns]"), 6000, "the Board");
  await section(page, "plan", '[data-list="done"] [data-line]');
  for (const [list, id] of [["needs", asks], ["drift", next], ["done", gap], ["now", busy], ["next", next], ["done", done], ["detours", side]]) {
    const button = need(page, `[data-list="${list}"] [aria-label="Copy story number #${id}"]`);
    assert.equal(button.localName, "button");
    assert.equal(button.closest("a"), null, `${list}: not inside the link`);
    copied.length = 0;
    button.click();
    await page.until(() => copied.length, 4000, `${list}: the copy`);
    assert.deepEqual(copied, [`#${id}`]);
  }
  assert.equal(page.url(), "/new", "copying did not open the story");
});
