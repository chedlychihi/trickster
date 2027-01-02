// Secret scan: changed text checked for tokens, keys and env files.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { CONFIG_FILE } = require("../lib/config");
const { git, names, slash } = require("./files");

// A staged blob over this is skipped (and named): big assets must not block every commit.
const SIZE_CAP = 2 * 1024 * 1024;
// A longer line is minified or generated: an allow-secret mark there could hide anything, so it does not count.
const ALLOW_MAX_LINE = 2000;

// key = value, key: value, "key": "value": a key ending in a secret word, a quoted value of 16+ chars or an unquoted
// one (.env, YAML) of 16+ chars. The value is then checked against placeholders and code references.
const ASSIGNMENT = /["']?\b[A-Za-z0-9_-]{0,40}(?:password|passwd|secret|token|api[_-]?key|private[_-]?key)(?:[_-]?(?:key|value|base|access[_-]?key)){0,2}\b["']?\s*(?::|=(?![=>]))\s*(?:"((?:\\.|[^"\\\r\n]){16,})"|'((?:\\.|[^'\\\r\n]){16,})'|([^\s"'`,;)}\]]{16,}))/gi;
const PLACEHOLDER = [
  /^[$%<{]/, // ${VAR}, $VAR, %VAR%, <your-token>, {{ template }}
  /process\.env|os\.environ|getenv|\bENV\[|secrets\./i,
  /changeme|your[-_ ]|example|placeholder|dummy|redacted|replace[-_ ]?me/i,
  /^([xX*.\-_])\1*$/, // xxxx, ****
  /^[a-z][a-z0-9+.-]*:\/\/(?![^/\s]*@)/i, // a URL without user:pass@ (an endpoint, not a credential)
];
const CODE = /\(|^[A-Za-z_$][\w$]*(?:\.[\w$]+)+$/; // a call, or a dotted reference like config.credentials.token

function assignment(line) {
  for (const match of line.matchAll(ASSIGNMENT)) {
    const [, double, single, bare] = match;
    const value = double ?? single ?? bare;
    if (PLACEHOLDER.some((pattern) => pattern.test(value))) continue;
    if (bare !== undefined && CODE.test(value)) continue;
    return true;
  }
  return false;
}

const RULES = [
  ["private-key", /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/],
  ["github-token", /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ["api-key", /\bsk-(?:[A-Za-z0-9_-]{20,})\b/],
  ["stripe-key", /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b/],
  ["google-key", /\bAIza[0-9A-Za-z_-]{35}/],
  ["gitlab-token", /\bglpat-[A-Za-z0-9_-]{20,}/],
  ["npm-token", /\bnpm_[A-Za-z0-9]{36}\b/],
  ["aws-key", /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["slack-token", /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
  ["secret-assignment", { test: assignment }],
];

function scanText(file, text) {
  const hits = [];
  String(text).split(/\r?\n/).forEach((line, at) => {
    if (line.length <= ALLOW_MAX_LINE && /(?:#|\/\/|--|\/\*)\s*trickster: allow-secret(?:\s|\*\/|$)/.test(line)) return;
    for (const [rule, pattern] of RULES) if (pattern.test(line)) hits.push({ file, line: at + 1, rule });
  });
  return hits;
}

// .env files hold values by design; their committed templates do not.
const isEnvFile = (file) => /^\.env(?:\..+)?$/.test(path.posix.basename(file)) && !/\.(?:example|sample|template|dist)$/.test(path.posix.basename(file));

/** Staged blobs: one `cat-file --batch-check` for the sizes, one `cat-file --batch` for the contents under the cap */
function stagedBlobs(root, files) {
  if (files.some((file) => /[\r\n]/.test(file))) throw new Error("secret scan cannot read a staged file name with a line break");
  const batch = (mode, list) => {
    try {
      return execFileSync("git", ["cat-file", mode], { cwd: root, input: list.map((file) => `:${file}\n`).join(""),
        windowsHide: true, maxBuffer: (list.length + 1) * (SIZE_CAP + 200), stdio: ["pipe", "pipe", "pipe"] });
    } catch { throw new Error("secret scan could not read the staged files"); }
  };
  const sizes = batch("--batch-check", files).toString("utf8").split("\n").filter(Boolean);
  const small = [];
  const skipped = [];
  files.forEach((file, at) => {
    const [, type, size] = sizes[at].split(" ");
    if (type === "commit") return; // a submodule: its own repository
    if (type !== "blob") throw new Error(`secret scan could not read staged ${file}`);
    (Number(size) > SIZE_CAP ? skipped : small).push(file);
  });
  const blobs = [];
  if (small.length) {
    const out = batch("--batch", small);
    let at = 0;
    for (const file of small) {
      const end = out.indexOf(10, at);
      const size = Number(out.subarray(at, end).toString("utf8").split(" ")[2]);
      blobs.push([file, out.subarray(end + 1, end + 1 + size)]);
      at = end + 1 + size + 1; // the content, then git's newline
    }
  }
  return { blobs, skipped };
}

function scanSecrets(root, { paths = [], staged = paths.length === 0 } = {}) {
  const hits = [];
  const skipped = [];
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
    const unique = [...new Set(files)];
    for (const file of unique) if (isEnvFile(file)) hits.push({ file, line: 1, rule: "env-file" });
    const read = stagedBlobs(root, unique.filter((file) => !isEnvFile(file)));
    for (const [file, bytes] of read.blobs) scan(file, bytes);
    skipped.push(...read.skipped);
  } else for (const file of paths) disk(file);
  // Config values are forbidden even when the config is outside the chosen paths or index changes.
  disk(CONFIG_FILE, true);
  const result = hits.filter((hit, at) => hits.findIndex((one) => one.file === hit.file && one.line === hit.line && one.rule === hit.rule) === at);
  result.skipped = skipped; // files over SIZE_CAP, named by the callers
  return result;
}

const hitLine = ({ file, line, rule }) => `${file}:${line}: ${rule}`;
const skippedLine = (file) => `skipped (over ${SIZE_CAP / 1024 / 1024} MB, not scanned): ${file}`;

/** Bound saved tool output before regexes; scrub credentials before keeping the log's smaller tail. */
function scrub(text, env = process.env) {
  let clean = Buffer.from(String(text ?? "")).subarray(-1024 * 1024).toString("utf8")
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
    .replace(/(?:\x1b\[|\x9b)[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b[@-_]/g, "")
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, "");
  for (const [name, value] of Object.entries(env)) {
    if (value && /secret|token|password|passwd|api.?key|private.?key|credential|authorization/i.test(name)) clean = clean.split(value).join("[redacted]");
  }
  clean = require("../lib/address").redact(clean, "[redacted]").replace(/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----|$)/g, "[redacted]")
    .replace(/\b(?:authorization|proxy-authorization|cookie|set-cookie|x-api-key)\s*[:=][^\r\n]*/gi, "[redacted header]")
    .replace(/\bBearer\s+[^\s"']+/gi, "[redacted header]")
    // Scrub-only: even short values in assignments and query strings must never be saved.
    .replace(/(\b(?:password|passwd|secret|(?:api[_-]?)?token|api_key|apikey|access_token)\b["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|[^\s"'`,;&?#)}\]]*)/gi, "$1[redacted]");
  return clean.split(/\r?\n/).map((line) => RULES.some(([, pattern]) => pattern.test(line)) ? "[redacted]" : line).join("\n");
}

/** scrub, keeping the words around a secret: the token shapes go first, as scrub drops a whole line that still holds one.
 *  Not the private key's: without its BEGIN marker scrub would not see the body behind it */
function scrubNote(text) {
  let clean = require("../../hooks/pinned.js").hide(text); // the stub's forms: one source for both cleaners
  for (const [name, pattern] of RULES) if (name !== "private-key" && pattern.source) clean = clean.replace(new RegExp(pattern.source, "g"), "[redacted]");
  return scrub(clean);
}

/** An error as a hook prints it (#1204): its first line, secrets redacted in place, printable ASCII, 200 at most */
function errorLine(error) {
  const { ascii } = require("../../hooks/pinned.js");
  return ascii(scrubNote(String(error?.message ?? error).split(/\r?\n/)[0].slice(0, 4000)), 200);
}

module.exports = { RULES, SIZE_CAP, scanText, scanSecrets, hitLine, skippedLine, isEnvFile, scrub, scrubNote, errorLine };
