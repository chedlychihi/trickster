// #866: the PRs this clone merged while behind their base (docs/specs/merge-without-catch-up.md, value 5). The merge marks one, the
// watcher's `merged` fact then carries `behind: true`, which the streak limit of scripts/ship/behind-ok.js counts. Clone-local.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson } = require("../lib/artifacts");

const file = (dir) => path.join(dir, "behind-prs.json");
const read = (dir) => { const got = readJson(file(dir), {}); return got && typeof got === "object" ? got : {}; };

/** Every mark { pr: time }, {} when none, null when the file is unreadable or not an object (the streak fails closed) */
const all = (dir) => {
  if (!fs.existsSync(file(dir))) return {};
  try { const got = JSON.parse(fs.readFileSync(file(dir), "utf8")); return got && typeof got === "object" && !Array.isArray(got) ? got : null; } catch { return null; }
};

/** Marks PR `number` as accepted behind */
const mark = (dir, number) => writeJson(file(dir), { ...read(dir), [number]: new Date().toISOString() });
/** Has PR `number` been marked */
const marked = (dir, number) => Boolean(dir) && Object.hasOwn(read(dir), number);

module.exports = { mark, marked, all };
