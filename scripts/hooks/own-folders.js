// #1184 (docs/specs/guard-fixes-an-agent-cannot-delete-or-re.md, values 1 to 3): trickster's own folders, default deny for a
// subagent. The one reader of write targets for the guard: the state folder and `<git common dir>/trickster`, only the places
// in OPEN may be written. Limits (the sloppy-agent limit): a script file, a variable or a name built at run time, `xargs`, braces.
const fs = require("node:fs");
const path = require("node:path");
const { loadConfig } = require("../lib/config");
const { mainCheckout, stateDir, trustDir, STATE_DIR } = require("../lib/main-checkout");
const { program, clock, tick } = require("./git-flags-parse");
const { bodiesOf, behindWrapper, partsBefore } = require("./shell-runs");
const { targetsOf, pathsOf, filterName, REMOVE } = require("./write-targets");
const { resolved, typed, segments, fits } = require("./own-paths");

/** The places of the state folder a subagent writes, besides the profile's handoffDir */
const OPEN = ["handoffs", "reports", "pictures", "tmp"];
const CLOSED = new Set(["backups", "pkg", "cards"]); // a handoffDir never opens these
// the flag after which a shell's command text stands; eval and iex take all their words
const commandFlag = (flag) => /^-[a-z]+$/i.test(flag) && "command".startsWith(flag.slice(1).toLowerCase());
const posix = (flag) => /^-[a-z]*c$/.test(flag);
const SHELLS = { bash: posix, sh: posix, zsh: posix, cmd: (flag) => /^\/\/?[ck]$/i.test(flag), powershell: commandFlag, pwsh: commandFlag, eval: null, iex: null, "invoke-expression": null };
const TAKES = /(?:^|[\s;&|{"'])(?:rm|rmdir|rd|del|erase|ri|remove-item|cp|copy|copy-item|new-item|truncate|clean|mv|move|move-item|ren|rename-item|set-content|add-content|out-file|clear-content|tee)(?=[\s"']|$)|>|-delete\b/i;
const LIST = new Set(["get-childitem", "gci", "ls", "dir", "get-item", "gi"]);
const PIPED = /^\$(?:_|psitem)\b/i;
const NOWHERE = /^(?:\/dev\/null|nul|\$null)$/i; // writing there writes nothing
const CD = new Set(["cd", "chdir", "pushd", "sl", "set-location", "push-location"]);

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
    return { main: real(main), config, state: real(state), trust: real(trustDir(root)), judged: new Map() };
  } catch (error) {
    if (error.code === "ETIMEDOUT") throw error; // a git that hung says nothing about the project: the guard cannot finish
    return null;
  }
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
      tick(); // over the budget the guard refuses: a hook that times out would let the command through
      const full = path.resolve(folder, text), key = `${options.holder} ${options.dots} ${full}`;
      let hit = own.judged.get(key); // one look at the disk per path, however often a line names it
      if (hit === undefined) {
        try { hit = reaches(own, resolved(full, folder), options); } catch { hit = false; } // an unreadable folder: the next one
        own.judged.set(key, hit);
      }
      if (hit) return word;
    }
  }
  return null;
}

