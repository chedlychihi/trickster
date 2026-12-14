/** What moved between two reads of the checkout ({ sha, dirty: git status --porcelain }), in words: HEAD, then at most 5 files */
function changedText(before, after) {
  const lines = (read) => read.dirty.split("\n").map((line) => line.trim()).filter(Boolean);
  const had = lines(before), has = lines(after);
  const moved = [...has.filter((line) => !had.includes(line)), ...had.filter((line) => !has.includes(line))];
  const files = [...new Set(moved.map((line) => line.replace(/^\S+\s+/, "")))];
  return [...(before.sha === after.sha ? [] : ["HEAD"]), ...files.slice(0, 5), ...(files.length > 5 ? [`+${files.length - 5} more`] : [])].join(", ");
}

module.exports = { changedText };
