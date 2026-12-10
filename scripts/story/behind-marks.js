// #866: the PRs this clone merged while behind their base (docs/specs/merge-without-catch-up.md, value 5). The merge marks one, the
// watcher's `merged` fact then carries `behind: true`, which the streak limit of scripts/ship/behind-ok.js counts. Clone-local.
const path = require("node:path");
const { readJson, writeJson } = require("../lib/artifacts");

const file = (dir) => path.join(dir, "behind-prs.json");
const read = (dir) => { const got = readJson(file(dir), {}); return got && typeof got === "object" ? got : {}; };

/** Marks PR `number` as accepted behind */
const mark = (dir, number) => writeJson(file(dir), { ...read(dir), [number]: new Date().toISOString() });
/** Has PR `number` been marked */
const marked = (dir, number) => Boolean(dir) && Object.hasOwn(read(dir), number);

module.exports = { mark, marked };
