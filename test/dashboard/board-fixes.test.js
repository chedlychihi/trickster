// Faults of the built board (.trickster/handoffs/965-ux-reviewer-built.md; #965). Hooks: board-sections-sample.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { world, github, pr, ago, words, stateOf, open, need, section, press, point } = require("../helpers/board-sections-sample");

const card = (page, id) => need(page, `[data-card="${id}"]`);
const column = (page, id) => need(page, `[data-column="${id}"]`);
const agent = (id) => ({ role: "builder", job: `#${id} x`, since: ago(20), doingAt: ago(0), agentId: `a${id}` });

test("a merge whose newest check is red waits for nobody: not in Needs you, no sign, no 'Waits for you' on the column or in Now", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("red pull request");
  w.move(id, "merge", { branch: "feature/91", pr: 91 });
  github(t, w, [pr(91, "feature/91", [["unit", "FAILURE"]], ["a.js"])]);
  const dashboard = await w.server();
  const page = await open(t, dashboard);
  await page.untilAdvancing(() => words(card(page, id)).includes("failed"), 40, "the red check");
  assert.ok(!(await stateOf(dashboard)).status.needsList.some((one) => one.id === id), "not in the needs list");
  assert.ok(!card(page, id).querySelector("[data-card-need]"), "no sign on the card");
  assert.doesNotMatch(words(column(page, "merge").querySelector("[data-column-head]")), /waits for you/i);
  await section(page, "plan", `[data-list="now"] [data-line="${id}"]`);
  assert.doesNotMatch(words(need(page, `[data-list="now"] [data-line="${id}"]`)), /waits for you/i);
});

test("a merge waits since its approval at the branch head; an approval of an older commit names no time", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const make = (number, sha) => {
    const id = w.add(`pr ${number}`), head = w.branch(`feature/${number}`);
    w.move(id, "merge", { branch: `feature/${number}`, pr: number });
    w.fact(id, "approved", { sha: sha || head }, 30);
    return id;
  };
  const current = make(92), old = make(93, "a".repeat(40));
  const list = (await stateOf(await w.server())).status.needsList;
  const of = (id) => list.find((one) => one.id === id && one.kind === "merge");
  assert.ok(Math.abs(Date.now() - 30 * 60000 - Date.parse(of(current).since)) < 10 * 60000, "since the approval");
  assert.ok(of(old) && !("since" in of(old)), "not known: left out");
});

test("the closed Needs you says a row's sentence and its wait as one sentence", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("screen to look at");
  w.move(id, "look", { branch: "feature/l", pr: 41 });
  w.fact(id, "look-asked", {}, 9);
  w.patch(id, { details: "The page is ready for you." });
  const page = await open(t, await w.server());
  await page.until(() => /waits \d/.test(words(page.$('[data-section="needs"] summary'))), 6000, "the wait");
  const said = words(need(page, '[data-section="needs"] summary'));
  assert.match(said, /The page is ready for you, waits \d+ min/);
});

test("Space on an idea opens Quick look with its whole text", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const long = "[Board] A very long idea whose title goes on well past the sixty letters a list keeps of it";
  const id = w.add("short", {});
  w.patch(id, { title: long, inbox: true, details: "First sentence. The second sentence is only in the whole text." });
  const page = await open(t, await w.server());
  await page.until(() => page.$(`[data-idea="${id}"]`), 6000, "the idea");
  const line = need(page, `[data-idea="${id}"]`);
  point(page, line);
  press(page, page.doc.body, " ");
  await page.until(() => words(page.$("[data-look]")).includes("only in the whole text"), 6000, "Quick look with the text");
  assert.ok(words(page.$("[data-look]")).includes("letters a list keeps of it"), "the whole title");
  press(page, page.$("[data-look]"), "Escape");
  await page.until(() => !page.$("[data-look]"), 6000, "closed");
});

test("an open Plan with no line set draws no stray number", { timeout: 120000 }, async (t) => {
  const w = world(t);
  w.add("plain");
  const page = await open(t, await w.server());
  await section(page, "plan", '[data-list="next"] [data-line]');
  await page.until(() => !page.$("[data-plan-skeleton]"), 6000, "the plan read");
  const body = need(page, '[data-section="plan"] .fold-body');
  assert.equal([...body.childNodes].filter((one) => one.nodeType === 3 && one.data.trim()).map((one) => one.data).join("|"), "");
});

test("a held story somebody works on carries its own stage's sign and word in Now", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("held but worked on");
  w.patch(id, { stage: "hold", hold: { reason: "later" } });
  w.agents([agent(id)]);
  const page = await open(t, await w.server());
  await section(page, "plan", `[data-list="now"] [data-line="${id}"]`);
  const row = need(page, `[data-list="now"] [data-line="${id}"]`).parentElement;
  assert.equal(row.querySelector(".now-sign use").getAttribute("href"), "#glyph-todo");
  assert.match(words(row.querySelector(".now-stage")), /To do/);
});

test("a card holds its whole title: the style cuts it, not the page", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const title = "Everything at once: the builder should rewrite trickster's configuration reading and writing";
  const id = w.add(title);
  const page = await open(t, await w.server());
  await page.until(() => page.$(`[data-card="${id}"]`), 6000, "the card");
  assert.equal(words(card(page, id).querySelector("[data-card-title]")), title);
});

test("over ten cards the column's bar leaves room for the cards that do not move", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = Array.from({ length: 12 }, (_, at) => w.add(`story ${at}`));
  w.agents([agent(ids[0])]);
  const page = await open(t, await w.server());
  await page.until(() => page.$('[data-column="todo"] .kb i'), 6000, "the bar");
  const bar = column(page, "todo").querySelector(".kb");
  assert.equal(bar.children.length, 2);
  assert.equal(bar.children[1].localName, "s");
  assert.match(String(bar.children[1].getAttribute("style") || bar.children[1].style.cssText || bar.children[1].style.flex), /11/);
});

test("the stage line frames the columns that stand whole, and only a cut edge fades", { timeout: 120000 }, async (t) => {
  const w = world(t);
  w.add("plain");
  const page = await open(t, await w.server());
  await page.until(() => page.$("[data-columns] [data-column]"), 6000, "columns");
  const row = need(page, "[data-columns]");
  const set = (el, values) => { for (const [name, value] of Object.entries(values)) Object.defineProperty(el, name, { configurable: true, writable: true, value }); };
  // the row stands 24 px into the page; its columns are 100 wide, 10 apart, and the first is scrolled away whole with its gap
  set(row, { offsetLeft: 24, scrollWidth: row.children.length * 110 - 10, clientWidth: 210, scrollLeft: 110 });
  [...row.children].forEach((el, at) => set(el, { offsetLeft: at * 110, offsetWidth: 100 }));
  row.dispatchEvent(new page.doc.defaultView.Event("scroll"));
  await page.until(() => page.$(".way .wf"), 6000, "the frame");
  const frame = need(page, ".way .wf"), share = 100 / row.children.length;
  assert.ok(Math.abs(parseFloat(frame.style.left) - share) < 0.01 || String(frame.getAttribute("style")).includes(`left: ${share}%`), "from the second column");
  assert.ok(!row.classList.contains("l"), "nothing is cut at the left");
  assert.ok(!row.classList.contains("r") || row.children.length > 3, "a whole column at the right edge");
});
