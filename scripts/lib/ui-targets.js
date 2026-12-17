// Owner-confirmed target pictures (docs/specs/target-compare.md). No UI means these checks are off.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { matches } = require("../lanes/plan");

// Keep the lane matcher and expand extension lists such as **/*.{html,css} for UI patterns.
function expand(pattern) {
  const group = /\{([^{}]+)\}/.exec(pattern);
  return group ? group[1].split(",").flatMap((part) => expand(pattern.replace(group[0], part))) : [pattern];
}

function isScreenChange(files, config) {
  if (!config.ui) return false;
  const patterns = config.ui.files ?? ["**/*.{html,css,scss,jsx,tsx,vue,svelte}"];
  return files.some((file) => matches(file.replace(/\\/g, "/").replace(/^(?:\.\/)+/, ""), patterns.flatMap(expand)));
}

/** #797: the base's ui.files over the PR's diff, letter case ignored as the other gate globs do; unset, empty or unread (null) asks */
function needsLook(files, config) {
  const patterns = config.ui.files;
  if (!files || !patterns?.length) return true;
  const lower = (list) => list.map((one) => one.toLowerCase());
  return isScreenChange(lower(files), { ui: { files: lower(patterns) } });
}

/** The header's pictures in order, or a reason; hash exactly as the owner's git hash-object confirmation did. */
function readTargets(specText, root) {
  const header = /^Targets:([^\n]*(?:\n[ \t]+[^\n]+)*)/m.exec(specText.replace(/\r\n?/g, "\n"));
  if (!header) return { reason: "no Targets line" };
  const confirmed = /^(.*?)\s*\(owner confirmed\)(?:\s*;[^\n]*)?\s*$/s.exec(header[1].replace(/`/g, ""));
  if (!confirmed) return { reason: "no owner-confirmed Targets line" };
  const pictures = [];
  let first;
  for (const entry of confirmed[1].split(",")) {
    const target = /^(.+\.png)@([a-f0-9]{7})$/i.exec(entry.trim());
    if (!target) return { reason: "no confirmed pictures in Targets line" };
    let picture = target[1].replace(/\\/g, "/");
    if (/^-\d+\.png$/.test(picture) && first) picture = first.replace(/-\d+\.png$/i, picture);
    first ??= picture;
    try {
      if (path.win32.isAbsolute(picture) || path.posix.isAbsolute(picture)) throw new Error("outside root");
      const file = fs.realpathSync.native(path.resolve(root, picture));
      const relative = path.relative(fs.realpathSync.native(root), file);
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error("outside root");
      const sha = execFileSync("git", ["hash-object", file], { cwd: root, encoding: "utf8", shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim().slice(0, 7);
      if (sha !== target[2].toLowerCase()) return { reason: `${picture} changed since confirmed` };
    } catch { return { reason: `${picture} missing` }; }
    pictures.push(picture);
  }
  return { pictures };
}

module.exports = { isScreenChange, needsLook, readTargets };
