// The board sweep on the dashboard (docs/specs/board-sweep.md, "Shows in"): Needs you's Sweep row and the read-only
// /sweep page, both from story/sweep.js's result; every text escaped. Tests: test/journeys/sweep.test.js.
const { esc } = require("./html");
const { clip } = require("../story/text");
const { sweep, exitLine } = require("../story/sweep");
const { pathLine, shortName } = require("../story/planner");

const sweepOf = (state) => sweep(state.list, { now: state.now, facts: state.facts, session: state.session, config: state.config,
  clone: state.store?.clone?.() ?? null, kindOf: (id) => state.list.items.find((item) => item.id === id)?.kind || null });

/** Needs you's row without an id pill; "" when every count is 0 */
function sweepRow(state) {
  const { triage, rehome, quickWins } = sweepOf(state).counts;
  if (!triage && !rehome && !quickWins) return "";
  const text = `Sweep: ${triage} triage, ${rehome} re-home, ${quickWins} quick wins`;
  return `<div class="need" data-sweep-row><div class="row"><a class="ellipsis" href="/sweep">${esc(text)}</a><span class="grow"></span><a class="button" href="/sweep">Open</a></div></div>`;
}

const titleOf = (state, id) => shortName(state.list.items.find((item) => item.id === id)?.title);
const section = (name, count, lines) => `<section class="card" data-sweep="${esc(name)}"><h2>${esc(name)} <span class="faint">${count}</span></h2>${lines.length ? `<ul>${lines.map((line) => `<li>${line}</li>`).join("")}</ul>` : '<p class="empty">None</p>'}</section>`;
const story = (id) => `<a href="/story/${Number(id)}">#${Number(id)}</a>`;
const named = (state, id) => id === null || id === undefined ? "none" : `${story(id)} ${esc(titleOf(state, id))}`;
// The planner's three lanes (planner.js parallelNow), as `story plan --path` prints them
const parallel = (state, lanes) => [`you: ${named(state, lanes.you)}`, `agents: ${lanes.agents.map((id) => named(state, id)).join(", ") || "none"}`, `test-writer: ${named(state, lanes.testWriter)}`];

/** The /sweep page: Triage, Re-home, Quick wins, Path and Auto; no actions (the sweep is applied from the chat) */
function sweepPage(state) {
  const swept = sweepOf(state);
  return [
    section("Triage", swept.counts.triage, swept.triage.map((entry) => `${story(entry.id)} ${esc(titleOf(state, entry.id))} · ${entry.ageDays} d · ${esc(exitLine(entry))}`)),
    section("Re-home", swept.counts.rehome, swept.rehome.map((entry) => `${story(entry.id)}.${Number(entry.step)} ${esc(clip(entry.text))} · ${entry.ageDays} d · ${esc(exitLine(entry))}`)),
    section("Quick wins", swept.counts.quickWins, swept.quickWins.map((entry) => `${story(entry.id)} ${esc(shortName(entry.title))} · ${esc(entry.size)}${entry.unblocks.length ? ` · unblocks ${entry.unblocks.map(story).join(", ")}` : ""}${entry.apply ? ` · ${esc(exitLine(entry.apply))}` : ""}`)),
    section("Path", swept.path.path.length, swept.path.path.map((entry, at) => `${at + 1}. ${esc(pathLine(entry))}`)),
    section("Parallel now", "", parallel(state, swept.path.parallel)),
    section("Parked", swept.path.parked.length, swept.path.parked.map((id) => `${story(id)} ${esc(titleOf(state, id))}`)),
    section("Postponed", swept.path.postponed.length, swept.path.postponed.map((one) => esc(one.line))),
    section("Auto", swept.auto.length, swept.auto.map((entry) => `${story(entry.id)}.${Number(entry.step)} ${esc(clip(entry.text))}`)),
  ].join("");
}

module.exports = { sweepRow, sweepPage };
