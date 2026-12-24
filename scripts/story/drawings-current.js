// Only the current picture is kept (docs/specs/pictures-apart.md, Spec values 4 and 5, story #1252): at the yes a shelf drops
// what its spec's lines do not name; `drawings built` puts the real screen into the spec; the daily upkeep takes the drawing
// off a shelf whose spec is on the main branch with a Built: line. Tests: test/story/drawings-current.test.js.
const fs = require("node:fs");
const path = require("node:path");
const Shelf = require("../lib/shelf");
const Drawings = require("./drawings");
const Send = require("../ship/drawings");
const { typeOfFile, SIGNATURES } = require("./pictures");
const { linePieces } = require("../lib/ui-targets");
const { remoteBase } = require("../lib/branches");

const { PICS, PREFIX } = Shelf;
const stem = (file) => path.posix.basename(file).replace(/\.[^.]+$/, "");
const entryOf = (piece) => `${piece.sha}-${path.posix.basename(piece.file)}`;

/**
 * The shelf entries `pieces` name, with what lives with them: the page and style sheet of the same name, and a sheet that
 * one of those pages names. Two versions of a page: the folder's, else both
 */
function withCompanions(root, list, pieces) {
  const wanted = new Set(pieces.map(entryOf)), stems = new Set(pieces.map((one) => stem(one.file)));
  const versions = (fits) => [...new Set(list.filter(fits).map((one) => one.file))].flatMap((file) => {
    const all = list.filter((one) => one.file === file), there = path.join(root, PICS, file);
    const blob = fs.existsSync(there) ? Shelf.run(root, ["hash-object", "--no-filters", there]).stdout.trim() : "";
    const own = all.filter((one) => one.blob === blob);
    return own.length ? own : all;
  });
  const pages = versions((one) => /\.(html|css)$/i.test(one.file) && stems.has(stem(one.file)));
  const texts = pages.map((one) => Shelf.run(root, ["cat-file", "blob", one.blob]).stdout);
  const sheets = versions((one) => /\.css$/i.test(one.file) && !stems.has(stem(one.file)) && texts.some((text) => text.includes(one.file)));
  return [...list.filter((one) => wanted.has(one.entry)), ...pages, ...sheets];
}

/** The open stories' branches, each as this clone and as origin hold it */
function openRefs(store, but) {
  const open = store.read().items.filter((one) => one.link?.branch && one.link.branch !== but && !one.resolution && one.stage !== "done");
  return open.flatMap(({ link }) => [`refs/heads/${link.branch}`, `refs/remotes/origin/${link.branch}`]);
}

/** The pictures other versions of the spec name: origin's base and the open stories' branches, never the checked-out one */
function elsewhere(root, store, spec) {
  const base = store.config.branches.base;
  Shelf.run(root, ["fetch", "--quiet", "--no-tags", "origin", base], { timeout: 20000 });
  const own = Shelf.run(root, ["rev-parse", "--abbrev-ref", "HEAD"]).stdout.trim();
  return [remoteBase(base), ...openRefs(store, own)].flatMap((ref) => {
    const shown = Shelf.run(root, ["show", `${ref}:${spec}`]);
    return shown.status === 0 ? Drawings.named(shown.stdout) : [];
  });
}

/** At the yes: a Built: line older than a drawing the spec names now is the screen before the redesign, so it goes */
function withoutOldScreen(root, spec, text) {
  if (!linePieces(text, "Built").length) return text;
  const replaced = Send.superseded(root, "HEAD", spec, text);
  const redrawn = replaced && [...linePieces(text, "Targets"), ...linePieces(text, "Components")].some((one) => !replaced.some((each) => each.sha === one.sha));
  return redrawn ? text.replace(/^Built:[^\r\n]*(?:\r?\n[ \t]+[^\r\n]+)*\r?\n/m, "") : text;
}

/**
 * At the yes: everything the spec's lines do not name goes; a spec that names nothing keeps all. Not joined with the server
 * first: what a teammate saved since would be joined in, not named, and so removed for everyone
 */
function atYes(store, root, spec, text, out) {
  const pieces = Drawings.named(text), name = Shelf.specName(spec), ref = `${PREFIX}${name}`;
  if (!pieces.length || !Shelf.tipOf(root, ref)) return;
  const list = Shelf.entries(root, ref), keep = new Set(withCompanions(root, list, [...pieces, ...elsewhere(root, store, spec)]));
  if (keep.size === list.length) return;
  Shelf.write(root, ref, [...keep]);
  out(`drawings: ${list.length - keep.size} that the spec does not name removed from its shelf`);
}

/** The newest After picture of each label of the story on the checked-out branch → { id, shots: [{ data, ext }] } */
function afterShots(root, store) {
  const branch = Shelf.git(root, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const after = (item) => (item.pictures || []).filter((one) => /^after\b/i.test(String(one.label ?? "")));
  const item = store.read().items.filter((one) => one.link?.branch === branch).find((one) => after(one).length);
  if (!item) throw new Error(`no story on branch ${branch} has an After picture: add one with story picture and an "After: <screen> <width>" label`);
  const newest = new Map(after(item).map((one) => [one.label.toLowerCase(), one]));
  const shots = [...newest.keys()].sort().map((label) => {
    const file = newest.get(label).path, data = fs.readFileSync(file), type = typeOfFile(file);
    if (!type || !SIGNATURES[type](data)) throw new Error(`${file}: not a picture`);
    return { data, ext: path.extname(file).toLowerCase() };
  });
  return { id: item.id, shots };
}

/** The text with `line` as its one Built: line, else under Targets: (never inside "## Spec values", which would void the yes) */
function withBuilt(text, line) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const block = (name) => new RegExp(`^${name}:[^\\r\\n]*(?:\\r?\\n[ \\t]+[^\\r\\n]+)*`, "m");
  if (block("Built").test(text)) return text.replace(block("Built"), () => line);
  const under = block("Targets").test(text) ? block("Targets") : block("Components");
  if (!under.test(text)) throw new Error("the spec has no Targets: line to put Built: under");
  return text.replace(under, (found) => `${found}${eol}${line}`);
}

