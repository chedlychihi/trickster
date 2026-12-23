// A track's "still to do" (#1192 value 5): lines of a big result nobody builds yet, on `track.todo` = [{ n, text, story? }].
// Whether a line is built is worked out from its story, never stored. Test: test/story/track-todo.test.js.

const { oneLine } = require("./text");

/** { story, done } of a line: a story put elsewhere is followed, a dropped one leaves the line open again */
function taken(line, list) {
  const byId = (id) => list.items.find((item) => item.id === id);
  let item = byId(line.story);
  for (const seen = new Set(); item?.resolution?.kind === "put into" && !seen.has(item.id); item = byId(item.resolution.to)) seen.add(item.id);
  if (!item || ["dropped", "wont-do"].includes(item.resolution?.kind)) return { story: null, done: false };
  return { story: item.id, done: item.stage === "done" || Boolean(item.resolution) };
}

/** The block of `story track list`: every line, its story, a tick once that story is built */
function lines(plan, list) {
  return (plan.tracks || []).filter((track) => !track.retiredAt && track.todo?.length).flatMap((track) => [`Still to do · ${oneLine(track.name, 60)}`,
    ...track.todo.map((line) => {
      const { story, done } = taken(line, list);
      return `  ${line.n}. ${done ? "✓ " : ""}${oneLine(line.text, 160)}${story ? ` → #${story}` : ""}`;
    })]);
}

module.exports = { taken, lines };
