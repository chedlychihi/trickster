// #337 (docs/specs/reload-when-needed.md): compare what Claude Code loads in two saved copies, fresh on every call.
const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");

const WATCHED = [
  ["skills", ["skills"]],
  ["agents", ["agents"]],
  ["hooks", ["hooks"]],
  ["plugin", [".claude-plugin/plugin.json", ".mcp.json"]],
];

/** A file's bytes or a folder's sorted files, recursively; absent optional places match empty folders. Never follows links. */
function contents(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return [];
  if (stat.isFile()) return fs.readFileSync(file);
  if (!stat.isDirectory()) throw new Error("a link or special file in a saved copy");
  return fs.readdirSync(file).sort().flatMap((name) => {
    const child = contents(path.join(file, name));
    return Array.isArray(child) ? child.map(([rel, bytes]) => [`${name}/${rel}`, bytes]) : [[name, child]];
  });
}

/** Each watched area of a readable copy; plugin.json compares as JSON with only its top-level version removed. */
function snapshot(dir) {
  if (!fs.lstatSync(dir).isDirectory()) throw new Error("the saved copy is not a folder");
  fs.readdirSync(dir); // an unreadable copy is unknown even when its watched places are absent
  return WATCHED.map(([, files]) => files.map((name) => {
    const value = contents(path.join(dir, name));
    if (name !== ".claude-plugin/plugin.json" || Array.isArray(value)) return value;
    const json = JSON.parse(value.toString("utf8").replace(/^\uFEFF/, ""));
    if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error("plugin.json is not an object");
    delete json.version;
    return json;
  }));
}

/** { needed, area }: the first changed area in skills, agents, hooks, plugin order; missing/unreadable copies mean unknown. */
function reloadNeeded(stateDir, from, to) {
  try {
    if (![from, to].every((version) => typeof version === "string" && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version))) throw new Error("unknown version");
    const [before, after] = [from, to].map((version) => snapshot(path.join(stateDir, "pkg", `v${version}`)));
    const at = WATCHED.findIndex((_, index) => !isDeepStrictEqual(before[index], after[index]));
    return at < 0 ? { needed: false, area: null } : { needed: true, area: WATCHED[at][0] };
  } catch { return { needed: true, area: "unknown" }; }
}

module.exports = { reloadNeeded };
