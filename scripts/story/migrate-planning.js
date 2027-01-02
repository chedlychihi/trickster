// The list half of the format 28 step (#1492, docs/specs/planning-gets-simpler.md, value 12): open "still to do" lines
// become ideas, "next up", release priority and milestone become notes, the other clone's copied stories go. Nothing
// typed is lost; a second run finds nothing. A failed write throws: the update puts its backup back.
// Tests: test/install/format-28.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, writeJson } = require("../lib/artifacts");
const { readState } = require("../lib/state-read");
const { normalize } = require("./stories");
const { logEntry } = require("./management");
const Inbox = require("./inbox");

const NOTES = [["nextUp", "Next up", "next up"], ["release", "Release priority", "release priority"], ["milestone", "Milestone", "milestone"]];
const DROPPED = ["dropped", "wont-do"];

/** The story a still-to-do line became ("put into" followed); null: never taken or dropped, the line is open */
function storyOf(line, items) {
  const byId = (id) => items.find((item) => item.id === id);
  let item = byId(line.story);
  for (const seen = new Set(); item?.resolution?.kind === "put into" && !seen.has(item.id); item = byId(item.resolution.to)) seen.add(item.id);
  return item && !DROPPED.includes(item.resolution?.kind) ? item : null;
}

/** The list changed in place → what moved, counted */
function convert(list, now) {
  const counts = { todo: 0, copied: (list.foreign || []).length };
  const note = (id, text) => {
    const done = logEntry(list.items.find((item) => item.id === id), "note", text.slice(0, 2000), { by: "claude", now });
    if (done.error) throw new Error(`#${id}: ${done.error}`);
    list.items = list.items.map((item) => (item.id === id ? done.item : item));
  };
  for (const { id } of [...list.items]) {
    for (const [key, label] of NOTES) {
      const value = list.items.find((one) => one.id === id)[key];
      if (!value) continue;
      note(id, `${label} was: ${value}`);
      list.items = list.items.map((one) => { if (one.id !== id) return one; const { [key]: gone, ...rest } = one; return rest; });
      counts[key] = (counts[key] || 0) + 1;
    }
  }
  for (const track of list.tracks || []) {
    for (const line of track.todo || []) {
      const story = storyOf(line, list.items);
      if (story) { // it is that story; a renamed one keeps the typed words
        if (story.title !== line.text) note(story.id, `Still to do line was: ${line.text}`);
        continue;
      }
      const filed = Inbox.idea(list, line.text, { by: "claude", now });
      if (filed.error) throw new Error(`still to do "${line.text.slice(0, 60)}": ${filed.error}`);
      const { order, ...idea } = filed.item; // an idea has no place in the list
      if (!track.retiredAt) idea.track = track.id;
      list.next = filed.list.next;
      list.items = [...list.items, idea]; // not filed.list.items: addStory settles waits on stages this list does not carry
      counts.todo += 1;
    }
  }
  if (list.tracks) list.tracks = list.tracks.map(({ todo, ...track }) => track);
  delete list.foreign;
  delete list.releaseGaps;
  return counts;
}

const many = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** → the lines the update prints, or null (nothing moved, nothing kept) */
function migrate(dir, now = Date.now()) {
  const file = path.join(dir, "stories.json");
  const lines = [];
  if (fs.existsSync(file)) withLock(file, () => {
    const stored = readState(file, null);
    if (!Array.isArray(stored?.items)) return;
    // normalize numbers every entry; an idea stored without a place keeps none
    const unplaced = new Set(stored.items.filter((item) => item?.inbox && !Number.isFinite(item.order)).map((item) => item.id));
    const strip = (items) => items.map((item) => { if (!unplaced.has(item.id)) return item; const { order, ...idea } = item; return idea; });
    const list = normalize(stored);
    list.items = strip(list.items);
    const before = JSON.stringify(list);
    const counts = convert(list, now);
    list.items = strip(list.items);
    if (JSON.stringify(list) === before) return;
    writeJson(file, list, { flush: true });
    require("./copies").baseline(dir);
    if (counts.todo) lines.push(`still to do: ${counts.todo === 1 ? "1 open line became an idea" : `${counts.todo} open lines became ideas`}`);
    for (const [key, , name] of NOTES) if (counts[key]) lines.push(`${name}: ${many(counts[key], "value")} became a note on its story`);
    if (counts.copied) lines.push(`copied stories of another clone: ${counts.copied} removed`);
  });
  const kept = ["decisions.json", "rounds.json"].map((name) => path.join(dir, name)).filter((one) => fs.existsSync(one));
  if (kept.length) lines.push(`kept, no longer read: ${kept.join(", ")}`);
  return lines.join("\n") || null;
}

module.exports = { migrate, convert };
