// #894: compare the agreed spec's portable pin with first-parent merges on the base. Git failures never close a door.
const path = require("node:path");
const { runGit, filesIn } = require("./specs");
const { covers } = require("./cards");
const { VERSION_FILES } = require("../lib/source");
const { remoteBase } = require("../lib/branches");

const lf = (text) => String(text ?? "").replace(/\r\n?/g, "\n");
const glob = (file) => /[*?[{]/.test(file);
const unique = (list) => [...new Set(list)];

/** The Touches section without its test rows: a row or line starting Test, Old test or New test, up to the next row or label (#1172) */
function touchesFiles(text) {
  let test = false;
  const kept = (require("./spec-ready").sectionOf(text, "Touches") || "").split("\n").filter((line) => {
    if (!line.trim() || /^(\||[-*] |\*\*|[A-Z][\w ,()]{0,40}:)/.test(line)) test = false;
    test ||= /^[\s|*-]*(Test|Old test|New test)/.test(line);
    return !test;
  });
  return filesIn(kept.join("\n"));
}

/** The Files and callers block (including its indented continuations), not the old-test or in-flight lists; without one, Touches. */
function namedFiles(text) {
  const lines = lf(text).split("\n"), at = lines.findIndex((line) => /^\*\*Files and callers\*\*:/.test(line));
  if (at < 0) return touchesFiles(text);
  let end = at + 1;
  while (end < lines.length && /^\s+\S/.test(lines[end])) end++;
  return filesIn(lines.slice(at, end).join("\n"));
}
// a path the base holds (`rooted`) matches from the repository root only, never by its end
const touches = (named, file, rooted) => named.some((one) => (rooted?.has(one) ? one === file : covers(one, file)) || (!glob(one) && path.posix.dirname(one) === path.posix.dirname(file)));

/** Missing optional refs/objects are ordinary git answers; unreadable history is an error, handled by scan. */
function reader(store, git) {
  return (args, optional = false) => {
    const done = git(["-c", "core.quotepath=off", ...args], { cwd: store.root, timeout: 10000 });
    if (done.error || done.status === null || (done.status !== 0 && !optional)) throw new Error(done.error?.message || require("../lib/address").redact(done.stderr || "git failed"));
    return done.status === 0 ? lf(done.stdout).trimEnd() : null;
  };
}
function baseHead(store, read) {
  const base = store.config?.branches?.base || "main";
  const local = read(["rev-parse", "--verify", `refs/heads/${base}^{commit}`], true);
  const remote = read(["rev-parse", "--verify", `${remoteBase(base)}^{commit}`], true);
  if (!local && !remote) throw new Error(`base branch ${base} not readable`);
  return !remote || (local && read(["merge-base", "--is-ancestor", remote, local], true) !== null) ? local : remote;
}

/** Legacy: blame the Owner line itself, then take the merge base at that commit, never today's branch head. */
function legacyPin(spec, head, read) {
  const at = lf(spec.text).split("\n").findIndex((line) => /^Owner:/.test(line)) + 1;
  const blame = read(["blame", "--porcelain", "-L", `${at},${at}`, spec.ref, "--", spec.key]);
  const commit = /^([0-9a-f]{40})\b/.exec(blame)?.[1];
  if (!commit) throw new Error("Owner line's commit not readable");
  return read(["merge-base", commit, head]);
}

function inspect(store, item, spec, git, { readOnly = false } = {}) {
  const read = reader(store, git);
  let head = baseHead(store, read);
  const mergeBase = read(["merge-base", spec.ref, head]);
  const owner = spec.critique?.owner;
  if (!owner) return { line: null, head, mergeBase, merges: [] };
  let pin = owner.checked || owner.main || legacyPin(spec, head, read);
  if (read(["cat-file", "-e", `${pin}^{commit}`], true) === null) {
    if (!readOnly) read(["fetch", "--no-tags", "origin"], true); // a preview never changes refs or FETCH_HEAD
    head = baseHead(store, read);
    if (read(["cat-file", "-e", `${pin}^{commit}`], true) === null) return { head, mergeBase, pin, merges: [], unknown: true,
      line: `#${item.id}: the spec is stale: main ${pin} is unknown${readOnly ? "" : " after fetching"}: compare the whole spec (trickster story spec-ready ${item.id} --changes)` };
  }
  if (read(["merge-base", "--is-ancestor", pin, head], true) === null) return { head, mergeBase, pin, merges: [], unknown: true,
    line: `#${item.id}: the spec is stale: main ${pin} is outside the base history: compare the whole spec (trickster story spec-ready ${item.id} --changes)` };
  const shared = store.config?.planner?.sharedFiles || [];
  const allowed = (file) => !VERSION_FILES.includes(file) && !shared.some((one) => covers(one, file));
  const paths = namedFiles(spec.text), named = paths.filter(allowed);
  const slashed = named.filter((one) => one.includes("/") && !glob(one));
  const rooted = new Set(slashed.length ? read(["ls-tree", "--name-only", head, "--", ...slashed]).split("\n") : []);
  const tracks = require("./tracks").activeOf(require("./tracks").readPlan(store.dir));
  const peers = tracks.filter((track) => track.stories.includes(item.id)).flatMap((track) => track.stories);
  const log = read(["log", "--first-parent", "--merges", "--format=%H%x00%P%x00%s", `${pin}..${head}`]);
  const merges = [];
  for (const line of log.split("\n").filter(Boolean)) {
    const [sha, parents, subject] = line.split("\0");
    const branch = / from [^/]+\/(\S+)/.exec(subject)?.[1];
    const id = Number(/(?:^|\/)(?:[a-z]-)?(\d+)(?:-|$)/.exec(branch || "")?.[1] || /(?:story\s+#?|\(#)(\d+)/i.exec(subject)?.[1]) || null;
    if (id === item.id || (branch && (branch === item.link?.branch || branch === spec.ref))) continue;
    const pr = /pull request #(\d+)/.exec(subject)?.[1];
    const files = read(["diff", "--name-only", parents.split(" ")[0], sha, "--"]).split("\n").filter(Boolean);
    const sameTrack = id && peers.includes(id);
    const byTrack = sameTrack && !paths.length; // #1172: a spec that names a path is judged by its paths
    const counted = files.filter((file) => {
      if (!allowed(file)) return false;
      if (!file.startsWith("docs/")) return byTrack || touches(named, file, rooted);
      if (!/^docs\/specs\/[^/]+\.md$/.test(file) || !id) return false;
      const text = read(["show", `${sha}:${file}`], true) ?? read(["show", `${parents.split(" ")[0]}:${file}`], true);
      return text !== null && require("./spec-heading").ownersOf(text).includes(id) && (byTrack || namedFiles(text).filter(allowed).some((other) => touches(named, other, rooted) || named.some((file) => touches([other], file))));
    }).sort((a, b) => Number(named.some((one) => covers(one, b))) - Number(named.some((one) => covers(one, a))) || a.localeCompare(b));
    if (counted.length) merges.push({ sha, id, pr, subject, files: counted });
  }
  const names = merges.slice(0, 5).map((merge) => `${merge.id ? `#${merge.id}` : merge.sha.slice(0, 9)} (${merge.files[0]})`).join(", ");
  return { pin, head, mergeBase, merges, line: merges.length ? `#${item.id}: the spec is stale: ${merges.length} merges since ${owner.checkedDay || owner.day} touch its area: ${names}${merges.length > 5 ? `, +${merges.length - 5} more` : ""}: compare them (trickster story spec-ready ${item.id} --changes)` : null };
}

function scan(store, item, spec, { git = runGit, strict = false, readOnly = false } = {}) {
  if (strict) return inspect(store, item, spec, git, { readOnly });
  try { return inspect(store, item, spec, git, { readOnly }); } catch (error) {
    process.stderr.write(`warning: #${item.id}: the stale spec check failed (${String(error.message).trim().split("\n")[0].slice(0, 160)}); work goes on: run trickster doctor\n`);
    return { line: null, merges: [], error: true };
  }
}

/** The counted merges and their diffs; large diffs become a file list and a literal command to read the rest. */
function changes(store, item, spec, result) {
  const read = reader(store, runGit);
  if (result.unknown) return `${result.line}\n${spec.text}`;
  const diffs = result.merges.map((merge) => read(["diff", `${merge.sha}^1`, merge.sha, "--", ...merge.files]));
  const large = diffs.reduce((total, diff) => total + diff.split("\n").length, 0) > 400;
  return result.merges.map((merge, at) => {
    const heading = `${merge.id ? `#${merge.id}` : merge.sha.slice(0, 9)}${merge.pr ? ` (PR #${merge.pr})` : ""}: ${merge.files.join(", ")}`;
    const quote = (word) => `'${word.replace(/'/g, "''")}'`; // PowerShell literal arguments
    return `${heading}\n${large ? `Over 400 lines. Read the rest: git diff ${merge.sha}^1 ${merge.sha} -- ${merge.files.map(quote).join(" ")}` : diffs[at]}`;
  }).join("\n\n") || `#${item.id}: no merges touch the spec's area`;
}

/** Agreed open stories without tests. Recomputed on each plan, including after merges of an unattended run. */
function pending(store, items) {
  if (!store) return [];
  return items.filter((one) => !["done", "inbox", "hold"].includes(one.stage)).flatMap((item) => {
    try { const done = require("./spec-ready").assess(store, item); return done.stale || done.valuesChanged ? [{ item, line: done.line }] : []; } catch { return []; }
  });
}

/** #1172 value 19: one line per waiting spec (agreed, no tests or build, on hold too) that the merge `sha` counts for */
function rechecked(store, sha) {
  const { refOf } = require("./clone"), facts = require("./facts").readFacts(store.factsFile).facts;
  const begun = (item) => facts.some((one) => ["tests-written", "built"].includes(one.kind) && [String(item.id), refOf(item.id, store.clone())].includes(String(one.story)));
  return store.read().items.filter((one) => !["done", "inbox"].includes(one.stage) && !begun(one)).flatMap((item) => {
    try {
      const { spec } = require("./spec-ready").assess(store, item, { stale: false, sheet: false });
      const files = spec && scan(store, item, spec).merges.find((merge) => merge.sha === sha)?.files;
      if (!files) return [];
      const more = files.length > 5 ? `, +${files.length - 5} more` : "";
      return [`#${item.id}: merge ${sha.slice(0, 9)} changed ${files.slice(0, 5).join(", ")}${more} in its area: compare them (trickster story spec-ready ${item.id} --changes)`];
    } catch { return []; } // a spec that cannot be read is named by the plan's own check
  });
}

module.exports = { scan, changes, pending, rechecked, namedFiles, touchesFiles };
