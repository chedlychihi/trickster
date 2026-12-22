// #1184 (docs/specs/guard-fixes-an-agent-cannot-delete-or-re.md, values 1 to 3): trickster's own folders, default deny for a
// subagent. The one reader of write targets for the guard: the state folder and `<git common dir>/trickster`, only the places
// in OPEN may be written. Limits (the sloppy-agent limit): a script file, a variable or a name built at run time, `xargs`, braces.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { loadConfig } = require("../lib/config");
const { mainCheckout, stateDir, trustDir, STATE_DIR } = require("../lib/main-checkout");
const { PREFIXES, unwrapAt, program, writeTargets } = require("./git-flags-parse");

/** The places of the state folder a subagent writes, besides the profile's handoffDir */
const OPEN = ["handoffs", "reports", "pictures", "tmp"];
const CLOSED = new Set(["backups", "pkg", "cards"]); // a handoffDir never opens these
const COPY = { cp: "cp", copy: "cp", install: "cp", cpi: "copy-item", "copy-item": "copy-item" }; // only the target counts
const CONTENT = new Set(["set-content", "add-content", "out-file", "new-item", "sc", "ac", "ni", "tee-object"]); // the value is data
const REMOVE = new Set(["rm", "rmdir", "rd", "del", "erase", "ri", "remove-item", "unlink", "shred"]);
const MOVE = new Set(["mv", "move", "ren", "rename", "mi", "rni", "move-item", "rename-item"]);
const OTHER = new Set(["tee", "truncate", "touch", "ln", "clear-content", "clc", "xcopy", "robocopy"]);
const SHELLS = new Set(["bash", "sh", "zsh", "cmd", "powershell", "pwsh"]);
const CD = new Set(["cd", "chdir", "pushd", "sl", "set-location", "push-location"]);
const DATA_PARAMS = /^-(?:value|inputobject|encoding|filter|include|exclude|credential|stream|variable|width|itemtype|type)$/i;

/** The path with `..` and 8.3 names resolved (the deepest existing folder through realpath, the rest appended) */
function resolved(file, cwd) {
  let head = path.resolve(cwd, file);
  const tail = [];
  while (!fs.existsSync(head) && path.dirname(head) !== head) { tail.unshift(path.basename(head)); head = path.dirname(head); }
  return path.join(fs.realpathSync.native(head), ...tail);
}

/** A typed path as the system reads it: separators, `~`, Git Bash's /c/, the trailing dots and spaces Windows drops */
function typed(word) {
  let text = String(word).replace(/\\(?= )/g, "").replace(/\\/g, "/").replace(/^~(?=\/|$)/, () => os.homedir());
  if (process.platform === "win32") text = text.replace(/^\/([a-z])(?:\/|$)/i, "$1:/");
  return text.split("/").map((part) => (part === "." || part === ".." ? part : part.replace(/[. ]+$/, ""))).join("/");
}

const segments = (file) => file.toLowerCase().split(/[\\/]+/).filter(Boolean);

