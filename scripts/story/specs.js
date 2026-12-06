// The spec-aware planner's reads (docs/specs/spec-aware-planner.md, story #326): each open story's spec files (from its
// branch, else the base branch, through read-only git) and its saved job card, parsed into the files it changes, the
// stories it depends on and the config FORMATs it claims; and the card-save overlap warnings. Never writes.
// Tests: test/specs.test.js, test/journeys/planner.test.js, test/journeys/story.test.js.
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const Cards = require("./cards");
const { refOf } = require("./clone");
const { isOpen, shortName } = require("./planner");
const { remoteBase } = require("../lib/branches");
const { SPEC_MARKS } = require("../audit/doc-templates");
const { probeSection } = require("./probe-section");

const TIMEOUT = 10000;
const SKIPPED = ["Test plan", "Status"];
const DEPENDS = /^(\s*)(?:[-*]\s+)?(?:\*\*)?Depends on\b/;
const SPEC_FILE = /^docs\/specs\/[^/]+\.md$/;
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const unique = (list) => [...new Set(list)];
const unquoted = (text) => text.replace(/"[^"\n]*"|“[^”\n]*”/g, "");
const isGlob = (file) => /[*?[{]/.test(file);
const filesIn = (text) => Cards.pathsIn(text).filter((file) => !isGlob(file));
const formatsIn = (text) => [...unquoted(text).matchAll(/\bFORMAT (\d+)\b|\bto: (\d+)\b/g)].map((match) => Number(match[1] ?? match[2]));
const idsIn = (text) => [...unquoted(text).matchAll(/#(\d+)(?!\d)/g)].map((match) => Number(match[1]));
const indentOf = (line) => /^\s*/.exec(line)[0].length;

/** A spec's lines with their `## ` section, the Test plan and Status lines left out */
function specLines(text) {
  let section = "";
  return lf(text).split("\n").flatMap((line) => {
    const heading = /^#{1,2}\s+(.+?)\s*$/.exec(line);
    if (heading) { section = heading[1]; return []; }
    return SKIPPED.some((name) => section.startsWith(name)) ? [] : [{ line, section }];
  });
}

/** The label line starting with `label` and its indented lines, each block one text */
const blocksOf = (lines, label) => lines.flatMap(({ line }, at) => {
  if (!line.startsWith(label)) return [];
  const end = lines.findIndex((one, after) => after > at && !/^\s+\S/.test(one.line));
  return [lines.slice(at, end < 0 ? undefined : end).map((one) => one.line).join("\n")];
});

/** The ids of every line starting with Depends on and of its more indented continuation lines */
function dependsIn(lines) {
  const ids = [];
  lines.forEach(({ line }, at) => {
    const found = DEPENDS.exec(line);
    if (!found) return;
    const block = [line];
    for (const next of lines.slice(at + 1)) { if (!/\S/.test(next.line) || indentOf(next.line) <= found[1].length) break; block.push(next.line); }
    ids.push(...idsIn(block.join("\n")));
  });
  return ids;
}

/** A spec's mark: its exact first line `<!-- template: <mark> -->` (CRLF as LF, no BOM) when the mark is one of SPEC_MARKS, else null */
const markOf = (text) => SPEC_MARKS.find((mark) => lf(text).split("\n")[0] === `<!-- template: ${mark} -->`) || null;

/** Pure: a spec's or card's { files, depends, formats } (every FORMAT n; globs skipped; the version and shared filters are clashesOf's) */
function parseSource(text, kind = "spec") {
  if (kind === "card") {
    const sections = Cards.sectionsOf(text);
    const body = [sections.Files, sections.Build].filter(Boolean).join("\n");
    return { files: unique(filesIn(body)), depends: [], formats: unique(formatsIn(body)) };
  }
  const lines = specLines(text);
  const v2 = new RegExp(`^<!--\\s*template:\\s*(?:${SPEC_MARKS.filter((mark) => mark !== "spec").join("|")})\\s*-->`).test(lf(text)); // v2 and later: the `## Touches` section; v1: the `Touches:` field
  const touches = (v2 ? lines.filter((one) => one.section === "Touches").map((one) => one.line) : blocksOf(lines, "Touches:")).join("\n");
  const claims = [...blocksOf(lines, "Created / changed:"), touches, ...lines.filter((one) => one.section.startsWith("Migration")).map((one) => one.line)].join("\n");
  return { files: unique(filesIn(touches)), depends: unique(dependsIn(lines)), formats: unique(formatsIn(claims)), mark: markOf(text), section: probeSection(text) };
}

const runGit = (args, options) => spawnSync("git", args, { ...options, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();

/**
 * Every open story's sources → Map(id → { files, depends, formats, specs, branch, sources: [{ key, files, formats }] }),
 * `.note` the "Specs not read" reason. git(args, { cwd, timeout }) like spawnSync; one for-each-ref, one grep per ref,
 * one show per spec, cached for the run only; the first timeout or failure to run git ends the reads (cards only).
 */
function specSources(store, items, { git = runGit, budgetMs = null } = {}) {
  const config = store.config || {};
  const deadline = budgetMs === null ? Infinity : Date.now() + budgetMs; // one deadline across the git calls (#698)
  const cwd = fs.realpathSync.native(store.root);
  const clone = typeof store.clone === "function" ? store.clone() : null;
  const found = new Map();
  let stopped = false;
  const stop = (reason) => { stopped = true; found.note = reason || "git failed"; return null; };
  const call = (args) => {
    if (stopped) return null;
    if (Date.now() >= deadline) return stop("spec budget ran out");
    const done = git(["-c", "core.quotepath=off", ...args], { cwd, timeout: Math.min(TIMEOUT, Math.max(1, deadline - Date.now())) });
    if (done.error) return stop(done.error.code === "ETIMEDOUT" ? `git timed out after ${TIMEOUT / 1000} s` : firstLine(done.error.message));
    return done;
  };
  // Every branch and its newest commit time
  const refs = new Map();
  let listed = call(["for-each-ref", "--format=%(refname:short) %(committerdate:unix)", "refs/heads", "refs/remotes/origin"]);
  if (listed && listed.status !== 0) listed = stop(firstLine(listed.stderr)); // not a repository
  for (const line of lf(listed?.stdout).split("\n").filter(Boolean)) { const at = line.lastIndexOf(" "); refs.set(line.slice(0, at), Number(line.slice(at + 1)) || 0); }
  const base = config.branches?.base || "main";
  // for-each-ref lengthens short names when tags collide; read origin's base by its full ref.
  const remote = remoteBase(base);
  const remoteNames = [remote.slice("refs/".length), remote.slice("refs/remotes/".length)];
  const baseRef = [base, `heads/${base}`, `refs/heads/${base}`].find((name) => refs.has(name))
    || (remoteNames.some((name) => refs.has(name)) ? remote : null);
  if (listed && !baseRef) found.note = `base branch ${base} not found`;
  const readable = Boolean(listed && baseRef);
  const newest = (names) => names.sort((a, b) => refs.get(b) - refs.get(a))[0];
  const branchOf = (item) => {
    if (item.link?.branch) return [item.link.branch, `origin/${item.link.branch}`].find((name) => refs.has(name)) || null;
    const starts = (config.branches?.prefixes || ["feature", "fix", "chore", "docs"]).map((prefix) => `${prefix}/${refOf(item.id, clone)}-`);
    const named = [...refs.keys()].filter((name) => starts.some((start) => name.startsWith(start) || name.startsWith(`origin/${start}`)));
    return newest(named.filter((name) => !name.startsWith("origin/"))) || newest(named) || null;
  };
  const headings = new Map(), texts = new Map();
  const headingsOf = (ref) => {
    if (!headings.has(ref)) {
      const done = call(["grep", "-n", "-z", "-E", "^# ", ref, "--", "docs/specs/"]);
      const first = new Map();
      for (const line of lf(done?.status === 0 ? done.stdout : "").split("\n")) {
        const [name, , text] = line.split("\0");
        const file = name?.startsWith(`${ref}:`) ? name.slice(ref.length + 1) : null;
        if (file && text !== undefined && SPEC_FILE.test(file) && !first.has(file)) first.set(file, idsIn(text));
      }
      headings.set(ref, first);
    }
    return headings.get(ref);
  };
  const textOf = (ref, file) => {
    const key = `${ref}:${file}`;
    if (!texts.has(key)) { const done = call(["show", key]); texts.set(key, done?.status === 0 ? done.stdout : null); }
    return texts.get(key);
  };
  for (const item of items.filter(isOpen)) {
    const branch = readable ? branchOf(item) : null;
    const sources = [], own = new Set([item.id]);
    if (readable) for (const [file, ids] of headingsOf(branch || baseRef)) {
      if (!ids.includes(item.id)) continue;
      const text = textOf(branch || baseRef, file);
      if (text === null) continue;
      ids.forEach((id) => own.add(id));
      sources.push({ key: file, ids, ...parseSource(text, "spec") });
    }
    const card = Cards.readCard(store.dir, item.id);
    if (card?.text) sources.push({ key: `card:${item.id}`, ids: [item.id], ...parseSource(card.text, "card") });
    const all = (name) => unique(sources.flatMap((one) => one[name]));
    found.set(item.id, { files: all("files"), depends: all("depends").filter((id) => !own.has(id)), formats: all("formats"),
      specs: sources.filter((one) => !one.key.startsWith("card:")).map((one) => one.key), branch, sources });
  }
  return found;
}

/** The card-save warnings: each file of `files` another open story with a branch also changes (its card and spec) */
function overlapWarnings(store, id, files, { git, items = store.read().items } = {}) {
  const shared = store.config?.planner?.sharedFiles || [];
  const mine = files.filter((file) => !isGlob(file) && !shared.includes(file));
  const others = items.filter((item) => isOpen(item) && item.id !== id);
  const sources = specSources(store, others, git ? { git } : {});
  return others.flatMap((item) => {
    const entry = sources.get(item.id);
    if (!entry?.branch) return [];
    return mine.filter((file) => entry.files.some((one) => Cards.covers(one, file) || Cards.covers(file, one)))
      .map((file) => `Warning: #${item.id} (${shortName(item.title)}) on ${entry.branch} also changes ${file}`);
  });
}

module.exports = { parseSource, specSources, overlapWarnings };
