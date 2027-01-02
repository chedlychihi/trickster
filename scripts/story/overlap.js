// The start check and the ship check (story #742). Tests: test/story/overlap-refuse.test.js,
// test/story/overlap-inflight.test.js, test/ship/ship-undeclared-touches.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Cards = require("./cards");
const { isOpen } = require("./planner");
const { specSources, runGit } = require("./specs");
const { remoteBase } = require("../lib/branches");
const { extensionKinds, likeOf } = require("./stages");

const TIMEOUT = 10000;
const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const unique = (list) => [...new Set(list)];
const isGlob = (file) => /[*?[{]/.test(file);

// The start check and the ship check ("Touches semantics", story #742): one in-flight set, the
// declared files (spec Touches, card Files) and the files the branch really changed, of every other open story with a branch
// whose PR is not closed or merged.
const wide = (file) => isGlob(file) && !/^[^*?[{/]+\//.test(file); // no literal first folder: `**/*.js`, `*.md`
const folderOf = (file) => (file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : file);
const clash = (a, b, folder) => Cards.covers(a, b) || Cards.covers(b, a) || (folder && !isGlob(a) && !isGlob(b) && folderOf(a) === folderOf(b));

/** The files a branch (or commit) really changed against origin's base (git diff --name-only); null when git cannot say */
function changedOn(store, branch, run) {
  const base = store.config?.branches?.base || "main", cwd = fs.realpathSync.native(store.root);
  for (const from of [remoteBase(base), base]) {
    const done = run(["-c", "core.quotepath=off", "diff", "--name-only", "--no-renames", `${from}...${branch}`], { cwd, timeout: TIMEOUT });
    if (!done.error && done.status === 0) return lf(done.stdout).split("\n").filter(Boolean);
  }
  return null;
}

/** The files an earlier green ship of `branch` held (runs.jsonl); a row git cannot read adds none */
function shippedOn(store, branch, run) {
  const rows = branch ? require("../lib/runs").read(path.join(store.dir, "runs.jsonl")).filter((row) => row.kind === "ship" && row.status === "green" && row.branch === branch && row.sha) : [];
  return new Set(unique(rows.map((row) => row.sha)).flatMap((sha) => changedOn(store, sha, run) || []));
}
const shippedLines = (hits) => unique(hits.map((hit) => `#${hit.other} declares ${hit.mine}; this branch shipped it before, so it is no clash`));

const specOrTest = (file) => /^docs\/specs\//.test(file) || /(^|\/)(tests?|__tests__)\//.test(file) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(file);
/** A local story with no live card, only specs/tests committed or uncommitted, and no open PR has nothing built; unread git or gh still counts as built. */
function quiet(store, item, entry, { git = runGit, prMap }) {
  if ((!item.freed && Cards.readCard(store.dir, item.id)) || entry.branch.startsWith("origin/")) return false;
  // another PC may have pushed code to origin's copy before any PR is open
  const changed = [entry.branch, entry.pushed].filter(Boolean).map((ref) => changedOn(store, ref, git));
  if (!changed.every((files) => files?.every(specOrTest))) return false;
  const run = (args, cwd = store.root) => git(args, { cwd, timeout: TIMEOUT });
  const trees = run(["-c", "core.quotepath=off", "worktree", "list", "--porcelain"]);
  if (trees.error || trees.status !== 0) return false; // no worktree passes; a failed listing does not
  const tree = [...lf(trees.stdout).matchAll(/^worktree (.+)\n(?:HEAD .+\n)?branch refs\/heads\/(.+)$/gm)].find((one) => one[2] === entry.branch)?.[1];
  if (tree) {
    // --no-optional-locks: never take the other agent's index.lock
    const status = run(["--no-optional-locks", "status", "--porcelain", "-z", "-uall"], tree);
    if (status.error || status.status !== 0) return false;
    const rows = String(status.stdout || "").split("\0").filter(Boolean);
    for (let at = 0; at < rows.length; at += 1) {
      const row = rows[at];
      if (!specOrTest(row.slice(3)) || (/[RC]/.test(row.slice(0, 2)) && !specOrTest(rows[++at] || ""))) return false;
    }
  }
  const remotes = run(["remote"]);
  if (remotes.error || remotes.status !== 0) return false;
  const seen = prMap(lf(remotes.stdout).split("\n").includes("origin"));
  return Boolean(seen) && seen.get(entry.branch)?.state !== "OPEN";
}

/** The head branches whose PRs are all closed or merged; none when gh is unreachable: then every branch is in flight */
const finishedBranches = (prs) => new Set([...prs].filter(([, pr]) => pr.state !== "OPEN").map(([branch]) => branch));

// #1273 value 13: with a `## Parts` table and a card naming files, the cards are the claim, not the whole spec
const claimOf = (sources) => (sources.some((one) => one.key.startsWith("card:") && one.files.length) ? sources.filter((one) => !one.parted) : sources);

/**
 * → { mine, later, declares, hits, drafts, shipped }: the lists hold { other, file, branch, mine }; drafts and shipped only warn.
 * `declares`: a card or spec names a file at all, shared ones too. `shipped`: this branch's green ship held the file and
 * the other branch has not changed it. A story on the same branch is never a clash.
 * `mine` is `files` plus the story's own spec files (`exact`: `files` only),
 * a hit a file another in-flight story declares or changed (`declaredOnly`: declares) that clashes with one of mine.
 * Parent and part stories share a spec and never clash. Shared files never clash.
 * `kept`: add the files of earlier cards (a parted spec only, specs.js). `branch`: the story's own, without origin/.
 * `later`: the files of the story's own parted spec, which count only once a card names them (none without card files).
 */
function scan(store, id, files, { git, items = store.read().items, env = process.env, prs, declaredOnly = false, exact = false, kept = false } = {}) {
  let cache = prs; // one gh call a scan; undefined: not asked yet
  const prMap = (origin = true) => (!origin ? (cache = new Map()) : cache === undefined ? (cache = require("../lib/gh").prsByBranch(store.root, env, { unread: true })) : cache);
  const planner = store.config?.planner || {}, shared = planner.sharedFiles || [], folder = planner.overlapGranularity === "folder";
  const self = items.find((item) => item.id === id);
  const others = items.filter((item) => isOpen(item) && item.id !== id && !(self && require("./on-top").pair(store, self, item, git ? { git } : {}))); // #1273 value 4
  const sources = specSources(store, [...(self ? [self] : []), ...others], { shared: true, ...(git ? { git } : {}) });
  const own = (sources.get(id)?.sources || []).filter((one) => !one.key.startsWith("card:"));
  const branch = sources.get(id)?.branch?.replace(/^origin\//, "");
  if (kept) files = unique([...files, ...(sources.get(id)?.sources.find((one) => one.key === `card:${id}`)?.files || [])]);
  const apart = files.length ? own.filter((one) => one.parted) : [];
  const later = apart.flatMap((one) => one.files);
  const named = unique([...files, ...(exact ? [] : own.filter((one) => !apart.includes(one)).flatMap((one) => one.files))]);
  const mine = named.filter((file) => !shared.includes(file)), declares = named.length > 0;
  const keys = new Set(own.map((one) => one.key));
  const hits = [], drafts = [], shipped = [];
  let held;
  for (const item of others) {
    const entry = sources.get(item.id);
    if (!entry?.branch || entry.branch.replace(/^origin\//, "") === branch) continue;
    const declared = claimOf(entry.sources).filter((one) => !keys.has(one.key)).flatMap((one) => one.files);
    const theirs = unique([...declared, ...(declaredOnly ? [] : changedOn(store, entry.branch, git || runGit) || [])]).filter((file) => !shared.includes(file));
    // exact: every file of mine a claim matches, so an area page cannot hide a second file
    const clashes = theirs.map((file) => mine.filter((name) => clash(name, file, folder)).map((name) => ({ other: item.id, file, branch: entry.branch, mine: name })));
    const first = (lists) => lists.flatMap((list) => list.slice(0, exact ? undefined : 1));
    if (!clashes.some((list) => list.length)) continue;
    if (quiet(store, item, entry, { git, prMap })) { drafts.push(...first(clashes)); continue; }
    held ||= shippedOn(store, branch, git || runGit);
    const changes = held.size ? [entry.branch, entry.pushed].filter(Boolean).map((ref) => changedOn(store, ref, git || runGit)) : [];
    const passes = (hit) => held.has(hit.mine) && changes.every((list) => list && !list.includes(hit.mine));
    hits.push(...first(clashes.map((list) => list.filter((hit) => !passes(hit)))));
    shipped.push(...clashes.flat().filter(passes));
  }
  if (!hits.length && !drafts.length && !shipped.length) return { mine, later, declares, hits, drafts, shipped };
  const done = finishedBranches(prMap() || new Map());
  const open = (hit) => !done.has(hit.branch.replace(/^origin\//, ""));
  return { mine, later, declares, hits: hits.filter(open), drafts: drafts.filter(open), shipped: shipped.filter(open) };
}

const draftWarnings = (drafts, key) => unique(drafts.map((hit) => `#${hit.other} has nothing built and declares ${hit[key]}; it must look again before it starts`));

/**
 * The start check of `card save` and `card brief`: { refuse, warn }, lines. A too-wide glob or no Touches (planner.requireTouches)
 * refuses; a clash with built work refuses, or warns under planner.overlap=warn; drafts always warn; planner.groupSmall offers the shared branch.
 */
function startCheck(store, id, files, options) {
  const planner = store.config?.planner || {};
  const result = decide(id, scan(store, id, files, options), planner);
  if (!result.refuse.length && !options?.readOnly) started(store, id);
  return result;
}

/** Clear the freed mark only after the whole card validation passed, under the start lock. */
function started(store, id) {
  require("./on-top").prove(store, id);
  const own = store.read().items.find((item) => item.id === id);
  if (own?.freed) return store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => { const { freed, ...rest } = item; return item.id === id ? rest : item; }) } }));
}

function decide(id, { mine, declares, hits, drafts, shipped }, planner) {
  const broad = mine.filter(wide);
  const refuse = broad.map((glob) => `refused: "${glob}" in #${id} is too wide; name folders or files`);
  if (!declares && planner.requireTouches !== false) refuse.push(`refused: #${id} declares no Touches; add a "Touches: <files>" line to its spec or a File column step to its card, then run again`);
  const offer = planner.groupSmall !== false;
  const lines = unique(hits.map((hit) => `#${hit.other} declares ${hit.file}`));
  const folded = unique(hits.map((hit) => hit.other)).flatMap((other) => [...(offer ? [`or fold #${id} into #${other}: trickster story put ${id} into ${other}`] : []),
    `or, when #${id} is built on #${other}'s branch: trickster story set ${id} --after ${other}`]);
  const warn = [...shippedLines(shipped), ...draftWarnings(drafts, "file")].map((line) => `Warning: ${line}`);
  if (planner.overlap === "warn") return { refuse, warn: [...lines.map((line) => `Warning: ${line}`), ...folded, ...warn] };
  return { refuse: [...refuse, ...lines.map((line) => `refused: ${line}`), ...folded], warn };
}

/** Does HEAD of `tree` merge cleanly with `branch`, local and origin's where both are there, without copied work in `file`? Neither: no */
function mergesCleanly(store, tree, branch, file, git = runGit) {
  const run = (...args) => git(args, { cwd: tree, timeout: TIMEOUT });
  const name = branch.replace(/^origin\//, "");
  if (name.startsWith("-")) return false;
  const copies = [name, `origin/${name}`].map((ref) => ({ ref, done: run("rev-parse", "--verify", "--quiet", `${ref}^{commit}`) }));
  if (copies.some(({ done }) => done.error || ![0, 1].includes(done.status))) return false;
  const refs = copies.filter(({ done }) => done.status === 0).map(({ ref }) => ref);
  const changed = refs.map((ref) => changedOn(store, ref, git));
  if (changed.includes(null) || !changed.some((files) => files.length)) return false;
  const base = store.config?.branches?.base || "main", origin = remoteBase(base);
  const found = run("rev-parse", "--verify", "--quiet", `${origin}^{commit}`);
  if (found.error || ![0, 1].includes(found.status)) return false;
  const tip = found.status === 0 ? origin : base;
  const path = `:(top,literal)${file}`; // `[id]` in a name is no pattern
  return refs.every((ref) => {
    // A copied edit or deletion merges cleanly but still belongs to the other story.
    const same = run("diff", "--quiet", ref, "HEAD", "--", path);
    if (same.error || ![0, 1].includes(same.status)) return false;
    if (same.status === 0) {
      const baseline = run("diff", "--quiet", tip, "HEAD", "--", path);
      if (baseline.error || baseline.status !== 0) return false;
    }
    const shared = run("merge-base", "--all", "HEAD", ref);
    const commits = lf(shared.stdout).split(/\s+/).filter(Boolean);
    if (shared.error || shared.status !== 0 || !commits.length) return false;
    // A branch already folded into HEAD has nothing left to conflict, but still needs its own merge gate.
    if (!commits.every((commit) => {
      const held = run("merge-base", "--is-ancestor", commit, tip);
      return !held.error && held.status === 0;
    })) return false;
    const merged = run("merge-tree", "--write-tree", "HEAD", ref);
    if (merged.error || merged.status !== 0) return false;
    // With own edits around copied work the merge adds less of the file than the other branch changed.
    const size = (from, to) => run("diff", "--numstat", "--no-renames", from, to, "--", path);
    const theirs = size(commits[0], ref), added = size("HEAD", lf(merged.stdout).split("\n")[0]);
    return [theirs, added].every((one) => !one.error && one.status === 0) && theirs.stdout === added.stdout;
  });
}

/** #973: per text both sides changed since the branch began, the line that says to read it whole */
function mainChanged(tree, base, config, git = runGit) {
  const read = (...args) => { const done = git(["-c", "core.quotepath=off", ...args], { cwd: tree, timeout: TIMEOUT }); return done.status === 0 ? lf(done.stdout).split("\n").filter(Boolean) : []; };
  const tip = remoteBase(base);
  const oldest = read("rev-list", "--first-parent", `${tip}..HEAD`).at(-1);
  if (!oldest) return [];
  const theirs = new Set(read("diff", "--name-only", `${oldest}^`, tip));
  const { isDocsFile } = require("../checks/feature-tests");
  return read("diff", "--name-only", `${tip}...HEAD`)
    .filter((file) => theirs.has(file) && (/\.md$/i.test(file) || isDocsFile(file, config)))
    .map((file) => `main changed ${file} since your branch began: read the whole file`);
}

/** At ship: changed files outside the story's declared files → { lines, warnings, notes }; built clashes can stop, drafts warn, unclaimed files get a note. */
function undeclaredChanges(store, id, changed, options) {
  const shared = store.config?.planner?.sharedFiles || [];
  const card = Cards.readCard(store.dir, id);
  const { mine: declared, later, shipped } = scan(store, id, card ? Cards.filesOf(card.text) : [], { ...options, declaredOnly: true, kept: true });
  const outside = changed.filter((file) => !shared.includes(file) && !declared.some((one) => Cards.covers(one, file)));
  const passed = (hits) => shippedLines(hits.filter((hit) => changed.includes(hit.mine)));
  if (!outside.length) return { lines: [], warnings: passed(shipped), notes: [] };
  const { hits, drafts, shipped: past } = scan(store, id, outside, { ...options, declaredOnly: true, exact: true });
  // #1273: a later part's file is held by another story's real change too; only an area page can pass a clean trial merge.
  const listed = outside.filter((file) => later.some((one) => Cards.covers(one, file)));
  const changedScan = listed.length ? scan(store, id, listed, { ...options, declaredOnly: false, exact: true }) : { hits: [], drafts: [], shipped: [] };
  const changedOnly = changedScan.hits
    .filter((hit) => !hits.some((one) => one.mine === hit.mine && one.other === hit.other));
  const all = [...hits, ...changedOnly];
  const draftHits = [...drafts, ...changedScan.drafts];
  const before = [...shipped, ...past, ...changedScan.shipped];
  const taken = new Set([...all, ...draftHits, ...before].map((hit) => hit.mine));
  const story = all.length > 0 && options?.tree ? store.read().items.find((item) => item.id === id) : null;
  const short = all.length > 0 && options?.tree && require("../checks/short-path").pathOf(options.tree, store, "HEAD").path === "short";
  const isFix = story && [story.kind, likeOf(story.kind, extensionKinds(store.config))].includes("fix");
  const clean = options?.tree ? all.filter((hit) => (/^docs\/features\/[^/]+\.md$/.test(hit.mine)
    || (!listed.includes(hit.mine) && (short || isFix))) && mergesCleanly(store, options.tree, hit.branch, hit.mine, options.git)) : [];
  const action = (hit) => changedOnly.includes(hit) ? "changed" : "declared";
  const warnings = unique([...passed(before), ...draftWarnings(draftHits, "mine"), ...clean.map((hit) => `Undeclared change: ${hit.mine} is ${action(hit)} by #${hit.other}; a trial merge of ${hit.branch} is clean`)]);
  const fix = later.length ? ": add it to the card and save it again, or" : ". Add it to Touches or";
  const lines = unique(all.filter((hit) => !clean.includes(hit)).map((hit) => `Undeclared change: ${hit.mine} is ${action(hit)} by #${hit.other}; #${id} did not declare it${fix} run: trickster story put ${id} into ${hit.other}`));
  const free = outside.filter((file) => !taken.has(file));
  return { lines, warnings, notes: free.length ? [`note: ${free.length} changed file${free.length === 1 ? " is" : "s are"} outside #${id}'s declared Touches: ${free.slice(0, 5).join(", ")}${free.length > 5 ? ` and ${free.length - 5} more` : ""}`] : [] };
}

module.exports = { changedOn, scan, startCheck, started, undeclaredChanges, mainChanged };
