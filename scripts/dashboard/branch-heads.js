// The local branches' heads, read from the git folder's own files: a redraw never starts git (docs/specs/board-cards.md, "Data").
// shortcut: loose refs and packed-refs only; a reftable repository shows no run of this PC once it has ended.
const fs = require("node:fs");
const path = require("node:path");
const { trustDir } = require("../lib/main-checkout");

/** The git common folder, or null outside a checkout */
const commonDir = (root) => { const trust = trustDir(root); return trust && path.dirname(trust); };
const read = (file) => { try { return fs.readFileSync(file, "utf8"); } catch { return ""; } };
const stamp = (file) => { try { const one = fs.statSync(file); return `${one.size}:${one.mtimeMs}`; } catch { return "-"; } };

/** The names in a folder; no such folder: none */
function namesIn(folder, options) {
  try { return fs.readdirSync(folder, options); } catch (error) { if (error.code !== "ENOENT") throw error; return []; }
}
/** The files of the queued merges (scripts/ship/merge-queue.js) */
const mergeQueue = (git) => namesIn(path.join(git, "trickster", "merge-queue"));

/** The head of a local branch, or null */
function headOf(root, branch) {
  const git = commonDir(root), ref = `refs/heads/${branch}`;
  if (!git || !branch || String(branch).split("/").includes("..")) return null;
  const loose = read(path.join(git, ...ref.split("/"))).trim();
  return loose || read(path.join(git, "packed-refs")).split(/\r?\n/).find((line) => line.endsWith(` ${ref}`))?.split(" ")[0] || null;
}

/** Changes when any local branch moves: the stamps only */
function headsSignature(root) {
  const git = commonDir(root);
  if (!git) return "";
  const heads = path.join(git, "refs", "heads");
  const names = namesIn(heads, { recursive: true }); // none: every ref is packed
  return [stamp(path.join(git, "packed-refs")), ...names.map((name) => `${name}=${stamp(path.join(heads, String(name)))}`)].join(",");
}

module.exports = { commonDir, mergeQueue, headOf, headsSignature };