/** Does one glob segment (or plain name) match this name? Bash's `*` never takes a leading dot, PowerShell's does */
function fits(pattern, name, dots) {
  if (!/[*?[]/.test(pattern)) return pattern === name;
  if (!dots && name.startsWith(".") && !pattern.startsWith(".")) return false;
  const source = pattern.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  try { return new RegExp(`^${source}$`).test(name); } catch { return true; } // an odd [ ]: refuse
}

/** The folders guarded for this project, or null: no trickster project (a config that cannot be read still is one), no git */
function guarded(root) {
  try {
    const main = mainCheckout(root);
    if (!main) return null;
    let config;
    try { config = loadConfig(root); } catch { config = undefined; }
    if (config === null) return null;
    const state = config ? stateDir(root, { config }) : path.join(main, STATE_DIR);
    const real = (folder) => resolved(folder, main);
    return { main: real(main), config, state: real(state), trust: real(trustDir(root)) };
  } catch { return null; }
}

/** The profile's handoffDir as segments below the state folder, or null; read only when a call would be refused */
function handoffBelow(own) {
  if (own.handoff === undefined) {
    own.handoff = null;
    try {
      const folder = resolved(require("../story/handoff-folder").handoffDir(own.main, own.config), own.main);
      const rel = segments(path.relative(own.state, folder));
      if (rel.length && rel[0] !== ".." && !path.isAbsolute(path.relative(own.state, folder)) && !CLOSED.has(rel[0])) own.handoff = rel;
    } catch { own.handoff = null; } // no usable handoffDir: nothing more is open
  }
  return own.handoff;
}

/** Does writing `file` (absolute, may hold globs) reach a guarded folder? holder: the call removes or moves it, so a folder above counts */
function reaches(own, file, { holder, dots }) {
  const target = segments(file);
  return [own.state, own.trust].some((folder) => {
    const kept = segments(folder);
    if (!target.slice(0, kept.length).every((part, at) => fits(part, kept[at], dots))) return false;
    if (target.length < kept.length) return holder;
    if (folder !== own.state) return true;
    const rest = target.slice(kept.length);
    if (OPEN.includes(rest[0])) return false;
    const more = rest.length && handoffBelow(own);
    return !(more && more.every((part, at) => part === rest[at]));
  });
}

/** The first target that reaches a guarded folder, read from every folder the call may be in */
function hitOf(own, words, at, options) {
  for (const word of words) {
    const text = typed(word);
    if (!text) continue;
    const name = segments(path.relative(own.main, own.state));
    const folders = at.unknown && segments(text.replace(/^(?:\.\/)+/, "")).slice(0, name.length).join("/") === name.join("/") ? [...at.folders, own.main] : [...at.folders];
    for (const folder of folders) {
      try { if (reaches(own, resolved(text, folder), options)) return word; } catch { continue; } // an unreadable folder: the next one
    }
  }
  return null;
}

/** The paths among a command's arguments: parameter values that are data left out */
function pathsOf(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const inline = /^(-\w+)[:=](.*)$/.exec(args[i]);
    if (DATA_PARAMS.test(inline?.[1] ?? args[i])) { if (!inline) i++; }
    else if (inline) out.push(inline[2]);
    else if (!args[i].startsWith("-")) out.push(args[i]);
  }
  return out;
}

/** [{ words, holder }] the write targets of one command */
function targetsOf(name, args) {
  if (COPY[name]) return [{ words: writeTargets(COPY[name], args), holder: false }];
  if (CONTENT.has(name)) {
    const named = args.findIndex((one) => /^-name$/i.test(one));
    const found = writeTargets("set-content", named < 0 ? args : args.filter((one, at) => at !== named && at !== named + 1));
    return [{ words: named < 0 ? found : [`${found[0] || "."}/${args[named + 1]}`], holder: false }];
  }
  if (REMOVE.has(name)) return [{ words: pathsOf(args), holder: true }];
  if (MOVE.has(name)) {
    const words = pathsOf(args), to = args.some((one) => /^(?:-destination|-newname|-t|--target-directory)(?:[:=]|$)/i.test(one));
    // the destination is written into, every source is moved itself
    const at = to ? args.findIndex((one) => /^(?:-destination|-newname|-t|--target-directory)(?:[:=]|$)/i.test(one)) : -1;
    const destination = to ? /[:=](.*)$/.exec(args[at])?.[1] ?? args[at + 1] : words.length > 1 ? words.at(-1) : undefined;
    const sources = [...words];
    if (destination !== undefined) sources.splice(sources.lastIndexOf(destination), 1);
    return [{ words: sources, holder: true }, { words: destination === undefined ? [] : [destination], holder: false }];
  }
  if (OTHER.has(name)) return [{ words: pathsOf(args), holder: false }];
  if (name === "dd") return [{ words: args.filter((one) => /^of=/i.test(one)).map((one) => one.slice(3)), holder: false }];
  if ((name === "sed" || name === "perl") && args.some((one) => /^(?:-[a-hj-zE0-9]*i|--in-place)/.test(one))) {
    const scripted = (one) => /^-[a-zA-Z]*[eEf]$/.test(one);
    const rest = args.filter((one, at) => !one.startsWith("-") && !scripted(args[at - 1] || ""));
    return [{ words: args.some(scripted) ? rest : rest.slice(1), holder: false }];
  }
  if (name === "find" && args.some((one, at) => one === "-delete" || (/^-exec(?:dir)?$/.test(one) && REMOVE.has(program(args[at + 1]))))) {
    const rest = args.filter((one) => !/^-[HLP]$/.test(one));
    const end = rest.findIndex((one) => /^[-!]/.test(one));
    const starts = rest.slice(0, end < 0 ? rest.length : end);
    return [{ words: starts.length ? starts : ["."], holder: true }];
  }
  return [];
}