/** Can a name pattern match a guarded folder, a folder above it, or anything in it that is not open? */
function matchable(own, patterns) {
  const lower = patterns.map((one) => one.toLowerCase());
  return [own.state, own.trust].some((folder) => {
    let inside = [];
    try { inside = fs.readdirSync(folder, { recursive: true }); } catch (error) { if (error.code !== "ENOENT") return true; }
    const kept = folder === own.state ? inside.filter((one) => !OPEN.includes(segments(one)[0])) : inside;
    const names = [...segments(path.relative(path.dirname(own.main), folder)), ...kept.map((one) => path.basename(one).toLowerCase())];
    return names.some((name) => lower.some((pattern) => fits(pattern, name, true)));
  });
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

/** The command of a part's words, past what stands before it (shell-runs.js) and rtk: [name, args] */
function commandOf(words) {
  let rest = behindWrapper(words);
  while (program(rest[0]) === "rtk") {
    let at = 1;
    while (rest[at]?.startsWith("-")) at++;
    rest = behindWrapper(rest.slice(at));
  }
  return [program(rest[0]), rest.slice(1)];
}

/** Does this part move the folder the later ones run in? */
const movesFolder = (words) => CD.has(commandOf(words)[0]);

/**
 * The first write target of `lists` (agent-verbs.js parts() of each text: words per simple command, `>` its own word) that
 * reaches a guarded folder, or null; each list starts in cwd. `split(text)` re-reads a shell wrapper's command; `also(name)` names files refused wherever they are.
 */
function commandHit(lists, { root, cwd = root, tool, split, also }) {
  let own, at;
  // git's time is not the reading's: a slow git start must not refuse an honest command
  const folders = () => {
    const start = performance.now();
    own = guarded(root);
    clock.start += performance.now() - start;
    return own;
  };
  const known = new Map();
  const there = (folder) => known.get(folder) ?? known.set(folder, fs.existsSync(folder)).get(folder);
  // the bodies of a shell's text: a cd in one stays in it
  const inBodies = (text, depth, shell) => {
    const before = partsBefore(split, movesFolder);
    for (const body of shell === "cmd" ? [] : bodiesOf(text, shell === "PowerShell")) {
      const kept = { ...at, folders: new Set(at.folders) };
      const found = scan([...before(body.levels, shell), ...split(body.text, shell)], depth, shell);
      at = kept;
      if (found) return found;
    }
    return null;
  };
  const scan = (commands, depth, shell) => {
    const ps = /^(?:powershell|pwsh)$/i.test(shell || ""), options = { dots: ps };
    let listed; // what a later removal in the pipe takes when it names no path
    for (const words of commands) {
      tick();
      const redirected = words.filter((one, i) => words[i - 1] === ">");
      const [name, args] = commandOf(words.filter((one, i) => one !== ">" && words[i - 1] !== ">"));
      if (Object.hasOwn(SHELLS, name)) {
        const flagged = SHELLS[name] ? args.findIndex(SHELLS[name]) : -1;
        const text = (SHELLS[name] ? (flagged < 0 ? args.filter((one) => !/^(?:-[a-z]+|\/[a-z])$/i.test(one)) : args.slice(flagged + 1)) : args).join(" ");
        const inner = /^p/.test(name) || name === "iex" ? "PowerShell" : name === "cmd" ? "cmd" : "Bash";
        const found = depth < 3 && (scan(split(text, inner), depth + 1, inner) || inBodies(text, depth + 1, inner));
        if (found) return found;
        // a text that cannot be read but names the state folder next to a removing or writing word: refused
        if ((depth >= 3 || (SHELLS[name] && flagged < 0) || /[$`(]/.test(text)) && TAKES.test(text)) {
          own ??= folders();
          const state = own && path.relative(own.main, own.state).replace(/\\/g, "/").toLowerCase();
          if (state && text.replace(/\\/g, "/").toLowerCase().includes(state)) return { target: state, own: true };
        }
      }
      const words_ = ps ? args.flatMap((one) => one.split(",")) : args;
      const targets = [{ words: redirected, holder: false }, ...targetsOf(name, words_, ps)];
      if (LIST.has(name)) listed = { words: pathsOf(words_).length ? pathsOf(words_) : ["."], holder: true, names: filterName(args) };
      else if (listed && REMOVE.has(name) && pathsOf(words_).every((one) => PIPED.test(one))) targets.push(listed);
      for (const target of targets) {
        const written = target.words.filter((one) => !NOWHERE.test(one));
        const other = also && written.find((one) => also(one));
        if (!written.length) continue;
        own ??= folders();
        if (own && target.names && !matchable(own, target.names)) continue;
        const found = own && hitOf(own, written, { folders: [...at.folders, at.here], unknown: at.unknown }, { ...options, holder: target.holder });
        if (found) return { target: found, own: true };
        if (other) return { target: other, own: false };
      }
      if (name === "git" && args.includes("clean")) {
        own ??= folders();
        const found = own && cleanHit(own, args, at, options);
        if (found) return { target: found, own: true };
      }
      if (CD.has(name)) {
        const to = args.find((one) => !/^(?:-(?:path|literalpath)|\/d|--)$/i.test(one)) ?? "~";
        if (/[$`%]/.test(to) || to === "-") at.unknown = true;
        else {
          const dir = typed(to);
          at.here = path.resolve(at.here, dir);
          // every folder the call may be in by now: a cd that failed leaves the shell where it was. Past a guess from the
          // start and the chain of cd's (at.here) only a folder that is there is taken: guesses from guesses grew with each cd
          for (const folder of [...at.folders].slice(0, 32)) {
            tick();
            const next = path.resolve(folder, dir);
            if (folder === cwd || there(next)) at.folders.add(next);
          }
        }
      }
    }
    return null;
  };
  for (const list of lists) {
    at = { folders: new Set([cwd]), here: cwd, unknown: false };
    const found = scan(list, 0, tool);
    if (found) return found;
  }
  return null;
}

/** A guard that could not finish (a time budget, an odd text): refused only when the command removes or writes and names the state folder */
function unfinished(command, root, error) {
  let own = null;
  try { own = guarded(root); } catch { own = null; } // the same hung git: the default name stands
  const state = own ? path.relative(own.main, own.state).replace(/\\/g, "/") : STATE_DIR;
  if (!TAKES.test(command) || !command.replace(/\\/g, "/").toLowerCase().includes(state.toLowerCase())) return null;
  return `the guard could not finish (${require("../checks/secrets").errorLine(error)}) and the command removes or writes next to ${state}: run it in smaller, plainer parts`;
}

/** The same question for a Write or Edit */
function fileHit(file, { root, cwd = root }) {
  let own;
  try { own = guarded(root); } catch (error) {
    if (!String(file).replace(/\\/g, "/").toLowerCase().includes(`${STATE_DIR}/`)) return null;
    return `the guard could not finish (${require("../checks/secrets").errorLine(error)}): ${file}`;
  }
  clock.start = performance.now(); // git's time is not the reading's
  // thrown on, the hook would exit 1, which blocks nothing
  try { return own && hitOf(own, [file], { folders: [cwd], unknown: false }, { holder: false, dots: false }); } catch (error) { return `the guard could not finish (${require("../checks/secrets").errorLine(error)}): ${file}`; }
}

const why = (target) => `${target} is in trickster's own folders, written only by its commands: a subagent writes only into ${OPEN.map((one) => `${one}/`).join(", ")} and the profile's handoffDir of the state folder; report what should change in your hand-off`;

module.exports = { OPEN, resolved, movesFolder, commandHit, fileHit, unfinished, why };
