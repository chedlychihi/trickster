// The fixture of the lost-worktree tests (docs/specs/own-cleanup.md, value 6): worktrees INSIDE a temp project (the case git gets wrong:
// without its `.git` file a folder inside the project belongs to the main folder), every spelling of "the folder a command works in",
// and the refusal's exact text. Temp projects only (names with spaces and non-ASCII letters); no real worktree is touched.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, projectTemplate, gitIn } = require("./project");

const WORDS = { add: "-A", commit: '-m "msg é"', checkout: "main", switch: "main", reset: "--soft HEAD~1", restore: "a.txt", merge: "main", rebase: "main", stash: "push", clean: "-n", push: "origin HEAD" };
const norm = (text) => String(text).replace(/\\/g, "/");
const real = (folder) => fs.realpathSync.native(folder);
/** the refusal, with the folders by their real names and forward slashes (the spec's text) */
/** the folder as a pasted command takes it: bare when only plain characters, else in single quotes ('' for a quote): nothing in it runs in PowerShell or Git Bash */
const shown = (folder) => (/^[\w./:@%+=,-]+$/.test(norm(real(folder))) ? norm(real(folder)) : `'${norm(real(folder)).replace(/'/g, "''")}'`);
const refusal = (folder, main) => `this folder lost its .git file: git would change ${norm(real(main))}: run trickster worktree repair ${shown(folder)}`;

/** a worktree inside the project, in `trees é/<name>`; `lose`: its `.git` file goes; `gone`: its folder goes too (git still lists it) */
function tree(p, name, { lose = false, gone = false } = {}) {
  const folder = path.join(p.main, "trees é", name);
  fs.appendFileSync(path.join(p.main, ".git", "info", "exclude"), "trees é/\n");
  gitIn(p.main, "worktree", "add", "-q", "-b", `feature/${name.replace(/\W+/g, "-")}`, folder);
  if (lose) fs.rmSync(path.join(folder, ".git"));
  if (gone) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  return folder;
}

/** A tracked file committed, then changed, and an untracked one: the work a repair must keep (`name`'s worktree, `.git` file removed) */
function lostWithWork(p, name = "lost one") {
  const folder = tree(p, name);
  fs.writeFileSync(path.join(folder, "kept.txt"), "first\n");
  gitIn(folder, "add", "kept.txt");
  gitIn(folder, "commit", "-q", "-m", "kept");
  fs.writeFileSync(path.join(folder, "kept.txt"), "changed é\n");
  fs.writeFileSync(path.join(folder, "new é.txt"), "untracked\n");
  fs.rmSync(path.join(folder, ".git"));
  return folder;
}

/** The read-only fixture of a file (build it once, `t.after` removes it): a lost, a healthy, a similarly named healthy and a gone worktree, and a folder outside any repository */
function shared(t) {
  const p = project(t);
  const lost = tree(p, "lost one", { lose: true });
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é outside "));
  t.after(() => { try { fs.rmSync(outside, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const subOf = (folder) => { const sub = path.join(folder, "docs é", "deep"); fs.mkdirSync(sub, { recursive: true }); return sub; };
  const healthy = tree(p, "healthy one"), twin = tree(p, "lost one 2");
  return { p, main: p.main, lost, healthy, twin, gone: tree(p, "gone one", { gone: true }), outside, subOf, sub: subOf(lost) };
}

let template = null;
/** A private project with one worktree (feature/x), copied from a template built once per file */
function copy(t) {
  if (!template) { template = projectTemplate(); process.on("exit", () => template.dispose()); }
  return template.copy(t);
}

const shorts = new Map(); // one PowerShell start per folder: on GitHub's Windows each takes many seconds
/** The 8.3 short form of a folder (Windows), or null when the machine makes none */
function shortOf(folder) {
  if (process.platform !== "win32") return null;
  if (shorts.has(folder)) return shorts.get(folder);
  const run = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `(New-Object -ComObject Scripting.FileSystemObject).GetFolder('${folder.replace(/'/g, "''")}').ShortPath`],
    { encoding: "utf8", windowsHide: true, timeout: 30000, cwd: os.tmpdir() }); // its cache folder never lands in the checkout (#776)
  const short = String(run.stdout || "").trim();
  shorts.set(folder, /~/.test(short) && !/[^\x20-\x7e]/.test(short) ? short : null);
  return shorts.get(folder);
}

/** Every way a command can name the folder `F` (a real folder on disk): [{ label, cwd, command }] for `git <tail>`; `sub` a subfolder of F or null */
function forms(F, tail, { main, outside, sub = null }) {
  const f = norm(F), win = F.replace(/\//g, "\\"), bash = f.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);
  const upper = f.replace(/[a-z]/g, (c) => c.toUpperCase()), short = shortOf(F);
  const out = [], add = (label, cwd, command) => out.push({ label, cwd, command });
  add("session in the folder", F, `git ${tail}`);
  if (sub) add("session in a subfolder", sub, `git ${tail}`);
  for (const [at, cwd] of [["main", main], ["outside", outside]]) {
    add(`cd "<folder>" && from ${at}`, cwd, `cd "${f}" && git ${tail}`);
    add(`cd '<folder>' && from ${at}`, cwd, `cd '${f}' && git ${tail}`);
    add(`git -C "<folder>" from ${at}`, cwd, `git -C "${f}" ${tail}`);
    add(`git -C '<folder>' from ${at}`, cwd, `git -C '${f}' ${tail}`);
  }
  if (sub) add("cd into a subfolder", main, `cd "${norm(sub)}" && git ${tail}`);
  add("behind rtk, session in the folder", F, `rtk git ${tail}`);
  add("behind rtk, with cd", main, `cd "${f}" && rtk git ${tail}`);
  add("behind rtk, with -C", main, `rtk git -C "${f}" ${tail}`);
  if (process.platform === "win32") {
    add("Windows path with backslashes, cd", main, `cd '${win}' && git ${tail}`);
    add("Windows path with backslashes, -C", main, `git -C '${win}' ${tail}`);
    add("Git Bash path /c/..., cd", main, `cd "${bash}" && git ${tail}`);
    add("Git Bash path /c/..., -C", main, `git -C "${bash}" ${tail}`);
    add("other letter case, cd", main, `cd "${upper}" && git ${tail}`);
    add("other letter case, -C", main, `git -C "${upper}" ${tail}`);
    if (short) { add("8.3 short path, cd", main, `cd "${norm(short)}" && git ${tail}`); add("8.3 short path, -C", main, `git -C "${norm(short)}" ${tail}`); }
  }
  return out;
}

module.exports = { WORDS, norm, real, shown, refusal, tree, lostWithWork, shared, copy, forms, shortOf };
