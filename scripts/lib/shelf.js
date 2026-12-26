// A spec's shelf (docs/specs/pictures-apart.md, story #1252): the git ref refs/trickster/drawings/<spec>, one commit without
// a parent whose files are named <sha7>-<name>. The one module that knows it, and the one reader by fingerprint: the file in
// the folder, git's own store, the shelf on the server. Tests: test/story/drawings-apart.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { redact } = require("./address");
const { typeOfFile, SIGNATURES } = require("../story/pictures");

const PICS = "docs/specs/pictures";
const PREFIX = "refs/trickster/drawings/";
const ENTRY = /^([0-9a-f]{7})-([^/\\:]+\.(?:png|jpe?g|gif|webp|html|css))$/i;
const WHO = { GIT_AUTHOR_NAME: "trickster", GIT_AUTHOR_EMAIL: "drawings@localhost", GIT_COMMITTER_NAME: "trickster", GIT_COMMITTER_EMAIL: "drawings@localhost" };

const run = (cwd, args, { input, raw = false, timeout = 20000 } = {}) => spawnSync("git", args, { cwd, input, timeout, windowsHide: true,
  maxBuffer: 16 * 1024 * 1024, encoding: raw ? "buffer" : "utf8", env: { ...process.env, ...WHO, GIT_TERMINAL_PROMPT: "0" } });
function git(cwd, args, options) {
  const done = run(cwd, args, options);
  if (done.status !== 0) throw new Error(`git ${args[0]}: ${redact(String(done.stderr || done.error?.message).trim().split(/\r?\n/)[0])}`);
  return done.stdout.trim();
}
const rootOf = (cwd) => fs.realpathSync.native(git(cwd, ["rev-parse", "--show-toplevel"]));

/** Is `rel` of `root`, or a folder on the way to it, a link? */
function linked(root, rel) {
  let at = root;
  return rel.split(/[\\/]/).filter(Boolean).some((part) => {
    at = path.join(at, part);
    try { return fs.lstatSync(at).isSymbolicLink(); } catch { return false; }
  });
}

