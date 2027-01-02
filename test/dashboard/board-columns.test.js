// Journey board-columns (docs/features/board.md, #965). Part 7. Hooks: board-sections-sample.js, and:
// an idea is a line [data-idea="<id>"]; the stage line is nav[aria-label="Stages"] with one button a stage, named by aria-label.
const { openPage } = require("../helpers/new-page");
const test = require("node:test");
const fs = require("node:fs"), path = require("node:path");
const assert = require("node:assert/strict");
const { world, github, pr, ago, words, stateOf, open, need, point, cards, lib } = require("../helpers/board-sections-sample");

const column = (page, id) => need(page, `[data-column="${id}"]`);
const head = (page, id) => words(column(page, id).querySelector("[data-column-head]"));
const many = (w, count, name = "story") => Array.from({ length: count }, (_, i) => w.add(`${name} ${i}`));
const scrolled = (page) => page.doc.scrolledTo?.closest("[data-column]")?.getAttribute("data-column");
/** The joined column as drawn: a section line is its name, a card or an idea its id */
const drawn = (page) => column(page, "todo").querySelectorAll(".gl, [data-card], [data-idea]").map((el) => { const id = el.getAttribute("data-card") ?? el.getAttribute("data-idea"); return id ? Number(id) : words(el).replace(/\s*\d+$/, ""); });
const agent = (id, quiet = 0) => ({ role: "builder", job: `#${id} x`, since: ago(20), doingAt: ago(quiet), agentId: `a${id}` });
const building = (w, name) => { const id = w.add(name); w.move(id, "building", { branch: `feature/a-${id}` }); return id; };
const redRun = (w, id) => {
  const branch = `feature/a-${id}`, sha = w.branch(branch);
  w.check(`red-${id}`, { branch, story: id, sha, lanes: [{ name: "unit", status: "red", seconds: 1 }] });
};
const SIGN_OFF = [{ kind: "fact", name: "signed-off" }, { kind: "stage", name: "Sign-off", after: "tests", endsWith: "signed-off" }];

test("part 7: 20 cards first, 20 more as the list's end comes into view, with no request; a shorter list draws what is left and a filter starts at 20", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = many(w, 45);
  for (const id of ids) w.move(id, "tests", { branch: `feature/t-${id}` }); // To do cuts its sections at 5 (#1271): a stage column pages
  for (const id of ids.slice(0, 25)) w.patch(id, { route: { path: "risky", why: "x" } });
  const page = await open(t, await w.server());
  await page.until(() => column(page, "tests").querySelector("[data-list-foot]"), 6000, "the column's footer");
  assert.equal(cards(page, "tests").length, 20);
  assert.match(words(column(page, "tests").querySelector("[data-list-foot]")), /\d+ more/);
  const reads = () => page.requests.filter((one) => one.path.startsWith("/api/") && one.path !== "/api/events").length;
  const before = reads();
  page.see(column(page, "tests"));
  await page.until(() => cards(page, "tests").length === 40, 6000, "40 cards");
  page.see(column(page, "tests"));
  await page.until(() => cards(page, "tests").length === 45, 6000, "45 cards");
  assert.equal(reads(), before);
  need(page, '[data-filter="risky"]').click();
  await page.until(() => cards(page, "tests").length === 20 && head(page, "tests").includes("25"), 6000, "20 of the 25 risky");
  need(page, '[data-filter="risky"]').click();
  for (const id of ids.slice(0, 30)) w.finish(id);
  await page.until(() => cards(page, "tests").length === 15, 6000, "the 15 left");
  assert.ok(!column(page, "tests").querySelector("[data-list-foot]"));
});

test("To do cuts a section of stories at 5 until opened, its footer counts the folded ones, and an old limit setting shows no number", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: { dashboard: { wip: { todo: 40 } } } });
  const ids = many(w, 13);
  w.track("Speed", ...ids);
  const page = await open(t, await w.server());
  await page.until(() => cards(page, "todo").length === 11, 6000, "Next's 6, never one row hidden, and 5 of Later");
  const more = () => column(page, "todo").querySelector("[data-section-more] button");
  assert.match(words(more()), /^2 more/);
  assert.match(words(column(page, "todo").querySelector("[data-list-foot]")), /^2 more/);
  assert.doesNotMatch(words(column(page, "todo")), /of 40/, "the column limit is gone (#1493)");
  more().click();
  await page.until(() => cards(page, "todo").length === 13, 6000, "all of Later");
  assert.match(words(more()), /^Show less/);
  more().click();
  await page.until(() => cards(page, "todo").length === 11, 6000, "cut again");
});

