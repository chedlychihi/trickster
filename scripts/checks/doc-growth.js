// #910: a doc the branch changed may not get longer than its kind's limit; a new doc
// must lie in a known place. Old long docs stay green. Committed state only (HEAD against the merge base).
const { docSize } = require("../audit/doc-sizes");
const { baseRef } = require("./feature-tests");
const { git } = require("../ship/context");
const { gitWith, couldNot } = require("./files");
const read = gitWith(); // keeps the exit status
const { loadConfig } = require("../lib/config");
const { docsOf } = require("../lib/config-work");

const KB = 1024;
const TOLERANCE = 400;
// One table of kinds, first match wins: [kind, pattern]; the limit of a kind is `sizes[kind]` in KB (CLAUDE.md: 8)
const KINDS = [["claude", /^CLAUDE\.md$/], ["spec", /^docs\/specs\//], ["rule", /^(docs\/)?rules\//], ["skill", /^(\.claude\/)?skills\//], ["agent", /^(\.claude\/)?agents\//], ["doc", /./]];
const NOT_JUDGED = /^(CHANGELOG\.md|LICENSE.*|docs\/changes\/.*)$|(^|\/)tests?\//;
const FIXED_HOMES = ["docs/specs", "docs/rules", "docs/changes", "docs/features", "docs/templates"];
const AGENT_HOMES = [".claude/rules", ".claude/agents"]; // #1298: area rules and own agents are doc places, docs.homes set or not
const HOW = "shorten it or move a part to its own file";

/** The size of a doc; in a spec the Critique and Status sections and the Owner line are left out */
function measured(text, kind) {
  if (kind !== "spec") return docSize(text);
  const kept = [];
  let skip = false;
  for (const line of String(text).replace(/\r\n/g, "\n").split("\n")) {
    if (/^## /.test(line)) skip = /^## (Critique|Status)\s*$/.test(line);
    if (!skip && !/^Owner:/.test(line)) kept.push(line);
  }
  return docSize(kept.join("\n"));
}

const kindOf = (file) => KINDS.find(([, pattern]) => pattern.test(file))[0];
const kb = (bytes) => (bytes / KB).toFixed(1);
const showOr = (root, ref, file) => { try { return git(root, "show", `${ref}:${file}`); } catch { return null; } };

/** Why a doc is refused: over its kind's limit and longer than `before` (null: a new doc) by more than the room; else null */
function sizeProblem(file, now, before, sizes, name) {
  const kind = kindOf(file);
  const limit = (kind === "claude" ? 8 : sizes[kind]) * KB, size = measured(now, kind);
  const old = before === null ? 0 : measured(before, kind);
  return size > limit && size - old > TOLERANCE ? `${file}: ${kb(size)} KB, limit ${limit / KB} KB, ${kb(size - old)} KB longer than on ${name}: ${HOW}` : null;
}

/** `[{ status, file, from }]` of the .md files the branch changed (git -z: names with spaces and accents stay whole) */
function changedDocs(root, fork) {
  const parts = git(root, "diff", "--name-status", "-z", "-M", "--no-ext-diff", fork, "HEAD", "--").split("\0");
  const out = [];
  for (let i = 0; i < parts.length; i += 1) {
    const status = parts[i][0];
    if (!status) continue;
    const moved = status === "R" || status === "C";
    const entry = { status, file: parts[i + (moved ? 2 : 1)], from: parts[i + 1] };
    i += moved ? 2 : 1;
    if (status !== "D" && /\.md$/.test(entry.file) && !NOT_JUDGED.test(entry.file)) out.push(entry);
  }
  return out;
}

/** The known places: docs.homes, else the folders holding a tracked .md on the merge base plus the fixed ones; null: no docs yet */
function homesOf(root, fork, config) {
  if (config.docs?.homes) return [...config.docs.homes.map((home) => home.replace(/\/+$/, "")), ...AGENT_HOMES];
  const found = new Set();
  for (const file of git(root, "ls-tree", "-r", "--name-only", "-z", fork).split("\0")) {
    const parts = file.split("/");
    if (!file.endsWith(".md") || parts.length < 2 || NOT_JUDGED.test(file)) continue;
    found.add(parts[0] === "docs" && parts.length > 2 ? `docs/${parts[1]}` : parts[0]);
  }
  return found.size ? [...new Set([...found, ...FIXED_HOMES, ...AGENT_HOMES])].sort() : null;
}

/** `{ ok, lines }`: lines are what the check prints; ok is false only for a refusal under growth "block" */
function docGrowth(root, { base } = {}) {
  const config = loadConfig(root) || {}; // none (not a trickster project): the defaults
  const { growth, sizes } = docsOf(config.work);
  if (growth === "off") return { ok: true, lines: [] };
  const name = base || config.branches?.base || "main";
  let fork, ref;
  try { ref = baseRef(root, name); fork = read(root, "merge-base", "HEAD", ref).trim(); } catch (error) {
    // #1184: no base ref or no merge base (exit 1: a shallow clone) keeps the notice; a read that failed is red
    if (error.message.startsWith("git could not answer")) return { ok: false, lines: [error.message] };
    if (error.status !== undefined && error.status !== 1) return { ok: false, lines: [couldNot(error).message] };
    return { ok: true, lines: [`size check did not run: no merge base with ${name}; fetch the history with: git fetch --unshallow origin ${name}`] };
  }
  const lines = [], docs = changedDocs(root, fork);
  const homes = docs.some((one) => one.status === "A") ? homesOf(root, fork, config) : null;
  for (const { status, file, from } of docs) {
    const now = showOr(root, "HEAD", file);
    if (now === null) continue;
    if (status === "A" && homes && !/(^|\/)README\.md$/.test(file) && file.includes("/") && !homes.some((home) => file.startsWith(`${home}/`))) {
      lines.push(`${file}: new doc outside the known places (${homes.join(", ")}): move it to one of them`);
    }
    const problem = sizeProblem(file, now, status === "A" || status === "C" ? null : showOr(root, fork, from), sizes, name);
    if (problem) lines.push(problem);
  }
  return { ok: growth === "warn" || !lines.length, lines };
}

module.exports = { docGrowth, sizeProblem, NOT_JUDGED };
