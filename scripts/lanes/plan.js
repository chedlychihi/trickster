const { execFileSync } = require("node:child_process");

function glob(pattern) {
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
const allLanes = (config) => [...config.lanes, ...(config.extensions || []).filter((item) => item.kind === "lane")];

function changedFiles(root, base) {
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", shell: false,
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trimEnd();
  const ancestor = git("merge-base", "HEAD", base);
  // Disabling rename detection includes both names, so moves also select the old path's lane.
  return [...new Set(`${git("diff", "--name-only", "--no-renames", "-z", ancestor, "--")}\0${git("ls-files", "--others", "--exclude-standard", "-z")}`
    .split("\0").filter(Boolean))].sort();
}

function makePlan(config, files, { all = false, lane, release = false } = {}) {
  const available = allLanes(config);
  if (lane && !available.some((item) => item.name === lane)) throw new Error(`no lane ${lane}`);
  const noCache = all || Boolean(release && config.releaseRunsAll !== false);
  if (noCache) return { lanes: available, noCache: true };
  if (lane) return { lanes: available.filter((item) => item.name === lane), noCache: false };
  const selected = new Set();
  for (const file of files) {
    const covered = available.filter((item) => matches(file, item.files));
    for (const item of covered) selected.add(item.name);
    if (!covered.length && config.fallbackLane) selected.add(config.fallbackLane);
  }
  return { lanes: available.filter((item) => selected.has(item.name)), noCache: false };
}

module.exports = { matches, allLanes, changedFiles, makePlan };