test("part 7: the columns open on the last stage that moves, a waiting merge counting, once; with nothing moving at the left", { timeout: 120000 }, async (t) => {
  const still = world(t);
  still.add("plain");
  building(still, "nobody on it");
  const quiet = await open(t, await still.server());
  await quiet.until(() => quiet.$('[data-column="todo"]'), 6000, "the first column");
  assert.ok([undefined, "todo"].includes(scrolled(quiet)), `opens at the left, not on ${scrolled(quiet)}`);

  const w = world(t);
  const busy = building(w, "busy"), waits = w.add("waits for its merge"), other = w.add("other");
  w.move(waits, "merge", { branch: "feature/m", pr: 31 });
  w.agents([agent(busy)]);
  const page = await open(t, await w.server());
  await page.until(() => scrolled(page) === "merge", 6000, "the merge column in view");
  page.doc.scrolledTo = undefined;
  w.patch(other, { short: "other, renamed" });
  await page.until(() => words(column(page, "todo")).includes("other, renamed"), 6000, "the live update");
  assert.ok(!page.doc.scrolledTo, "after that only the owner moves it");
});

test("part 7: to do and ideas are one column, sections in order, a planned story on hold under Next, the head counting each", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const [one, two, held, below, loose, parked, idea] = ["one", "two", "held", "below", "loose", "parked", "an idea"].map((name) => w.add(name));
  for (const id of [held, parked]) w.patch(id, { hold: { reason: "later", at: ago(1) } });
  w.patch(idea, { inbox: true });
  w.track("Speed", one, two, held, below, parked);
  w.line([one, two, held]);
  const page = await open(t, await w.server());
  await page.until(() => page.$('[data-column="todo"] [data-group]'), 6000, "the groups");
  await page.until(() => page.$("[data-idea]"), 6000, "the idea");
  assert.deepEqual(drawn(page), ["Next in the plan", one, two, held, "Not in a track", loose, "Later", below, "On hold", parked, "New today", idea]);
  assert.match(head(page, "todo"), /^To do and ideas\s*7/);
  assert.match(head(page, "todo"), /3 next, 1 on hold, 1 new today/);
  assert.ok(!page.$('[data-column="inbox"]'));
});

test("part 7: without a line the places run over all of To do, under 'Next'; one section alone keeps its line", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = many(w, 8);
  w.track("Speed", ...ids);
  const page = await open(t, await w.server());
  await page.until(() => page.$('[data-column="todo"] [data-group]'), 6000, "the groups");
  assert.deepEqual(drawn(page), ["Next", ...ids.slice(0, 6), "Later", ...ids.slice(6)]);
  for (const id of ids.slice(6)) w.finish(id);
  await page.until(() => cards(page, "todo").length === 6, 6000, "six left");
  assert.deepEqual(drawn(page), ["Next", ...ids.slice(0, 6)]);
});

test("part 7: ideas stand in the joined column by age, newest first, without the word in front; a snoozed one is out until its day or its story moves", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const idea = (title, days, more) => { const id = w.add(title); w.patch(id, { inbox: true, addedAt: ago(days * 1440 + 1), ...more }); return id; };
  const { plusDays, dayOf, offsetOf } = lib("story", "waits.js");
  const day = (n) => plusDays(dayOf(Date.now(), offsetOf(Date.now())), n);
  const old = idea("old one", 30), week = idea("[Board] this week's", 3), fresh = idea("today's", 0);
  const sleeping = idea("sleeping", 2, { snoozeUntil: day(9) }), due = idea("due again", 9, { snoozeUntil: day(-1) }), onStory = idea("waits for a story", 20, { snoozeOn: 999 });
  const page = await open(t, await w.server());
  const ideas = () => page.$$('[data-column="todo"] [data-idea]').map((el) => Number(el.getAttribute("data-idea")));
  await page.until(() => ideas().length, 6000, "the ideas");
  assert.deepEqual(ideas(), [fresh, week, due, old]);
  assert.match(words(column(page, "todo")), /New today.*today's.*This week.*this week's.*Older.*due again.*old one/);
  assert.doesNotMatch(words(column(page, "todo")), /\[Board\]|sleeping|waits for a story/);
  assert.match(head(page, "todo"), /1 new today/);
  w.patch(onStory, { snoozeOn: undefined }); // what the sync does when that story moved
  await page.until(() => ideas().includes(onStory), 6000, "the woken idea");
  assert.equal(ideas().includes(sleeping), false);
});

