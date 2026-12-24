// The shelves on the server (docs/specs/pictures-apart.md, Spec value 6, story #1252): ship sends those of the specs its
// branch changes, joined with a three-way merge of the file lists; refs/trickster/drawings-seen/<spec> is the version this
// clone and the server last agreed on. Never stops a ship. Tests: test/ship/drawings-shared.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Shelf = require("../lib/shelf");
const Drawings = require("../story/drawings");
const { changedFiles } = require("../lanes/plan");

const { PICS, PREFIX } = Shelf;
const SEEN = "refs/trickster/drawings-seen/";
const SPEC_FILE = /^docs\/specs\/[^/]+\.md$/i;
const many = (count) => `${count} spec${count === 1 ? "" : "s"}`;
const firstLine = (done) => String(done.stderr || done.error?.message || "").trim().split(/\r?\n/)[0];

/** A drawing the spec names that lies only in the folder, with its page and style sheet, put on the shelf → failure lines */
function saveForgotten(root, spec) {
  const said = [], ref = Shelf.refOf(root, spec);
  const tracked = (file) => Shelf.run(root, ["ls-files", "--error-unmatch", "--", file]).status === 0;
  const there = (file) => !Shelf.linked(root, file) && fs.existsSync(path.join(root, file));
  for (const { file, sha } of Drawings.named(fs.readFileSync(path.join(root, spec), "utf8"))) {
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

/** The specs whose shelf is not on the server yet although the spec itself is there: a draft never shipped is neither sent nor noted */
function waiting(root) {
  const tree = (ref) => Shelf.run(root, ["rev-parse", "--verify", "--quiet", `${ref}^{tree}`]).stdout.trim();
  const listed = Shelf.run(root, ["for-each-ref", "--format=%(refname)", PREFIX]);
  return (listed.status === 0 ? listed.stdout.split(/\r?\n/).filter(Boolean) : []).map((ref) => ref.slice(PREFIX.length)).filter((name) =>
    tree(`${PREFIX}${name}`) !== tree(`${SEEN}${name}`) && Shelf.run(root, ["log", "-1", "--format=%h", "--remotes=origin", "--", `:(icase)docs/specs/${name}.md`]).stdout.trim());
}

/** Three-way merge of two file lists against the last one seen: what one side removed stays removed */
function join(mine, theirs, base) {
  const all = new Map([...theirs, ...mine].map((one) => [one.entry, one]));
  const has = (list) => new Set(list.map((one) => one.entry));
  const [m, t, b] = [has(mine), has(theirs), has(base)];
  return [...all.values()].filter(({ entry }) => (m.has(entry) && t.has(entry)) || !b.has(entry));
}
const alike = (one, other) => one.length === other.length && one.every((each) => other.some((two) => two.entry === each.entry));

/** The server now holds `next`: the shelf and the seen version follow, unless the shelf changed meanwhile (the next send joins) */
function settle(root, { name, mine, next }) {
  if (Shelf.run(root, ["update-ref", `${PREFIX}${name}`, next, mine]).status === 0) Shelf.git(root, ["update-ref", `${SEEN}${name}`, next]);
}

/** One join and one push of the shelves `names` → { left: not sent, why } */
function attempt(root, names) {
  const listed = Shelf.run(root, ["ls-remote", "origin", `${PREFIX}*`], { timeout: 60000 });
  if (listed.status !== 0) return { left: names, why: firstLine(listed) };
  const server = new Map(listed.stdout.split(/\r?\n/).filter(Boolean).map((row) => row.split("\t").reverse()));
  const plan = [], left = [];
  let why = "";
  for (const name of names) {
    const ref = `${PREFIX}${name}`, mine = Shelf.tipOf(root, ref), theirs = server.get(ref) || "";
    if (!mine) continue;
    if (theirs) {
      const got = Shelf.run(root, ["fetch", "--quiet", "--no-tags", "origin", ref], { timeout: 120000 });
      if (got.status !== 0) { left.push(name); why = firstLine(got); continue; }
    }
    const own = Shelf.entries(root, mine), other = theirs ? Shelf.entries(root, theirs) : [];
    const base = Shelf.tipOf(root, `${SEEN}${name}`);
    const list = theirs ? join(own, other, base ? Shelf.entries(root, base) : []) : own;
    if (theirs && alike(list, other)) { settle(root, { name, mine, next: theirs }); continue; }
    plan.push({ name, ref, mine, theirs, next: alike(list, own) ? mine : Shelf.commitOf(root, ref, list) });
  }
  if (!plan.length) return { left, why };
  // the lease holds the push to the version just read; the project's own pre-push hook runs, and one refused shelf stops no other
  const pushed = Shelf.run(root, ["push", "--porcelain", "origin", ...plan.map((one) => `--force-with-lease=${one.ref}:${one.theirs}`),
    ...plan.map((one) => `${one.next}:${one.ref}`)], { timeout: 120000 });
  const sent = new Set(String(pushed.stdout).split(/\r?\n/).map((row) => /^[ +*=]\t[^\t]*:([^\t]+)\t/.exec(row)?.[1]));
  for (const one of plan) {
    if (sent.has(one.ref)) settle(root, one);
    else { left.push(one.name); why = firstLine(pushed) || "refused"; }
  }
  return { left, why };
}

/** The shelves sent; what was refused is fetched and joined once more → { sent, left, why } */
function send(root, names) {
  const held = names.filter((name) => Shelf.tipOf(root, `${PREFIX}${name}`));
  if (!held.length) return { sent: 0, left: [], why: "" };
  let done = attempt(root, held);
  if (done.left.length) done = attempt(root, done.left);
  return { sent: held.length - done.left.length, ...done };
}

const unsentLine = ({ left, why }) => `drawings of ${many(left.length)} are only on this computer (${why}): a later ship or the daily upkeep sends them`;

/** Ship's call, after the branch: forgotten drawings saved, then the changed specs' shelves and those still waiting. Never throws */
function shipDrawings(root, base, out = console.log) {
  try {
    const specs = changedFiles(root, base).filter((file) => SPEC_FILE.test(file) && fs.existsSync(path.join(root, file)));
    for (const spec of specs) for (const line of saveForgotten(root, spec)) out(line);
    const done = send(root, [...new Set([...specs.map(Shelf.specName), ...waiting(root)])]);
    if (done.left.length) out(unsentLine(done));
  } catch (error) { out(`drawings not sent, so they are only on this computer: ${error.message.split("\n")[0]}`); }
}

/** The daily upkeep's call → the lines to print */
function sendWaiting(root) {
  const done = send(root, waiting(root));
  return [...(done.sent ? [`Upkeep: drawings of ${many(done.sent)} sent`] : []), ...(done.left.length ? [`Upkeep: ${unsentLine(done)}`] : [])];
}

/** doctor's notes: shelves not sent yet, and drawings that are still in git */
function notes(root) {
  const lines = [], count = waiting(root).length;
  if (count) lines.push(`note: drawings of ${many(count)} are only on this computer`);
  const listed = Shelf.run(root, ["ls-files", "-z", "--", PICS]);
  const files = listed.status === 0 ? listed.stdout.split("\0").filter(Boolean) : [];
  const size = files.reduce((sum, file) => sum + (fs.statSync(path.join(root, file), { throwIfNoEntry: false })?.size ?? 0), 0);
  if (files.length) lines.push(`note: ${files.length} drawings (${(size / 1024 / 1024).toFixed(1)} MB) are in git. Out of it: git rm -r ${PICS}, in a pull request; old specs still find them`);
  return lines;
}

module.exports = { shipDrawings, sendWaiting, send, waiting, join, notes };
