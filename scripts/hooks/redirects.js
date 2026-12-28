// #1371 (docs/specs/guard-redirects.md, value 4): the guards' readers cut a command at the & or | inside a redirect, so they
// judge these readings too. Only outside quotes, comments and heredoc bodies (cleaned does the walk).
const { cleaned } = require("./shell-runs");

// a descriptor's number (or PowerShell's *) belongs to its redirect
const unnumbered = (out) => out.replace(/(^|[\s;|&()<>])(?:\d+|\*)$/, "$1");

// between descriptors; a } or a backtick closes a block or a substitution right behind one
const DESCRIPTOR = { false: /[<>]&[ \t]*(?:\d+-?|-)(?=[\s;|&()<>`]|$)/y, true: /[<>]&[ \t]*(?:\d+-?|-)(?=[\s;|&()<>{}]|$)/y };
const TO_FILE = /&>>?|>&|>\|/y;
const WORD = { false: /(?:\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'[^']*'|[^\s;&|()<>'"\\`])+/.source,
  true: /(?:`[\s\S]|"(?:`[\s\S]|[^"`])*"|'[^']*'|[^\s;&|()<>'"`])+/.source };
// <& only ever reads a descriptor, so its word ($fd, "$fd") goes with it; >&word may name a file and stays a write
const FROM = { false: new RegExp(`<&[ \\t]*${WORD.false}`, "y"), true: new RegExp(`<&[ \\t]*${WORD.true}`, "y") };
const TARGET = { false: new RegExp(`(?:>>?|<)[ \\t]*${WORD.false}`, "y"), true: new RegExp(`(?:>>?|<)[ \\t]*${WORD.true}`, "y") };
const found = (pattern, text, at) => { pattern.lastIndex = at; return pattern.exec(text)?.[0]; };

/** The line with step's edits, or null when it made none; step(out, text, at): [the new out, the length read] or null */
function walk(line, powershell, step) {
  let changed = false;
  const out = cleaned(line, powershell, (...at) => { const got = step(...at); changed ||= Boolean(got); return got; });
  return changed ? out : null;
}

/** The line with each redirect's & and | gone, so the words after it stay in their command; null when it has none */
function joined(line, powershell = false) {
  if (!/[<>]&|&>|>\|/.test(line)) return null;
  return walk(line, powershell, (out, text, at) => {
    const between = found(DESCRIPTOR[powershell], text, at) || found(FROM[powershell], text, at);
    if (between) return [`${unnumbered(out)} `, between.length];
    const to = found(TO_FILE, text, at);
    if (!to || (to[0] === "&" && /[&|]/.test(text[at - 1] || ""))) return null; // &&>f: the && still ends the command
    return [out + (to.endsWith(">>") ? ">>" : ">"), to.length];
  });
}

// no word of the same command follows
const LAST = /[ \t]*(?=$|[;&|)}\r\n#])/y;

/** The line without its redirects and their targets; <<, <<<, <( and >( stay; null when it has none. beforeWords: only a
 *  redirect with words behind it goes, so `env >/dev/null` does not read as a bare env */
function dropped(line, powershell = false, beforeWords = false) {
  return walk(line, powershell, (out, text, at) => {
    if (text[at + 1] === "(" || (text[at] === "<" && (text[at + 1] === "<" || text[at - 1] === "<"))) return null;
    const redirect = found(TARGET[powershell], text, at);
    if (!redirect || (beforeWords && found(LAST, text, at + redirect.length) !== undefined)) return null;
    return [`${unnumbered(out)} `, redirect.length];
  });
}

module.exports = { joined, dropped };
