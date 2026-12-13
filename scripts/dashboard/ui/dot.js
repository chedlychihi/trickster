// The dot component (#406 part 4): one status dot for lanes, checks and PRs; unknown status draws faint.
const { esc } = require("../html");

// The lane glyphs and colours also feed run-rows.
const DEFS = {
  green: ["✓", "green", true, "done"], red: ["✕", "red", true, "failed"],
  amber: ["●", "amber", true, "waiting"], faint: ["○", "faint", false, "waiting"],
  running: ["●", "amber", true, "running"], waiting: ["○", "faint", false, "waiting"],
  stopped: ["■", "faint", false, "failed"], skipped: ["✓", "green", true, "done"],
};
const STATUSES = Object.freeze(Object.fromEntries(require("./kinds.json").dot.statuses.map((status) => { const [glyph, colour, filled, state] = DEFS[status]; return [status, Object.freeze({ glyph, colour, filled, state })]; }))); // the names: the one list of kinds

function dot({ status, title = "" } = {}) {
  const known = typeof status === "string" && Object.hasOwn(STATUSES, status) ? status : "faint";
  return `<span class="ui-dot" data-ui="dot" data-status="${known}" data-glyph="${STATUSES[known].glyph}" title="${esc(title)}"></span>`;
}

module.exports = { dot, STATUSES };