/** `git clean -x|-X` without -n in the main checkout removes the ignored state folder */
function cleanHit(own, args, at, options) {
  let i = 0, here = at.here;
  for (; args[i]?.startsWith("-"); i++) {
    if (args[i] === "-C") here = path.resolve(here, typed(args[++i] || "."));
    else if (args[i] === "-c") i++;
  }
  if (args[i] !== "clean") return null;
  const rest = args.slice(i + 1), paths = [];
  let ignored = false, dry = false;
  for (let j = 0; j < rest.length; j++) {
    if (rest[j] === "--dry-run" || /^-[a-zA-Z]*n/.test(rest[j])) dry = true;
    if (/^-[a-df-zA-Z]*[xX]/.test(rest[j])) ignored = true;
    if (rest[j] === "-e" || rest[j] === "--exclude") j++;
    else if (!rest[j].startsWith("-")) paths.push(rest[j]);
  }
  if (!ignored || dry) return null;
  try {
    let top = resolved(here, here);
    while (!fs.existsSync(path.join(top, ".git")) && path.dirname(top) !== top) top = path.dirname(top);
    if (segments(top).join("/") !== segments(own.main).join("/")) return null;
  } catch { return null; }
  return paths.length ? hitOf(own, paths, { folders: [here], unknown: at.unknown }, { ...options, holder: true }) : "git clean -x";
}

/** The command of a part's words, past assignments, wrappers and prefixes: [name, args] */
function commandOf(words) {
  let at = 0;
  for (let last = -1; last !== at;) {
    last = at;
    at = unwrapAt(words, at);
    const word = program(words[at]);
    if (/^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at] || "")) at++;
    else if (PREFIXES.has(word) || word === "sudo" || word === "rtk" || word === "xargs") {
      at++;
      while (words[at]?.startsWith("-")) at++;
    }
  }
  return [program(words[at]), words.slice(at + 1)];
}

/**
 * The first write target of `list` (agent-verbs.js parts(): words per simple command, `>` its own word) that reaches a guarded
 * folder, or null. `split(text)` re-reads a shell wrapper's command; `also(name)` names files refused wherever they are.
 */
function commandHit(list, { root, cwd = root, tool, split, also }) {
  const at = { folders: new Set([cwd]), here: cwd, unknown: false };
  let own;
  const options = { dots: /^powershell$/i.test(tool || "") };
  const scan = (commands, depth) => {
    for (const words of commands) {
      const redirected = words.filter((one, i) => words[i - 1] === ">");
      const [name, args] = commandOf(words.filter((one, i) => one !== ">" && words[i - 1] !== ">"));
      if (SHELLS.has(name) && depth < 3) {
        const found = scan(split(args.filter((one) => !/^(?:-[a-z]+|\/[a-z])$/i.test(one)).join(" ")), depth + 1);
        if (found) return found;
      }
      const targets = [{ words: redirected, holder: false }, ...targetsOf(name, /^powershell$/i.test(tool || "") ? args.flatMap((one) => one.split(",")) : args)];
      for (const target of targets) {
        const other = also && target.words.find((one) => also(one));
        if (!target.words.length) continue;
        own ??= guarded(root);
        const found = own && hitOf(own, target.words, at, { ...options, holder: target.holder });
        if (found) return { target: found, own: true };
        if (other) return { target: other, own: false };
      }
      if (name === "git" && args.includes("clean")) {
        own ??= guarded(root);
        const found = own && cleanHit(own, args, at, options);
        if (found) return { target: found, own: true };
      }
      if (CD.has(name)) {
        const to = args.find((one) => !/^(?:-(?:path|literalpath)|\/d|--)$/i.test(one)) ?? "~";
        if (/[$`%]/.test(to) || to === "-") at.unknown = true;
        else {
          at.here = path.resolve(at.here, typed(to));
          // every folder the call may be in by now: a cd that failed leaves the shell where it was
          for (const folder of [...at.folders].slice(0, 32)) at.folders.add(path.resolve(folder, typed(to)));
        }
      }
    }
    return null;
  };
  return scan(list, 0);
}

/** The same question for a Write or Edit */
function fileHit(file, { root, cwd = root }) {
  const own = guarded(root);
  return own && hitOf(own, [file], { folders: [cwd], unknown: false }, { holder: false, dots: false });
}

const why = (target) => `${target} is in trickster's own folders, written only by its commands: a subagent writes only into ${OPEN.map((one) => `${one}/`).join(", ")} and the profile's handoffDir of the state folder; report what should change in your hand-off`;

module.exports = { OPEN, resolved, commandHit, fileHit, why };
