// Cached GitHub/branch observations. Reads never repair or write an unreadable cache.
const fs = require("node:fs");
const path = require("node:path");

function readView(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, "view.json"), "utf8")); } catch { return {}; }
}

module.exports = { readView };
