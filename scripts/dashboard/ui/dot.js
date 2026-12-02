// The dot component (#406 part 4): one status dot for lanes, checks and PRs; unknown status draws faint.
const { esc } = require("../html");

// The lane glyphs and colours also feed run-rows and the In flight graph.
const STATUSES = Object.freeze(Object.fromEntries(Object.entries({
  green: ["✓", "green", true, "done"], red: ["✕", "red", true, "failed"],
  amber: ["●", "amber", true, "waiting"], faint: ["○", "faint", false, "waiting"],
  running: ["●", "amber", true, "running"], waiting: ["○", "faint", false, "waiting"],
  stopped: ["■", "faint", false, "failed"], skipped: ["✓", "green", true, "done"],
}).map(([status, [glyph, colour, filled, state]]) => [status, Object.freeze({ glyph, colour, filled, state })])));

function dot({ status, title = "" } = {}) {
  const known = typeof status === "string" && Object.hasOwn(STATUSES, status) ? status : "faint";
  return `<span class="ui-dot" data-ui="dot" data-status="${known}" data-glyph="${STATUSES[known].glyph}" title="${esc(title)}"></span>`;
}

module.exports = { dot, STATUSES };
