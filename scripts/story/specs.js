// The spec-aware planner's reads (story #326): each open story's spec files (from its
// branch, else the base branch, through read-only git) and its saved job card, parsed into the files it changes, the
// stories it depends on and the config FORMATs it claims; (the start and ship checks over them: overlap.js). Never writes.
// Tests: test/unit/specs.test.js, test/story/story.test.js.
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const Cards = require("./cards");
const { refOf } = require("./clone");
const { isOpen, shortName } = require("./planner");
const { remoteBase } = require("../lib/branches");
const { SPEC_MARKS } = require("../audit/doc-templates");
const { probeSection } = require("./probe-section");
const { useCaseProblems, journeyProblems } = require("./use-cases");
const { ownersOf, mentionsOf, mentionReason } = require("./spec-heading");

const TIMEOUT = 10000;
const byCommit = new Map(); // repository folder -> Map(sha -> { first, texts }): a commit's specs never change (#1175)
const listings = new WeakMap(); // caller's `memo` -> its branch listing; the dashboard keeps it until heads change or 60 s pass
const SKIPPED = ["Test plan", "Status"];
const DEPENDS = /^(\s*)(?:[-*]\s+)?(?:\*\*)?Depends on\b/;
const SPEC_FILE = /^docs\/specs\/[^/]+\.md$/;
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const unique = (list) => [...new Set(list)];
const unquoted = (text) => text.replace(/"[^"\n]*"|“[^”\n]*”/g, "");
const filesIn = (text) => Cards.pathsIn(text); // globs too: they clash through Cards.covers (story #742)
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
    const changes = (Cards.parseCard(text).steps || []).map((step) => step.change).join("\n");
    return { files: unique(Cards.filesOf(text)), depends: [], formats: unique(formatsIn(changes)) };
  }
  const lines = specLines(text);
  const v2 = new RegExp(`^<!--\\s*template:\\s*(?:${SPEC_MARKS.filter((mark) => mark !== "spec").join("|")})\\s*-->`).test(lf(text)); // v2 and later: the `## Touches` section; v1: the `Touches:` field
  const touches = (v2 ? lines.filter((one) => one.section === "Touches").map((one) => one.line) : blocksOf(lines, "Touches:")).join("\n");
  const claims = [...blocksOf(lines, "Created / changed:"), touches, ...lines.filter((one) => one.section.startsWith("Migration")).map((one) => one.line)].join("\n");
  const claimed = touches.split("\n").filter((line) => !/stays out of/i.test(line)).join("\n"); // a path the change stays out of is not declared
  return { files: unique(filesIn(claimed)), depends: unique(dependsIn(lines)), formats: unique(formatsIn(claims)), mark: markOf(text), section: probeSection(text), ...(lines.some((one) => one.section === "Parts" && /^\|\s*Part\s*\|/.test(one.line)) && { parted: true }), cases: markOf(text) === SPEC_MARKS.at(-1) ? [...useCaseProblems(text, { required: true }), ...journeyProblems(text, { required: true })] : [] };
}

