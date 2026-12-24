// The shelves on the server (docs/specs/pictures-apart.md, Spec value 6, story #1252): ship sends those of the specs its
// branch changes, joined with a three-way merge of the file lists; refs/trickster/drawings-seen/<spec> is the version this
// clone and the server last agreed on. Never stops a ship. Tests: test/ship/drawings-shared.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Shelf = require("../lib/shelf");
const Drawings = require("../story/drawings");
const { changedFiles } = require("../lanes/plan");
const { linePieces } = require("../lib/ui-targets");

const { PICS, PREFIX } = Shelf;
const SEEN = "refs/trickster/drawings-seen/";
const SPEC_FILE = /^docs\/specs\/[^/]+\.md$/i;
const many = (count) => `${count} spec${count === 1 ? "" : "s"}`;
const late = (done) => done.error?.code === "ETIMEDOUT";
const firstLine = (done) => String(done.stderr || done.error?.message || "").trim().split(/\r?\n/)[0];

/** A drawing the spec names that lies only in the folder, with its page and style sheet, put on the shelf → failure lines */
function saveForgotten(root, spec) {
  const said = [], pieces = Drawings.named(fs.readFileSync(path.join(root, spec), "utf8"));
  if (!pieces.length) return said; // a spec without drawings needs no shelf, so its name need not be a ref
  const ref = Shelf.refOf(root, spec);
  const tracked = (file) => Shelf.run(root, ["ls-files", "--error-unmatch", "--", file]).status === 0;
  const there = (file) => !Shelf.linked(root, file) && fs.existsSync(path.join(root, file));
  for (const { file, sha } of pieces) {
    const name = Shelf.inFolder(file), held = Shelf.entries(root, ref);
    if (!name || !there(file) || tracked(file) || held.some((one) => one.entry === `${sha}-${name}`)) continue;
    // other bytes: not this drawing; in the branch's history: an old one, which every clone has
    if (!Shelf.git(root, ["hash-object", "--no-filters", file]).startsWith(sha)) continue;
    // `log --find-object` refuses an object git has never stored, which is in no history anyway
    if (Shelf.run(root, ["cat-file", "-e", sha]).status === 0 && Shelf.git(root, ["log", "-1", "--format=%h", `--find-object=${sha}`, "HEAD"])) continue;
    const beside = ["html", "css"].map((type) => name.replace(/\.[^.]+$/, `.${type}`))
      .filter((one) => there(`${PICS}/${one}`) && !tracked(`${PICS}/${one}`) && !held.some((each) => each.file === one));
    for (const one of [name, ...beside]) {
      try { Drawings.save(root, spec, [`${PICS}/${one}`]); } catch (error) { said.push(`drawing not saved: ${error.message}`); }
    }
  }
  return said;
}

const has = (root, commit) => Shelf.run(root, ["cat-file", "-e", commit]).status === 0;

const drawn = (of) => ["Targets", "Components"].flatMap((name) => linePieces(of, name));

/**
 * The drawings the Built: line of `file` replaced, of those named now: the ones the line itself lists (`drawings built` writes
 * them, so a redesign squashed into one commit with the line is not among them). A line without a list: those already named
 * in the commit of `ref` that wrote it. null: not known (a clone without history)
 */