/** git tells nothing about the pictures folder in this clone (info/exclude, so no project file changes); once */
function ignorePictures(cwd) {
  const file = git(cwd, ["rev-parse", "--path-format=absolute", "--git-path", "info/exclude"]);
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  if (text.split(/\r?\n/).includes(`/${PICS}/`)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${text && !text.endsWith("\n") ? "\n" : ""}/${PICS}/\n`);
}

/** `<spec>` as typed or a spec's path → its shelf's name: the file name without ".md", in lower case */
const specName = (spec) => path.posix.basename(String(spec).replace(/\\/g, "/")).replace(/\.md$/i, "").toLowerCase();
function refOf(cwd, spec) {
  const ref = `${PREFIX}${specName(spec)}`;
  if (run(cwd, ["check-ref-format", ref]).status !== 0) throw new Error(`the spec name "${specName(spec)}" cannot name a shelf: git refuses it as a ref, so rename the spec`);
  return ref;
}

/** What a shelf (a ref, or FETCH_HEAD) holds: [{ entry, sha, file, blob }]; [] without one */
function entries(cwd, ref) {
  const done = run(cwd, ["ls-tree", "-z", ref]);
  return done.status !== 0 ? [] : done.stdout.split("\0").flatMap((row) => {
    const [meta, entry] = row.split("\t"), name = ENTRY.exec(entry ?? "");
    return name ? [{ entry, sha: name[1].toLowerCase(), file: name[2], blob: meta.split(" ")[2] }] : [];
  });
}

const treeOf = (cwd, list) => git(cwd, ["mktree", "-z"], { input: list.map((one) => `100644 blob ${one.blob}\t${one.entry}\0`).join("") });
/** A commit without a parent that holds exactly `list` ([{ entry, blob }]); no ref moves */
const commitOf = (cwd, ref, list) => git(cwd, ["commit-tree", treeOf(cwd, list), "-m", `drawings of ${ref.slice(PREFIX.length)}`]);
/** The commit a ref names, "" without one */
const tipOf = (cwd, ref) => run(cwd, ["rev-parse", "--verify", "--quiet", ref]).stdout.trim();

/** The shelf becomes exactly `list`; an emptied one stays as an empty tree. Same content: no commit */
function write(cwd, ref, list) {
  const old = tipOf(cwd, ref);
  if (old && git(cwd, ["rev-parse", `${old}^{tree}`]) === treeOf(cwd, list)) return;
  git(cwd, ["update-ref", ref, commitOf(cwd, ref, list), old]);
}

/** Files ([{ name, data }]) added to the spec's shelf → each one's sha7, in order */
function put(cwd, spec, files) {
  const ref = refOf(cwd, spec), held = new Map(entries(cwd, ref).map((one) => [one.entry, one]));
  const shas = files.map(({ name, data }) => {
    const blob = git(cwd, ["hash-object", "-w", "--no-filters", "--stdin"], { input: data }), sha = blob.slice(0, 7);
    held.set(`${sha}-${name}`, { entry: `${sha}-${name}`, blob });
    return sha;
  });
  write(cwd, ref, [...held.values()]);
  return shas;
}

/** The server's shelf, its objects fetched and no ref written → its entries; [] without one or without a server */
const fetched = (cwd, spec) => (run(cwd, ["fetch", "--quiet", "--no-tags", "origin", refOf(cwd, spec)]).status === 0 ? entries(cwd, "FETCH_HEAD") : []);

/** The bytes git holds under `sha` for a file named `name`, or null; two objects with those characters: the one blob that fits */
function bytesOf(cwd, sha, name) {
  const read = (object) => { const done = run(cwd, ["cat-file", "blob", object], { raw: true }); return done.status === 0 ? done.stdout : null; };
  const direct = read(sha);
  if (direct) return direct;
  const fits = SIGNATURES[typeOfFile(name)] || (() => true);
  const found = run(cwd, ["rev-parse", `--disambiguate=${sha}`]).stdout.split(/\r?\n/).filter(Boolean).map(read).filter((data) => data && fits(data));
  return found.length === 1 ? found[0] : null;
}

/** The name of a file of the pictures folder, else null: only there is anything written */
const inFolder = (file) => new RegExp(`^${PICS}/([^/\\\\:]+\\.(?:png|jpe?g|gif|webp|html|css))$`, "i").exec(file)?.[1] ?? null;

/** `data` at docs/specs/pictures/<name>; never over a file and never through a link */
function place(root, name, data) {
  if (linked(root, `${PICS}/${name}`)) return false;
  fs.mkdirSync(path.join(root, PICS), { recursive: true });
  try { fs.writeFileSync(path.join(root, PICS, name), data, { flag: "wx" }); return true; } catch (error) {
    if (error.code === "EEXIST") return false;
    throw error;
  }
}

/** The missing picture `file@sha` put at its path: from git's store, else (fetch and spec) from the server's shelf */
function restore(root, file, sha, { spec, fetch = false } = {}) {
  const name = inFolder(file);
  if (!name) return false;
  try {
    let data = bytesOf(root, sha, name);
    if (!data && fetch && spec) { fetched(root, spec); data = bytesOf(root, sha, name); }
    return Boolean(data) && place(root, name, data);
  } catch { return false; } // the caller says "missing"
}

/** Those of `files` (paths below `root`) whose bytes git does not hold, raw or as git would add them */
function unheld(root, files) {
  if (!files.length) return [];
  const hashes = (flags) => git(root, ["hash-object", ...flags, "--stdin-paths"], { input: `${files.join("\n")}\n` }).split(/\r?\n/);
  const has = (list) => git(root, ["cat-file", "--batch-check"], { input: `${list.join("\n")}\n` }).split(/\r?\n/).map((row) => !row.endsWith(" missing"));
  const raw = has(hashes(["--no-filters"])), added = has(hashes([]));
  return files.filter((_, at) => !raw[at] && !added[at]);
}

module.exports = { PICS, PREFIX, commitOf, tipOf, run, git, rootOf, linked, ignorePictures, specName, refOf, entries, write, put, fetched, bytesOf, inFolder, place, restore, unheld };
