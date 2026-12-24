// `trickster story drawings save <spec> <file>… | get <spec | file@sha7> | built <spec>` (docs/specs/pictures-apart.md, story #1252), and
// the pictures of a story's specs put into its folder (`card save`, `worktree add`). Tests: test/story/drawings-apart.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Shelf = require("../lib/shelf");
const { typeOfFile, SIGNATURES, MAX_PICTURE } = require("./pictures");
const { linePieces } = require("../lib/ui-targets");
const { scanText, hitLine } = require("../checks/secrets");

const { PICS } = Shelf;
const PAGES = /\.(html|css)$/i;
const USAGE = "Usage: trickster story drawings save <spec> <file>… | get <spec | file@sha7> | built <spec>";

const specsDir = (root) => path.join(root, "docs", "specs");
const specFiles = (root) => (fs.existsSync(specsDir(root)) ? fs.readdirSync(specsDir(root)).filter((one) => /\.md$/i.test(one)) : []);
const textOf = (root, file) => fs.readFileSync(path.join(specsDir(root), file), "utf8");
/** The spec's file name in this checkout (any letter case); throws without one */
function specFile(root, spec) {
  const found = specFiles(root).find((one) => Shelf.specName(one) === Shelf.specName(spec));
  if (!found) throw new Error(`no spec docs/specs/${Shelf.specName(spec)}.md here`);
  return found;
}

/** One file of the folder, checked → { name, data }; throws the reason */
function take(root, cwd, arg) {
  const no = (why) => new Error(`${arg}: ${why}`), file = path.resolve(cwd, arg), rel = path.relative(root, file);
  if (!rel.startsWith("..") && !path.isAbsolute(rel) && Shelf.linked(root, rel)) throw no("a link, or behind one: refused");
  let real;
  try { real = fs.realpathSync.native(file); } catch { throw no("no such file"); }
  if (path.relative(path.join(root, PICS), path.dirname(real)) !== "") throw no(`outside the folder ${PICS}/`);
  const name = path.basename(real), page = PAGES.test(name), type = typeOfFile(name), stat = fs.statSync(real);
  if (!Shelf.inFolder(`${PICS}/${name}`) || !stat.isFile()) throw no("not a drawing: a png, jpg, gif or webp picture, a html page or a css sheet");
  if (stat.size > MAX_PICTURE) throw no("over 10 MB");
  const data = fs.readFileSync(real);
  if (!page && !(data.length && SIGNATURES[type](data))) throw no(`not a ${type.split("/")[1]} picture (its first bytes differ)`);
  if (page && data.includes(0)) throw no("holds a zero byte, so it is not text and cannot be scanned for a secret");
  const hits = page ? scanText(name, data.toString("utf8")) : [];
  if (hits.length) throw no(`a secret, so nothing was saved: ${hits.map(hitLine).join("; ")}`);
  return { name, data };
}

/** Every file checked before the first is written → the pieces `docs/specs/pictures/<name>@<sha7>` */
function save(cwd, spec, args) {
  const root = Shelf.rootOf(cwd);
  Shelf.ignorePictures(root);
  specFile(root, spec);
  const files = args.map((arg) => take(root, fs.realpathSync.native(cwd), arg));
  return Shelf.put(root, spec, files).map((sha, at) => `${PICS}/${files[at].name}@${sha}`);
}

/** The pictures a spec's text names, confirmed or not */
const named = (text) => ["Targets", "Components", "Built"].flatMap((line) => linePieces(text, line));

/**
 * The spec's pictures put into `root`: each named version, then from the shelf every other name that has one version (so a
 * picture's page and style sheet) → the lines to print. A file that is there is never touched
 */
function getSpec(root, spec, text, { fetch = false } = {}) {
  const said = [], names = new Set(), versions = new Map();
  const remote = fetch ? Shelf.fetched(root, spec) : [];
  const put = (name, sha) => {
    if (Shelf.restore(root, `${PICS}/${name}`, sha)) said.push(`${PICS}/${name}@${sha}`);
    else if (!fs.existsSync(path.join(root, PICS, name))) said.push(`${name}@${sha} missing`);
  };
  for (const { file, sha } of named(text)) {
    const name = Shelf.inFolder(file);
    if (name) { names.add(name); put(name, sha); }
  }
  for (const one of [...Shelf.entries(root, Shelf.refOf(root, spec)), ...remote]) if (!names.has(one.file)) versions.set(one.file, (versions.get(one.file) || new Set()).add(one.sha));
  for (const [name, shas] of versions) {
    if (shas.size === 1) put(name, [...shas][0]);
    else said.push(`${name} has ${shas.size} versions, none named: trickster story drawings get ${PICS}/${name}@<${[...shas].join("|")}>`);
  }
  return said;
}

/** `get file@sha7`: that version, over a file only when git holds the file's bytes */
function getPiece(root, piece) {
  const [, file, typed] = /^(.+)@([0-9a-f]{7})$/i.exec(piece.replace(/\\/g, "/")) || [];
  const name = file && Shelf.inFolder(file), sha = typed?.toLowerCase();
  if (!name) throw new Error(`${piece}: not a file of ${PICS}/ with its fingerprint`);
  const target = path.join(root, file);
  if (Shelf.linked(root, file)) throw new Error(`${file}: a link, or behind one: refused`);
  if (fs.existsSync(target)) {
    if (Shelf.git(root, ["hash-object", "--no-filters", target]).startsWith(sha)) return `${piece} is there`;
    if (Shelf.unheld(root, [file]).length) throw new Error(`${file} holds work that is not saved: it stays`);
  }
  let data = Shelf.bytesOf(root, sha, name);
  for (const spec of data ? [] : specFiles(root)) {
    if (!named(textOf(root, spec)).some((one) => one.sha === sha)) continue;
    Shelf.fetched(root, spec);
    if ((data = Shelf.bytesOf(root, sha, name))) break;
  }
  if (!data) throw new Error(`${piece} missing`);
  fs.rmSync(target, { force: true });
  Shelf.place(root, name, data);
  return piece;
}

/** The pictures of the story's specs (as committed) put into `folder`; a failure is one line, never a stop */
function restoreStory(store, item, folder, { err = console.error } = {}) {
  try {
    const root = fs.realpathSync.native(folder);
    for (const [key, source] of require("./spec-ready").findSpecs(store, item).specs) {
      const shown = Shelf.run(root, ["show", `${source.ref}:${key}`]);
      if (shown.status === 0 && named(shown.stdout).length) getSpec(root, key, shown.stdout, { fetch: true });
    }
  } catch (error) { err(`drawings of #${item.id} not fetched: ${error.message.split("\n")[0]}`); }
}

function run(rest, { store, cwd, out, err }) {
  const [sub, target, ...files] = rest;
  try {
    if (sub === "save" && target && files.length) { for (const piece of save(cwd, target, files)) out(piece); return 0; }
    if (sub === "get" && target && !files.length) {
      const root = Shelf.rootOf(cwd);
      Shelf.ignorePictures(root);
      if (target.includes("@")) out(getPiece(root, target));
      else for (const line of getSpec(root, target, textOf(root, specFile(root, target)), { fetch: true })) out(line);
      return 0;
    }
    if (sub === "built" && target && !files.length) { for (const line of require("./drawings-current").built(cwd, store, target)) out(line); return 0; }
    if (sub === "built" && target && !files.length) { for (const line of require("./drawings-current").built(cwd, store, target)) out(line); return 0; }
    err(USAGE);
    return 1;
  } catch (error) { err(`trickster story drawings: ${error.message}`); return 1; }
}

module.exports = { run, specFile, save, getSpec, getPiece, named, restoreStory };
