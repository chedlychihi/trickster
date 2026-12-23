// The track a new story is filed in (#1191 value 5): the one named with --track, else the config's `tracks` map; never
// its main story's. Without one it stands in no track. Test: test/story/one-list.test.js.
const path = require("node:path");
const { refused, oneLine } = require("./text");

/** Does the config's `tracks.<id>` entry name this story by a word of its title or a file of its texts */
function matches(item, entry) {
  const words = new Set(String(item.title).toLowerCase().match(/[\p{L}\p{N}_]+/gu) || []);
  if ((entry.words || []).some((word) => words.has(word.toLowerCase()))) return true;
  const tokens = `${item.title}\n${item.details || ""}`.replace(/\\/g, "/").match(/[\p{L}\p{N}_.@-]+(?:\/[\p{L}\p{N}_.@-]+)*/gu) || [];
  const files = tokens.map((file) => file.replace(/^\.\//, "").replace(/\.+$/, ""))
    .filter((file) => /[/.]/.test(file) || (entry.paths || []).includes(file));
  return files.some((file) => (entry.paths || []).some((glob) => path.matchesGlob(file, glob)));
}

/** The saved change with `track` put on the new entries `ids` → the change, or a refusal */
function file(result, ids, { config = {}, agent, track } = {}) {
  if (agent && track !== undefined) return refused(403, "Agents cannot choose --track: only the main conversation puts a story in a track");
  const active = (result.list.tracks || []).filter((one) => !one.retiredAt);
  const named = track === undefined ? null : active.find((one) => one.id === track || one.name === track);
  if (track !== undefined && !named) return refused(404, `No active track "${track}": ${active.map((one) => `${one.id} (${oneLine(one.name, 60)})`).join(", ")}`);
  const T = require("./tracks");
  const said = [], full = [];
  const taken = new Map();
  // what a track holds as it is read: ended stories have left
  const holds = (id) => taken.get(id) ?? T.cleanTracks([{ stories: result.list.items.filter((one) => one.track === id && !ids.includes(one.id)).map((one) => one.id) }], result.list, [])[0].stories.length;
  const items = result.list.items.map((item) => {
    if (!ids.includes(item.id) || item.track) return item;
    const target = named || active.find((one) => Object.hasOwn(config.tracks || {}, one.id) && matches(item, config.tracks[one.id]));
    if (!target) return item;
    const count = holds(target.id);
    if (count >= T.MAX.stories) full.push(target);
    taken.set(target.id, count + 1);
    said.push(`#${item.id} filed in track ${oneLine(target.name, 60)} (${target.id})`);
    return { ...item, track: target.id };
  });
  if (full.length) return refused(409, `Track ${oneLine(full[0].name, 60)} holds ${T.MAX.stories} stories: take one out first (trickster story set <id> --track none)`);
  const warning = [result.warning, ...said].filter(Boolean).join("\n");
  return { ...result, list: { ...result.list, items }, ...(result.item ? { item: items.find((one) => one.id === result.item.id) || result.item } : {}), ...(warning ? { warning } : {}) };
}

module.exports = { file, matches };
