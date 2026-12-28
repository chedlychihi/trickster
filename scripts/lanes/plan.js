// Lane plan: which lanes a change needs from its changed files and the lane globs.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { remoteBase } = require("../lib/branches");
const { readPart } = require("./lane-parts");

function glob(raw) {
  // git paths use / and no ./ prefix; a pattern written `A\**` or `./A/**` means the same files
  const pattern = raw.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "");
  let source = "^";
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === "*" && pattern[i + 1] === "*") {
      i += 1;
      if (pattern[i + 1] === "/") { source += "(?:.*/)?"; i += 1; }
      else source += ".*";
    } else if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else source += char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`${source}$`);
}
const globs = new Map(); // compiled once: the reader scan asks for every tracked file
const matches = (file, patterns) => patterns.some((pattern) => (globs.get(pattern) || globs.set(pattern, glob(pattern)).get(pattern)).test(file));

// Files that steer agents are never "docs", wherever they sit.
const STEERING = /^(?:CLAUDE\.md|AGENTS\.md)$|(?:^|\/)(?:CLAUDE|AGENTS)\.md$|^(?:\.claude|agents|skills|rules)\//;
/** A docs file: under docs/ or under a folder the config's docsMap names as docs, and never an agent file */
function isDocs(file, config) {
  if (STEERING.test(file)) return false;
  // docsMap values name docs files or folders (a trailing /)
  const named = ["docs/", ...Object.values(config.runtime?.docsMap || {})].map((value) => value.replace(/\\/g, "/").replace(/^\.\//, ""));
  return named.some((value) => (value.endsWith("/") ? file.startsWith(value) : file === value));
}
const allLanes = (config) => [...config.lanes, ...(config.extensions || []).filter((item) => item.kind === "lane")]
  .map((lane) => lane.testGlob ? { ...lane, files: [...new Set([...lane.files, ...[].concat(lane.testGlob)])] } : lane);

const gitIn = (root) => (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", shell: false,
  windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trimEnd();

/** The merge-base of `head` and the base branch (origin/<base> first: a local base branch is often stale) */
function mergeBase(root, base, head = "HEAD") {
  const git = gitIn(root);
  const ref = [remoteBase(base), `refs/heads/${base}`].find((name) => {
    try { git("rev-parse", "--verify", "--quiet", `${name}^{commit}`); return true; } catch { return false; }
  });
  if (!ref) throw new Error(`base branch not found: neither origin/${base} nor ${base} exists here (git fetch, or set branches.base)`);
  return git("merge-base", head, ref);
}

function changedFiles(root, base) {
  const git = gitIn(root);
  // Disabling rename detection includes both names, so moves also select the old path's lane.
  return [...new Set(`${git("diff", "--name-only", "--no-renames", "-z", mergeBase(root, base), "--")}\0${git("ls-files", "--others", "--exclude-standard", "-z")}`
    .split("\0").filter(Boolean))].sort();
}

/** A lane named `T.2of5` when no lane has that very name: part 2 of lane T (a lane's own name wins). Without `parts`, up to 8 (#1269) */
function partLane(available, name) {
  const part = readPart(name);
  const lane = part && available.find((item) => item.name === part.lane);
  return lane && lane.testGlob && (lane.parts ?? 8) >= part.n && part.n > 1 ? { ...lane, name, part } : null;
}

/** #1274: the `files: []` groups, which run only in the full run. Kept: the fallback now or at the merge base, a group that
 *  has or had `files` or `testGlob`, all of them when there is no other group or `baseConfig` (the config at the merge base) is unreadable */
function fullOnly(config, baseConfig, fallback = config.fallbackLane) {
  if (!baseConfig) return new Set();
  const has = (lane) => Boolean(lane?.files?.length || lane?.testGlob);
  const was = new Map(allLanes(baseConfig).map((lane) => [lane.name, lane]));
  const all = allLanes(config);
  const out = all.filter((lane) => !has(lane) && lane.name !== fallback && lane.name !== baseConfig.fallbackLane && !has(was.get(lane.name)));
  return new Set(out.length < all.length ? out.map((lane) => lane.name) : []);
}

function lanePlan(config, files, { all = false, lane, light = false, configLanes = null, reach = null, baseConfig = null, fallback = config.fallbackLane } = {}) {
  const available = allLanes(config);
  const part = lane && !available.some((item) => item.name === lane) ? partLane(available, lane) : null;
  if (lane && !part && !available.some((item) => item.name === lane)) throw new Error(`no lane ${lane}`);
  if (part) return { lanes: [part], noCache: false };
  // The release run ("Before a release"): every lane; releaseRunsAll (default true) also bypasses the cache.
  if (all) return { lanes: available, noCache: config.releaseRunsAll !== false, fullOnly: [...fullOnly(config, config)] };
  if (lane) return { lanes: available.filter((item) => item.name === lane), noCache: false };
  if (light && files.length && files.every((file) => isDocs(file, config))) return { lanes: [], noCache: false, docsOnly: true };
  const selected = new Set(), forced = new Set(), skipped = [], kept = [];
  const out = fullOnly(config, baseConfig, fallback), leftOut = new Set();
  const unlisted = [];
  for (const file of files) {
    let covered = available.filter((item) => matches(file, item.files));
    if (!covered.length && file !== "trickster.config.json") unlisted.push(file);
    const hit = reach?.(file); // #710: a helper edit selects only the lanes whose tests reach it
    if (hit?.lanes.length) {
      skipped.push({ file, opaque: hit.opaque, lanes: covered.filter((item) => !hit.lanes.includes(item.name)).map((item) => item.name) });
      covered = covered.filter((item) => hit.lanes.includes(item.name));
    } else if (hit) kept.push(hit.reason);
    for (const item of covered) selected.add(item.name);
    if (file === "trickster.config.json") {
      for (const name of configLanes || available.map((item) => item.name)) {
        if (out.has(name)) { leftOut.add(name); continue; }
        selected.add(name);
        if (configLanes === null) forced.add(name);
      }
    } else if (!covered.length && config.fallbackLane) {
      selected.add(config.fallbackLane);
      // Version strings are blanked in keys; other manifest edits invalidate every affected key themselves.
      if (!require("../lib/source").VERSION_FILES.includes(file)) forced.add(config.fallbackLane);
    }
  }
  const empty = !selected.size;
  if (empty && config.fallbackLane) { selected.add(config.fallbackLane); forced.add(config.fallbackLane); }
  // #228: the fallback lane (the full suite) runs last, so a red area lane stops the ship before it
  const lanes = available.filter((item) => selected.has(item.name));
  return { lanes: [...lanes.filter((item) => item.name !== config.fallbackLane), ...lanes.filter((item) => item.name === config.fallbackLane)],
    noCache: false, forced: [...forced], empty, unlisted, kept, leftOut: [...leftOut],
    notSelected: skipped.map((row) => ({ file: row.file, opaque: row.opaque, lanes: row.lanes.filter((name) => !selected.has(name)) })).filter((row) => row.lanes.length) };
}

function makePlan(config, files, { readers = null, ...opts } = {}) {
  const readsJob = opts.lane === "_reads";
  // Reader callers supply the config diff; a path alone cannot say which config entries changed.
  const plan = lanePlan(config, files, { ...(readers ? { configLanes: [] } : {}), ...opts, ...(readsJob ? { lane: undefined } : {}) });
  if (opts.all || (opts.lane && !readsJob)) return plan;
  const found = readers ? readers(files) : null;
  if (found && files.includes("trickster.config.json") && opts.configLanes === undefined)
    found.readLines = [...(found.readLines || []), "readers unknown: configLanes not supplied for trickster.config.json; config lane selection is unknown"];
  if (!readsJob) return found ? { ...plan, ...found } : plan;
  return { ...plan, ...found, lanes: [], readers: Object.fromEntries(Object.entries(found?.readers || {})
    .filter(([name]) => !plan.lanes.some((lane) => lane.name === name))) };
}

// An affected-lane CI check runs every lane when one changed file matches no glob, rather than only the configured fallback.
function checkPlan(config, files, opts) {
  const plan = makePlan(opts.noPost ? { ...config, fallbackLane: "" } : config, files, { ...opts, fallback: config.fallbackLane });
  // #1456: a matched file must not hide an unlisted one
  const unlisted = plan.unlisted?.some((file) => !opts.versionOnly?.(file));
  // #1274: without a fallback a config edit that only adds a `files: []` group plans nothing locally either
  const nothing = !plan.lanes.length;
  if ((opts.noPost ? unlisted || nothing : nothing && plan.leftOut?.length && !config.fallbackLane) && !opts.all && !opts.lane) {
    const full = makePlan(config, files, { all: true });
    const out = fullOnly(config, opts.baseConfig), lanes = full.lanes.filter((lane) => !out.has(lane.name));
    return { ...(plan.readers ? { readers: plan.readers, readLines: plan.readLines, unread: plan.unread, outside: plan.outside } : {}), lanes, leftOut: [...out], noCache: false, forced: lanes.map((lane) => lane.name) };
  }
  if (opts.noPost && opts.all) plan.noCache = true;
  return plan;
}

/** Helper exclusions, extra readers and scan limits (#710, #1400). */
const reachLines = (plan) => [...(plan.leftOut || []).map((name) => `left out: ${name} (files: [], only with --all). Try it: trickster check --lane ${name}`),
  ...(plan.notSelected || []).map((row) => `not selected: ${row.lanes.join(", ")} (${row.opaque?.length ? `${row.opaque.join(", ")} cannot say what it loads` : `no test reaches ${row.file}`})`),
  ...(plan.kept || []).map((why) => `every lane the globs select runs: ${why}`),
  ...Object.entries(plan.readers || {}).filter(([name]) => !plan.lanes.some((lane) => lane.name === name))
    .map(([name, files]) => `_reads: ${name}: ${files.join(" ")}`), ...(plan.readLines || [])];

const isAreaPage = (text) => /^<!-- template: module-note -->\r?$/m.test(String(text).split("\n")[0]) || /^Covers:/im.test(text);

/** The area check (#1306), asked only with a page: on disk, or among the branch's changed files (a page it deleted).
 *  Without one it starts no git and loads no module (test/unit/budgets.test.js) */
function areaGreen(root, { base, config, files }) {
  const folder = path.join(root, "docs", "features");
  const page = (name) => { try { return name.endsWith(".md") && isAreaPage(fs.readFileSync(path.join(folder, name), "utf8")); } catch { return true; } };
  let names;
  try { names = fs.readdirSync(folder); } catch (error) { names = error.code === "ENOENT" ? [] : null; }
  if (names && !names.some(page) && ![...files].some((file) => /^docs\/features\/[^/]+\.md$/.test(file))) return true;
  return require("../docs/pages").areaGate(root, { base, config });
}

module.exports = { isAreaPage, areaGreen, fullOnly, reachLines, matches, allLanes, changedFiles, mergeBase, makePlan, checkPlan };
