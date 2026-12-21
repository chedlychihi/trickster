// Near copies (skill reuse-first): a variant (a kind, a mode) of an existing flow goes through the existing code with
// the variant as data, never a parallel <variant>-<thing>.js. A JavaScript function of MIN_LINES lines or more whose
// token structure (identifiers and literals normalised) matches a function in another file at THRESHOLD or more is "a
// near copy of <file>:<function>". The copy is the later one (files in path order); the count per file is a ratchet
// (baseline.js, area nearCopies), over the config's runtime.scanRoots. Tests: test/story/phase4-tests-first.test.js.
const MIN_LINES = 15;
const THRESHOLD = 0.85;
const SHINGLE = 4;
const MIN_LENGTH_RATIO = 0.7;
const KEYWORDS = new Set("async await break case catch class const continue default delete do else export finally for function if in instanceof let new of return switch throw try typeof var void while yield".split(" "));
const REGEX_AFTER = /^[(,=:[!&|?{};+\-*%<>~^]$|^(?:return|typeof|case|in|of|do|else)$/;

/** Pure: source → [{ type: "id" | "lit" | "kw" | "p", text, line }], comments dropped, strings / numbers / regexes one "lit" */
function tokenize(source, { literalValues = false } = {}) {
  const tokens = [];
  const text = String(source);
  let line = 1;
  let index = 0;
  // `string`: a quoted string's raw inside (import-cycles.js reads require paths)
  const push = (type, value, startLine, string) => tokens.push({ type, text: value, line: startLine, ...(string === undefined ? {} : { string }) });
  const skipString = (quote) => {
    index += 1;
    while (index < text.length && text[index] !== quote) {
      if (text[index] === "\\") index += 1;
      if (text[index] === "\n") line += 1;
      index += 1;
    }
    index += 1;
  };
  // A template: its text is one literal, its ${ } parts are skipped with their braces counted
  const readTemplate = (startLine) => {
    index += 1;
    while (index < text.length && text[index] !== "`") {
      if (text[index] === "\\") index += 1;
      else if (text[index] === "$" && text[index + 1] === "{") {
        index += 2;
        let depth = 1;
        while (index < text.length && depth) {
          if (text[index] === "{") depth += 1;
          else if (text[index] === "}") depth -= 1;
          else if (text[index] === "`") { readTemplate(line); continue; }
          else if (text[index] === "\n") line += 1;
          index += 1;
        }
        continue;
      }
      if (text[index] === "\n") line += 1;
      index += 1;
    }
    index += 1;
    push("lit", "`", startLine);
  };
  const skipRegex = () => {
    let inClass = false;
    index += 1;
    while (index < text.length && (text[index] !== "/" || inClass) && text[index] !== "\n") {
      if (text[index] === "\\") index += 1;
      else if (text[index] === "[") inClass = true;
      else if (text[index] === "]") inClass = false;
      index += 1;
    }
    index += 1;
    while (/[a-z]/.test(text[index] || "")) index += 1;
  };
  while (index < text.length) {
    const char = text[index];
    const next = text[index + 1];
    if (char === "\n") { line += 1; index += 1; continue; }
    if (/\s/.test(char)) { index += 1; continue; }
    if (char === "/" && next === "/") { while (index < text.length && text[index] !== "\n") index += 1; continue; }
    if (char === "/" && next === "*") {
      const end = text.indexOf("*/", index + 2);
      const stop = end < 0 ? text.length : end + 2;
      for (const c of text.slice(index, stop)) if (c === "\n") line += 1;
      index = stop;
      continue;
    }
    if (char === '"' || char === "'") { const start = line; const from = index; skipString(char); push("lit", '"', start, text.slice(from + 1, index - 1)); continue; }
    if (char === "`") { readTemplate(line); continue; }
    if (/[A-Za-z_$]/.test(char)) {
      const word = /^[\w$]+/.exec(text.slice(index))[0];
      index += word.length;
      push(KEYWORDS.has(word) ? "kw" : "id", word, line);
      continue;
    }
    if (/\d/.test(char)) {
      const value = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d[\d_]*)?)n?/.exec(text.slice(index))[0];
      index += value.length; push("lit", literalValues ? value : "0", line); continue;
    }
    if (char === "/") {
      const last = tokens.at(-1);
      if (!last || ((last.type === "p" || last.type === "kw") && REGEX_AFTER.test(last.text))) { skipRegex(); push("lit", "/", line); continue; }
    }
    push("p", char, line);
    index += 1;
  }
  return tokens;
}

const isPunct = (token, chars) => token?.type === "p" && chars.includes(token.text);

// The index of the "}" closing the "{" at `open`, or -1
function blockEnd(tokens, open) {
  let depth = 0;
  for (let at = open; at < tokens.length; at += 1) {
    if (isPunct(tokens[at], "{")) depth += 1;
    else if (isPunct(tokens[at], "}")) { depth -= 1; if (depth === 0) return at; }
  }
  return -1;
}

