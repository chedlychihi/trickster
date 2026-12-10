// #866: the PRs this clone merged while behind their base (docs/specs/merge-without-catch-up.md, value 5). The merge marks one, the
// watcher's `merged` fact then carries `behind: true`, which the streak limit of scripts/ship/behind-ok.js counts. Clone-local.
const fs = require("node:fs");
const path = require("node:path");
const { writeJson } = require("../lib/artifacts");

const file = (dir) => path.join(dir, "behind-prs.json");

/** Every mark { pr: { at, sha? } }, {} when none, null when the file is unreadable or not an object (the streak fails closed) */
const all = (dir) => {
  if (!fs.existsSync(file(dir))) return {};
  try { const got = JSON.parse(fs.readFileSync(file(dir), "utf8")); return got && typeof got === "object" && !Array.isArray(got) ? got : null; } catch { return null; }
};

/** Marks PR `number` as accepted behind (before its merge, no merge commit yet); throws when the file is unreadable: the merge is then refused */
const mark = (dir, number) => {
  const got = all(dir);
  if (!got) throw new Error("behind-prs.json is unreadable");
  writeJson(file(dir), { ...got, [number]: { ...(typeof got[number] === "object" ? got[number] : {}), at: new Date().toISOString() } });
};
/** Records the merge commit of a marked PR (a green main run clears the PR only when this commit is in its head) */
const setSha = (dir, number, sha) => {
  const got = all(dir);
  if (got && Object.hasOwn(got, number)) writeJson(file(dir), { ...got, [number]: { ...(typeof got[number] === "object" ? got[number] : {}), sha: String(sha) } });
};
/** Has PR `number` been marked */
const marked = (dir, number) => { const got = Boolean(dir) && all(dir); return Boolean(got) && Object.hasOwn(got, number); };

module.exports = { mark, marked, setSha, all };