function superseded(root, ref, file, text) {
  const line = /^Built:.*$/m.exec(text.replace(/\r\n?/g, "\n"))?.[0].trim();
  if (!line) return [];
  const listed = /\(#\d+, for ([a-f0-9 ]+)\)/.exec(line)?.[1].split(" ");
  if (listed) return drawn(text).filter((one) => listed.includes(one.sha));
  if (Shelf.run(root, ["rev-parse", "--is-shallow-repository"]).stdout.trim() !== "false") return null;
  const then = Shelf.run(root, ["log", "--format=%H", `-S${line}`, ref, "--", file]).stdout.split(/\r?\n/).filter(Boolean)
    .map((commit) => Shelf.run(root, ["show", `${commit}:${file}`]).stdout).find((old) => old.includes(line));
  if (!then) return null;
  const before = new Set(drawn(then).map((one) => one.sha));
  return drawn(text).filter((one) => before.has(one.sha));
}

/**
 * The shelf entries `<sha7>-<name>` the committed spec `name` names: HEAD's for a spec this branch changes, else that of the
 * newest commit of HEAD and origin that touched it → { named, kept: those a removal never takes }
 */
function namedIn(root, name, ofHead) {
  const pieces = (list) => new Set(list.map((one) => `${one.sha}-${path.posix.basename(one.file)}`));
  const commit = ofHead ? "HEAD" : Shelf.run(root, ["log", "-1", "--format=%H", "HEAD", "--remotes=origin", "--", `:(icase)docs/specs/${name}.md`]).stdout.trim();
  const file = commit && Shelf.run(root, ["ls-tree", "-z", "--name-only", commit, "--", "docs/specs/"]).stdout.split("\0")
    .find((one) => SPEC_FILE.test(one) && Shelf.specName(one) === name);
  const text = file ? Shelf.run(root, ["show", `${commit}:${file}`]).stdout : "";
  const named = pieces(Drawings.named(text)), gone = pieces((file && superseded(root, commit, file, text)) || []);
  return { named, kept: new Set([...named].filter((one) => !gone.has(one))) };
}

/**
 * The shelves with something to send, of specs that are on origin → [{ name, fresh }]; `fresh`: the named drawings the server
 * has not seen. What no committed spec names (a rough look) stays on this computer
 */
function waiting(root) {
  const listed = Shelf.run(root, ["for-each-ref", "--format=%(refname)", PREFIX]);
  const names = listed.status === 0 ? listed.stdout.split(/\r?\n/).filter(Boolean).map((ref) => ref.slice(PREFIX.length)) : [];
  return names.flatMap((name) => {
    if (!Shelf.run(root, ["log", "-1", "--format=%h", "--remotes=origin", "--", `:(icase)docs/specs/${name}.md`]).stdout.trim()) return [];
    const own = Shelf.entries(root, `${PREFIX}${name}`), seen = Shelf.entries(root, `${SEEN}${name}`), { named } = namedIn(root, name, false);
    const fresh = own.filter(({ entry }) => named.has(entry) && !seen.some((one) => one.entry === entry));
    const removed = seen.some(({ entry }) => !own.some((one) => one.entry === entry));
    return fresh.length || removed ? [{ name, fresh: fresh.length }] : [];
  });
}

/** Three-way merge of two file lists against the last one seen: what one side removed stays removed, unless `named` holds it */
function join(mine, theirs, base, named = new Set()) {
  const all = new Map([...base, ...theirs, ...mine].map((one) => [one.entry, one]));
  const has = (list) => new Set(list.map((one) => one.entry));
  const [m, t, b] = [has(mine), has(theirs), has(base)];
  return [...all.values()].filter(({ entry }) => named.has(entry) || (m.has(entry) && t.has(entry)) || !b.has(entry));
}
const alike = (one, other) => one.length === other.length && one.every((each) => other.some((two) => two.entry === each.entry));

/** The server now holds `next`: the shelf (`local`: with what was not sent) and the seen version follow, unless the shelf changed meanwhile (the next send joins) */
function settle(root, { name, mine, next, local }) {
  if (Shelf.run(root, ["update-ref", `${PREFIX}${name}`, local, mine]).status === 0) Shelf.git(root, ["update-ref", `${SEEN}${name}`, next]);
}

/** One join and one push of the shelves `names`; those in `whole` go with all they hold → { left: not sent, why, slow } */
function attempt(root, names, whole) {
  const listed = Shelf.run(root, ["ls-remote", "origin", `${PREFIX}*`], { timeout: 60000 });
  if (listed.status !== 0) return { left: names, why: firstLine(listed), slow: late(listed) };
  const server = new Map(listed.stdout.split(/\r?\n/).filter(Boolean).map((row) => row.split("\t").reverse()));
  const plan = [], left = [];
  let why = "", slow = false;
  for (const name of names) {
    const ref = `${PREFIX}${name}`, theirs = server.get(ref) || "";
    // the seen version is read before the shelf: another send of this clone may move both, and an older one only keeps more
    const seen = Shelf.tipOf(root, `${SEEN}${name}`), mine = Shelf.tipOf(root, ref);
    if (!mine) continue;
    if (theirs) {
      const got = Shelf.run(root, ["fetch", "--quiet", "--no-tags", "origin", ref], { timeout: 120000 });
      if (got.status !== 0) { left.push(name); why = firstLine(got); slow ||= late(got); continue; }
      // the server's shelf moved after the listing: the listed version is not here and must never read as empty
      if (!has(root, theirs)) { left.push(name); why = "the server's shelf changed meanwhile"; continue; }
    }
    const own = Shelf.entries(root, mine), other = theirs ? Shelf.entries(root, theirs) : [], base = seen ? Shelf.entries(root, seen) : [];
    const { named, kept } = namedIn(root, name, whole.has(name));
    // a waiting shelf adds to the server only what its committed spec names
    const goes = whole.has(name) ? own : own.filter(({ entry }) => named.has(entry) || [...other, ...base].some((one) => one.entry === entry));
    const list = theirs ? join(goes, other, base, kept) : goes, full = theirs ? join(own, other, base, kept) : own;
    if (!theirs && !list.length) continue;
    const next = theirs && alike(list, other) ? theirs : alike(list, own) ? mine : Shelf.commitOf(root, ref, list);
    const one = { name, ref, mine, theirs, next, local: alike(full, list) ? next : Shelf.commitOf(root, ref, full) };
    if (next === theirs) settle(root, one);
    else plan.push(one);
  }
  if (!plan.length) return { left, why, slow };
  // the lease holds the push to the version just read; the project's own pre-push hook runs, and one refused shelf stops no other
  const pushed = Shelf.run(root, ["push", "--porcelain", "origin", ...plan.map((one) => `--force-with-lease=${one.ref}:${one.theirs}`),
    ...plan.map((one) => `${one.next}:${one.ref}`)], { timeout: 120000 });
  const sent = new Set(String(pushed.stdout).split(/\r?\n/).map((row) => /^[ +*=]\t[^\t]*:([^\t]+)\t/.exec(row)?.[1]));
  for (const one of plan) {
    if (sent.has(one.ref)) settle(root, one);
    else { left.push(one.name); why = firstLine(pushed) || "refused"; }
  }
  return { left, why, slow: slow || late(pushed) };
}

/** The shelves sent; what was refused is fetched and joined once more, never after a timeout → { sent, left, why } */
function send(root, names, whole = new Set()) {
  const held = names.filter((name) => Shelf.tipOf(root, `${PREFIX}${name}`));
  if (!held.length) return { sent: 0, left: [], why: "" };
  let done = attempt(root, held, whole);
  if (done.left.length && !done.slow) done = attempt(root, done.left, whole);
  return { sent: held.length - done.left.length, ...done };
}

/** The server's shelf joined into this clone's, nothing sent; offline or without one: as it is */
function pull(root, name) {
  const ref = `${PREFIX}${name}`, seen = Shelf.tipOf(root, `${SEEN}${name}`), mine = Shelf.tipOf(root, ref);
  if (!mine || Shelf.run(root, ["fetch", "--quiet", "--no-tags", "origin", ref]).status !== 0) return;
  const theirs = Shelf.tipOf(root, "FETCH_HEAD");
  if (!theirs || !has(root, theirs)) return;
  Shelf.write(root, ref, join(Shelf.entries(root, mine), Shelf.entries(root, theirs), seen ? Shelf.entries(root, seen) : [], namedIn(root, name, false).kept));
  Shelf.git(root, ["update-ref", `${SEEN}${name}`, theirs]);
}

const unsentLine = ({ left, why }) => `drawings of ${many(left.length)} are only on this computer (${why}): a later ship or the daily upkeep sends them`;

/** Ship's call, after the branch: forgotten drawings saved, then the changed specs' shelves and those still waiting. Never throws */
function shipDrawings(root, base, out = console.log) {
  try {
    const specs = changedFiles(root, base).filter((file) => SPEC_FILE.test(file) && fs.existsSync(path.join(root, file)));
    for (const spec of specs) {
      try { for (const line of saveForgotten(root, spec)) out(line); } catch (error) { out(`drawings of ${spec} not saved: ${error.message.split("\n")[0]}`); }
    }
    const changed = new Set(specs.map(Shelf.specName));
    const done = send(root, [...new Set([...changed, ...waiting(root).map((one) => one.name)])], changed);
    if (done.left.length) out(unsentLine(done));
  } catch (error) { out(`drawings not sent, so they are only on this computer: ${error.message.split("\n")[0]}`); }
}

/** The daily upkeep's call → the lines to print */
function sendWaiting(root) {
  const done = send(root, waiting(root).map((one) => one.name));
  return [...(done.sent ? [`Upkeep: drawings of ${many(done.sent)} sent`] : []), ...(done.left.length ? [`Upkeep: ${unsentLine(done)}`] : [])];
}

/** doctor's notes: shelves not sent yet, and drawings that are still in git */
function notes(root) {
  const lines = [], count = waiting(root).filter((one) => one.fresh).length;
  if (count) lines.push(`note: drawings of ${many(count)} are only on this computer`);
  const listed = Shelf.run(root, ["ls-files", "-z", "--", PICS]);
  const files = listed.status === 0 ? listed.stdout.split("\0").filter(Boolean) : [];
  const size = files.reduce((sum, file) => sum + (fs.statSync(path.join(root, file), { throwIfNoEntry: false })?.size ?? 0), 0);
  if (files.length) lines.push(`note: ${files.length} drawings (${(size / 1024 / 1024).toFixed(1)} MB) are in git. Out of it: git rm -r ${PICS}, in a pull request; old specs still find them`);
  return lines;
}

module.exports = { shipDrawings, sendWaiting, send, pull, superseded, waiting, join, notes };
