// The text of `trickster story status` (value 3 and 12): the model as Markdown, the same for the
// terminal, status.md and a hook's context. Shown: 12 steps, 8 rows a table, 8 needs; over `max` the Merged titles go first, then the
// track tables from the last, then the In flight table becomes a count, then a hard clip on a line boundary. Tests: test/story/status-view.test.js.
const SHOWN = 8, STEPS = 12; // the steps table shows 12 open steps (#981)
const MORE = "(trickster story status --json)";

const table = (head, rows) => [head, "--- | ---", ...rows.flat()];
/** A row, and under it the workflow map's line when the story is in flight (#874: `next[id]`, none when the text is cut short) */
const row = (next, id, text) => [text, ...(next[id] ? [`  ${next[id]}`] : [])];
const idOf = (row) => `#${row.id} (${row.title})`;
const TRACKS = 6;

/** The track part: the first `full` tracks as tables, the rest one line each */
function trackLines(tracks, full = TRACKS, next = {}) {
  if (!tracks.length) return ["No tracks (trickster story track add)"];
  return tracks.flatMap((track, at) => {
    if (at >= full) {
      const open = [...track.rows, ...track.later].filter((row) => row.state.id !== "merged").length;
      return [...(at === full && at ? [""] : []), `Track ${track.n}: ${track.name}, ${open} open`];
    }
    const out = [...(at ? [""] : []), `## Track ${track.n}: ${track.name}`, track.direction];
    out.push(...(track.rows.length ? table("Story | State", track.rows.map((one) => row(next, one.id, `${idOf(one)}${one.parts ? ` ${one.parts}` : ""} | ${one.state.text}`))) : ["- Nothing."]));
    if (track.later.length) out.push(`Later: ${track.later.slice(0, 4).map(idOf).join(", ")}${track.later.length > 4 ? ` +${track.later.length - 4}` : ""}`);
    if (track.merged.length) out.push(`Merged: ${track.merged.length}`);
    return out;
  });
}

/** The feature table, then the last joins and removals with date and why */
function planLines(title, { rows, lines }) {
  return [`## ${title}`, "# | Feature | Done | Added | Taken out", "--- | --- | --- | --- | ---",
    ...rows.map((one) => `${one.n} | ${one.text} | ${one.done} of ${one.total} | ${one.added} | ${one.out}`),
    ...(lines.length ? ["", ...(lines.length > SHOWN ? [`+${lines.length - SHOWN} earlier changes ${MORE}`] : []), ...lines.slice(-SHOWN)] : [])];
}

/** The lines of the model; `titles`: the Merged line keeps its titles; `count`: the In flight table is one count line */
function linesOf(model, { titles = true, full = TRACKS, count = false, withNext = true } = {}) {
  const { phase, goal, noTrack, needs, unverified } = model;
  const next = withNext ? model.next || {} : {};
  const out = [phase.name ? `**${phase.name}.** ${phase.goal}`.trimEnd() : "**No plan set.**"];
  if (noTrack.merged.length) {
    const shown = noTrack.merged.slice(0, 4).map((one) => (titles ? idOf(one) : `#${one.id}`));
    out.push(`Merged: ${shown.join(", ")}${noTrack.merged.length > 4 ? ` +${noTrack.merged.length - 4}` : ""}`);
  }
  if (model.free?.length) out.push(...model.free);
  const open = goal.steps.filter((step) => !step.done);
  const folded = goal.steps.length > STEPS ? goal.steps.length - open.length : 0; // over 12 steps the done ones fold first
  const shown = (folded ? open : goal.steps).slice(0, STEPS);
  out.push("", ...(model.blockers || []));
  if (model.plan) out.push(...planLines(goal.title, model.plan)); // the plan's features stand in place of the steps (#1095)
  else {
    out.push(...(model.suggested ? [model.suggested] : []), `## ${goal.title}: ${goal.left} steps left`);
    out.push(...(shown.length ? table("Step | State", shown.map((step) => row(next, step.story, `${step.text} | ${step.state.text}`))) : ["- Nothing."]));
    if (open.length < goal.steps.length) out.push(`${goal.steps.length - open.length} done`);
    if (open.length > shown.length) out.push(`+${open.length - shown.length} more ${MORE}`);
  }
  out.push("", ...trackLines(model.tracks, full, next));
  if (noTrack.rows.length) {
    if (count) out.push(`In flight: ${noTrack.rows.length} stories (trickster story status)`);
    else {
      out.push("", "## In flight", ...table("Story | State", noTrack.rows.slice(0, SHOWN).map((one) => row(next, one.id, `${idOf(one)} | ${one.state.text}`))));
      if (noTrack.rows.length > SHOWN) out.push(`+${noTrack.rows.length - SHOWN} more ${MORE}`);
    }
  }
  if (noTrack.open && !model.since) out.push( // a --since view (the Away return) prints no backlog count (value 25)
`Not started or filed: ${noTrack.open} open stories (trickster story list)`);
  out.push("", "## Needs you", ...(needs.length ? needs.slice(0, SHOWN).map((one) => `- ${one.text}`) : ["- Nothing."]));
  if (needs.length > SHOWN) out.push(`- +${needs.length - SHOWN} more ${MORE}`);
  if (model.drift?.length) out.push("", "## Drift", ...model.drift.map((gap) => `- ${gap.line}`));
  out.push("", `Not verified: ${unverified.length ? unverified.join("; ") : "nothing; every source was read."}`);
  return out;
}

/** The text; `max`: the most characters (a hook's context), else all of it */
function statusText(model, { max = Infinity } = {}) {
  const fits = (lines) => lines.join("\n").length <= max;
  const tables = Math.min(model.tracks.length, TRACKS);
  const fewer = Array.from({ length: tables }, (_, at) => ({ titles: false, full: tables - at - 1 }));
  for (const options of [{}, { titles: false }, { withNext: false }, ...fewer.map((one) => ({ ...one, withNext: false })), { titles: false, full: 0, count: true, withNext: false }]) { // the map's lines go first when the text is over `max`
    const lines = linesOf(model, options);
    if (fits(lines)) return lines.join("\n");
  }
  const lines = linesOf(model); // still over: a hard clip of the whole text, on a line boundary
  const tail = (kept) => `+${lines.length - kept} lines (trickster story status)`;
  let kept = lines.length;
  while (kept > 0 && !fits([...lines.slice(0, kept), tail(kept)])) kept -= 1;
  return [...lines.slice(0, kept), tail(kept)].join("\n");
}

module.exports = { statusText, trackLines };
