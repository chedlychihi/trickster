// #921 (docs/specs/only-rtk.md, Spec value 7): the shell gates judge a command by its first word, so `rtk gh pr merge 1` passed. rtk runs the rest of
// its line, so one place reads behind it for every gate: readings(command) gives the whole line again with each unquoted `rtk` gone.
// Reading A: rtk and the options right after it go. Reading B: the same, and the next word with its options goes too (`proxy`, `bypass`, `run`, or
// a word rtk gets tomorrow); a quoted text with a space that then stands first is written unquoted. No reading B for a search (grep, rg): its
// arguments are text and it runs nothing. Again on each result while an rtk is left, 3 rounds at most; one still left: unclear (refused).
// Env words, `export`, earlier statements and heredocs stay as written; only the rtk call is read. Never judges a quoted argument by itself.
const SEARCH = new Set(["grep", "egrep", "fgrep", "rg"]);
const ROUNDS = 3;
const SEPARATORS = ";|&\n\r(){}<>";
const base = (text) => text.split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");

/** Tokens of a line, each { t: its text as written, k: "w" word (quotes kept inside), "b" blanks, "s" one separator character } */
function tokenize(text) {
  const out = [];
  for (let at = 0; at < text.length;) {
    const c = text[at];
    let end = at + 1;
    if (c === " " || c === "\t") { while (text[end] === " " || text[end] === "\t") end++; out.push({ t: text.slice(at, end), k: "b" }); }
    else if (SEPARATORS.includes(c)) out.push({ t: c, k: "s" });
    else {
      end = at;
      for (let quote = null; end < text.length; end++) {
        const d = text[end];
        if (quote) { if (d === quote) quote = null; else if (quote === '"' && (d === "\\" || d === "`") && text[end + 1] === '"') end++; }
        else if (d === "'" || d === '"') quote = d;
        else if (" \t".includes(d) || SEPARATORS.includes(d)) break;
      }
      out.push({ t: text.slice(at, end), k: "w" });
    }
    at = end;
  }
  return out;
}

const quoted = (word) => /^(["'])[\s\S]*\1$/.test(word) && word.length > 1;
const inner = (word) => word.slice(1, -1);
/** `rtk` by name in any case, `.exe`, a path to it, or a quoted path (with a separator) to it */
function isRtk(token) {
  if (token.k !== "w") return false;
  if (quoted(token.t)) return /[\\/]/.test(inner(token.t)) && /^rtk(?:\.exe)?$/.test(base(inner(token.t)));
  return !/["']/.test(token.t) && /^rtk(?:\.exe)?$/.test(base(token.t));
}
const isOption = (token) => token?.k === "w" && token.t.startsWith("-");
const spaced = (token) => token?.k === "w" && quoted(token.t) && /\s/.test(inner(token.t));
/** The text of a quoted word as the shell hands it over (a double-quoted text unescapes its quote) */
const unquote = (word) => (word[0] === '"' ? inner(word).replace(/[\\`]"/g, '"') : inner(word));

/** The line with each rtk call cut out: with `next` (reading B) its next word too */
function cut(text, next, powershell) {
  const tokens = tokenize(text), out = [];
  for (let at = 0; at < tokens.length; at++) {
    if (!isRtk(tokens[at])) { out.push(tokens[at]); continue; }
    // PowerShell's call operator stood before a quoted path: `& 'C:\...\rtk.exe' gh ...`
    if (powershell) { let back = out.length - 1; while (out[back]?.k === "b") back--; if (out[back]?.t === "&") out.length = back; }
    const skipBlanks = () => { while (tokens[at + 1]?.k === "b") at++; };
    const skipOptions = () => { skipBlanks(); while (isOption(tokens[at + 1])) { at++; skipBlanks(); } };
    skipOptions();
    if (!next) continue;
    const word = tokens[at + 1];
    if (word?.k !== "w") continue;
    if (spaced(word)) { out.push({ t: unquote(word.t), k: "w" }); at++; continue; }
    if (SEARCH.has(base(quoted(word.t) ? inner(word.t) : word.t))) continue;
    at++; skipOptions();
    if (spaced(tokens[at + 1])) { out.push({ t: unquote(tokens[at + 1].t), k: "w" }); at++; }
  }
  return out.map((token) => token.t).join("");
}
const hasRtk = (text) => tokenize(text).some(isRtk);

/** { lines, unclear }: the readings of a command (a line without an rtk word has none); unclear: an rtk is left after the rounds */
function readings(command, { powershell = false } = {}) {
  const lines = [], seen = new Set([command]);
  let pending = [String(command ?? "").replace(/(?:\\|`)\r?\n/g, " ")].filter(hasRtk);
  for (let round = 0; round < ROUNDS && pending.length; round++) {
    const following = [];
    for (const line of pending) for (const reading of [cut(line, false, powershell), cut(line, true, powershell)]) {
      if (seen.has(reading)) continue;
      seen.add(reading); lines.push(reading); following.push(reading);
    }
    pending = following.filter(hasRtk);
  }
  return { lines, unclear: pending.length > 0 };
}

module.exports = { readings };
