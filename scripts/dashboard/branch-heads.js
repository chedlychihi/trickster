// The local branches' heads, read from the git folder's own files: a redraw never starts git (docs/specs/board-cards.md, "Data").
// shortcut: loose refs and packed-refs only; a reftable repository shows no run of this PC once it has ended.
const fs = require("node:fs");
const path = require("node:path");
const { trustDir } = require("../lib/main-checkout");
const { git: runGit } = require("../ship/context");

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

/** Changes when any local or remote branch moves: the stamps only */
function headsSignature(root) {
  const git = commonDir(root);
  if (!git) return "";
  const refs = ["heads", "remotes"].flatMap((kind) => {
    const folder = path.join(git, "refs", kind);
    return namesIn(folder, { recursive: true }).map((name) => `${kind}/${name}=${stamp(path.join(folder, String(name)))}`);
  });
  return [stamp(path.join(git, "packed-refs")), ...refs].join(",");
}

const kept = new Map(); // folder and head -> that head's last three commits not on the base
const KEPT = 100;

/** The branch's last three commits that are on none of `bases`, newest first: [{ text, at }]. One git read a head */
function commitsOf(root, branch, bases) {
  const head = headOf(root, branch);
  if (!head || !/^[0-9a-f]{40,64}$/.test(head)) return [];
  const key = `${root}|${head}`;
  if (!kept.has(key)) {
    let out;
    try { out = runGit(root, "log", "--ignore-missing", "-n", "3", "--format=%cI%x09%s", head, "--not", ...bases.flatMap((base) => [`refs/heads/${base}`, `refs/remotes/origin/${base}`]), "--"); }
    catch { return []; } // not kept: the next draw reads again
    kept.set(key, out.split(/\r?\n/).filter(Boolean).map((line) => { const [at, ...text] = line.split("\t"); return { text: text.join("\t").slice(0, 200), at }; }));
    while (kept.size > KEPT) kept.delete(kept.keys().next().value);
  }
  return kept.get(key);
}

module.exports = { commonDir, mergeQueue, headOf, headsSignature, commitsOf };