test("part 7: a stage is ordered red, quiet, at work, still, on hold, and its head counts what moves", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const [held, still, work, quiet, red, second] = ["held", "still", "work", "quiet", "red", "still too"].map((name) => building(w, name));
  w.patch(held, { hold: { reason: "later", at: ago(1) } });
  redRun(w, red);
  w.agents([agent(work), agent(quiet, 14)]);
  const todo = w.add("alone, on hold");
  w.patch(todo, { hold: { reason: "later", at: ago(1) } });
  const page = await open(t, await w.server());
  await page.until(() => cards(page, "building").join() === [red, quiet, work, still, second, held].join(), 6000, "the order");
  assert.match(head(page, "building"), /1 red, 1 quiet, 1 at work/);
  assert.match(head(page, "todo"), /1 on hold/);
  assert.ok(!page.$('[data-column="agreed"]'));
  assert.ok(!page.$('[data-fold="hold"]'), "a story on hold stands in its stage, in no list beside the columns");
  assert.doesNotMatch(words(page.doc.body), /Group by|Bigger story/);
});

test("part 7: the new order waits while the pointer is in the column, then applies", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const first = building(w, "first"), last = building(w, "last");
  const page = await open(t, await w.server());
  await page.until(() => head(page, "building").includes("Nobody on it"), 6000, "the still column");
  const card = need(page, `[data-card="${first}"]`);
  point(page, card);
  point(page, column(page, "building"));
  w.agents([agent(last)]);
  await page.untilAdvancing(() => need(page, `[data-card="${last}"]`).getAttribute("data-tone") === "work", 40, "the agent");
  assert.deepEqual(cards(page, "building"), [first, last]);
  for (const el of [card, column(page, "building")]) for (const type of ["pointerout", "pointerleave", "mouseleave"]) el.dispatchEvent(new page.doc.defaultView.Event(type, { bubbles: type === "pointerout" }));
  await page.until(() => cards(page, "building").join() === [last, first].join(), 6000, "the new order");
});

test("part 7: Merge says it waits for you only without open steps; queued it says so; a stage of holds says 'All on hold'", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const make = (number) => { const id = w.add(`pr ${number}`); w.move(id, "merge", { branch: `feature/${number}`, pr: number }); return id; };
  const id = make(41), held = building(w, "held");
  w.patch(held, { hold: { reason: "later", at: ago(1) } });
  github(t, w, [pr(41, "feature/41", [["unit", "SUCCESS"]], ["a.js"])]);
  const page = await open(t, await w.server());
  await page.until(() => head(page, "merge").includes("Waits for you"), 6000, "Waits for you");
  assert.match(head(page, "building"), /All on hold/);
  w.patch(id, { steps: [{ id: 1, text: "one", type: "task", done: false }] });
  await page.untilAdvancing(() => !head(page, "merge").includes("Waits for you"), 40, "an open step");
  assert.match(head(page, "merge"), /Nobody on it/);
  w.patch(id, { steps: [] });
  fs.mkdirSync(path.join(w.main, ".git", "trickster"), { recursive: true }); fs.writeFileSync(path.join(w.main, ".git", "trickster", "merge"), JSON.stringify({ pid: process.pid, prs: "#41", startedAt: ago(0) })); // a running merge
  await page.untilAdvancing(() => head(page, "merge").includes("Merge is queued"), 40, "queued");
  assert.doesNotMatch(head(page, "merge"), /Waits for you/);
});

