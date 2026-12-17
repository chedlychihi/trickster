// #704 (docs/specs/test-health.md, value 10): the history's reader of a lane's JUnit XML report. The report path and its
// text are untrusted. Tests: test/lib/test-health-junit.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { isInside } = require("../lib/config");
const { relativeFile } = require("./slowest");
const { scrub } = require("../checks/secrets");

const SIZE_CAP = 16 * 1024 * 1024, KEYS_CAP = 5000, KEY_LENGTH = 200;
const ATTRIBUTE = /([^\s=/<>]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g;
const TAG = /<(\/?)([^\s/<>!?="']+)((?:\s+[^\s=/<>]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
const SKIP = [["<!--", "-->"], ["<![CDATA[", "]]>"], ["<?", "?>"], ["<!", ">"]];
const NAMED = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const decode = (text) => text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|lt|gt|quot|apos|amp);/gi, (all, name) => {
  if (name[0] !== "#") return NAMED[name.toLowerCase()];
  const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

/** The report's test cases ([{ file, classname, time, failed, skipped }]); throws when the XML is not whole */
function cases(text) {
  const open = [], found = [];
  let at = text.indexOf("<"), roots = 0, one = null;
  for (; at >= 0; at = text.indexOf("<", at)) {
    const skip = SKIP.find(([start]) => text.startsWith(start, at));
    if (skip) {
      const end = text.indexOf(skip[1], at + skip[0].length);
      if (end < 0) throw new Error("broken XML");
      at = end + skip[1].length;
      continue;
    }
    TAG.lastIndex = at;
    const tag = TAG.exec(text);
    if (!tag) throw new Error("broken XML");
    at = TAG.lastIndex;
    const [, closing, name, attributes, empty] = tag;
    if (closing) {
      if (open.pop() !== name) throw new Error("broken XML");
      if (name === "testcase") one = null;
      continue;
    }
    if (!open.length) {
      if (!/^testsuites?$/.test(name) || roots++) throw new Error("not a JUnit report");
    }
    if (name === "testcase") {
      const values = Object.fromEntries([...attributes.matchAll(ATTRIBUTE)].map((hit) => [hit[1], decode(hit[2] ?? hit[3])]));
      one = { file: values.file, classname: values.classname, time: values.time, failed: false, skipped: false };
      found.push(one);
      if (empty) one = null;
    } else if (one && (name === "failure" || name === "error")) one.failed = true;
    else if (one && name === "skipped") one.skipped = true;
    if (!empty) open.push(name);
  }
  if (open.length || !roots) throw new Error("broken XML");
  return found;
}

const isFile = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };
/** The repository-relative name of a repository file, else null */
function repoFile(root, name) {
  if (!name) return null;
  const relative = relativeFile(root, name);
  return !path.isAbsolute(relative) && !relative.split("/").includes("..") && isFile(path.join(root, relative)) ? relative : null;
}
// a classname goes into the history and a story: one short line, no secret, never an absolute path
function className(name) {
  const clean = scrub(name || "").replace(/\s+/g, " ").trim().slice(0, KEY_LENGTH);
  return /(^|[\s"'(=])([A-Za-z]:[\\/]|[\\/])/.test(clean) ? "" : clean;
}

/** The history's entries ([{ file, ok, ms, named }]) of the report's text; named: kept under a classname */
function entries(root, text) {
  const all = new Map();
  for (const one of cases(text)) {
    if (one.skipped) continue;
    const file = repoFile(root, one.file);
    const key = file || className(one.classname);
    if (!key || (!all.has(key) && all.size >= KEYS_CAP)) continue;
    const entry = all.get(key) || { file: key, ok: true, ms: 0, named: !file };
    const seconds = Number(one.time);
    if (seconds > 0 && Number.isFinite(seconds)) entry.ms += seconds * 1000;
    entry.ok &&= !one.failed;
    all.set(key, entry);
  }
  return [...all.values()].map((entry) => ({ ...entry, ms: Math.round(entry.ms) }));
}

/** The report's absolute path; throws why it is never touched: it is removed, so only an ignored .xml of this repository */
function reportPath(root, report) {
  if (!isInside(report) || !/\.xml$/i.test(report)) throw new Error("not a repository-relative .xml path");
  const parts = report.split(/[\\/]/).filter((part) => part && part !== ".");
  let file = root;
  for (const part of parts) {
    file = path.join(file, part);
    if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error("a link is on its path");
  }
  const ignored = spawnSync("git", ["check-ignore", "-q", "--", parts.join("/")], { cwd: root, windowsHide: true, timeout: 10000 }).status === 0;
  if (!ignored) throw new Error("git does not ignore it");
  return file;
}

const remove = (root, report) => fs.rmSync(reportPath(root, report), { force: true });

function read(root, report) {
  const file = reportPath(root, report);
  let size;
  try { size = fs.statSync(file).size; } catch { throw new Error("the lane wrote none"); }
  if (size > SIZE_CAP) throw new Error(`over ${SIZE_CAP / 1024 / 1024} MB`);
  return entries(root, fs.readFileSync(file, "utf8"));
}

module.exports = { remove, read, repoFile };
