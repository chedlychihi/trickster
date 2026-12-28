// #1366: only certain data is blanked; an uncertain reading keeps the typed line and its refusals.
const { scan } = require("./shell-runs");
const { tick } = require("./git-flags-parse");

const PROGRAM = /^[ \t]*(cat|grep|rg|echo|cd|ls|true)(?=[ \t<>]|$)/;
const QUOTED = /^(?:'[^']*'|"(?:\\.|[^"\\])*")$/;
const END_WORD = /^(?:'([A-Za-z_]\w*)'|"([A-Za-z_]\w*)")$/;
const VARIABLE = "\\$(?:[A-Za-z_]\\w*\\b|\\{[A-Za-z_]\\w*\\})";
const LITERAL = "[A-Za-z0-9_./:=,+%@ \\t#;&|<>!?*-]";
const SIMPLE_WORD = new RegExp(`^(?:[A-Za-z0-9_./:=,+%@-]|${VARIABLE}|'(?:${LITERAL}|"|${VARIABLE})*'|"(?:${LITERAL}|'|${VARIABLE})*")+$`);
const SIMPLE_OPERATOR = /^(?:<<|>>|>)$/;
const unquote = (word) => word.replace(/\\\r?\n/g, "").replace(/\\(.)/gs, "$1").replace(/['"]/g, "");
const expanding = (word) => /[$`]/.test(word) || (!QUOTED.test(word) && /[{}*?[\]]/.test(word));

/** Positions stay in the typed text; quotes and redirect targets must never become another word's data. */
function tokens(text) {
  const out = [];
  for (let at = 0; at < text.length;) {
    tick();
    if (/[ \t\r\n]/.test(text[at])) { at++; continue; }
    if (text[at] === "#") return null;
    const start = at, operator = /^[<>]+(?:&|\|)?/.exec(text.slice(at));
    if (operator) at += operator[0].length;
    else {
      while (at < text.length && !/[ \t\r\n<>]/.test(text[at])) {
        if (!(at & 255)) tick();
        const quote = text[at];
        if (quote === "'" || quote === '"') {
          at++;
          while (at < text.length && text[at] !== quote) {
            if (!(at & 255)) tick();
            at += quote === '"' && text[at] === "\\" ? 2 : 1;
          }
          if (at >= text.length) return null;
          at++;
        } else if (text[at] === "\\") {
          if (at + 1 >= text.length) return null;
          at += 2;
        } else at++;
      }
    }
    out.push({ raw: text.slice(start, at), start, end: at, operator: Boolean(operator) });
  }
  return out;
}

/** A grep pattern is positional only after every flag and redirect in this command has been checked. */
function patternIn(words) {
  const args = [];
  for (let at = 1; at < words.length; at++) {
    const word = words[at];
    if (/^\d+$/.test(word.raw) && words[at + 1]?.operator && word.end === words[at + 1].start) continue;
    if (word.operator) {
      if (!words[at + 1] || words[at + 1].operator) return null;
      at++;
    } else args.push(word);
  }
  if (args.some((word) => expanding(word.raw))) return null;
  let pattern = null;
  for (let at = 0; at < args.length; at++) {
    tick();
    const word = unquote(args[at].raw);
    if (word.startsWith("-") && word !== "-") {
      if (!/^-[A-Za-z]+$/.test(word) || /[efdD]/.test(word)) return null;
      const value = word.search(/[ABCm]/);
      if (value >= 0 && (value !== word.length - 1 || !/^\d+$/.test(unquote(args[++at]?.raw || "")))) return null;
    } else pattern ||= args[at];
  }
  if (!pattern || /[$`]/.test(pattern.raw)) return null;
  return /^(?:'[^']*'|"(?:\\.|[^"\\])*"|[A-Za-z0-9_./-]+)$/.test(pattern.raw) ? pattern : null;
}

function dataless(line, powershell = false) {
  const text = String(line || "");
  if (powershell || /[<>]\(/.test(text) || (!text.includes("<<") && !/\bgrep\b/.test(text))) return text;
  if (text.includes("\r") && !/^(?:[^\r\n]|\r\n)*$/.test(text)) return text;
  const edits = [], openers = [], pending = [];
  let simple = true, bodyStart = 0;
  for (let from = 0; from < text.length;) {
    tick();
    const newline = text.indexOf("\n", from), end = newline < 0 ? text.length : newline;
    const row = text.slice(from, end).replace(/\r$/, ""), after = newline < 0 ? end : end + 1;
    if (pending.length) {
      const opener = pending[0];
      if (row === opener.word) {
        edits.push({ start: bodyStart, end: from, value: text.slice(bodyStart, from).replace(/[^\r\n]/g, "") });
        pending.shift();
        bodyStart = after;
      } else if (row.trim() === opener.word) return text;
    } else {
      const words = tokens(row), pattern = words?.[0]?.raw === "grep" ? patternIn(words) : null;
      simple &&= Boolean(words) && words.every((word) => word === pattern || (word.operator ? SIMPLE_OPERATOR : SIMPLE_WORD).test(word.raw));
      for (let at = 0; at < (words?.length || 0); at++) {
        const word = words[at];
        if (!word.operator || !word.raw.includes("<<")) continue;
        const delimiter = END_WORD.exec(words[at + 1]?.raw || "");
        if (!simple || word.raw !== "<<" || !delimiter) return text;
        const opener = { end: from + words[++at].end, word: delimiter[1] || delimiter[2] };
        openers.push(opener);
        pending.push(opener);
      }
      bodyStart = after;
    }
    from = after;
  }
  if (!simple || pending.length) return text;
  const out = { levels: [], bodies: [], found: [] };
  scan(text, 0, null, false, out);
  const commands = new Map();
  for (const command of out.levels.flat()) {
    tick();
    const name = PROGRAM.exec(command.text)?.[1], words = tokens(command.text);
    if (!name || !words) return text;
    if (name === "rg" && words.some((word) => expanding(word.raw) || /^--pre(?:=|$)/.test(unquote(word.raw)))) return text;
    commands.set(command, { name, words });
  }
  const scanned = [];
  const root = out.levels.at(-1) || [], roots = new Set(root);
  for (const command of root) {
    tick();
    if (text.slice(command.start, command.start + command.text.length) !== command.text) return text;
    const { name, words } = commands.get(command);
    for (let at = 0; at < words.length; at++) {
      const word = words[at];
      if (!word.operator || !word.raw.includes("<<")) continue;
      const delimiter = END_WORD.exec(words[at + 1]?.raw || "");
      if (name !== "cat" || word.raw !== "<<" || !delimiter) return text;
      scanned.push(command.start + words[++at].end);
    }
    if (name === "grep") {
      const pattern = patternIn(words);
      if (pattern) edits.push({ start: command.start + pattern.start, end: command.start + pattern.end, value: "''" });
    }
  }
  // A second reading may veto data, but must never choose another body boundary.
  for (const [command, { words }] of commands) {
    tick();
    if (!roots.has(command) && words.some((word) => word.operator && word.raw.includes("<<"))) return text;
  }
  if (scanned.length !== openers.length || openers.some((opener, at) => opener.end !== scanned[at])) return text;
  const parts = [];
  let from = 0;
  for (const edit of edits.sort((a, b) => a.start - b.start)) {
    tick();
    parts.push(text.slice(from, edit.start), edit.value);
    from = edit.end;
  }
  parts.push(text.slice(from));
  return parts.join("");
}

module.exports = { dataless };
