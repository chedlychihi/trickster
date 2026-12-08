// The text of `trickster story status` (docs/specs/status-and-tracks.md value 3 and 12): the model as Markdown, the same for the
// terminal, status.md and a hook's context. Shown: 8 steps, 8 rows a table, 8 needs; over `max` the Merged titles go first, then the
// In flight table becomes a count, then a hard clip on a line boundary. Tests: test/status-view.test.js.
const SHOWN = 8;
const MORE = "(trickster story status --json)";

const table = (head, rows) => [head, "--- | ---", ...rows];
const idOf = (row) => `#${row.id} (${row.title})`;

/** The lines of the model; `titles`: the Merged line keeps its titles; `count`: the In flight table is one count line */
function linesOf(model, { titles = true, count = false } = {}) {
  const { phase, goal, noTrack, needs, unverified } = model;
  const out = [phase.name ? `**${phase.name}.** ${phase.goal}`.trimEnd() : "**No plan set.**"];
  if (noTrack.merged.length) {
    const shown = noTrack.merged.slice(0, 4).map((one) => (titles ? idOf(one) : `#${one.id}`));
    out.push(`Merged: ${shown.join(", ")}${noTrack.merged.length > 4 ? ` +${noTrack.merged.length - 4}` : ""}`);
  }
  if (!phase.name) out.push("", "No goal set (trickster story batch set)");
  else {
    const open = goal.steps.filter((step) => !step.done);
    const folded = goal.steps.length > SHOWN ? goal.steps.length - open.length : 0; // over 8 steps the done ones fold first
    const shown = (folded ? open : goal.steps).slice(0, SHOWN);
    out.push("", `## ${goal.title}: ${goal.left} steps left`);
    out.push(...(shown.length ? table("Step | State", shown.map((step) => `${step.text} | ${step.state.text}`)) : ["- Nothing."]));
    if (open.length < goal.steps.length) out.push(`${goal.steps.length - open.length} done`);
    if (open.length > shown.length) out.push(`+${open.length - shown.length} more ${MORE}`);
  }
  out.push("", "No tracks (trickster story track add)");
  if (noTrack.rows.length) {
    if (count) out.push(`In flight: ${noTrack.rows.length} stories (trickster story status)`);
    else {
      out.push("", "## In flight", ...table("Story | State", noTrack.rows.slice(0, SHOWN).map((row) => `${idOf(row)} | ${row.state.text}`)));
      if (noTrack.rows.length > SHOWN) out.push(`+${noTrack.rows.length - SHOWN} more ${MORE}`);
    }
  }
  if (noTrack.open && !model.since) out.push( // a --since view (the Away return) prints no backlog count (value 25)
`Not started or filed: ${noTrack.open} open stories (trickster story list)`);
  out.push("", "## Needs you", ...(needs.length ? needs.slice(0, SHOWN).map((one) => `- ${one.text}`) : ["- Nothing."]));
  if (needs.length > SHOWN) out.push(`- +${needs.length - SHOWN} more ${MORE}`);
  out.push("", `Not verified: ${unverified.length ? unverified.join("; ") : "nothing; every source was read."}`);
  return out;
}

/** The text; `max`: the most characters (a hook's context), else all of it */
function statusText(model, { max = Infinity } = {}) {
  const fits = (lines) => lines.join("\n").length <= max;
  for (const options of [{}, { titles: false }, { titles: false, count: true }]) {
    const lines = linesOf(model, options);
    if (fits(lines)) return lines.join("\n");
  }
  const lines = linesOf(model); // still over: a hard clip of the whole text, on a line boundary
  const tail = (kept) => `+${lines.length - kept} lines (trickster story status)`;
  let kept = lines.length;
  while (kept > 0 && !fits([...lines.slice(0, kept), tail(kept)])) kept -= 1;
  return [...lines.slice(0, kept), tail(kept)].join("\n");
}

module.exports = { statusText };
