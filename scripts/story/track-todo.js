// A track's "still to do" (#1192 value 5): lines of a big result nobody builds yet, on `track.todo` = [{ n, text, story? }].
// Whether a line is built is worked out from its story, never stored. Test: test/story/track-todo.test.js.

const S = require("./stories");
const { oneLine, refused } = require("./text");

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

/** `story add --from-track <track>.<n>`: the line becomes a story of its track, below the line; the main conversation only */
function take(ref, { store, out, err, caller }) {
  const fail = (text) => { err(text); return 1; };
  if (caller()) return fail("Tracks and plan notes are the owner's: report it in your hand-off");
  const [, name, n] = /^(.+)\.(\d+)$/.exec(ref || "") || [];
  if (!n) return fail("Usage: trickster story add --from-track <track>.<n> (trickster story track list)");
  const done = store.change((list) => {
    const T = require("./tracks");
    const track = T.pick(T.activeOf(T.planOf(list)), name);
    const line = track?.todo?.find((one) => one.n === Number(n));
    if (!line) return refused(404, `No still-to-do line ${ref}: trickster story track list`);
    const had = taken(line, list).story;
    if (had) return refused(409, `Still-to-do line ${ref} is #${had} already`);
    const added = S.addStory(list, { text: line.text }, { by: "claude", now: store.now(), kinds: store.kinds, config: store.config });
    if (added.error) return added;
    const item = { ...added.item, track: track.id };
    const marked = (one) => (one.id === track.id ? { ...one, todo: one.todo.map((each) => (each.n === line.n ? { ...each, story: item.id } : each)) } : one);
    return { ...added, item, list: { ...added.list, items: added.list.items.map((one) => (one.id === item.id ? item : one)), tracks: added.list.tracks.map(marked) } };
  });
  if (done.error) return fail(done.error);
  out(`Added #${done.item.id}: ${done.item.title}`);
  return 0;
}

module.exports = { taken, lines, take };