const runGit = (args, options) => spawnSync("git", args, { ...options, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
const firstLine = (text) => String(text ?? "").trim().split("\n")[0].trim();

/**
 * Every open story's sources → Map(id → { files, depends, formats, specs, branch, sources: [{ key, files, formats }] }),
 * `.note` the "Specs not read" reason. git(args, { cwd, timeout }) like spawnSync; one for-each-ref (one per `memo`), one
 * grep per commit, one show per spec, kept under the commit's sha; the first timeout or failure to run git ends the reads.
 */
function specSources(store, items, { git = runGit, budgetMs = null, punch = false, memo = null, shared = false, anywhere = false } = {}) { // anywhere (#1534, status): a spec naming the story on any branch read; shared (#1273 value 1): also read the other stories' branches and the base // punch (#1142): a punch list's spec is read too, by its heading id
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
  const refs = new Map(), shas = new Map();
  let listed = (memo && listings.get(memo)) || call(["for-each-ref", "--format=%(refname:short) %(committerdate:unix) %(objectname)", "refs/heads", "refs/remotes/origin"]);
  if (listed && listed.status !== 0) listed = stop(firstLine(listed.stderr)); // not a repository
  else if (listed && memo) listings.set(memo, listed);
  for (const line of lf(listed?.stdout).split("\n").filter(Boolean)) { const [name, at, sha] = line.split(" "); refs.set(name, Number(at) || 0); if (sha) shas.set(name, sha); }
  if (!byCommit.has(cwd)) byCommit.set(cwd, new Map());
  const commits = byCommit.get(cwd);
  if (listed) { const named = new Set(shas.values()); for (const sha of commits.keys()) if (!named.has(sha)) commits.delete(sha); }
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
  // Kept under the commit; a ref without a sha is kept for this run only. A failed read is never kept past it.
  const runOnly = new Map(), failed = new Set();
  const cacheOf = (ref) => {
    const sha = shas.get(ref) || shas.get(ref.replace("refs/remotes/", "")), into = sha ? commits : runOnly, key = sha || ref;
    if (!into.has(key)) into.set(key, { first: null, texts: new Map() });
    return into.get(key);
  };
  const headingsOf = (ref) => {
    const entry = cacheOf(ref);
    if (entry.first) return entry.first;
    const first = new Map();
    first.mentions = new Map();
    if (failed.has(ref)) return first;
    const done = call(["grep", "-n", "-z", "-E", "^# ", ref, "--", "docs/specs/"]);
    if (done?.status !== 0 && done?.status !== 1) { failed.add(ref); if (done) found.note ||= firstLine(done.stderr) || `cannot list specs on ${ref}`; return first; } // 1: no match
    for (const line of lf(done.stdout).split("\n")) {
      const [name, , text] = line.split("\0");
      const file = name?.startsWith(`${ref}:`) ? name.slice(ref.length + 1) : null;
      if (file && text !== undefined && SPEC_FILE.test(file) && !first.has(file)) {
        first.set(file, ownersOf(text));
        first.mentions.set(file, mentionsOf(text));
      }
    }
    entry.first = first;
    return first;
  };
  const textOf = (ref, file) => {
    const { texts } = cacheOf(ref), key = `${ref}:${file}`;
    if (texts.has(file)) return texts.get(file);
    if (failed.has(key)) return null;
    const done = call(["show", key]);
    if (done?.status !== 0) { failed.add(key); if (done) found.note ||= firstLine(done.stderr) || `cannot read ${key}`; return null; }
    texts.set(file, done.stdout);
    return done.stdout;
  };
  const peers = readable ? [...new Map([...(shared ? (store.read?.().items || []).filter(isOpen) : []), ...items].map((one) => [one.id, one])).values()]
    .map((item) => ({ id: item.id, branch: branchOf(item) })).filter((one) => one.branch) : [];
  const bare = items.some((item) => !branchOf(item));
  const headings = new Map(readable ? unique([...peers.map((one) => one.branch), ...(shared || bare ? [baseRef] : [])]).map((ref) => [ref, headingsOf(ref)]) : []);
  const files = unique([...headings.values()].flatMap((one) => [...one.keys()]));
  for (const item of items.filter((one) => isOpen(one) || (punch && require("./list-notes").isPunch(one) && !["done", "inbox", "hold"].includes(one.stage)))) {
    const branch = readable ? branchOf(item) : null;
    const sources = [], mentions = [], own = new Set([item.id]);
    if (readable) for (const file of files) {
      const naming = [...headings.values()].filter((one) => one.mentions.get(file)?.includes(item.id));
      if (!naming.length) continue;
      const listed = unique(naming.flatMap((one) => one.get(file) || []));
      const refs = shared ? unique([branch, ...peers.filter((one) => listed.includes(one.id)).map((one) => one.branch), baseRef].filter(Boolean)) : [branch || baseRef];
      const ref = refs.find((one) => headings.get(one)?.has(file)) || (anywhere && [...headings.keys()].find((one) => headings.get(one).get(file)?.includes(item.id)));
      if (!ref) continue;
      const ids = headings.get(ref).get(file);
      if (!ids.includes(item.id)) {
        if (headings.get(ref).mentions.get(file)?.includes(item.id)) mentions.push(mentionReason(file, item.id, ids));
        continue;
      }
      const text = textOf(ref, file);
      if (text === null) continue;
      ids.forEach((id) => own.add(id));
      sources.push({ key: file, ids, ref, text, ...parseSource(text, "spec") }); // only this copy supplies its critique and yes
    }
    const card = Cards.readCard(store.dir, item.id);
    if (card?.text) sources.push({ key: `card:${item.id}`, ids: [item.id], ...parseSource(card.text, "card"), ...(sources.some((one) => one.parted) && { files: Cards.cardFiles(card) }) });
    const all = (name) => unique(sources.flatMap((one) => one[name]));
    const origin = `origin/${branch}`; // pushed: origin's copy, only when it is another commit than the local one
    found.set(item.id, { files: all("files"), depends: all("depends").filter((id) => !own.has(id)), formats: all("formats"),
      specs: sources.filter((one) => !one.key.startsWith("card:")).map((one) => one.key), branch, sources, mentions,
      ...(refs.has(origin) && (!shas.has(origin) || shas.get(origin) !== shas.get(branch)) && { pushed: origin }) });
  }
  return found;
}

module.exports = { parseSource, specSources, runGit, filesIn, ownersOf };
