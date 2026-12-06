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

// The start check and the ship check (docs/specs/parallel-builds.md, "Touches semantics", story #742): one in-flight set, the
// declared files (spec Touches, card Files) and the files the branch really changed, of every other open story with a branch
// whose PR is not closed or merged.
const wide = (file) => isGlob(file) && !/^[^*?[{/]+\//.test(file); // no literal first folder: `**/*.js`, `*.md`
const folderOf = (file) => (file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : file);
const clash = (a, b, folder) => Cards.covers(a, b) || Cards.covers(b, a) || (folder && !isGlob(a) && !isGlob(b) && folderOf(a) === folderOf(b));

/** The files a branch really changed against origin's base (git diff --name-only); none when git cannot say */
function changedOn(store, branch, run) {
  const base = store.config?.branches?.base || "main", cwd = fs.realpathSync.native(store.root);
  for (const from of [remoteBase(base), base]) {
    const done = run(["-c", "core.quotepath=off", "diff", "--name-only", `${from}...${branch}`], { cwd, timeout: TIMEOUT });
    if (!done.error && done.status === 0) return lf(done.stdout).split("\n").filter(Boolean);
  }
  return [];
}

/** The head branches whose PRs are all closed or merged (gh, one call); none when gh is unreachable: then every branch is in flight */
function finishedBranches(store, env) {
  try {
    const { git, repoOf } = require("../ship/context");
    let repo = null;
    try { repo = repoOf(git(store.root, "config", "--get", "remote.origin.url")); } catch { /* no origin: gh decides */ }
    const prs = require("../lib/gh").ghJson(["pr", "list", ...(repo ? ["--repo", repo] : []), "--state", "all", "--limit", "500", "--json", "state,headRefName"], { env, cwd: store.root }) || [];
    const open = new Set(prs.filter((pr) => pr.state === "OPEN").map((pr) => pr.headRefName));
    return new Set(prs.filter((pr) => !open.has(pr.headRefName)).map((pr) => pr.headRefName));
  } catch { return new Set(); }
}

/**
 * → { mine, hits: [{ other, file, branch, mine }] }: `mine` is `files` plus the story's own spec files (`exact`: `files` only),
 * a hit a file another in-flight story declares or changed (`declaredOnly`: declares) that clashes with one of mine.
 * Parent and part stories share a spec and never clash. Shared files never count.
 */
function scan(store, id, files, { git, items = store.read().items, env = process.env, declaredOnly = false, exact = false } = {}) {
  const planner = store.config?.planner || {}, shared = planner.sharedFiles || [], folder = planner.overlapGranularity === "folder";
  const self = items.find((item) => item.id === id);
  const others = items.filter((item) => isOpen(item) && item.id !== id && !(self && (self.parent === item.id || item.parent === id || (self.parent && self.parent === item.parent))));
  const sources = specSources(store, [...(self ? [self] : []), ...others], git ? { git } : {});
  const own = (sources.get(id)?.sources || []).filter((one) => !one.key.startsWith("card:"));
  const mine = unique([...files, ...(exact ? [] : own.flatMap((one) => one.files))]).filter((file) => !shared.includes(file));
  const keys = new Set(own.map((one) => one.key));
  const hits = others.flatMap((item) => {
    const entry = sources.get(item.id);
    if (!entry?.branch) return [];
    const declared = entry.sources.filter((one) => !keys.has(one.key)).flatMap((one) => one.files);
    const theirs = unique([...declared, ...(declaredOnly ? [] : changedOn(store, entry.branch, git || runGit))]).filter((file) => !shared.includes(file));
    return theirs.flatMap((file) => { const one = mine.find((name) => clash(name, file, folder)); return one ? [{ other: item.id, file, branch: entry.branch, mine: one }] : []; });
  });
  if (!hits.length) return { mine, hits };
  const done = finishedBranches(store, env);
  return { mine, hits: hits.filter((hit) => !done.has(hit.branch.replace(/^origin\//, ""))) };
}

/** The clashes of `files` (a card's Files) with the other in-flight stories → [{ other, file, branch }] */
const overlapWarnings = (store, id, files, options) => scan(store, id, files, options).hits.map(({ mine: _, ...hit }) => hit);

/**
 * The start check of `card save` and `card brief`: { refuse, warn }, lines. A too-wide glob or no Touches (planner.requireTouches)
 * refuses; a clash refuses, or warns under planner.overlap=warn; planner.groupSmall offers the shared branch.
 */
function startCheck(store, id, files, options) {
  const planner = store.config?.planner || {};
  const { mine, hits } = scan(store, id, files, options);
  const broad = mine.filter(wide);
  if (broad.length) return { refuse: broad.map((glob) => `refused: "${glob}" in #${id} is too wide; name folders or files`), warn: [] };
  if (!mine.length && planner.requireTouches !== false) return { refuse: [`refused: #${id} declares no Touches; add a "Touches: <files>" line to its spec or card Files, then run again`], warn: [] };
  const offer = planner.groupSmall !== false;
  const lines = unique(hits.map((hit) => `#${hit.other} declares ${hit.file}${offer ? `; put #${id} on its branch: trickster story set ${id} --parent ${hit.other}` : ""}`));
  if (planner.overlap === "warn") return { refuse: [], warn: lines.map((line) => `Warning: ${line}`) };
  const folded = offer ? unique(hits.map((hit) => hit.other)).map((other) => `or fold #${id} into #${other}: trickster story merge ${id} ${other}`) : [];
  return { refuse: [...lines.map((line) => `refused: ${line}`), ...folded], warn: [] };
}

/** At ship: the changed files outside the story's declared files → { lines, notes }; a line when another in-flight story declares one, a note for the rest */
function undeclaredChanges(store, id, changed, options) {
  const shared = store.config?.planner?.sharedFiles || [];
  const card = Cards.readCard(store.dir, id);
  const { mine: declared } = scan(store, id, card ? filesIn(Cards.sectionsOf(card.text).Files || "") : [], { ...options, declaredOnly: true });
  const outside = changed.filter((file) => !shared.includes(file) && !declared.some((one) => Cards.covers(one, file)));
  if (!outside.length) return { lines: [], notes: [] };
  const { hits } = scan(store, id, outside, { ...options, declaredOnly: true, exact: true });
  const taken = new Set(hits.map((hit) => hit.mine));
  const lines = unique(hits.map((hit) => `Undeclared change: ${hit.mine} is declared by #${hit.other}; #${id} did not declare it. Add it to Touches or put both stories on one branch`));
  const free = outside.filter((file) => !taken.has(file));
  return { lines, notes: free.length ? [`note: ${free.length} changed file${free.length === 1 ? " is" : "s are"} outside #${id}'s declared Touches: ${free.slice(0, 5).join(", ")}${free.length > 5 ? ` and ${free.length - 5} more` : ""}`] : [] };
}

module.exports = { parseSource, specSources, overlapWarnings, startCheck, undeclaredChanges };
