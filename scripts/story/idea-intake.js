// `story idea` on the command line (story-pipeline R6, #1118): close open stories are shown, a why becomes the details (optional since #1192).
// Inbox.idea itself stays as it is for the dashboard, round cap, sweep and learn filers.
const words = (text) => new Set(String(text).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);

/** At most 3 open stories whose title shares words with `title` (2 shared words, or all of a one-word title), most shared first */
function closeStories(list, title, max = 3) {
  const mine = words(title);
  return list.items.filter((item) => item.stage !== "done" && !item.resolution)
    .map((item) => ({ item, shared: [...words(item.title)].filter((word) => mine.has(word)).length, need: Math.min(2, mine.size, words(item.title).size) }))
    .filter((one) => one.need > 0 && one.shared >= one.need)
    .sort((a, b) => b.shared - a.shared || a.item.id - b.item.id).slice(0, max)
    .map(({ item }) => `#${item.id} ${item.title}`);
}

/** The filed result with the why added under the idea's own text in the story's details; past the cap it is refused */
function withWhy(result, why) {
  if (result.error) return result;
  const { MAX_DETAILS, refused } = require("./text");
  const details = [String(result.item.details || "").replace(/\r\n/g, "\n").trim(), `Why: ${String(why).replace(/\r\n/g, "\n").trim()}`].filter(Boolean).join("\n\n");
  if (details.length > MAX_DETAILS) return refused(400, `Details are ${MAX_DETAILS} characters at most`);
  const item = { ...result.item, details };
  return { ...result, item, list: { ...result.list, items: result.list.items.map((one) => (one.id === item.id ? item : one)) } };
}

module.exports = { closeStories, withWhy };
