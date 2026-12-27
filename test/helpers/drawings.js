// Shared by the three journeys of docs/specs/pictures-apart.md (drawings-apart, drawings-current, drawings-shared): real first
// bytes, the `story drawings` command and what a spec's shelf (refs/trickster/drawings/<spec>) holds.
// Interface chosen by these tests: <spec> is the spec's name without folder and ".md" (the ref may keep the ".md").
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("./project");

const PICS = "docs/specs/pictures";
const CLI = path.join(ROOT, "bin", "trickster.js");
const png = (word) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(String(word))]);
const at = (root, name) => path.join(root, ...PICS.split("/"), name);

/** `docs/specs/pictures/<name>` with `data` → its fingerprint (git's, seven characters) */
function draw(root, name, data) {
  fs.mkdirSync(path.dirname(at(root, name)), { recursive: true });
  fs.writeFileSync(at(root, name), data);
  return gitIn(root, "hash-object", "--no-filters", at(root, name)).trim().slice(0, 7);
}

/** One CLI run in `cwd` → { status, stdout, stderr, said } */
function run(cwd, args, env = process.env) {
  const done = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env });
  return { ...done, said: `${done.stdout}${done.stderr}` };
}
const drawings = (cwd, args, env) => run(cwd, ["story", "drawings", ...args], env);
const ok = (done) => { assert.equal(done.status, 0, done.said ?? `${done.stdout}${done.stderr}`); return done; };

/** `drawings save <spec>` of files of the folder; every picture's piece is printed → { "<name>": "<path>@<sha7>" } */
function save(cwd, spec, names, env) {
  const done = ok(drawings(cwd, ["save", spec, ...names.map((name) => `${PICS}/${name}`)], env));
  const pieces = {};
  for (const name of names) {
    pieces[name] = `${PICS}/${name}@${gitIn(cwd, "hash-object", "--no-filters", at(cwd, name)).trim().slice(0, 7)}`;
    if (/\.(png|jpg|gif|webp)$/.test(name)) assert.ok(done.stdout.includes(pieces[name]), `prints ${pieces[name]}: ${done.stdout}`);
  }
  return pieces;
}
/** A piece as the shelf names the file: <sha7>-<name> */
const entry = (piece) => { const [file, sha] = piece.split("@"); return `${sha}-${path.posix.basename(file)}`; };
const entries = (...pieces) => pieces.map(entry).sort();

const drawingRefs = (cwd, ...where) => gitIn(cwd, ...where, "for-each-ref", "--format=%(refname)", "refs/trickster/drawings/").split(/\r?\n/).filter(Boolean);
/** The ref of `spec`'s shelf in the repository of `cwd` (or `--git-dir <dir>`), or undefined */
const refOf = (cwd, spec, ...where) => drawingRefs(cwd, ...where).find((ref) => ref.replace(/\.md$/, "") === `refs/trickster/drawings/${spec}`);
/** What the shelf of `spec` holds, sorted; null: no shelf */
function shelf(cwd, spec, ...where) {
  const ref = refOf(cwd, spec, ...where);
  return ref ? gitIn(cwd, ...where, "ls-tree", "--name-only", ref).split(/\r?\n/).filter(Boolean).sort() : null;
}

module.exports = { PICS, at, png, draw, run, drawings, ok, save, entry, entries, shelf, refOf, drawingRefs };
