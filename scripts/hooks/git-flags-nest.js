// Hook git-flags, the nesting rule (#391 redesign, docs/specs/git-flags-nested.md): a guarded command reached through
// a runner (a shell, cmd, PowerShell, eval, xargs, an interpreter's -e, a remote starter, a shell inside git or a
// script block) is refused by the trigger words of the runner's scope, never unwrapped. scan() splits a line into
// commands and collects its substitution bodies, which the hook reads level by level with the plain checks.
// Best effort: the spec's Known limits; the merge gate is the real gate.
const { PREFIXES, POWERSHELL, RUNNERS, WRAPPERS, GLOBAL_VALUES, program, pastOptions, tick } = require("./git-flags-parse");

const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh", "fish", "csh", "tcsh", "ash", "mksh", "busybox"]);
const PWSH = new Set(["powershell", "pwsh"]);
const INTERPRETERS = new Set(["node", "python", "python3", "py", "perl", "ruby"]);
const STARTERS = new Set(["wsl", "ssh", "start-process", "saps", "start"]);
const OTHERS = new Set(["cmd", "eval", "source", ".", "xargs", "find", "env", "iex", "invoke-expression"]);
const isRunner = (name) => [SHELLS, PWSH, INTERPRETERS, STARTERS, OTHERS].some((set) => set.has(name));
const known = (name) => isRunner(name) || WRAPPERS.has(name) || RUNNERS.has(name);
/** A program's name, also when written with an escape the shell drops (ie`x, ev\al, c^md; fix round 1) */
const nameOf = (word) => (known(program(word)) ? program(word) : program(word.replace(/[`\\^]/g, "")));
/** env's options (before its command) hold -S in a cluster or --split-string abbreviated (-iS, --spl=) */
function splits(args) {
  for (const arg of args) {
    if (/^-[^-]*S|^--sp/.test(arg)) return true;
    if (!/^-|=/.test(arg)) return false;
  }
  return false;
}
const XARGS = new Set("-a -d -E -I -J -L -R -n -P -s --arg-file --delimiter --max-args --max-lines --max-procs --max-chars".split(" "));
const GIT = ["git", "git.exe"];
const GIT_WORDS = new Set(["commit", "push", "merge", "rebase", "am", "cherry-pick", "stash", "config", "alias", "--output"]); // --output: a kept outcome
const GH = ["gh", "gh.exe"];
const TRICKSTER = ["trickster", "trickster.cmd", "trickster.ps1", "trickster.js"];
const ENCODED = "encoded";
const WORD = /(?:[^\s'"]+|'[^']*'?|"[^"]*"?)+/g;
const bare = (word) => String(word || "").replace(/['"]/g, "");

/** Bash heredoc bodies after a line break at i, each appended to the command that declared it; the index of the line
 *  break ending the last delimiter line */
function heredocs(s, i, pending) {
  for (const { delimiter, command } of pending) {
    while (i < s.length) {
      tick();
      const next = s.indexOf("\n", i + 1), stop = next < 0 ? s.length : next;
      const line = s.slice(i + 1, stop);
      i = stop;
      if (line.trim() === delimiter) break;
      command.body += `${line}\n`;
    }
  }
  pending.length = 0;
  return i;
}

/** Split s from i into commands ({ text, body: the heredocs fed to it, pipe: it follows a |}) up to close (")" or "`")
 *  outside quotes and groups; out.levels gets each level's commands, out.bodies each substitution body
 *  ($(…), bash `…`, <(…), >(…), @(…)), scanned in turn. Returns the index of close (or the end). */
function scan(s, i, close, ps, out) {
  const escape = ps ? "`" : "\\";
  const commands = [], pending = [], groups = [];
  let command = { text: "", body: "", pipe: false }, quote = null, cases = 0; // open case … esac: a ) ends a pattern
  const end = (pipe = false) => {
    if (command.text.trim() || command.body) commands.push(command);
    command = { text: "", body: "", pipe };
  };
  const body = (start, closer) => {
    const stop = scan(s, start, closer, ps, out);
    out.bodies.push(s.slice(start, stop));
    command.text += s.slice(i, stop + 1);
    return stop;
  };
  for (; i < s.length; i += 1) {
    if (!(i & 255)) tick();
    const c = s[i], two = s.slice(i, i + 2);
    if (quote === "'") { command.text += c; if (c === "'") quote = null; continue; }
    if (quote?.startsWith("@")) { // a PowerShell here-string, up to the line that starts with its quote and @
      const ending = c === "\n" && new RegExp(`^[ \\t]*${quote[1]}@`).exec(s.slice(i + 1, i + 40));
      command.text += c + (ending ? ending[0] : "");
      if (ending) { i += ending[0].length; quote = null; }
      continue;
    }
    if (c === escape && i + 1 < s.length) { command.text += two; i += 1; continue; }
    if (two === "$(" || (!quote && /^[<>@]\($/.test(two))) { i = body(i + 2, ")"); continue; }
    // fix round 4, fail closed: case counts as a word anywhere (an extra one only keeps the $(…) open), esac only at a head
    if (!quote && /[\s;&|({!]/.test(s[i - 1] ?? " ") && /^case\s/.test(s.slice(i, i + 5))) cases += 1;
    const head = !quote && command.text.trim().split(/\s+/).every((word) => !word || PREFIXES.has(word));
    if (cases && head && /^esac(?![^\s;&|)])/.test(s.slice(i, i + 5))) cases -= 1;
    if (c === close && !groups.length && !(cases && close === ")") && (!quote || close === "`")) break;
    if (!ps && c === "`") { i = body(i + 1, "`"); continue; }
    if (quote) { command.text += c; if (c === "\"") quote = null; continue; }
    if (c === "'" || c === "\"") { quote = c; command.text += c; continue; }
    if (c === "@" && /^@['"][ \t]*\r?\n/.test(s.slice(i, i + 40))) { quote = two; command.text += two; i += 1; continue; }
    if (s.startsWith("<<<", i)) { command.text += "<<<"; i += 2; continue; }
    const heredoc = two === "<<" && /^<<-?[ \t]*(?:'([^']*)'|"([^"]*)"|([^\s;&|()<>]+))/.exec(s.slice(i, i + 200));
    if (heredoc) {
      pending.push({ delimiter: heredoc[1] ?? heredoc[2] ?? heredoc[3], command });
      command.text += heredoc[0];
      i += heredoc[0].length - 1;
    } else if (c === "\n") { end(); i = heredocs(s, i, pending); }
    else if (c === "(") { // a group at a word's start splits commands; a call's parenthesis (Create('…')) stays in the word
      const split = !command.text.trim() || /\s$/.test(command.text);
      groups.push(split);
      if (split) end(); else command.text += c;
    } else if (c === ")") { // a call's parenthesis stays; a group, an unmatched ) (a case branch) or a name() head ends it
      const split = groups.pop();
      if (split === false && !command.text.endsWith("(")) command.text += c;
      else end();
    }
    else if (c === "|") { if (s[i + 1] === "|") { end(); i += 1; } else { end(true); if (s[i + 1] === "&") i += 1; } }
    else if (c === "&" && !/[<>]/.test(s[i - 1] || "") && s[i + 1] !== ">") { if (s[i + 1] === "&") i += 1; end(); }
    else if (c === ";") end();
    else command.text += c;
  }
  end();
  out.levels.push(commands);
  return i;
}

/** The word list of the scope text (basename after / or \ when base), each with its index */
function tokens(text, base) {
  const list = [];
  for (const match of text.matchAll(/[A-Za-z0-9._\-/\\]+/g)) {
    tick();
    list.push({ word: (base ? match[0].split(/[\\/]/).pop() : match[0]).toLowerCase(), at: match.index });
  }
  return list;
}

/** The refusal for a runner call's scope text when it holds a trigger word (the spec's Behaviour), else null; xargs:
 *  a git with no literal subcommand after its options is fed from stdin (a kept outcome) */
function judge(text, runner, xargs = false) {
  const scope = text.replace(/(^|[\s(])(-[A-Za-z]+)(?=['"`])/g, "$1$2 "); // fix round 2: -S'git …', -e'`git …`'
  const one = scope.replace(/['"`^]/g, ""), two = one.replace(/\\/g, "");
  const found = (word, text, at) => ({ word, runner, plain: text.slice(at).split(/[;|&\n)]/)[0].trim().slice(0, 80) });
  for (const text of [one, two]) {
    const at = text.search(/approvals\.json/i);
    if (at >= 0) return found("approvals.json", text, 0);
  }
  const first = tokens(one, true), second = tokens(two, false);
  const words = new Set([...first, ...second].map((token) => token.word));
  const hit = (names) => {
    const token = first.find((one) => names.includes(one.word)), other = second.find((one) => names.includes(one.word));
    return token ? found(token.word, one, token.at) : other && found(other.word, two, other.at);
  };
  const trickster = hit(TRICKSTER);
  if (trickster) return trickster;
  const gh = hit(GH);
  if (gh && ["merge", "api", "alias"].some((word) => words.has(word))) return gh;
  const git = hit(GIT);
  if (!git) return null;
  const count = (list) => list.filter((token) => GIT.includes(token.word)).length;
  const literal = count(tokens(scope, true)) >= Math.max(count(first), count(second));
  const config = first.some((token, k) => GIT.includes(token.word) && ["-c", "--config-env"].includes(first[k + 1]?.word));
  if ([...words].some((word) => GIT_WORDS.has(word)) || config || !literal || (xargs && fedGit(one))) return git;
  return null;
}

/** xargs: a git whose subcommand, past git's options, is missing or no plain word ({} and the like) */
function fedGit(text) {
  const words = text.split(/\s+/);
  for (let k = 0; k < words.length; k += 1) {
    if (!GIT.includes(program(words[k]))) continue;
    let at = k + 1;
    while (/^-/.test(words[at] || "")) at += GLOBAL_VALUES.has(words[at]) ? 2 : 1;
    if (!/^[a-z][a-z-]*$/.test(words[at] || "")) return true;
  }
  return false;
}

/** The refusal for one command: past the wrappers and plain runners to its program, then its runner kind's scope;
 *  upstream: the commands before it in its pipeline (their arguments and heredocs, read as data) */
function call(command, upstream) {
  const block = /\[scriptblock\]::create\s*\(([\s\S]*)|\.invokescript\s*\(([\s\S]*)/i.exec(command.text);
  if (block) return judge(block[1] ?? block[2], block[1] !== undefined ? "[scriptblock]::Create" : "InvokeScript");
  const words = command.text.match(WORD) || [];
  let at = 0;
  for (; at < words.length; tick()) {
    const word = bare(words[at]).replace(/^[{&]+/, ""), name = nameOf(word);
    if (/^\d*[<>]/.test(word)) { at += /^\d*[<>]+&?$/.test(word) ? 2 : 1; continue; } // a redirect and its target
    if (!word || name === "}" || PREFIXES.has(name) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(word)) { at += 1; continue; }
    if (name === "env" && splits(words.slice(at + 1).map(bare))) break;
    const wrapper = WRAPPERS.get(name), runner = RUNNERS.get(name);
    if (!wrapper && !runner) break;
    at = pastOptions(words, at + 1, wrapper || runner, POWERSHELL.has(name));
    if (name === "timeout") at += 1;
    if (name === "env") while (/^[A-Za-z_]\w*=/.test(words[at] || "")) at += 1;
  }
  if (at >= words.length) return null;
  const name = nameOf(bare(words[at])), args = words.slice(at + 1), flat = args.map(bare);
  const own = `${args.join(" ")}\n${command.body}`;
  const has = (pattern) => flat.some((arg) => pattern.test(arg));
  const data = () => upstream.map((one) => {
    const list = one.text.match(WORD) || [];
    return `${(/^[@'"]/.test(list[0] || "") ? list : list.slice(1)).join(" ")}\n${one.body}`;
  }).join("\n");
  const fed = (stdin) => `${own}\n${stdin ? data() : ""}`;
  if (SHELLS.has(name)) {
    const options = name === "busybox" ? flat.slice(1) : flat;
    return judge(fed(options.some((arg) => /^-[^-]*s/.test(arg)) || (!options.some((arg) => /^-[^-]*c/.test(arg)) && options.every((arg) => arg.startsWith("-")))), name);
  }
  if (name === "cmd") { // a glued switch (/c"git …") is no part of the first word
    return judge(`${args.map((arg) => arg.replace(/^\/[ckr]/i, "")).join(" ")}\n${fed(!has(/^\/[ckr]/i))}`, name);
  }
  if (PWSH.has(name)) {
    for (const arg of flat) {
      const option = /^[-/\u2013\u2014\u2015](\w+)$/.exec(arg)?.[1]?.toLowerCase(); // PowerShell takes the dashes too
      if (!option) continue;
      if ("command".startsWith(option) || "file".startsWith(option)) break;
      if (option === "ec" || (option[0] === "e" && "encodedcommand".startsWith(option))) return ENCODED;
    }
    return judge(fed(flat.includes("-") || !flat.length), name);
  }
  if (name === "eval" || name === "env") return judge(own, name); // env stops the wrapper loop only with -S
  if (name === "source" || name === ".") return judge(fed(["/dev/stdin", "-"].includes(flat[0])), name);
  if (name === "iex" || name === "invoke-expression") return judge(fed(true), name);
  if (name === "xargs") {
    const next = pastOptions(words, at + 1, XARGS);
    const replace = words.slice(at + 1, next).some((option) => /^-[^-]*[iI]|^--replace/.test(bare(option)));
    return judge(fed(replace || isRunner(program(bare(words[next])))), name, true);
  }
  if (name === "find") return has(/^-(?:exec|execdir|ok|okdir)$/) ? judge(own, name) : null;
  if (STARTERS.has(name)) return judge(own, name);
  if (INTERPRETERS.has(name)) { // a code option, alone, in a cluster (-pe, -le, -Bc) or long: every later word is in scope
    const code = flat.findIndex((arg) => /^-[A-Za-z]*[ecp]|^--(?:eval|print)/.test(arg));
    const stdin = code < 0 && flat.every((arg) => arg.startsWith("-"));
    return judge(`${code < 0 ? "" : args.slice(code).join(" ")}\n${command.body}\n${stdin ? data() : ""}`, name);
  }
  const values = [];
  flat.forEach((arg, k) => {
    if (name === "git") { // rebase's --exec value and a ! alias run a shell
      if (/^(?:-x|--exec)$/.test(arg) && flat.includes("rebase")) values.push(args[k + 1] || "");
      else if (/^--exec=/.test(arg)) values.push(arg.slice(7));
      else if (/^alias\.[^=]*=!/i.test(arg)) values.push(arg.slice(arg.indexOf("!") + 1));
      else if (/^alias\./i.test(arg) && bare(args[k + 1]).startsWith("!")) values.push(args[k + 1]);
    }
  });
  return values.length ? judge(values.join("\n"), name) : null;
}

/** { refusal: ENCODED, a { word, runner, plain } nesting refusal or null, bodies: the substitution bodies to read
 *  with the plain checks } for one reading of a command line */
function nesting(text, ps) {
  const out = { levels: [], bodies: [] };
  scan(String(text || ""), 0, null, ps, out);
  for (const commands of out.levels) {
    for (let k = 0; k < commands.length; k += 1) {
      tick();
      const upstream = [];
      for (let j = k; j > 0 && commands[j].pipe; j -= 1) upstream.push(commands[j - 1]);
      const refusal = call(commands[k], upstream);
      if (refusal) return { refusal, bodies: out.bodies };
    }
  }
  return { refusal: null, bodies: out.bodies };
}

module.exports = { ENCODED, nesting };
