// The three projects of the tiles journey (test/dashboard/plan-panel-tiles.test.js, #1096): things that wait, one story for each drift gap,
// and a stretch with stories that joined and finished.
const fs = require("node:fs");
const path = require("node:path");
const { patch, ago, legacyMove, board, serve, keyed, openPage } = require("./new-board-sample");
const { placeAll } = require("./dashboard-live");
const { bare, make, finish, openStretch, planFile, writePlan, openPlan, track, DAY } = require("./plan-panel-sample");

/** Adds a story to a stored track (made when missing) */
function intoTrack(where, id, story) {
  const plan = planFile(where);
  const found = plan.tracks.find((one) => one.id === id || one.name === id);
  if (found) found.stories.push(story); else plan.tracks.push(track(id, "General", [story]));
  writePlan(where, plan);
}

const LONG_ASK = `${"Which of the two indexes should the search page read from when both are fresh, ".repeat(2)}and why that one?`;
/** A long question, a look, a red check, two proposals on one story and one on another; no gap */
function waitingSample(t) {
  const where = bare(t, { check: true });
  finish(where, 4);
  const look = make(where, "Look thing"), two = make(where, "Two proposals"), one = make(where, "One proposal");
  legacyMove(where.store, look, "look", { branch: "feature/a-look", pr: 13 });
  const proposal = (text) => ({ at: ago(1000), by: "claude", type: "proposal", text });
  patch(where, two, { log: [proposal("first"), proposal("second")] });
  patch(where, one, { log: [proposal("only")] });
  patch(where, 2, { needs: LONG_ASK });
  placeAll(where);
  return { where, look, two, one, full: (where.store.read().items.find((item) => item.id === 2)).title };
}

/** One story for each drift gap: outside the batch, merged and not done, without a description. No question, no look */
function driftSample(t, { twice = false } = {}) {
  const where = bare(t);
  patch(where, 2, { needs: null });
  for (const id of [2, 3, 4]) finish(where, id, { at: ago(10 * DAY) });
  const merged = make(where, "Merged story"), bareOne = make(where, "Wordless story");
  legacyMove(where.store, merged, "merge", { pr: 90, branch: "feature/a-merged" });
  const second = twice ? make(where, "Merged too") : null;
  if (twice) legacyMove(where.store, second, "merge", { pr: 91, branch: "feature/a-merged-too" });
  placeAll(where);
  const view = path.join(where.dir, "view.json"), seen = JSON.parse(fs.readFileSync(view, "utf8"));
  fs.writeFileSync(view, JSON.stringify({ ...seen, at: new Date().toISOString(), prs: { ...seen.prs, 90: { state: "MERGED", branch: "feature/a-merged" }, 91: { state: "MERGED", branch: "feature/a-merged-too" } } }));
  patch(where, bareOne, { details: "" });
  const outside = make(where, "Outside story");
  intoTrack(where, "Shop", outside);
  legacyMove(where.store, outside, "tests");
  return { where, merged, second, bareOne, outside };
}

const NAME = (word, n) => `${word} ${String(n).padStart(2, "0")}`;
const at = (minutes) => ago(minutes * 60000);
/** 13 finished stories that joined (one of them twice), one that left again; 13 finished since the start (12 with a PR),
 *  one finished before it, one dropped and one moved */
function batchSample(t) {
  const where = bare(t);
  const first = make(where, "In from the start");
  const changes = [], joined = [];
  const change = (id, why, minutes) => changes.push({ id, why, at: at(minutes) });
  for (let n = 1; n <= 13; n += 1) {
    const id = make(where, `${NAME("Detour", n)}, in full`, { short: NAME("Detour", n) });
    joined.push(id);
    change(id, `why ${NAME("number", n)}`, 1000 - n * 10);
  }
  change(joined[1], "the second reason", 1); // Detour 02 again: now the newest
  make(where, "Left again", { short: "Left again" }); // below the line: no detour
  for (let n = 1; n <= 13; n += 1) {
    const id = make(where, `${NAME("Finished", n)}, in full`, { short: NAME("Finished", n) });
    finish(where, id, { at: at(300 - n * 10), ...(n === 13 ? {} : { pr: 600 + n }) });
  }
  for (const [title, how, when] of [["Dropped story", { kind: "wont-do" }, at(5)], ["Moved story", { kind: "moved" }, at(5)], ["Old finish", { pr: 599 }, at(5000)]]) {
    finish(where, make(where, title, { short: title }), { ...how, at: when });
  }
  openStretch(where, [first, ...joined], { joined: changes });
  for (const id of joined) finish(where, id, { at: at(30) }); // only a finished one is a detour (#965)
  return { where };
}

/** `done` finished stories and `detours` that joined and finished, all since the line was set */
function shortSample(t, { done, detours }) {
  const where = bare(t);
  patch(where, 2, { needs: null });
  const first = make(where, "In from the start");
  const joined = Array.from({ length: detours }, (_, n) => make(where, NAME("Detour", n)));
  const rest = Array.from({ length: done }, (_, n) => make(where, NAME("Finished", n)));
  openStretch(where, [first, ...joined], { joined: joined.map((id) => ({ id, why: "urgent", at: at(60) })) });
  for (const id of [...joined, ...rest]) finish(where, id, { at: at(30) });
  return { where };
}

const tile = (page, name) => page.$(`[data-list="${name}"]`);
/** The open Plan with its Needs you tile */
async function panel(t, where, options) {
  const dashboard = await serve(t, where.main);
  const page = options ? await openPage(t, dashboard, "/new", { storage: keyed(), ...options }) : await board(t, dashboard);
  await page.until(() => page.$('[data-strip="plan"] summary'), 6000, "a Plan row that opens");
  openPlan(page);
  await page.until(() => tile(page, "needs"), 6000, 'the list [data-list="needs"] in the open Plan');
  return { dashboard, page };
}
module.exports = { intoTrack, waitingSample, driftSample, batchSample, shortSample, panel, LONG_ASK, NAME };
