// Journey board-cards (docs/features/board.md; #965). Part 8. Hooks: board-sections-sample.js.
const test = require("node:test"), fs = require("node:fs"), path = require("node:path");
const assert = require("node:assert/strict");
const { world, github, pr, ago, lib, words, open, need, section, press, point, live, pictured, stripOf, EVIL } = require("../helpers/board-sections-sample");
const { legacyMove } = require("../helpers/stage-moves");

const card = (page, id) => need(page, `[data-card="${id}"]`);
const red = [{ name: "unit", status: "green", seconds: 1 }, { name: "docs", status: "red", seconds: 1 }];
const agent = (id, quiet, role = "builder") => ({ role, job: `#${id} x`, since: ago(20), doingAt: ago(quiet), agentId: `${role}-${id}-${quiet}` });
const building = (w, name, more = {}) => {
  const id = w.add(name), branch = `feature/a-${id}`, sha = w.branch(branch);
  w.move(id, "building", { branch });
  if (more.check) w.check(name, { branch, story: id, sha, lanes: more.check });
  return id;
};

test("part 8: blue while worked on, red over blue, amber only when every agent is quiet", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const moving = building(w, "moving"), failed = building(w, "failed", { check: red }), quiet = building(w, "quiet"), half = building(w, "half"), still = building(w, "still");
  w.agents([agent(moving, 0), agent(failed, 0), agent(quiet, 14), agent(half, 14), agent(half, 0, "test-writer")]);
  const page = await open(t, await w.server());
  await page.until(() => card(page, failed).getAttribute("data-tone") === "red", 6000, "the red card");
  assert.deepEqual([moving, quiet, half, still].map((id) => card(page, id).getAttribute("data-tone")), ["work", "quiet", "work", null]);
  assert.match(words(card(page, quiet)), /quiet for 14 min/);
  assert.match(words(card(page, failed)), /1 of 2 failed: docs/);
});

test("part 8: in Merge, only a passed check says passed: waits for your merge, or merge is queued with no '!'", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const make = (number) => { const id = w.add(`pr ${number}`); w.move(id, "merge", { branch: `feature/${number}`, pr: number }); return id; };
  const passed = make(71), queued = make(72), unread = make(73), running = make(74);
  github(t, w, [pr(71, "feature/71", [["unit", "SUCCESS"]]), pr(72, "feature/72", [["unit", "SUCCESS"]]), pr(74, "feature/74", [["unit", ""]])]);
  fs.mkdirSync(path.join(w.main, ".git", "trickster"), { recursive: true }); fs.writeFileSync(path.join(w.main, ".git", "trickster", "merge"), JSON.stringify({ pid: process.pid, prs: "#72", startedAt: ago(0) })); // a running merge
  const page = await open(t, await w.server());
  await page.untilAdvancing(() => words(card(page, passed)).includes("Passed, waits for your merge"), 40, "the passed card"); // GitHub's answer may come after the first read; the page reads on its own clock
  assert.match(words(card(page, queued)), /Passed, merge is queued/);
  assert.doesNotMatch(words(card(page, queued)), /waits for your?\b|!/);
  assert.ok(!page.$(`[data-need="${queued}"]`), "nothing to do: no entry in Needs you");
  assert.doesNotMatch(words(card(page, unread)), /passed/i, "GitHub gave no answer: never passed");
  assert.doesNotMatch(words(card(page, running)), /Passed, waits/);
});

test("part 8: a story on hold says why: the open story it waits for first, else its reason, else that none was given", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const blocker = w.add("The blocker"), after = w.add("waits"), reason = w.add("has a reason"), none = w.add("silent");
  w.patch(after, { after: [{ id: blocker }], hold: { reason: "not this", at: ago(1) } });
  w.patch(reason, { hold: { reason: `${EVIL} until spring`, at: ago(1) } });
  w.patch(none, { hold: { at: ago(1) }, steps: [{ id: 1, text: "one", type: "task", done: false }] });
  const page = await open(t, await w.server());
  await page.until(() => words(card(page, after)).includes(`Waits for #${blocker}: The blocker`), 6000, "the wait");
  assert.ok(words(card(page, reason)).includes(`${EVIL} until spring`), "a reason is text");
  assert.ok(!page.$("img"));
  assert.match(words(card(page, none)), /On hold, no reason given/);
  assert.doesNotMatch(words(card(page, none)), /of 1 step/, "on hold: no steps row");
});

