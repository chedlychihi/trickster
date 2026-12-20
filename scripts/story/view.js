// The observed world a story's stage derives from: <state>/view.json { at, prs: { n: { state, branch, mergedAt, baseRefName } }, branches: { b:
// { head, ahead } } }, written by `story watch` and the format-8 migration. Reads never repair or write an unreadable file:
// a missing one is an empty view, an unreadable one `{ unreadable: true }` (stages show `?`). Tests: test/journeys/derived-stage.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { writeJson } = require("../lib/artifacts");
const { ghJson } = require("../lib/gh");

const STALE_MIN = 10;
const viewFile = (dir) => path.join(dir, "view.json");

function readView(dir) {
  let text;
  try { text = fs.readFileSync(viewFile(dir), "utf8"); } catch { return {}; }
  try {
    const view = JSON.parse(text);
    return view && typeof view === "object" && !Array.isArray(view) ? view : { unreadable: true };
  } catch { return { unreadable: true }; }
}

/** Whole minutes the view is old when over STALE_MIN (a view with no time reads as old as never: null), else 0 */
const ageMin = (view, now = Date.now()) => {
  const at = Date.parse(view?.at);
  const min = Number.isFinite(at) ? Math.floor((now - at) / 60000) : null;
  return min !== null && min > STALE_MIN ? min : 0;
};

/** The view written whole and atomically (writers: the watcher tick and the format-8 migration) */
const writeView = (dir, view) => writeJson(viewFile(dir), view);

const git = (cwd, args) => { try { return execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };

/** Every local and origin branch's { head, ahead } in one git call (refname last, so odd names cannot split it); null when git cannot (before 2.41, a failed call): the caller reads branch by branch */
function readRefs(root, upstream) {
  let out;
  try { out = execFileSync("git", ["for-each-ref", `--format=%(objectname) %(ahead-behind:${upstream}) %(refname)`, "refs/heads", "refs/remotes/origin"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 20000, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; }
  const refs = new Map();
  for (const line of out.split("\n")) {
    const m = /^(\w+) (\d+) \d+ (.+?)\r?$/.exec(line);
    if (m) refs.set(m[3], { head: m[1], ahead: Number(m[2]) });
    else if (line.trim()) return null;
  }
  return refs;
}

/**
 * The world as one tick sees it: every PR's state (one gh call) and each story branch's head and commits ahead of the base
 * (local git; a branch only on origin is read there). gh unread: null, so the last view stays. Never writes.
 */
function observe({ root, items, base = "main", env = process.env, now = Date.now() }) {
  let list;
  try { list = ghJson(["pr", "list", "--state", "all", "--limit", "500", "--json", "number,state,headRefName,isDraft,mergedAt,baseRefName"], { env, cwd: root }); } catch { return null; }
  if (!Array.isArray(list)) return null;
  const prs = Object.fromEntries(list.map((pr) => [pr.number, { state: pr.state, branch: pr.headRefName, mergedAt: pr.mergedAt || null, baseRefName: pr.baseRefName || null, ...(pr.isDraft ? { draft: true } : {}) }]));
  const branches = {};
  const has = (ref) => git(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  const upstream = [base, `origin/${base}`].find(has) || base;
  const refs = readRefs(root, upstream);
  for (const name of new Set(items.map((item) => item.link?.branch).filter(Boolean))) {
    if (refs) { const found = refs.get(`refs/heads/${name}`) || refs.get(`refs/remotes/origin/${name}`); if (found) branches[name] = found; continue; }
    const ref = [name, `origin/${name}`].find(has);
    if (!ref) continue;
    branches[name] = { head: git(root, ["rev-parse", ref]), ahead: Number(git(root, ["rev-list", "--count", `${upstream}..${ref}`])) || 0 };
  }
  return { at: new Date(now).toISOString(), prs, branches };
}

module.exports = { readView, ageMin, writeView, observe, readRefs, STALE_MIN };
