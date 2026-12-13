// Lane plan: which lanes a change needs from its changed files and the lane globs.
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
const matches = (file, patterns) => patterns.some((pattern) => glob(pattern).test(file));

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

/** A lane named `T.2of5` when no lane has that very name: part 2 of lane T (a lane's own name wins) */
function partLane(available, name) {
  const part = readPart(name);
  const lane = part && available.find((item) => item.name === part.lane);
  return lane && lane.testGlob && lane.parts >= part.n && part.n > 1 ? { ...lane, name, part } : null;
}

function makePlan(config, files, { all = false, lane, light = false, configLanes = null } = {}) {
  const available = allLanes(config);
  const part = lane && !available.some((item) => item.name === lane) ? partLane(available, lane) : null;
  if (lane && !part && !available.some((item) => item.name === lane)) throw new Error(`no lane ${lane}`);
  if (part) return { lanes: [part], noCache: false };
  // The release run ("Before a release"): every lane; releaseRunsAll (default true) also bypasses the cache.
  if (all) return { lanes: available, noCache: config.releaseRunsAll !== false };
  if (lane) return { lanes: available.filter((item) => item.name === lane), noCache: false };
  if (light && files.length && files.every((file) => isDocs(file, config))) return { lanes: [], noCache: false, docsOnly: true };
  const selected = new Set(), forced = new Set();
  for (const file of files) {
    const covered = available.filter((item) => matches(file, item.files));
    for (const item of covered) selected.add(item.name);
    if (file === "trickster.config.json") {
      for (const name of configLanes || available.map((item) => item.name)) selected.add(name);
      if (configLanes === null) for (const item of available) forced.add(item.name);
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
    noCache: false, forced: [...forced], empty };
}

// An affected-lane CI check runs every lane when no glob matches, rather than only the configured fallback.
function checkPlan(config, files, opts) {
  const plan = makePlan(opts.noPost ? { ...config, fallbackLane: "" } : config, files, opts);
  if (opts.noPost && !opts.all && !opts.lane && !plan.lanes.length) {
    const full = makePlan(config, files, { all: true });
    return { ...full, noCache: false, forced: full.lanes.map((lane) => lane.name) };
  }
  if (opts.noPost && opts.all) plan.noCache = true;
  return plan;
}

module.exports = { matches, allLanes, changedFiles, mergeBase, makePlan, checkPlan };