test("part 8: a story with no data is its title, its number and 'No track', with no empty rows", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Smallest");
  const page = await open(t, await w.server());
  await page.until(() => words(card(page, id)).includes("No track"), 6000, "No track");
  for (const part of ["picture", "agent", "check", "hold", "steps", "parts", "need"]) assert.ok(!card(page, id).querySelector(`[data-card-${part}]`), part);
});

test("part 8: a question shows as a small '!' whose words say what is asked", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Asks");
  w.patch(id, { needs: "Which colour?" });
  const page = await open(t, await w.server());
  await page.until(() => card(page, id).querySelector("[data-card-need]"), 6000, "the sign");
  const sign = card(page, id).querySelector("[data-card-need]");
  assert.match(sign.getAttribute("title"), /Which colour\?/);
  assert.ok(!card(page, id).getAttribute("data-tone"), "never the card's edge");
});

const step = (id, text, done = false) => ({ id, text, type: "task", done });
const parts = (card) => card.querySelector("[data-card-parts]");

test("part 8: steps that are all parts are one row with the bar and the next part; with other steps both rows stand", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const only = w.add("only parts"), mixed = w.add("mixed"), finished = w.add("parts done");
  w.patch(only, { steps: [step(1, "Part 1: the frame", true), step(2, "Part 2: the shield")] });
  w.patch(mixed, { steps: [step(1, "Part 1: the frame", true), step(2, "Part 2: the shield"), step(3, "write docs")] });
  w.patch(finished, { steps: [step(1, "Part 1: the frame", true)] });
  const page = await open(t, await w.server());
  await page.until(() => parts(card(page, only)), 6000, "the Parts row");
  assert.match(words(parts(card(page, only))), /Parts 1 of 2 done/);
  assert.match(words(card(page, only)), /the shield/);
  assert.ok(!card(page, only).querySelector("[data-card-steps]"), "nothing is said twice");
  assert.match(words(card(page, mixed).querySelector("[data-card-steps]")), /1 of 3 steps/);
  assert.match(words(parts(card(page, mixed))), /Parts 1 of 2 done/);
  assert.ok(!parts(card(page, finished)), "no open part: no Parts row");
  assert.match(words(card(page, finished).querySelector("[data-card-steps]")), /1 of 1 step/);
});

test("part 8: the Parts row opens one row a part, and they stay open over a live update", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const big = w.add("Big one"), other = w.add("Other");
  w.patch(big, { steps: [step(1, "Part 1: the frame", true), step(2, "Part 2: the shield")] });
  const page = await open(t, await w.server());
  await page.until(() => parts(card(page, big)), 6000, "the Parts row");
  assert.ok(!page.$("[data-part-row]"));
  parts(card(page, big)).click();
  await page.until(() => page.$$("[data-part-row]").length === 2, 6000, "the opened part rows");
  assert.deepEqual(page.$$("[data-part-row]").map(words), ["the frame", "the shield"]);
  w.patch(other, { short: "Other, renamed" });
  await page.until(() => words(card(page, other)).includes("Other, renamed"), 6000, "the live update");
  assert.equal(page.$$("[data-part-row]").length, 2);
});

test("part 8: in Merge, open steps and unanswered lows are said on the card and in Now, with no '!' and no entry in Needs you", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const make = (number, open, low) => {
    const id = w.add(`pr ${number}`);
    w.move(id, "merge", { branch: `feature/${number}`, pr: number });
    if (open) w.patch(id, { steps: Array.from({ length: open }, (_, at) => step(at + 1, `left ${at}`)) });
    if (low) w.fact(id, "low", { file: "a.js", text: "a small thing", sha: "a".repeat(40) }, 3);
    return id;
  };
  const steps = make(81, 2), low = make(82, 0, true), both = make(83, 2, true), specs = make(84, 1), clear = make(85);
  const green = [["unit", "SUCCESS"]];
  github(t, w, [81, 82, 83, 85].map((n) => pr(n, `feature/${n}`, green, ["a.js"])).concat(pr(84, "feature/84", green, ["docs/specs/a.md"])));
  const page = await open(t, await w.server());
  await page.untilAdvancing(() => words(card(page, steps)).includes("Passed, 2 steps still open"), 40, "the open steps");
  assert.match(words(card(page, low)), /Passed, 1 low unanswered/);
  assert.match(words(card(page, both)), /Passed, 2 steps still open, 1 low unanswered/);
  assert.ok(card(page, steps).querySelector("[data-card-steps]"), "the steps row stays");
  for (const id of [steps, low, both]) {
    assert.ok(!card(page, id).querySelector("[data-card-need]"));
    assert.ok(!page.$(`[data-need="${id}"]`));
  }
  for (const id of [specs, clear]) assert.match(words(card(page, id)), /Passed, waits for your merge/, "only specs: its steps are not waited for");
  assert.ok(page.$(`[data-need="${clear}"]`), "and that one is in Needs you");
  await section(page, "plan", `[data-list="now"] [data-line="${steps}"]`);
  assert.doesNotMatch(words(need(page, `[data-list="now"] [data-line="${steps}"]`)), /waits for you/i);
});