/** `drawings built <spec>`: the After pictures on the shelf and in the spec, the screen before them off both → lines to print */
function built(cwd, store, spec) {
  const root = Shelf.rootOf(cwd);
  Shelf.ignorePictures(root);
  const file = path.join(root, "docs", "specs", Drawings.specFile(root, spec));
  const text = fs.readFileSync(file, "utf8"), name = Shelf.specName(spec), ref = Shelf.refOf(root, spec);
  const { id, shots } = afterShots(root, store);
  const files = shots.map(({ data, ext }, at) => ({ name: `${name}-built-${at + 1}${ext}`, data }));
  const old = linePieces(text, "Built").filter((one) => Shelf.inFolder(one.file));
  const names = [...new Set([...files.map((one) => one.name), ...old.map((one) => path.posix.basename(one.file))])];
  // everything is checked before the first write
  const linked = names.find((one) => Shelf.linked(root, `${PICS}/${one}`));
  if (linked) throw new Error(`${PICS}/${linked}: a link, or behind one: refused`);
  const there = names.map((one) => `${PICS}/${one}`).filter((one) => fs.existsSync(path.join(root, one)));
  const unsaved = Shelf.unheld(root, there);
  if (unsaved.length) throw new Error(`${unsaved[0]} holds work that is not saved: it stays`);
  withBuilt(text, "Built:");
  const pieces = Shelf.put(root, spec, files).map((sha, at) => ({ file: `${PICS}/${files[at].name}`, sha }));
  const gone = new Set(old.map(entryOf)), spot = `docs/specs/${path.basename(file)}`;
  for (const one of [...pieces, ...linePieces(text, "Targets"), ...linePieces(text, "Components"), ...elsewhere(root, store, spot)]) gone.delete(entryOf(one));
  Shelf.write(root, ref, Shelf.entries(root, ref).filter((one) => !gone.has(one.entry)));
  for (const one of there) fs.rmSync(path.join(root, one), { force: true });
  for (const one of files) Shelf.place(root, one.name, one.data);
  const replaced = [...linePieces(text, "Targets"), ...linePieces(text, "Components")].map((one) => one.sha);
  const line = `Built: ${pieces.map((one) => `${one.file}@${one.sha}`).join(", ")} (#${id}, for ${replaced.join(" ")})`;
  fs.writeFileSync(file, withBuilt(text, line));
  return [line, `commit the spec: docs/specs/${path.basename(file)}`];
}

/** Does an open story's branch change that spec? */
function inWork(root, store, base, spec) {
  return openRefs(store).some((ref) => Shelf.run(root, ["diff", "--quiet", `${base}...${ref}`, "--", spec]).status === 1);
}

/** The upkeep: a merged spec with a Built: line gives up its drawing; the next send carries it → lines to print */
function tidyMerged(root, store, branch) {
  const base = remoteBase(branch);
  Shelf.run(root, ["fetch", "--quiet", "--no-tags", "origin", branch], { timeout: 60000 });
  const listed = Shelf.run(root, ["grep", "-z", "-l", "-E", "^Built:", base, "--", "docs/specs"]);
  const specs = listed.status === 0 ? listed.stdout.split("\0").map((row) => row.slice(base.length + 1)).filter((file) => /^docs\/specs\/[^/]+\.md$/i.test(file)) : [];
  let count = 0;
  const said = [];
  for (const spec of specs) {
    try {
      const name = Shelf.specName(spec), ref = `${PREFIX}${name}`;
      if (!Shelf.tipOf(root, ref)) continue;
      const text = Shelf.run(root, ["show", `${base}:${spec}`]).stdout;
      // only what the Built: line replaced goes: a redesign after it is still to be built
      const real = linePieces(text, "Built"), drawn = Send.superseded(root, base, spec, text) || [];
      const live = [...linePieces(text, "Targets"), ...linePieces(text, "Components")].filter((one) => !drawn.some((each) => each.sha === one.sha));
      // the drawing with its pages and sheets, without what the built screen or a kept page still names
      const drawing = (list) => {
        const stays = new Set(withCompanions(root, list, [...real, ...live]));
        const gone = new Set(withCompanions(root, list, drawn).filter((one) => !stays.has(one)));
        const pages = list.filter((one) => !gone.has(one) && /\.html$/i.test(one.file)).map((one) => Shelf.run(root, ["cat-file", "blob", one.blob]).stdout);
        return list.filter((one) => gone.has(one) && !(/\.css$/i.test(one.file) && pages.some((page) => page.includes(one.file))));
      };
      if (!drawing(Shelf.entries(root, ref)).length || inWork(root, store, base, spec)) continue;
      Send.pull(root, name);
      const list = Shelf.entries(root, ref), gone = new Set(drawing(list));
      // a spec never loses its only picture: the built screen is on the shelf before the drawing leaves it
      if (!real.every((piece) => list.some((one) => one.entry === entryOf(piece)))) continue;
      Shelf.write(root, ref, list.filter((one) => !gone.has(one)));
      count += 1;
    } catch (error) { said.push(`Upkeep: drawings of ${spec} kept: ${error.message.split("\n")[0]}`); }
  }
  return [...(count ? [`Upkeep: drawings of ${count} built spec${count === 1 ? "" : "s"} removed`] : []), ...said];
}

module.exports = { atYes, withoutOldScreen, built, tidyMerged, withCompanions };
