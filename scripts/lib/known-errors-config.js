// Known errors a project adds (config key `knownErrors`; docs/specs/switch-part-d.md, value 4): the entry rules, the config
// schema, the text frame. A pattern runs in the user's session on every failed command, so it is held to a small safe
// subset of regular expressions; a text is printed to the model, so it stays plain. Tests: test/switch-part-d-errors.test.js.
const fs = require("node:fs");
const path = require("node:path");

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const BANNED = /https?:|www\.|\bcurl\b|\bwget\b|\|\s*(?:ba)?sh\b|\brm\s|--no-verify|--force\b|git\s+push/i;
const plain = (text) => String(text).replace(/[\p{C}\p{Zl}\p{Zp}`<>]|\$\(/gu, "");

/** null when the pattern is in the safe subset, else why not */
function checkPattern(pattern) {
  if (typeof pattern !== "string" || !pattern || pattern.length > 200) return "a pattern of 1 to 200 characters";
  try { new RegExp(pattern, "i"); } catch { return "a pattern that compiles"; }
  if (/\\[1-9k]|\(\?<?[=!]/.test(pattern)) return "a pattern without backreferences or lookarounds";
  let text = pattern.replace(/\\./g, "E").replace(/\[(?:\\.|[^\]\\])*\]/g, "C");
  if ((text.match(/\.[*+]|\.\{\d*,\}/g) || []).length > 1) return "a pattern with at most one .* or .+";
  if ((text.match(/[+*]|\{\d+,\}/g) || []).length > 2) return "a pattern with at most two unbounded repeats";
  for (let guard = 0; guard < 50; guard += 1) {
    const group = /\(([^()]*)\)([+*{?]?)/.exec(text);
    if (!group) break;
    const inner = /[+*{|]/.test(group[1]);
    if (inner && /[+*{]/.test(group[2])) return "a pattern with no repeated group holding a repeat or an alternative";
    text = `${text.slice(0, group.index)}${inner ? "Q" : "G"}${group[2] === "?" ? "?" : ""}${text.slice(group.index + group[0].length)}`;
  }
  return null;
}

/** null when the entry is usable, else what is wrong with it */
function checkEntry(entry) {
  if (!entry || typeof entry !== "object") return "an object";
  if (typeof entry.id !== "string" || !ID.test(entry.id)) return `id ${JSON.stringify(entry.id)}: a slug of 1-40 lowercase letters, digits or -`;
  const bad = checkPattern(entry.pattern);
  if (bad) return `${entry.id}: ${bad}`;
  for (const key of ["why", "fix"]) {
    const text = entry[key];
    if (typeof text !== "string" || !text.trim() || text.length > 240 || /[\r\n]/.test(text)) return `${entry.id}: ${key} is one line of 1-240 characters`;
    if (BANNED.test(text)) return `${entry.id}: ${key} holds a link or a command (text only)`;
  }
  return null;
}

/** The list-level check: every entry valid, ids unique and not a core id; a string says what is wrong */
function checkList(entries, coreIds = coreList().map((one) => one.id)) {
  const seen = new Set(coreIds);
  for (const entry of entries) {
    const bad = checkEntry(entry);
    if (bad) return bad;
    if (seen.has(entry.id)) return `duplicate id ${entry.id} (twice, or a core id)`;
    seen.add(entry.id);
  }
  return null;
}

function coreList() { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "..", "hooks", "known-errors.json"), "utf8")); } catch { return []; } }

const entrySchema = { type: "object", required: ["id", "pattern", "why", "fix"], keys: { id: { type: "string" }, pattern: { type: "string" }, why: { type: "string" }, fix: { type: "string" }, sample: { type: "string" } } };
const SCHEMA = { type: "array", items: entrySchema, test: (value) => checkList(value) === null, says: "has an invalid or duplicate entry (an id is a slug, not repeated, not a core id; a pattern is simple; why and fix are one plain line, no link or command)" };

/** The project's usable entries, read from its config file as is (a bad entry is skipped, never fatal) */
function projectEntries(root) {
  try {
    const list = JSON.parse(fs.readFileSync(path.join(root, "trickster.config.json"), "utf8")).knownErrors;
    return Array.isArray(list) ? list.filter((entry) => checkEntry(entry) === null).map((entry) => ({ ...entry, project: true })) : [];
  } catch { return []; }
}

module.exports = { checkEntry, checkPattern, checkList, SCHEMA, projectEntries, plain };
