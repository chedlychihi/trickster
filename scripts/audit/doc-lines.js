// The doc line limit (spec ship-merge, "Doc line limit"): a tracked .md under docs/, skills/, rules/, agents/ or the root
// README.md, CLAUDE.md, AGENTS.md has at most 800 lines (a CRLF is one end), except the paths of audit.longDocsExempt.
// No baseline, no slack. Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const LIMIT = 800;
const MEASURED = /^(?:docs|skills|rules|agents)\/.+\.md$|^(?:README|CLAUDE|AGENTS)\.md$/;

/** The tracked files; [] outside a git checkout */
function trackedFiles(root) {
  try { return execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }).split("\0").filter(Boolean); } catch { return []; }
}

/** [{ file, count: lines, text }] for each measured doc over the limit */
function longDocs(root, config, listed = trackedFiles(root)) {
  const exempt = new Set(config.audit?.longDocsExempt || []);
  const found = [];
  for (const file of listed.filter((name) => MEASURED.test(name) && !exempt.has(name))) {
    let text;
    try { text = fs.readFileSync(path.join(root, file), "utf8"); } catch { continue; } // listed but deleted
    const count = text.split(/\r?\n/).length - (/\n$/.test(text) ? 1 : 0);
    if (count > LIMIT) found.push({ file, count, text: `${file}: ${count} lines, over the ${LIMIT}-line limit: move a section to its own file and leave a one-line pointer` });
  }
  return found;
}

module.exports = { longDocs, trackedFiles, LIMIT };
