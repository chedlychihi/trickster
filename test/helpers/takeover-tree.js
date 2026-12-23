// What "audit writes nothing" compares: every file of the checkout and its git settings, .git's other files aside (the audit
// may fetch).
const fs = require("node:fs");
const path = require("node:path");

function listTree(root, rel = "", out = {}) {
  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (name === ".git") { out[".git/config"] = fs.readFileSync(path.join(root, ".git", "config"), "utf8"); continue; }
    if (entry.isDirectory()) listTree(root, name, out);
    else out[name] = fs.readFileSync(path.join(root, name), "utf8");
  }
  return out;
}

module.exports = { listTree };