test("part 8: the facts line and the picture: PR and 'security', 'Spec not agreed yet', when the tests were written, the newest picture of how many", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const risky = w.add("risky"), spec = w.add("spec"), tests = w.add("tests"), pictured = w.add("pictured");
  w.move(risky, "checks", { branch: "feature/r", pr: 91 });
  w.patch(risky, { route: { path: "risky", why: "touches the secret scan" } });
  w.fact(spec, "agent-started", { role: "spec-reviewer" });
  legacyMove(w.store, tests, "tests", { branch: "feature/t" }, { at: new Date(Date.now() - 15 * 60000) });
  w.patch(pictured, { pictures: [{ path: "a.png", label: "old drawing", at: ago(60) }, { path: "b.png", label: "new drawing", at: ago(5) }] });
  for (const name of ["a", "b"]) w.write(`pictures/${name}.png`, "x");
  const page = await open(t, await w.server());
  await page.until(() => words(card(page, risky)).includes("PR 91"), 6000, "the facts");
  assert.match(words(card(page, risky)), /PR 91 · security/);
  assert.match(words(card(page, spec)), /Spec not agreed yet/);
  assert.match(words(card(page, tests)), /Tests written 15 min ago/);
  const picture = card(page, pictured).querySelector("[data-card-picture]");
  assert.match(words(picture), /new drawing.*1 of 2|1 of 2.*new drawing/);
  assert.doesNotMatch(words(card(page, pictured)), /security|Spec not agreed|Tests written/);
});

test("part 8: a hold's day ends its reason, and an agent on a held story turns it blue and brings the steps back", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const until = w.add("until a day"), ask = w.add("asked again"), worked = w.add("held, worked on");
  const { plusDays, dayOf, offsetOf } = lib("story", "waits.js");
  const day = plusDays(dayOf(Date.now(), offsetOf(Date.now())), 9);
  const said = `${Number(day.slice(8))} ${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[Number(day.slice(5, 7)) - 1]}`;
  w.patch(until, { hold: { reason: "the release", until: day, at: ago(1) } });
  w.patch(ask, { hold: { reason: "a choice", ask: day, at: ago(1) } });
  w.patch(worked, { hold: { reason: "later", at: ago(1) }, steps: [step(1, "one")] });
  w.agents([agent(worked, 0)]);
  const page = await open(t, await w.server());
  await page.until(() => words(card(page, until)).includes(`until ${said}`), 6000, "the day");
  assert.ok(words(card(page, ask)).includes(`ask again ${said}`), words(card(page, ask)));
  assert.equal(card(page, worked).getAttribute("data-tone"), "work");
  assert.match(words(card(page, worked)), /later/);
  assert.match(words(card(page, worked)), /0 of 1 step/);
});

test("part 8: a live change draws only its own card", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const one = w.add("one"), two = w.add("two");
  const page = await open(t, await w.server());
  await page.until(() => words(card(page, one)).includes("No track"), 6000, "the cards");
  const other = card(page, two);
  page.doc.log.length = 0;
  w.patch(one, { short: "one, renamed" });
  await page.until(() => words(card(page, one)).includes("one, renamed"), 6000, "the new title");
  assert.equal(page.touched(other), false);
});