test("part 7: the stage line names each stage with its count and brings its column; an empty stage is its own slim column", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const [red, two] = ["red", "two"].map((name) => { const id = w.add(name); w.move(id, "checks", { branch: `feature/a-${id}` }); return id; });
  redRun(w, red);
  assert.ok(two);
  w.patch(w.add("an idea"), { inbox: true });
  w.add("to do");
  const dashboard = await w.server();
  const state = await stateOf(dashboard);
  assert.equal(state.columns[0].id, "inbox");
  assert.deepEqual([state.placed, state.plan.todo], [undefined, undefined], "the page places cards by `views`");
  const page = await open(t, dashboard);
  const stage = (label) => page.$$('nav[aria-label="Stages"] button').find((el) => String(el.getAttribute("aria-label")).startsWith(`${label},`));
  await page.until(() => stage("Checks")?.getAttribute("aria-label") === "Checks, 2 stories, 1 red", 6000, "the stage line");
  assert.match(stage("Tests").getAttribute("aria-label"), /^Tests, 0 stories/);
  stage("Spec").click();
  await page.until(() => scrolled(page) === "spec", 6000, "the Spec column in view");
  assert.ok(column(page, "tests").querySelector("[data-column-head]"));
  assert.ok(column(page, "look").querySelector("[data-column-head]"));
  assert.ok(!page.$("[data-rail]"));
  assert.match(stage("To do").getAttribute("aria-label"), /^To do, 2 stories/, "one stage for the column");
  assert.ok(!stage("Idea"));
});

test("part 7: a project's own stage has its column and its button in the stage line, and an old limit setting shows no number", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: { extensions: SIGN_OFF, dashboard: { wip: { "ext-sign-off": 5 } } } });
  const ids = many(w, 3, "to sign");
  for (const id of ids) w.move(id, "building", { branch: `feature/s-${id}` });
  const dashboard = await w.server();
  const own = (await stateOf(dashboard)).columns.find((one) => one.extension);
  assert.ok(own, "fixture: the project's column");
  const page = await open(t, dashboard);
  await page.until(() => page.$('nav[aria-label="Stages"]'), 6000, "the stage line");
  await page.until(() => head(page, own.id).includes("3"), 6000, "the count");
  assert.doesNotMatch(head(page, own.id), /of 5/, "the column limit is gone (#1493)");
  assert.ok(page.$$('nav[aria-label="Stages"] button').some((el) => String(el.getAttribute("aria-label")).startsWith("Sign-off, 3 stories")));
});

test("part 7: a stage whose name is cut drops the number beside its sign, which still says it", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = building(w, "busy");
  w.agents([agent(id)]);
  const page = await open(t, await w.server());
  const stage = () => page.$$('nav[aria-label="Stages"] button').find((el) => el.querySelector(".ksg"));
  await page.until(() => stage(), 6000, "a stage with a sign");
  assert.equal(stage().querySelector(".ksg").getAttribute("title"), "1 at work");
  assert.ok(!stage().hasAttribute("data-tight"), "a name with room keeps the number");
  const name = stage().querySelector("b");
  Object.assign(name, { scrollWidth: 60, clientWidth: 40 });
  page.fire("resize");
  await page.until(() => stage().hasAttribute("data-tight"), 4000, "the cut name");
  name.scrollWidth = 40;
  page.fire("resize");
  await page.until(() => !stage().hasAttribute("data-tight"), 4000, "the number back");
});

test("before the first data the page has the Board's form: six closed section rows, the stage line, columns", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const page = await openPage(t, await w.server(), "/new", { hold: { "/api/state": new Promise(() => {}) } });
  await page.until(() => page.$("[data-skeleton]"), 6000, "the grey page");
  assert.deepEqual(page.$$("[data-skeleton] .sections > .s4").map(words), ["Needs you", "Checks", "Agents", "Plan", "Done", "Reports"]);
  assert.ok(page.$("[data-skeleton] .kboard .way"), "the stage line");
  assert.ok(page.$$("[data-skeleton] .krow > .kc").length > 0, "columns of the Board's own class");
});