// The index of the ")" closing the "(" at `open`, or -1
function parenEnd(tokens, open) {
  let depth = 0;
  for (let at = open; at < tokens.length; at += 1) {
    if (isPunct(tokens[at], "(")) depth += 1;
    else if (isPunct(tokens[at], ")")) { depth -= 1; if (depth === 0) return at; }
  }
  return -1;
}

// `const name = (…) =>` / `name: function` / `exports.name =`: the identifier before the "=" or ":" ahead
function nameBefore(tokens, at) {
  for (let back = at - 1; back >= 0 && at - back < 40; back -= 1) {
    const token = tokens[back];
    if (isPunct(token, "=:") && tokens[back - 1]?.type === "id") return tokens[back - 1].text;
    if (isPunct(token, ";{}")) break;
  }
  return null;
}

/** Pure: source → the functions with a block body of MIN_LINES lines or more: [{ name, line, lines, tokens }] */
function functionsOf(source) {
  const tokens = tokenize(source);
  const found = [];
  const add = (name, startAt, bodyAt) => {
    const end = blockEnd(tokens, bodyAt);
    if (end < 0) return;
    const lines = tokens[end].line - tokens[startAt].line + 1;
    if (lines < MIN_LINES || !name) return;
    const shape = tokens.slice(bodyAt, end + 1).map((token) => (token.type === "id" || token.type === "lit" ? token.type : token.text));
    found.push({ name, line: tokens[startAt].line, lines, tokens: shape });
  };
  for (let at = 0; at < tokens.length; at += 1) {
    const token = tokens[at];
    if (token.type === "kw" && token.text === "function") {
      const named = tokens[at + 1]?.type === "id" ? tokens[at + 1].text : null;
      let open = at + 1;
      while (open < tokens.length && !isPunct(tokens[open], "(")) open += 1;
      const close = parenEnd(tokens, open);
      if (close > 0 && isPunct(tokens[close + 1], "{")) add(named || nameBefore(tokens, at), at, close + 1);
    } else if (isPunct(token, "=") && isPunct(tokens[at + 1], ">") && isPunct(tokens[at + 2], "{")) {
      add(nameBefore(tokens, at), at, at + 2);
    }
  }
  return found;
}

const shingles = (list) => {
  const bag = new Map();
  for (let at = 0; at + SHINGLE <= list.length; at += 1) {
    const key = list.slice(at, at + SHINGLE).join(" ");
    bag.set(key, (bag.get(key) || 0) + 1);
  }
  return bag;
};

/** Pure: 0..1, the share of 4-token runs two functions have in common (Dice, counted with repeats) */
function similarity(a, b) {
  const left = a.bag || shingles(a.tokens);
  const right = b.bag || shingles(b.tokens);
  let shared = 0;
  let total = 0;
  for (const value of left.values()) total += value;
  for (const [key, value] of right) { total += value; shared += Math.min(value, left.get(key) || 0); }
  return total ? (2 * shared) / total : 0;
}

/**
 * Pure: files ([{ file, text }]) → the near copies [{ file, name, line, score, of: { file, name, line } }]. A function is
 * a copy of the first (path order) function it matches in ANOTHER file; two functions of one file are left alone.
 */
function findNearCopies(files) {
  const all = [];
  for (const { file, text } of [...files].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0))) {
    for (const fn of functionsOf(text)) all.push({ ...fn, file, bag: shingles(fn.tokens) });
  }
  const found = [];
  for (let at = 1; at < all.length; at += 1) {
    const copy = all[at];
    for (let before = 0; before < at; before += 1) {
      const original = all[before];
      if (original.file === copy.file) continue;
      const ratio = Math.min(copy.tokens.length, original.tokens.length) / Math.max(copy.tokens.length, original.tokens.length);
      if (ratio < MIN_LENGTH_RATIO) continue;
      const score = similarity(original, copy);
      if (score >= THRESHOLD) {
        found.push({ file: copy.file, name: copy.name, line: copy.line, lines: copy.lines, score, of: { file: original.file, name: original.name, line: original.line } });
        break;
      }
    }
  }
  return found;
}

/** Pure: { "<file>": n } of the near copies a file has */
function countByFile(files) {
  const counts = {};
  for (const copy of findNearCopies(files)) counts[copy.file] = (counts[copy.file] || 0) + 1;
  return counts;
}

const describe = (copy) => `${copy.name} (line ${copy.line}) is a near copy of ${copy.of.file}:${copy.of.name} (${Math.round(copy.score * 100)}%)`;

module.exports = { tokenize, functionsOf, similarity, findNearCopies, countByFile, describe, MIN_LINES, THRESHOLD };