test("#1346 C: the card's title is its one link, and under the pointer it has the eye, with no words", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Reachable");
  w.line([id]);
  const page = await open(t, await w.server());
  await page.until(() => words(card(page, id)).includes("Next"), 6000, "the place");
  assert.equal(card(page, id).querySelectorAll(`a[href="/story/${id}"]`).length, 1);
  point(page, card(page, id));
  press(page, card(page, id), "Shift"); // any redraw
  await page.until(() => card(page, id).querySelector('button[title="Quick view (right click)"]'), 6000, "the eye");
  assert.doesNotMatch(words(card(page, id)), /Space|Right click/);
});

test("a card's pictures: the arrows move and stop at the ends, a click opens the picture window and not the story, Esc gives the focus back, an unreadable one says so", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = pictured(w);
  const page = await open(t, await w.server());
  const { strip, at, arrow } = stripOf(page, id);
  const inView = () => strip().querySelectorAll("img").find((one) => one.getAttribute("src").includes("b.png"));
  await at(1);
  assert.ok(strip().querySelectorAll("img").length <= 2, "only the picture in view and its neighbour are loaded");
  for (const [way, n] of [["Previous", 1], ["Next", 2], ["Next", 3], ["Next", 3], ["Previous", 2]]) { arrow(way); await at(n); }
  const img = inView(), opener = img?.closest("button") || img;
  assert.ok(img, "the picture in view");
  opener.focus();
  img.click(); // not the card's link: the window opens
  await page.until(() => live(page, "[data-picture-window]"), 6000, "the picture window");
  const shown = live(page, "[data-picture-window]");
  for (const said of [/b drawing/, /2 of 3/]) assert.match(words(shown), said);
  assert.ok(!card(page, id).contains(shown), "over the board, not in the card");
  assert.ok(!page.$("[data-story-window]"), "the story stays closed");
  press(page, shown, "Escape");
  await page.until(() => !live(page, "[data-picture-window]"), 6000, "closed");
  assert.ok(card(page, id).contains(page.doc.activeElement), "the focus is back");
  inView().dispatchEvent(new page.doc.defaultView.Event("error"));
  await page.until(() => words(strip()).includes("Could not read the picture"), 6000, "the place says so");
  arrow("Next");
  await at(3);
});

test("part 8: the drawn Plan and the card of one story say the same stage, steps, parts and place", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const big = w.add("Big one"), busy = w.add("Busy");
  w.patch(big, { steps: [{ id: 1, text: "first", type: "task", done: true }, { id: 2, text: "Part 2: the frame", type: "task", done: false }, { id: 3, text: "last", type: "task", done: false }] });
  w.track("Speed", big, busy);
  w.line([big, busy]);
  w.move(busy, "checks", { branch: "feature/busy" });
  const page = await open(t, await w.server());
  await section(page, "plan", `[data-list="next"] [data-line="${big}"]`);
  const line = words(need(page, `[data-list="next"] [data-line="${big}"]`)), card = words(need(page, `[data-card="${big}"]`));
  assert.match(line, /1 of 3 steps.*0 of 1 part/);
  assert.match(card, /1 of 3 steps/);
  assert.match(card, /Parts 0 of 1 done/);
  assert.match(card, /Speed/);
  assert.match(card, /Next/, "place 1 is Next on the card too");
  assert.match(words(need(page, `[data-list="now"] [data-line="${busy}"]`)), /Checks, stage 4 of 6/);
  assert.ok(page.$(`[data-column="checks"] [data-card="${busy}"]`), "and its card stands in Checks");
});

test("part 8: the story window's Edit has no 'Bigger story', and 'Not doing' with open steps names today's command", { timeout: 120000 }, async (t) => {
  const H = require("../helpers/new-story-window");
  const { where } = H.sample(t);
  H.patch(where, 1, { steps: [{ id: 1, text: "left", type: "task", done: false }] });
  const page = await H.windowOf(t, await H.serve(t, where.main), 1);
  await H.click(page, '[data-control="edit"]');
  const form = await H.shown(page, '[data-form="edit"]');
  assert.ok(form.querySelector('[data-field="kind"]'), "the form is there");
  assert.ok(!form.querySelector('[data-field="milestone"]'));
  await H.click(page, '[data-control="move"]');
  await H.click(page, '[data-control="not-doing"]');
  const dialog = await H.shown(page, "[data-confirm-dialog]");
  assert.match(words(dialog), /story end 1 dropped --why/);
  assert.doesNotMatch(words(dialog), /story resolve/);
});
