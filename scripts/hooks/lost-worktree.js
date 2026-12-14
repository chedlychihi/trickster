// Shell gate lost-worktree (#919, docs/specs/own-cleanup.md value 6): a worktree that lost its `.git` file looks normal, but git there works on the
// repository around it (for a worktree inside the project: the main folder). The gate refuses the git words that change a repository when the folder
// a command works in (the session's folder, a `cd <folder> &&`, `git -C <folder>`) is such a folder, and names the repair command.
// Cost: a line without a guarded git word is one regex test, no file read, no program; with one, the main folder's .git/worktrees/*/gitdir files
// are read (no git process). An unreadable state refuses nothing: the other gates stay as they are. Tests: test/unit/lost-worktree.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parse } = require("./shell-traps");
const { clock, program, unwrapAt, GLOBAL_VALUES, PREFIXES } = require("./git-flags-parse");

const WORDS = new Set(["add", "commit", "checkout", "switch", "reset", "restore", "merge", "rebase", "stash", "clean", "push"]);
const CHEAP = /\b(?:add|commit|checkout|switch|reset|restore|merge|rebase|stash|clean|push)\b/; // a guarded word anywhere in the line
const CD = new Set(["cd", "chdir", "pushd", "set-location", "sl", "push-location"]);
const norm = (text) => String(text).replace(/\\/g, "/");
const real = (folder) => fs.realpathSync.native(folder);
const key = (folder) => (process.platform === "win32" ? folder.toLowerCase() : folder);
const inside = (parent, folder) => { const rel = path.relative(key(parent), key(folder)); return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)); };
const exists = (file) => { try { fs.lstatSync(file); return true; } catch { return false; } };
/** a Git Bash path /c/x is C:/x */
const drive = (text) => (process.platform === "win32" ? text.replace(/^\/([A-Za-z])(?=\/|$)/, (_, letter) => `${letter.toUpperCase()}:/`) : text);

/** The main folder of the repository around `folder`: the first .git above it decides. A .git file (a worktree) gives null, or with `follow` its main folder */
function mainOf(folder, follow = false) {
  for (let at = real(folder); ; at = path.dirname(at)) {
    const dot = path.join(at, ".git");
    let stat = null;
    try { stat = fs.lstatSync(dot); } catch { stat = null; } // none here
    if (stat?.isDirectory()) return at;
    if (stat?.isFile()) return follow ? /^gitdir:\s*(.*?)[\\/]\.git[\\/]worktrees[\\/][^\\/\r\n]+\s*$/m.exec(fs.readFileSync(dot, "utf8"))?.[1] ?? null : null;
    if (path.dirname(at) === at) return null;
  }
}

/** The worktrees git lists for the main folder whose folder exists but has no .git: real folder names. A listed folder that is gone is not lost. */
function lostFolders(main, seen = new Map()) { // `seen`: one reading per main folder in one command
  if (seen.has(main)) return seen.get(main);
  const base = path.join(main, ".git", "worktrees"), out = [];
  let names = [];
  seen.set(main, out);
  try { names = fs.readdirSync(base); } catch { return out; }
  for (const name of names) {
    try {
      const folder = path.dirname(path.resolve(base, name, fs.readFileSync(path.join(base, name, "gitdir"), "utf8").trim())); // a relative gitdir counts from its record
      if (fs.statSync(folder).isDirectory() && !exists(path.join(folder, ".git"))) out.push(real(folder));
    } catch { continue; } // an unreadable record is not a lost folder
  }
  return out;
}

/** { folder, main } when `folder` is, or is inside, a lost worktree; else null */
function lostAt(folder, seen) {
  let near = folder; // a folder the line makes later does not exist yet: the nearest one that does
  while (!exists(near) && path.dirname(near) !== near) near = path.dirname(near);
  const main = mainOf(near);
  if (!main) return null;
  const at = real(near), lost = lostFolders(main, seen).find((one) => inside(one, at));
  return lost ? { folder: lost, main: real(main) } : null;
}

// the folder as a pasted command takes it: bare when plain, else in single quotes ('' for a quote), so nothing in a name runs in PowerShell or Git Bash
const shown = (folder) => (/^[\w./:@%+=,-]+$/.test(norm(folder)) ? norm(folder) : `'${norm(folder).replace(/'/g, "''")}'`);
const text = (lost) => `this folder lost its .git file: git would change ${norm(lost.main)}: run trickster worktree repair ${shown(lost.folder)}`;

/** The folders the guarded git calls of a line work in: cd and git -C read in order, from `cwd` */
function foldersOf(line, cwd, powershell) {
  const out = [];
  let dir = cwd;
  for (const item of parse(line, { powershell })) {
    const words = item.words.map((word) => word.text).filter((word) => word !== "{" && word !== "}"); // a block's braces, as git-flags drops them
    if (words[0]?.startsWith("{")) words[0] = words[0].slice(1);
    if (words.at(-1)?.endsWith("}")) words[words.length - 1] = words.at(-1).slice(0, -1);
    let at = 0;
    for (let last = -1; last !== at;) { last = at; while (PREFIXES.has(words[at]) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at] || "")) at += 1; at = unwrapAt(words, at); }
    const name = program(words[at]), args = words.slice(at + 1);
    if (CD.has(name)) {
      const target = args.filter((one) => !/^(?:\/d|-(?:literal)?path)$/i.test(one) && (one === "-" || !one.startsWith("-")))[0];
      dir = target === undefined ? os.homedir() : target === "-" ? dir : path.resolve(dir, drive(target));
    } else if (name === "git") {
      let folder = dir, i = 0;
      for (; i < args.length && args[i].startsWith("-") && args[i] !== "--"; i += GLOBAL_VALUES.has(args[i]) ? 2 : 1) if (args[i] === "-C" && args[i + 1] !== undefined) folder = path.resolve(folder, drive(args[i + 1]));
      if (WORDS.has(args[i])) out.push(folder);
    }
  }
  return out;
}

/** The shell gate: { code: 2, message } for a guarded git word in a lost worktree; else { code: 0 } (also for anything it cannot read) */
function gate(input) {
  try {
    const command = input?.tool_input?.command;
    if (typeof command !== "string" || !CHEAP.test(command) || !/git/i.test(command)) return { code: 0 };
    clock.start = performance.now(); // the shared parse budget counts from this call
    const seen = new Map(), powershell = /^powershell$/i.test(String(input.tool_name)), cwd = input.cwd || process.cwd();
    const lines = [command, ...(/rtk/i.test(command) ? require("./behind-rtk").readings(command, { powershell }).lines : [])];
    for (const line of lines) {
      for (const folder of foldersOf(line, cwd, powershell)) {
        let lost = null;
        try { lost = lostAt(folder, seen); } catch { lost = null; } // an unreadable folder refuses nothing
        if (lost) return { code: 2, message: `${text(lost)}\n`, rule: "this folder lost its .git file: run trickster worktree repair <folder>" };
      }
    }
  } catch { return { code: 0 }; } // the folder rule is a help: the other gates stay as they are
  return { code: 0 };
}

/** doctor's lines: one per lost worktree of the project around `root` */
function notes(root) {
  try {
    const main = mainOf(root, true);
    return main ? lostFolders(main).map((folder) => `warning: ${text({ folder: norm(folder), main: norm(real(main)) }).replace(/^this folder/, () => norm(folder))}`) : [];
  } catch { return []; }
}

module.exports = { gate, notes, lostFolders, mainOf };
