const fs = require("node:fs");
const path = require("node:path");
const { CONFIG_FILE } = require("../lib/config");
const { git, names, slash } = require("./files");

const RULES = [
  ["private-key", /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
  ["github-token", /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ["api-key", /\bsk-(?:[A-Za-z0-9_-]{20,})\b/],
  ["aws-key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["slack-token", /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ["secret-assignment", /["']?\b(?:password|secret|token|api[_-]?key)\b["']?\s*[:=]\s*(?:"(?:\\.|[^"\\\r\n]){16,}"|'(?:\\.|[^'\\\r\n]){16,}')/i],
];

function scanText(file, text) {
  const hits = [];
  String(text).split(/\r?\n/).forEach((line, at) => {
    if (/#\s*trickster: allow-secret(?:\s|$)/.test(line)) return;
    for (const [rule, pattern] of RULES) if (pattern.test(line)) hits.push({ file, line: at + 1, rule });
  });
  return hits;
}

function scanSecrets(root, { paths = [], staged = paths.length === 0 } = {}) {
  const hits = [];
  const scanned = new Set();
  const scan = (file, bytes) => {
    if (!bytes.includes(0)) hits.push(...scanText(file, bytes.toString("utf8")));
  };
  const disk = (file, optional = false) => {
    const absolute = path.resolve(root, file);
    const relative = slash(path.relative(root, absolute));
    if (relative.startsWith("../") || path.isAbsolute(relative)) throw new Error("secret scan paths must stay in the project");
    if (scanned.has(`disk:${relative}`)) return;
    scanned.add(`disk:${relative}`);
    let stat;
    try { stat = fs.lstatSync(absolute); } catch (error) {
      if (optional && error.code === "ENOENT") return;
      throw new Error(`secret scan could not read ${relative}`);
    }
    if (stat.isSymbolicLink()) {
      if (relative === CONFIG_FILE) throw new Error(`secret scan cannot inspect symlink ${CONFIG_FILE}`);
      return;
    }
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(absolute)) {
        if (![".git", "node_modules", ".trickster"].includes(child)) disk(path.join(relative, child));
      }
    } else if (stat.isFile()) {
      try { scan(relative, fs.readFileSync(absolute)); } catch { throw new Error(`secret scan could not read ${relative}`); }
    }
  };
  if (staged) {
    const files = names(git(root, "diff", "--cached", "--name-only", "--no-renames", "--diff-filter=ACMTU", "-z", "--", ...paths));
    if (names(git(root, "ls-files", "--cached", "-z", "--", CONFIG_FILE)).length) files.push(CONFIG_FILE);
    for (const file of new Set(files)) {
      let text;
      try { text = git(root, "show", `:${file}`); } catch { throw new Error(`secret scan could not read staged ${file}`); }
      scan(file, Buffer.from(text));
    }
  } else for (const file of paths) disk(file);
  // Config values are forbidden even when the config is outside the chosen paths or index changes.
  disk(CONFIG_FILE, true);
  return hits.filter((hit, at) => hits.findIndex((one) => one.file === hit.file && one.line === hit.line && one.rule === hit.rule) === at);
}

const hitLine = ({ file, line, rule }) => `${file}:${line}: ${rule}`;

module.exports = { scanText, scanSecrets, hitLine };
